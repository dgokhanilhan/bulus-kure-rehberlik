-- 0123: Deneme yoklamasını o sınıfın bütün gözetmenleri alır. Liste yine tek hücrede (1. oturumun gözetmeni, "Deneme
-- yoklaması (…)"); ilk giren yoklamayı alır, sonraki oturumların gözetmenleri de aynı listeyi görür ve sonradan gelen ya da
-- erken çıkan öğrenciyi işaretler. Yoklama tek kayıt kalır (çift kayıt, çift veli bildirimi yok).
--   * etut_deneme_gozetmeni(hucre): oturan öğretmen o günün denemesinde, hücredeki öğrencilerin sınıfına herhangi bir
--     oturumda gözetmen mi
--   * etut_hucre_benim: deneme yoklaması hücresinde gözetmen de "benim" sayılır (öğrenci listesini okur)
--   * etut_yoklama: etüdün öğretmeni ya da o sınıfın deneme gözetmeni girer (gün ve ayar kuralları aynı)
--   * etut_deneme_gozetmen_hucreleri(): Etütlerim için gözetmeni olduğum deneme yoklaması hücreleri
-- Yalnız ekleme ve nokta yama; veri değişmez. Geri alma: supabase/geri-alma/0123_deneme_gozetmen_yoklama_geri_al.sql

create or replace function etut_deneme_gozetmeni(p_hucre uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
      from etut_hucreler h
      join etut_gunler g on g.id = h.gun_id
      join etut_denemeler d on d.school_id = h.school_id and d.tarih = g.tarih and d.kademe = g.kademe
      cross join lateral jsonb_array_elements(d.oturumlar) o
      cross join lateral jsonb_each_text(case when jsonb_typeof(o->'gozetmen') = 'object' then o->'gozetmen' else '{}'::jsonb end) gz
     where h.id = p_hucre and h.tur = 'etut' and h.aciklama like 'Deneme yoklaması%'
       and gz.value = auth.uid()::text
       and exists (select 1 from etut_ogrenciler eo join students s on s.id = eo.student_id
                    where eo.hucre_id = h.id and s.class_id::text = gz.key))
$$;

create or replace function etut_hucre_benim(p_hucre uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from etut_hucreler where id = p_hucre and teacher_id = auth.uid())
      or etut_deneme_gozetmeni(p_hucre)
$$;

create or replace function etut_deneme_gozetmen_hucreleri() returns setof uuid
language sql stable security definer set search_path = public as $$
  select h.id
    from etut_hucreler h join etut_gunler g on g.id = h.gun_id
   where h.school_id = my_school() and is_teacher() and g.durum = 'yayinda'
     and h.tur = 'etut' and h.aciklama like 'Deneme yoklaması%'
     and etut_deneme_gozetmeni(h.id)
$$;

create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;

select pg_temp.patch_function('etut_yoklama(uuid,uuid,text)',
  $x$(h.teacher_id = auth.uid() and is_teacher()$x$,
  $x$((h.teacher_id = auth.uid() or etut_deneme_gozetmeni(h.id)) and is_teacher()$x$);
select pg_temp.patch_function('etut_yoklama(uuid,uuid,text)',
  $x$'Yoklamayı etüdün öğretmeni ya da rehber öğretmen girer.'$x$,
  $x$'Yoklamayı etüdün öğretmeni, denemenin gözetmeni ya da rehber öğretmen girer.'$x$);

revoke all on function etut_deneme_gozetmeni(uuid), etut_deneme_gozetmen_hucreleri() from public, anon;
grant execute on function etut_deneme_gozetmeni(uuid), etut_deneme_gozetmen_hucreleri() to authenticated;
