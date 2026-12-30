-- 0143 Hız: yetki denetimi satır başına değil, istek başına bir kez.
-- Ödev, deneme ve takvim listelerinde RLS her satır için aynı yetki fonksiyonlarını yeniden çalıştırıyordu; satır arttıkça
-- süre uzuyordu. Görülen satırlar DEĞİŞMEZ: yeni fonksiyonlar eski kuralların küme hâli, WITH CHECK (yazma) koşulları aynı kalır.
-- Kural değişirse ikisi birlikte güncellenir: can_see_student ↔ gorunen_ogrencilerim, can_see_homework ↔ gorunen_odevlerim,
-- can_check_homework ↔ kontrol_odevlerim, homework_family_visible ↔ aile_odevlerim, is_parent_of ↔ cocuklarim, is_student_self ↔ benim_ogrencim.
-- Geri alma: supabase/geri-alma/0143_yetki_hizi_geri_al.sql

-- Ödev, deneme sonucu ve öğrenci politikaları: satır başına çağrılan yetki fonksiyonları
-- işlem başına bir kez çalışan kümelere çevrilir. Görülen satır kümesi aynıdır (yeni fonksiyonlar eskilerin birebir kopyası).
create or replace function cocuklarim() returns setof uuid language sql stable security definer set search_path = public as $$
  select pl.student_id from parent_links pl join profiles p on p.id = pl.parent_id
  where my_school() is not null and pl.parent_id = auth.uid() and p.status = 'approved'
$$;                                                                      -- is_parent_of
create or replace function benim_ogrencim() returns uuid language sql stable security definer set search_path = public as $$
  select student_id from profiles where my_school() is not null and id = auth.uid() and status = 'approved' and role = 'ogrenci'
$$;                                                                      -- is_student_self
create or replace function gorunen_ogrencilerim() returns setof uuid language sql stable security definer set search_path = public as $$
  select s.id from students s
  where s.school_id = (select my_school()) and (
       (select is_staff())
    or ((select has_role(auth.uid(), 'ogretmen')) and s.class_id in (select teacher_classes(auth.uid())))
    or s.id in (select pl.student_id from parent_links pl join profiles p on p.id = pl.parent_id where pl.parent_id = auth.uid() and p.status = 'approved')
    or s.id = (select p.student_id from profiles p where p.id = auth.uid() and p.status = 'approved' and p.role = 'ogrenci'))
$$;                                                                      -- can_see_student
create or replace function kontrol_odevlerim() returns setof uuid language sql stable security definer set search_path = public as $$
  select h.id from homework h where h.school_id = (select my_school())
    and ((select is_admin()) or ((select is_teacher()) and h.teacher_id = auth.uid()))
$$;                                                                      -- can_check_homework
create or replace function aile_odevlerim() returns setof uuid language sql stable security definer set search_path = public as $$
  select hs.homework_id from homework_students hs
  where hs.student_id in (select cocuklarim()) or hs.student_id = (select benim_ogrencim())
$$;                                                                      -- homework_family_visible
create or replace function gorunen_odevlerim() returns setof uuid language sql stable security definer set search_path = public as $$
  select h.id from homework h where h.school_id = (select my_school()) and (
       (select is_staff())
    or h.teacher_id = auth.uid()
    or ((select is_teacher()) and h.class_id in (select profile_classes(auth.uid())))
    or h.id in (select aile_odevlerim()))
$$;                                                                      -- can_see_homework
revoke all on function cocuklarim(), benim_ogrencim(), gorunen_ogrencilerim(), kontrol_odevlerim(), aile_odevlerim(), gorunen_odevlerim() from public, anon;
grant execute on function cocuklarim(), benim_ogrencim(), gorunen_ogrencilerim(), kontrol_odevlerim(), aile_odevlerim(), gorunen_odevlerim() to authenticated;

alter policy hws_read on homework_students using (
     homework_id in (select kontrol_odevlerim())
  or ((select is_teacher()) and homework_id in (select gorunen_odevlerim()))
  or student_id = (select benim_ogrencim())
  or (student_id in (select cocuklarim()) and (select (setting('odev.veli_durum_gorur'))::text::boolean)));
alter policy mod_odev_s on homework_students using ((select is_admin()) or (select module_enabled('odev'))) with check (is_admin() or module_enabled('odev'));
alter policy hw_read on homework using (school_id = (select my_school()) and (
     (select is_staff()) or teacher_id = auth.uid()
  or ((select is_teacher()) and class_id in (select my_classes()))
  or id in (select aile_odevlerim())));
