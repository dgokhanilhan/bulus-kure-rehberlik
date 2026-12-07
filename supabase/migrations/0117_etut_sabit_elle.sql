-- 0117: Sabit dersler elle eklenir, saatleri haftadan haftaya kayar.
--   * Pazartesi otomatik yerleştirme (pg_cron) ve Akıllı Etüt aktarımındaki otomatik yerleştirme kalkar.
--   * Akıllı Etüt'te "programa ekle" düğmesi o Cumartesinin sabit derslerini yazar. p_kaydir: her dersin saati
--     (ders_saati + kaydır) olur; o saatte grup, öğretmen (diğer kademe dahil, saat örtüşmesiyle) ya da grubun
--     öğrencileri doluysa sıradaki boş saate geçer. Önce her hafta aynı gruba giren dersler, sonra haftalık sırayla
--     dönenler (Din / İngilizce gibi) yerleşir; dönen ders grubun boş kalan saatine oturur.
--   * Aynı Cumartesiye ikinci kez basılırsa yalnız programda olmayan sabit dersler eklenir.
-- Geri alma: supabase/geri-alma/0117_etut_sabit_elle_geri_al.sql

select cron.unschedule('etut-sabit-haftalik') where exists (select 1 from cron.job where jobname = 'etut-sabit-haftalik');
drop function if exists etut_sabit_haftalik();
drop function if exists etut_sabit_yerlestir(date, text, jsonb);
drop function if exists etut_sabit_ic(uuid, date, text, jsonb, boolean);

