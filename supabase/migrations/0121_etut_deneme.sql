-- 0121: Cumartesi programında deneme. Rehber bir Cumartesiye deneme ekler (takvimden önerilir ya da elle): giren sınıflar,
-- oturumlar (ör. Sözel 1–2. ders, Sayısal 3–4. ders) ve her oturumda salon (sınıf) başına gözetmen. Hesap istemcide
-- (src/lib/denemeYoklama.ts): denemedeki öğrenciler o saatlerde meşgul sayılır (başka etütten çıkar, etüt sınıfına
-- yazılmaz); 1. oturumun gözetmenine o sınıfın listesiyle sıradan bir etüt hücresi ("Deneme yoklaması (…)") yazılır,
-- yoklamayı o alır. Diğer saatler "GÖZETMEN · …" meşgul hücresidir. Hücreler etut_kaydet ile yazılır.
--   * etut_denemeler: tarih + kademe başına denemeler (programa bağlı değil; program silinse de kalır)
--   * etut_kaydet: gözetmen değişince deneme yoklaması kaybolmasın diye öğretmen adından bağımsız da eşleşir
-- Yalnız ekleme ve nokta yama; mevcut veri değişmez. Geri alma: supabase/geri-alma/0121_etut_deneme_geri_al.sql

create or replace function etut_deneme_oturumlar_gecerli(o jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(o) = 'array' and jsonb_array_length(o) between 1 and 4
     and not exists (
       select 1 from jsonb_array_elements(o) x
        where jsonb_typeof(x) <> 'object'
           or length(btrim(coalesce(x->>'ad', ''))) not between 1 and 30
           or coalesce(x->>'bas', '') !~ '^[1-5]$' or coalesce(x->>'bit', '') !~ '^[1-5]$'
           or (x->>'bas')::int > (x->>'bit')::int
           or jsonb_typeof(coalesce(x->'gozetmen', '{}'::jsonb)) <> 'object')
$$;

create table etut_denemeler (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  tarih date not null check (extract(isodow from tarih) = 6),
  kademe text not null check (kademe in ('ortaokul', 'lise')),
  ad text not null check (length(btrim(ad)) between 1 and 80),
  -- Takvimdeki deneme (silinirse bağ boşalır, deneme programda kalır)
  takvim_id uuid references calendar_events(id) on delete set null,
  class_ids uuid[] not null check (cardinality(class_ids) between 1 and 40),
  -- [{ad, bas, bit, gozetmen: {class_id: teacher_id}}]
  oturumlar jsonb not null check (etut_deneme_oturumlar_gecerli(oturumlar)),
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index etut_denemeler_gun on etut_denemeler (school_id, tarih, kademe);

alter table etut_denemeler enable row level security;
create policy etut_denemeler_rehber on etut_denemeler for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff());
create policy mod_etut_denemeler on etut_denemeler as restrictive for all using (is_admin() or module_enabled('etut'));
revoke all on etut_denemeler from anon;
grant select, insert, update, delete on etut_denemeler to authenticated;

create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;

-- Deneme yoklaması gözetmen değişse de korunur: önce öğretmen adıyla, yoksa ders + öğrenciyle eşleşir
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$  eski_imza jsonb := '{}'; eski_yoklama jsonb := '{}'; eski_talep uuid[] := '{}';
$x$,
  $x$  eski_imza jsonb := '{}'; eski_yoklama jsonb := '{}'; eski_talep uuid[] := '{}';
  eski_deneme jsonb := '{}';
$x$);
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$    delete from etut_hucreler where gun_id = v_id;
$x$,
  $x$    -- 0121: deneme yoklaması (öğretmenden bağımsız)
    select coalesce(jsonb_object_agg(o.ders || '|' || o.student_id, jsonb_build_object('y', o.yoklama, 'by', o.yoklama_by, 'at', o.yoklama_at)), '{}')
      into eski_deneme
      from etut_ogrenciler o join etut_hucreler h4 on h4.id = o.hucre_id
     where o.gun_id = v_id and o.yoklama is not null and h4.aciklama like 'Deneme yoklaması%';
    delete from etut_hucreler where gun_id = v_id;
$x$);
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$        k := (h->>'ders') || '|' || st.id || '|' || lower(v_name);
$x$,
  $x$        k := (h->>'ders') || '|' || st.id || '|' || lower(v_name);
        if eski_yoklama->k is null and coalesce(h->>'aciklama', '') like 'Deneme yoklaması%'
           and eski_deneme ? ((h->>'ders') || '|' || st.id) then
          eski_yoklama := eski_yoklama || jsonb_build_object(k, eski_deneme->((h->>'ders') || '|' || st.id));
        end if;
$x$);