alter policy mod_odev on homework using ((select is_admin()) or (select module_enabled('odev'))) with check (is_admin() or module_enabled('odev'));

alter policy students_read on students using (id in (select gorunen_ogrencilerim()));
alter policy results_read on exam_results using (student_id in (select gorunen_ogrencilerim()));
alter policy security_school on exam_results
  using (student_id in (select gorunen_ogrencilerim()) and exam_id in (select e.id from exams e where e.school_id = (select my_school())))
  with check (can_see_student(student_id) and exists (select 1 from exams e where e.id = exam_results.exam_id and e.school_id = my_school()));
alter policy results_visible on exam_results using ((select is_staff()) or exam_id in (select e.id from exams e where e.status = 'yayinda'));
alter policy results_staff on exam_results using ((select is_staff())) with check (is_staff());
alter policy mod_lgs_results on exam_results using ((select is_admin()) or (select module_enabled('lgs'))) with check (is_admin() or module_enabled('lgs'));

-- Deneme soruları ve denemeler: aynı koşullar, işlem başına bir kez.
alter policy exam_items_read on exam_items using (exam_id in (select e.id from exams e));
alter policy exam_items_staff on exam_items
  using ((select is_staff()) and exam_id in (select e.id from exams e where e.school_id = (select my_school())))
  with check (is_staff() and exists (select 1 from exams e where e.id = exam_items.exam_id and e.school_id = my_school()));
alter policy mod_lgs_items on exam_items using ((select is_admin()) or (select module_enabled('lgs'))) with check (is_admin() or module_enabled('lgs'));
alter policy exams_read on exams using (school_id = (select my_school()));
alter policy exams_staff on exams using ((select is_staff()) and school_id = (select my_school())) with check (is_staff() and school_id = my_school());
alter policy exams_visible on exams using ((select is_staff()) or status = 'yayinda');
alter policy mod_lgs_exams on exams using ((select is_admin()) or (select module_enabled('lgs'))) with check (is_admin() or module_enabled('lgs'));
-- Kazanım kataloğu: aynı koşul, onay ve sürüm listesi bir kez hesaplanır
alter policy outcomes2_read on learning_outcomes using ((select is_approved()) and curriculum_version_id in (
  select v.id from curriculum_versions v where v.school_id is null or v.school_id = (select my_school())));
alter policy curriculum_read on curriculum_versions using ((select is_approved()) and (school_id is null or school_id = (select my_school())));

-- Takvim: event_reaches'in sonucu yalnız hedef alanlarına bağlıdır; aynı hedefli satırlar için
-- işlem içinde bir kez hesaplanır. Mantık kopyalanmaz (event_reaches aynen çağrılır).
create or replace function etkinlik_ulasir_onbellekli(e calendar_events) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  k text := bk_anahtar();
  c text := current_setting('bk.takvim', true);
  m jsonb := '{}'::jsonb;
  a text := md5(row(e.school_id, e.created_by is not distinct from auth.uid(), e.audience, e.target, e.level, e.class_id, e.class_ids, e.student_id, e.teacher_id)::text);
  v boolean;
begin
  if c is not null and c <> '' and split_part(c, '#', 1) = k then
    m := substr(c, length(k) + 2)::jsonb;
    if m ? a then return (m ->> a)::boolean; end if;
  end if;
  v := coalesce(event_reaches(auth.uid(), e, true), false);
  perform set_config('bk.takvim', k || '#' || (m || jsonb_build_object(a, v))::text, true);
  return v;
end $$;
revoke all on function etkinlik_ulasir_onbellekli(calendar_events) from public, anon, authenticated;
create or replace function event_visible(e calendar_events) returns boolean
language sql stable security definer set search_path = public as $$
  select e.school_id = my_school()
    and (not e.taslak or e.created_by = auth.uid() or is_staff())
    and (
      is_staff()
      or etkinlik_ulasir_onbellekli(e)
      or (e.type = 'deneme' and exists(
        select 1 from profiles p where p.id=auth.uid() and p.status='approved'
          and p.school_id=e.school_id and has_role(p.id, 'ogretmen')
      ))
    )
$$;
alter policy cal_read on calendar_events using (school_id = (select my_school()) and event_visible(calendar_events.*));
alter policy mod_takvim on calendar_events using ((select is_admin()) or (select module_enabled('takvim'))) with check (is_admin() or module_enabled('takvim'));

-- Öğretmenin sınıfları her yetki denetiminde ders programından okunuyor (teacher_id dizini yok).
create index if not exists timetable_teacher on timetable (teacher_id);

