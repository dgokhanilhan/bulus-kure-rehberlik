-- 0116: Haftalık sabit dersler (8'lerin grup dersleri, 5'lerin sınıf etüdü) ve Akıllı Etüt grubu en çok 16 kişi.
-- Sabit ders: her Cumartesi aynı saatte, aynı öğretmen(ler)le, bir etüt grubuna ya da sınıf düzeyinin tamamına yazılan etüt.
--   * Birden çok grup seçilirse haftalık sırayla döner (baslangic Cumartesisi 1. grup, ertesi hafta 2. grup…).
--   * Birden çok öğretmen seçilirse (ör. Din / İngilizce) her öğretmene ayrı hücre açılır, öğrenci yazılmaz: öğrenci seçer.
-- Yerleştirme: Pazartesi 07.00'de gelecek Cumartesi için kendiliğinden (pg_cron), Akıllı Etüt aktarımından önce ve elle
-- "Bu Cumartesiye yerleştir" ile. Bir sabit ders bir Cumartesiye bir kez yerleştirilir (etut_sabit_yerlesim); elle silinen
-- hücre kendiliğinden geri gelmez. Öğretmenin o saatte (diğer kademe dahil, saat örtüşmesiyle) başka etüdü varsa atlanır.
-- Geri alma: supabase/geri-alma/0116_etut_sabit_dersler_geri_al.sql

create table etut_sabit_dersler (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade default my_school(),
  kademe text not null check (kademe in ('ortaokul', 'lise')),
  grade smallint not null check (grade between 5 and 12),
  ad text not null check (length(btrim(ad)) between 2 and 60),
  hedef text not null check (hedef in ('sinif', 'grup')),
  grup_ids uuid[] not null default '{}' check (cardinality(grup_ids) <= 4),
  teacher_ids uuid[] not null check (cardinality(teacher_ids) between 1 and 3),
  ders_saati smallint not null check (ders_saati between 1 and 5),
  baslangic date not null check (extract(isodow from baslangic) = 6),
  aktif boolean not null default true,
  updated_by uuid references profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (hedef = 'sinif' or cardinality(grup_ids) >= 1)
);
create index etut_sabit_okul on etut_sabit_dersler (school_id, kademe) where aktif;

alter table etut_sabit_dersler enable row level security;
create policy etut_sabit_staff on etut_sabit_dersler for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff());
create policy mod_etut_sabit on etut_sabit_dersler as restrictive for all using (is_admin() or module_enabled('etut'));
revoke all on etut_sabit_dersler from anon;
grant select, insert, update, delete on etut_sabit_dersler to authenticated;