create or replace function etut_sabit_ic(p_school uuid, p_tarih date, p_kademe text, p_saatler jsonb, p_grade int, p_kaydir int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r etut_sabit_dersler; g etut_gunler; tp profiles; gr etut_gruplari;
  v_ogr uuid[]; v_konu text; v_onek text; v_hucre uuid; v_tid uuid; v_gs jsonb; v_tps uuid[]; v_ad text;
  eklenen int := 0; atlanan jsonb := '[]'::jsonb; yerlesen jsonb := '[]'::jsonb; idx int; k int; h int; v_saat int; v_tur int;
  v_dolu boolean;
begin
  if p_tarih is null or extract(isodow from p_tarih) <> 6 or p_tarih < tr_today() then
    return jsonb_build_object('eklenen', 0, 'atlanan', atlanan, 'yerlesen', yerlesen);
  end if;
  for r in select * from etut_sabit_dersler s
            where s.school_id = p_school and s.kademe = p_kademe and s.aktif and s.baslangic <= p_tarih
              and (p_grade is null or s.grade = p_grade)
            order by (s.hedef = 'grup' and cardinality(s.grup_ids) > 1), s.ders_saati, s.grade, s.ad loop
    -- Hedef öğrenciler, konu ve grubun konu öneki (grubun o saatte başka sabit dersi var mı diye bakılır)
    if r.hedef = 'sinif' then
      select coalesce(array_agg(s.id order by s.full_name), '{}') into v_ogr
        from students s join classes c on c.id = s.class_id
       where s.school_id = p_school and s.archived_at is null and c.grade = r.grade;
      v_onek := r.grade || '. sınıflar · Sınıf etüdü · ';
      v_ad := r.grade || '. sınıflar';
    else
      idx := ((p_tarih - r.baslangic) / 7) % cardinality(r.grup_ids);
      select * into gr from etut_gruplari where id = r.grup_ids[idx + 1] and school_id = p_school;
      if gr.id is null then
        atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', 'Etüt grubu bulunamadı');
        continue;
      end if;
      v_ogr := gr.ogrenciler;
      v_onek := gr.ad || ' · ';
      v_ad := gr.ad;
    end if;
    v_konu := left(v_onek || r.ad, 120);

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

    -- Bu Cumartesi zaten programdaysa dokunulmaz
    if exists (select 1 from etut_hucreler x where x.gun_id = g.id and x.sabit_id = r.id) then continue; end if;

    select coalesce(array_agg(p.id order by array_position(r.teacher_ids, p.id)), '{}') into v_tps
      from profiles p where p.id = any(r.teacher_ids) and p.school_id = p_school and p.status = 'approved';
    if cardinality(v_tps) = 0 then
      atlanan := atlanan || jsonb_build_object('ad', r.ad, 'neden', 'Öğretmen bulunamadı');
      continue;
    end if;

    -- Saat seçimi: 1. turda grubun öğrencileri de boş olmalı; 2. turda yalnız grup ve öğretmen
    v_saat := null;
    for v_tur in 1..2 loop
      for k in 0..4 loop
        h := (((r.ders_saati - 1 + coalesce(p_kaydir, 0) + k) % 5) + 5) % 5 + 1;
        if exists (select 1 from etut_hucreler x where x.gun_id = g.id and x.ders = h and left(x.konu, length(v_onek)) = v_onek) then continue; end if;
        if v_tur = 1 and exists (select 1 from etut_ogrenciler o where o.gun_id = g.id and o.ders = h and o.student_id = any(v_ogr)) then continue; end if;
        select exists (
          select 1 from etut_hucreler x join etut_gunler d on d.id = x.gun_id
           where d.school_id = p_school and d.tarih = p_tarih
             and (x.teacher_id = any(v_tps) or lower(btrim(x.teacher_name)) in (select lower(btrim(full_name)) from profiles where id = any(v_tps)))
             and (d.saatler->(x.ders - 1)->>'bas') < (g.saatler->(h - 1)->>'bit')
             and (g.saatler->(h - 1)->>'bas') < (d.saatler->(x.ders - 1)->>'bit')) into v_dolu;
        if v_dolu then continue; end if;
        v_saat := h;
        exit;
      end loop;
      exit when v_saat is not null;
    end loop;
    if v_saat is null then
      atlanan := atlanan || jsonb_build_object('ad', v_ad || ' · ' || r.ad, 'neden', 'boş saat yok (grup ya da öğretmen dolu)');
      continue;
    end if;

    foreach v_tid in array v_tps loop
      select * into tp from profiles where id = v_tid;
      insert into etut_hucreler (gun_id, school_id, ders, teacher_id, teacher_name, tur, konu, aciklama, sabit_id)
      values (g.id, p_school, v_saat, tp.id, tp.full_name, 'etut', v_konu,
              case when cardinality(v_tps) > 1 then 'Sabit ders · öğrenci seçer' else 'Sabit ders' end, r.id)
      returning id into v_hucre;
      eklenen := eklenen + 1;
      -- Tek öğretmenli derste öğrenciler yazılır (o saatte başka etüdü olan atlanır)
      if cardinality(v_tps) = 1 then
        insert into etut_ogrenciler (hucre_id, gun_id, school_id, ders, student_id, student_name, class_name)
        select v_hucre, g.id, p_school, v_saat, s.id, s.full_name, s.class_name
          from students s
         where s.id = any(v_ogr) and s.school_id = p_school and s.archived_at is null
        on conflict do nothing;
      end if;
    end loop;
    yerlesen := yerlesen || jsonb_build_object('ad', v_ad || ' · ' || r.ad, 'saat', v_saat);
    insert into etut_sabit_yerlesim (sabit_id, tarih, school_id) values (r.id, p_tarih, p_school) on conflict do nothing;
  end loop;
  if eklenen > 0 then update etut_gunler set updated_at = now() where school_id = p_school and tarih = p_tarih and kademe = p_kademe; end if;
  return jsonb_build_object('eklenen', eklenen, 'atlanan', atlanan, 'yerlesen', yerlesen);
end $$;
revoke all on function etut_sabit_ic(uuid, date, text, jsonb, int, int) from public, anon, authenticated;

-- Elle: "programa ekle" (rehber / yönetici)
create or replace function etut_sabit_yerlestir(p_tarih date, p_kademe text, p_saatler jsonb default null, p_grade int default null, p_kaydir int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_staff() then raise exception 'Sabit dersleri rehber öğretmen ya da yönetici yerleştirir.' using errcode = '42501'; end if;
  perform etut_modul_acik();
  if p_tarih is null or extract(isodow from p_tarih) <> 6 then raise exception 'Etüt günü Cumartesi olmalı.' using errcode = '22023'; end if;
  if p_tarih < tr_today() then raise exception 'Geçmiş bir Cumartesiye etüt eklenemez.' using errcode = '22023'; end if;
  if p_kademe not in ('ortaokul', 'lise') then raise exception 'Kademe ortaokul ya da lise olmalı.' using errcode = '22023'; end if;
  r := etut_sabit_ic(my_school(), p_tarih, p_kademe, p_saatler, p_grade, p_kaydir);
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'etut_sabit_yerlestir', 'etut_gunler', null,
          jsonb_build_object('tarih', p_tarih, 'kademe', p_kademe, 'grade', p_grade, 'kaydir', p_kaydir, 'eklenen', r->'eklenen'));
  return r;
end $$;
revoke all on function etut_sabit_yerlestir(date, text, jsonb, int, int) from public, anon;
grant execute on function etut_sabit_yerlestir(date, text, jsonb, int, int) to authenticated;

-- Akıllı Etüt aktarımı: sabit dersler artık kendiliğinden eklenmez (gövde 0116'dan)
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
