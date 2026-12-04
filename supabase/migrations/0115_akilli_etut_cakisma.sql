-- 0115: Akıllı Etüt öğretmen çakışması ve ana öğretmen eşlemesi.
--   • akilli_etut_aktar: öğretmen çakışması artık iki kademede birden (ortaokul + lise) zaman örtüşmesiyle denetlenir;
--     ortaokul 1. ders 09:00, lise 1. ders 09:20 olsa da aynı öğretmen iki yere yazılamaz. Etüt konusu sınıfı da söyler:
--     "6. sınıflar · Pekiştirme · Yazım ve noktalama" (programda, PDF'te ve öğrenci ekranında hangi sınıf olduğu görünür).
--   • Var olan (bugün ve sonrası) Akıllı Etüt etütlerinin konusuna sınıf eklenir; geçmiş etütlere dokunulmaz.
--   • etut_ana_ogretmen: okulun ders × sınıf için etüt öğretmeni sırası (1. ana öğretmen, sonra yedekler). Grup önerisi
--     önce ana öğretmeni yazar; o Cumartesi saati dolarsa sıradakine geçer. Yalnız rehber öğretmen / yönetici.
-- Fonksiyon gövdesi 0113'ten alındı; yalnız denetim sorgusu, saatler ve konu değişti.
-- Geri alma: supabase/geri-alma/0115_akilli_etut_cakisma_geri_al.sql

create table etut_ana_ogretmen (
  school_id uuid not null references schools(id) on delete cascade,
  grade smallint not null check (grade between 5 and 12),
  ders text not null check (length(btrim(ders)) between 2 and 12),
  ogretmenler uuid[] not null default '{}' check (cardinality(ogretmenler) <= 5),
  updated_by uuid references profiles(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (school_id, grade, ders)
);
alter table etut_ana_ogretmen enable row level security;
create policy etut_ana_ogretmen_staff on etut_ana_ogretmen for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff());
create policy mod_etut_ana_ogretmen on etut_ana_ogretmen as restrictive for all using (is_admin() or module_enabled('etut'));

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
    if jsonb_array_length(gr->'ogrenciler') > 15 then
      raise exception '% grubunda 15''ten fazla öğrenci var.', coalesce(gr->>'ad', 'Bir') using errcode = '22023';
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

-- Var olan Akıllı Etüt etütleri (bugün ve sonrası): konunun başına sınıf
update etut_hucreler h
   set konu = left(substring(h.aciklama from '^Akıllı Etüt · (\d+)\. sınıflar') || '. sınıflar · ' || h.konu, 120)
  from etut_gunler g
 where g.id = h.gun_id and g.tarih >= tr_today()
   and h.aciklama ~ '^Akıllı Etüt · \d+\. sınıflar' and h.konu like 'Pekiştirme · %';