-- Hangi sabit ders hangi Cumartesiye yerleştirildi (bir kez)
create table etut_sabit_yerlesim (
  sabit_id uuid not null references etut_sabit_dersler(id) on delete cascade,
  tarih date not null,
  school_id uuid not null references schools(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (sabit_id, tarih)
);
alter table etut_sabit_yerlesim enable row level security;
create policy etut_sabit_yerlesim_staff on etut_sabit_yerlesim for select to authenticated using (school_id = my_school() and is_staff());
revoke all on etut_sabit_yerlesim from anon;
grant select on etut_sabit_yerlesim to authenticated;

alter table etut_hucreler add column sabit_id uuid references etut_sabit_dersler(id) on delete set null;

-- Kademenin varsayılan saatleri (okul ayarı "09:00-09:40,…" → [{bas,bit}…])
create or replace function etut_kademe_saatleri(p_school uuid, p_kademe text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('bas', split_part(x, '-', 1), 'bit', split_part(x, '-', 2)) order by n), '[]'::jsonb)
    from unnest(string_to_array(coalesce(
      (select value #>> '{}' from school_settings where school_id = p_school and key = 'etut.saatler_' || p_kademe),
      ayar_varsayilani('etut.saatler_' || p_kademe) #>> '{}'), ',')) with ordinality as t(x, n)
$$;
revoke all on function etut_kademe_saatleri(uuid, text) from public, anon, authenticated;

-- İç yerleştirici (yetki denetimi çağıranda). p_zorla: daha önce yerleştirilmiş olsa da eksik hücreleri yeniden açar.
create or replace function etut_sabit_ic(p_school uuid, p_tarih date, p_kademe text, p_saatler jsonb default null, p_zorla boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r etut_sabit_dersler; g etut_gunler; tp profiles; gr etut_gruplari;
  v_ogr uuid[]; v_konu text; v_hucre uuid; v_tid uuid; v_gs jsonb; tname text;
  eklenen int := 0; atlanan jsonb := '[]'::jsonb; idx int;
begin
  if p_tarih is null or extract(isodow from p_tarih) <> 6 or p_tarih < tr_today() then
    return jsonb_build_object('eklenen', 0, 'atlanan', atlanan);
  end if;
  for r in select * from etut_sabit_dersler s
            where s.school_id = p_school and s.kademe = p_kademe and s.aktif and s.baslangic <= p_tarih
              and (p_zorla or not exists (select 1 from etut_sabit_yerlesim y where y.sabit_id = s.id and y.tarih = p_tarih))
            order by s.ders_saati, s.grade, s.ad loop
    -- Hedef öğrenciler ve konu
    if r.hedef = 'sinif' then
      select coalesce(array_agg(s.id order by s.full_name), '{}') into v_ogr
        from students s join classes c on c.id = s.class_id
       where s.school_id = p_school and s.archived_at is null and c.grade = r.grade;
      v_konu := left(r.grade || '. sınıflar · Sınıf etüdü · ' || r.ad, 120);
    else
      idx := ((p_tarih - r.baslangic) / 7) % cardinality(r.grup_ids);
      select * into gr from etut_gruplari where id = r.grup_ids[idx + 1] and school_id = p_school;
      if gr.id is null then
        atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', 'Etüt grubu bulunamadı');
        insert into etut_sabit_yerlesim (sabit_id, tarih, school_id) values (r.id, p_tarih, p_school) on conflict do nothing;
        continue;
      end if;
      v_ogr := gr.ogrenciler;
      v_konu := left(gr.ad || ' · ' || r.ad, 120);
    end if;

    -- Gün: yoksa taslak açılır
    select * into g from etut_gunler where school_id = p_school and tarih = p_tarih and kademe = p_kademe for update;
    if g.id is null then
      v_gs := case when jsonb_typeof(p_saatler) = 'array' and jsonb_array_length(p_saatler) = 5 then p_saatler
                   else etut_kademe_saatleri(p_school, p_kademe) end;
      if jsonb_array_length(v_gs) <> 5 then
        atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', 'Ders saatleri ayarı eksik');
        continue;
      end if;
      insert into etut_gunler (school_id, tarih, kademe, saatler, created_by) values (p_school, p_tarih, p_kademe, v_gs, auth.uid()) returning * into g;
    end if;

    foreach v_tid in array r.teacher_ids loop
      select * into tp from profiles where id = v_tid and school_id = p_school and status = 'approved';
      if tp.id is null then
        atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', 'Öğretmen bulunamadı');
        continue;
      end if;
      if exists (select 1 from etut_hucreler h where h.gun_id = g.id and h.sabit_id = r.id and h.teacher_id = tp.id) then continue; end if;
      -- Öğretmen o saatte (bu ya da diğer kademe, saat örtüşmesiyle) doluysa atlanır
      select h.teacher_name into tname from etut_hucreler h join etut_gunler d on d.id = h.gun_id
       where d.school_id = p_school and d.tarih = p_tarih
         and (h.teacher_id = tp.id or lower(btrim(h.teacher_name)) = lower(btrim(tp.full_name)))
         and (d.saatler->(h.ders - 1)->>'bas') < (g.saatler->(r.ders_saati - 1)->>'bit')
         and (g.saatler->(r.ders_saati - 1)->>'bas') < (d.saatler->(h.ders - 1)->>'bit')
       limit 1;
      if tname is not null then
        atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', tp.full_name || ' ' || r.ders_saati || '. derste başka etütte');
        continue;
      end if;
      insert into etut_hucreler (gun_id, school_id, ders, teacher_id, teacher_name, tur, konu, aciklama, sabit_id)
      values (g.id, p_school, r.ders_saati, tp.id, tp.full_name, 'etut', v_konu,
              case when cardinality(r.teacher_ids) > 1 then 'Sabit ders · öğrenci seçer' else 'Sabit ders' end, r.id)
      returning id into v_hucre;
      eklenen := eklenen + 1;
      -- Tek öğretmenli derste öğrenciler yazılır (o saatte başka etüdü olan atlanır)
      if cardinality(r.teacher_ids) = 1 then
        insert into etut_ogrenciler (hucre_id, gun_id, school_id, ders, student_id, student_name, class_name)
        select v_hucre, g.id, p_school, r.ders_saati, s.id, s.full_name, s.class_name
          from students s
         where s.id = any(v_ogr) and s.school_id = p_school and s.archived_at is null
        on conflict do nothing;
      end if;
    end loop;
    insert into etut_sabit_yerlesim (sabit_id, tarih, school_id) values (r.id, p_tarih, p_school) on conflict do nothing;
  end loop;
  if eklenen > 0 then update etut_gunler set updated_at = now() where school_id = p_school and tarih = p_tarih and kademe = p_kademe; end if;
  return jsonb_build_object('eklenen', eklenen, 'atlanan', atlanan);
end $$;
revoke all on function etut_sabit_ic(uuid, date, text, jsonb, boolean) from public, anon, authenticated;

-- Elle: "Bu Cumartesiye yerleştir" (rehber / yönetici)
create or replace function etut_sabit_yerlestir(p_tarih date, p_kademe text, p_saatler jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_staff() then raise exception 'Sabit dersleri rehber öğretmen ya da yönetici yerleştirir.' using errcode = '42501'; end if;
  perform etut_modul_acik();
  if p_tarih is null or extract(isodow from p_tarih) <> 6 then raise exception 'Etüt günü Cumartesi olmalı.' using errcode = '22023'; end if;
  if p_tarih < tr_today() then raise exception 'Geçmiş bir Cumartesiye etüt eklenemez.' using errcode = '22023'; end if;
  if p_kademe not in ('ortaokul', 'lise') then raise exception 'Kademe ortaokul ya da lise olmalı.' using errcode = '22023'; end if;
  r := etut_sabit_ic(my_school(), p_tarih, p_kademe, p_saatler, true);
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'etut_sabit_yerlestir', 'etut_gunler', null, jsonb_build_object('tarih', p_tarih, 'kademe', p_kademe, 'eklenen', r->'eklenen'));
  return r;
end $$;
revoke all on function etut_sabit_yerlestir(date, text, jsonb) from public, anon;
grant execute on function etut_sabit_yerlestir(date, text, jsonb) to authenticated;

-- Haftalık: Pazartesi 07.00 (Türkiye) gelecek Cumartesi için bütün okullar
create or replace function etut_sabit_haftalik() returns integer
language plpgsql security definer set search_path = public as $$
declare x record; n int := 0; v_tarih date := tr_today() + ((6 - extract(isodow from tr_today())::int + 7) % 7);
begin
  for x in select distinct school_id, kademe from etut_sabit_dersler where aktif loop
    n := n + coalesce((etut_sabit_ic(x.school_id, v_tarih, x.kademe) ->> 'eklenen')::int, 0);
  end loop;
  return n;
end $$;
revoke all on function etut_sabit_haftalik() from public, anon, authenticated;
grant execute on function etut_sabit_haftalik() to service_role;
select cron.schedule('etut-sabit-haftalik', '0 4 * * 1', $$select public.etut_sabit_haftalik()$$);

-- Akıllı Etüt aktarımı: önce sabit dersler; grup en çok 16 kişi (gövde 0115'ten)
create or replace function akilli_etut_aktar(p_plan uuid, p_saatler jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid := my_school();
  pl etut_planlari;
  gr jsonb; i int; v_gruplar jsonb; r jsonb;
  v_tid uuid; v_saat int; v_unite text; v_ids jsonb; v_hucre uuid; v_salon text; v_soru int; v_kod text; v_son date;
  aktarilan int := 0; bekleyen int := 0; ogr int := 0; odev int := 0; v_gun uuid; v_durum text;
  cakisan jsonb := '[]'::jsonb; gorulen text[] := '{}';
  tname text;
  v_gs jsonb;
begin
  if not is_staff() then raise exception 'Akıllı Etüt planını rehber öğretmen ya da yönetici aktarır.' using errcode = '42501'; end if;
  perform etut_modul_acik();
  select * into pl from etut_planlari where id = p_plan and school_id = v_school for update;
  if pl.id is null then raise exception 'Plan bulunamadı.' using errcode = '23503'; end if;
  if pl.durum <> 'taslak' then raise exception 'Bu plan zaten programa aktarıldı.' using errcode = '23505'; end if;
  if pl.tarih < tr_today() then raise exception 'Geçmiş bir Cumartesiye aktarılamaz; plan tarihini değiştir.' using errcode = '22023'; end if;
  v_gruplar := pl.gruplar;
  -- Önce o Cumartesinin sabit dersleri (0116): öğretmen çakışması denetimi onları da görür
  perform etut_sabit_ic(v_school, pl.tarih, pl.kademe, p_saatler);
  -- Kademenin o Cumartesi geçerli saatleri: gün açıksa onun saatleri, değilse aktarımla gelen saatler
  select g.saatler into v_gs from etut_gunler g where g.school_id = v_school and g.tarih = pl.tarih and g.kademe = pl.kademe;
  v_gs := coalesce(v_gs, p_saatler);

  -- Önce doğrula: aynı öğretmen aynı saatte iki grupta olamaz; öğretmenin o saatte programda (ortaokul ya da lise,
  -- saatleri farklı olsa da zaman örtüşmesine göre) başka etüdü ya da meşguliyeti varsa aktarılmaz (0115)
  for gr, i in select e, (o - 1)::int from jsonb_array_elements(pl.gruplar) with ordinality as t(e, o) loop
    if nullif(gr->>'teacher_id', '') is null or nullif(gr->>'ders_saati', '') is null
       or jsonb_array_length(coalesce(gr->'ogrenciler', '[]')) = 0 then continue; end if;
    v_tid := (gr->>'teacher_id')::uuid; v_saat := (gr->>'ders_saati')::int;
    if jsonb_array_length(gr->'ogrenciler') > 16 then
      raise exception '% grubunda 16''dan fazla öğrenci var.', coalesce(gr->>'ad', 'Bir') using errcode = '22023';
    end if;
    if (v_tid::text || '|' || v_saat) = any(gorulen) then
      raise exception 'Aynı öğretmen % . derste iki gruba yazılmış (%). Birini başka saate al.', v_saat, coalesce(gr->>'ad', '') using errcode = '23505';
    end if;
    gorulen := gorulen || (v_tid::text || '|' || v_saat);
    select h.teacher_name into tname from etut_hucreler h join etut_gunler g on g.id = h.gun_id
     where g.school_id = v_school and g.tarih = pl.tarih
       and (h.teacher_id = v_tid or lower(btrim(h.teacher_name)) = (select lower(btrim(full_name)) from profiles where id = v_tid))
       and (g.saatler->(h.ders - 1)->>'bas') < (v_gs->(v_saat - 1)->>'bit')
       and (v_gs->(v_saat - 1)->>'bas') < (g.saatler->(h.ders - 1)->>'bit')
     limit 1;
    if tname is not null then
      raise exception '% o Cumartesi % . ders saatinde başka bir etütte ya da meşgul (diğer kademe dahil). % grubunu başka saate al.', tname, v_saat, coalesce(gr->>'ad', '')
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
      'konu', left(pl.grade || '. sınıflar · Pekiştirme · ' || v_unite, 120),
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
