-- 0113: Akıllı Etüt. Bir kademenin (5-6-7, 9-10-11; LGS hariç) deneme sonuçlarından, aynı ünitede zorlanan öğrencileri
-- en çok 15 kişilik Cumartesi "pekiştirme etüdü" gruplarında toplayan plan. Grup önerisi istemcide kural tabanlı hesaplanır
-- (src/lib/akilliEtut.ts); burada yalnız plan saklanır ve plan tek işlemde (ya hepsi ya hiçbiri) etüt programına aktarılır.
-- Var olan etüt programı, birebir etüt ve etut_grup_ekle değişmez; aktarım onu çağırır.
--   etut_planlari    : plan (gruplar jsonb içinde; yalnız rehber öğretmen / yönetici)
--   unite_esleme     : okulun elle verdiği kazanım → ünite eşlemesi (önerilen ünitenin üstüne yazar)
--   akilli_etut_aktar: planı programa aktarır (salon, ısınma ödevi dahil)
--   akilli_etut_bilgi: kademe genelinde zorlanılan ünite için ders öğretmenine bilgi bildirimi
--   akilli_etut_hatirlat (tetikleyici): deneme yayımlanınca rehbere "yeni öneri hazır" bildirimi; yayını asla engellemez
-- Geri alma: supabase/geri-alma/0113_akilli_etut_geri_al.sql

create table etut_planlari (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id),
  grade smallint not null check (grade in (5, 6, 7, 9, 10, 11)),
  kademe text not null check (kademe in ('ortaokul', 'lise')),
  tarih date not null check (extract(isodow from tarih) = 6),
  exam_ids uuid[] not null default '{}',
  ayarlar jsonb not null default '{}'::jsonb check (jsonb_typeof(ayarlar) = 'object'),
  gruplar jsonb not null default '[]'::jsonb check (jsonb_typeof(gruplar) = 'array' and octet_length(gruplar::text) < 300000),
  durum text not null default 'taslak' check (durum in ('taslak', 'aktarildi', 'arsiv')),
  aktarildi_at timestamptz,
  created_by uuid references profiles(id) default auth.uid(),
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index etut_planlari_okul on etut_planlari (school_id, grade, created_at desc);

-- "Aktarıldı" durumu yalnız akilli_etut_aktar ile verilir; istemci plan durumunu doğrudan aktarıldı yapamaz.
create or replace function etut_plan_koru() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.durum = 'aktarildi' and (tg_op = 'INSERT' or old.durum <> 'aktarildi')
     and coalesce(current_setting('bk.etut_aktar', true), '') <> 't' then
    raise exception 'Plan yalnız "Programa aktar" ile aktarılır.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.school_id <> old.school_id or new.created_by is distinct from old.created_by then
      raise exception 'Planın okulu ve oluşturanı değiştirilemez.' using errcode = '42501';
    end if;
    new.updated_at := now();
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;
create trigger etut_plan_koru before insert or update on etut_planlari for each row execute function etut_plan_koru();

alter table etut_planlari enable row level security;
create policy etut_planlari_staff on etut_planlari for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff());
create policy mod_etut_planlari on etut_planlari as restrictive for all using (is_admin() or module_enabled('etut'));

create table unite_esleme (
  school_id uuid not null references schools(id),
  learning_outcome_id uuid not null references learning_outcomes(id) on delete cascade,
  unite text not null check (length(btrim(unite)) between 1 and 80),
  updated_by uuid references profiles(id) default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (school_id, learning_outcome_id)
);
alter table unite_esleme enable row level security;
-- Okuma: okulun onaylı öğretmenleri (branş görünümü de aynı üniteyi görsün); yazma: rehber öğretmen / yönetici
create policy unite_esleme_read on unite_esleme for select to authenticated
  using (school_id = my_school() and (is_staff() or has_role(auth.uid(), 'ogretmen')));
create policy unite_esleme_write on unite_esleme for insert to authenticated with check (school_id = my_school() and is_staff());
create policy unite_esleme_update on unite_esleme for update to authenticated
  using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
create policy unite_esleme_delete on unite_esleme for delete to authenticated using (school_id = my_school() and is_staff());

-- ---------- Planı programa aktar ----------
-- gruplar[i]: {ad, ders, ders_kodu, unite, teacher_id, ders_saati 1-5, salon, isinma_soru 0-50, ogrenciler:[{id}], hucre_id?}
-- Öğretmeni ya da saati seçilmemiş grup aktarılmaz ("bekleyen" olarak döner). Biri hata verirse hiçbiri aktarılmaz.
create function akilli_etut_aktar(p_plan uuid, p_saatler jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := my_school();
  pl etut_planlari;
  gr jsonb; i int; v_gruplar jsonb; r jsonb;
  v_tid uuid; v_saat int; v_unite text; v_ids jsonb; v_hucre uuid; v_salon text; v_soru int; v_kod text; v_son date;
  aktarilan int := 0; bekleyen int := 0; ogr int := 0; odev int := 0; v_gun uuid; v_durum text;
  cakisan jsonb := '[]'::jsonb; gorulen text[] := '{}';
  tname text;
begin
  if not is_staff() then raise exception 'Akıllı Etüt planını rehber öğretmen ya da yönetici aktarır.' using errcode = '42501'; end if;
  perform etut_modul_acik();
  select * into pl from etut_planlari where id = p_plan and school_id = v_school for update;
  if pl.id is null then raise exception 'Plan bulunamadı.' using errcode = '23503'; end if;
  if pl.durum <> 'taslak' then raise exception 'Bu plan zaten programa aktarıldı.' using errcode = '23505'; end if;
  if pl.tarih < tr_today() then raise exception 'Geçmiş bir Cumartesiye aktarılamaz; plan tarihini değiştir.' using errcode = '22023'; end if;
  v_gruplar := pl.gruplar;

  -- Önce doğrula: aynı öğretmen aynı saatte iki grupta olamaz; öğretmenin o saatte programda başka etüdü varsa aktarılmaz
  for gr, i in select e, (o - 1)::int from jsonb_array_elements(pl.gruplar) with ordinality as t(e, o) loop
    if nullif(gr->>'teacher_id', '') is null or nullif(gr->>'ders_saati', '') is null
       or jsonb_array_length(coalesce(gr->'ogrenciler', '[]')) = 0 then continue; end if;
    v_tid := (gr->>'teacher_id')::uuid; v_saat := (gr->>'ders_saati')::int;
    if jsonb_array_length(gr->'ogrenciler') > 15 then
      raise exception '% grubunda 15''ten fazla öğrenci var.', coalesce(gr->>'ad', 'Bir') using errcode = '22023';
    end if;
    if (v_tid::text || '|' || v_saat) = any(gorulen) then
      raise exception 'Aynı öğretmen % . derste iki gruba yazılmış (%). Birini başka saate al.', v_saat, coalesce(gr->>'ad', '') using errcode = '23505';
    end if;
    gorulen := gorulen || (v_tid::text || '|' || v_saat);
    select h.teacher_name into tname from etut_hucreler h join etut_gunler g on g.id = h.gun_id
     where g.school_id = v_school and g.tarih = pl.tarih and g.kademe = pl.kademe and h.ders = v_saat
       and (h.teacher_id = v_tid or lower(btrim(h.teacher_name)) = (select lower(btrim(full_name)) from profiles where id = v_tid))
     limit 1;
    if tname is not null then
      raise exception '% o Cumartesi % . derste başka bir etütte ya da meşgul. % grubunu başka saate al.', tname, v_saat, coalesce(gr->>'ad', '')
        using errcode = '23505';
    end if;
  end loop;

  perform set_config('bk.etut_aktar', 't', true);
  for gr, i in select e, (o - 1)::int from jsonb_array_elements(pl.gruplar) with ordinality as t(e, o) loop
    if nullif(gr->>'teacher_id', '') is null or nullif(gr->>'ders_saati', '') is null
       or jsonb_array_length(coalesce(gr->'ogrenciler', '[]')) = 0 then
      bekleyen := bekleyen + 1;
      continue;
    end if;
    v_tid := (gr->>'teacher_id')::uuid; v_saat := (gr->>'ders_saati')::int;
    v_unite := left(coalesce(nullif(btrim(gr->>'unite'), ''), 'Pekiştirme'), 100);
    select coalesce(jsonb_agg(x->'id'), '[]'::jsonb) into v_ids from jsonb_array_elements(gr->'ogrenciler') x;
    r := etut_grup_ekle(jsonb_build_object(
      'tarih', pl.tarih, 'kademe', pl.kademe, 'ders', v_saat, 'teacher_id', v_tid,
      'konu', left('Pekiştirme · ' || v_unite, 120),
      'aciklama', 'Akıllı Etüt · ' || pl.grade || '. sınıflar',
      'saatler', p_saatler, 'ogrenciler', v_ids));
    v_hucre := nullif(r->>'hucre_id', '')::uuid;
    v_gun := (r->>'gun_id')::uuid; v_durum := r->>'durum';
    if jsonb_array_length(coalesce(r->'cakisan', '[]')) > 0 then
      cakisan := cakisan || jsonb_build_array(jsonb_build_object('grup', gr->>'ad', 'adlar', r->'cakisan'));
    end if;
    if v_hucre is null then
      bekleyen := bekleyen + 1;
      continue;
    end if;
    aktarilan := aktarilan + 1;
    ogr := ogr + coalesce((r->>'eklenen')::int, 0);
    v_salon := left(nullif(btrim(coalesce(gr->>'salon', '')), ''), 40);
    if v_salon is not null then update etut_hucreler set salon = v_salon where id = v_hucre and coalesce(salon, '') = ''; end if;
    v_gruplar := jsonb_set(v_gruplar, array[i::text, 'hucre_id'], to_jsonb(v_hucre));

    -- Isınma ödevi: yalnız gerçekten etüde yazılan öğrencilere, etütten bir gün önceye (bugünden önce olamaz)
    v_soru := coalesce(nullif(gr->>'isinma_soru', '')::int, 0);
    v_kod := gr->>'ders_kodu';
    if v_soru between 1 and 50 and v_kod = any(enum_range(null::subject_code)::text[]) then
      v_son := greatest(pl.tarih - 1, tr_today());
      insert into tasks (student_id, subject, topic, question_count, due_date, parent_visible, note, created_by)
      select o.student_id, v_kod::subject_code, left('Isınma · ' || v_unite, 120), v_soru, v_son, true,
             'Cumartesi pekiştirme etüdü öncesi kısa ısınma.', auth.uid()
        from etut_ogrenciler o where o.hucre_id = v_hucre and o.student_id in (select (x)::uuid from jsonb_array_elements_text(v_ids) x);
      get diagnostics v_soru = row_count;
      odev := odev + v_soru;
    end if;
  end loop;

  if aktarilan = 0 then raise exception 'Aktarılacak grup yok: her gruba öğretmen ve ders saati seç.' using errcode = '22023'; end if;
  update etut_planlari set durum = 'aktarildi', aktarildi_at = now(), gruplar = v_gruplar where id = pl.id;
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'akilli_etut_aktar', 'etut_planlari', pl.id,
          jsonb_build_object('grade', pl.grade, 'tarih', pl.tarih, 'grup', aktarilan, 'ogrenci', ogr, 'bekleyen', bekleyen, 'odev', odev));
  return jsonb_build_object('gun_id', v_gun, 'durum', v_durum, 'aktarilan', aktarilan, 'bekleyen', bekleyen,
                            'ogrenci', ogr, 'odev', odev, 'cakisan', cakisan);
end $$;
revoke all on function akilli_etut_aktar(uuid, jsonb) from public, anon;
grant execute on function akilli_etut_aktar(uuid, jsonb) to authenticated;

-- ---------- Ders öğretmenine bilgi ----------
-- Kademenin yarısından fazlasının zorlandığı ünite etüt değil ders içi tekrar ihtiyacıdır; rehber ders öğretmenine bildirir.
-- Metin istemcide kurallı oluşur (öğrenci adı içermez).
create function akilli_etut_bilgi(p_teacher uuid, p_metin text) returns void
language plpgsql security definer set search_path = public as $$
declare v_metin text := btrim(coalesce(p_metin, ''));
begin
  if not is_staff() then raise exception 'Bilgiyi rehber öğretmen ya da yönetici gönderir.' using errcode = '42501'; end if;
  if length(v_metin) not between 10 and 400 then raise exception 'Bilgi metni 10–400 karakter olmalı.' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where id = p_teacher and school_id = my_school() and status = 'approved'
                 and (role in ('ogretmen', 'admin') or has_role(id, 'ogretmen'))) then
    raise exception 'Öğretmen bulunamadı.' using errcode = '23503';
  end if;
  insert into notifications (user_id, text, link, type)
  values (p_teacher, 'Akıllı Etüt bilgisi: ' || v_metin, '{"page":"etut","tab":"akilli"}'::jsonb, 'etut');
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'akilli_etut_bilgi', 'profiles', p_teacher, jsonb_build_object('uzunluk', length(v_metin)));
end $$;
revoke all on function akilli_etut_bilgi(uuid, text) from public, anon;
grant execute on function akilli_etut_bilgi(uuid, text) to authenticated;

-- ---------- Deneme yayımlanınca hatırlatma ----------
-- Yalnız 5-6-7 ve 9-10-11 denemeleri, yalnız ilk yayında, okulun rehber öğretmenleri ve yöneticilerine. Hata olursa yayın sürer.
create function akilli_etut_hatirlat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.status = 'yayinda' and (tg_op = 'INSERT' or old.status is distinct from 'yayinda')
       and new.grade in (5, 6, 7, 9, 10, 11) and coalesce(new.exam_type, '') <> 'LGS'
       and coalesce((select (s.value)::text::boolean from school_settings s where s.school_id = new.school_id and s.key = 'modul.etut'), true)
       and not exists (select 1 from notifications n where n.type = 'etut' and n.link->>'exam' = new.id::text) then
      insert into notifications (user_id, text, link, type)
      select p.id,
             'Akıllı Etüt: ' || new.grade || '. sınıflarda yeni deneme yayımlandı (' || coalesce(new.short_name, new.name) || '). Etüt önerisi hazır.',
             jsonb_build_object('page', 'etut', 'tab', 'akilli', 'exam', new.id), 'etut'
        from profiles p
       where p.school_id = new.school_id and p.status = 'approved'
         and (p.role = 'admin' or has_role(p.id, 'admin') or (has_role(p.id, 'ogretmen') and p.branch = 'Rehberlik'));
    end if;
  exception when others then
    null; -- hatırlatma yayını asla engellemez
  end;
  return new;
end $$;
revoke all on function akilli_etut_hatirlat() from public, anon, authenticated;
create trigger akilli_etut_hatirlat after insert or update of status on exams
  for each row execute function akilli_etut_hatirlat();
