-- 0143 geri alma: politikalar ve event_visible önceki hâline döner (canlıdaki 0142 tanımları).
alter policy students_read on students using (can_see_student(id));
alter policy mod_lgs_results on exam_results using ((is_admin() OR module_enabled('lgs'::text)));
alter policy results_read on exam_results using (can_see_student(student_id));
alter policy results_staff on exam_results using (is_staff()) with check (is_staff());
alter policy results_visible on exam_results using ((is_staff() OR (EXISTS ( SELECT 1
   FROM exams e
  WHERE ((e.id = exam_results.exam_id) AND (e.status = 'yayinda'::text))))));
alter policy security_school on exam_results using ((can_see_student(student_id) AND (EXISTS ( SELECT 1
   FROM exams e
  WHERE ((e.id = exam_results.exam_id) AND (e.school_id = my_school())))))) with check ((can_see_student(student_id) AND (EXISTS ( SELECT 1
   FROM exams e
  WHERE ((e.id = exam_results.exam_id) AND (e.school_id = my_school()))))));
alter policy hw_read on homework using (((school_id = my_school()) AND (is_staff() OR (teacher_id = auth.uid()) OR (is_teacher() AND (class_id IN ( SELECT my_classes() AS my_classes))) OR homework_family_visible(id))));
alter policy mod_odev on homework using ((is_admin() OR module_enabled('odev'::text)));
alter policy hws_read on homework_students using ((can_check_homework(homework_id) OR (is_teacher() AND can_see_homework(homework_id)) OR is_student_self(student_id) OR (is_parent_of(student_id) AND ((setting('odev.veli_durum_gorur'::text))::text)::boolean)));
alter policy mod_odev_s on homework_students using ((is_admin() OR module_enabled('odev'::text)));
alter policy cal_read on calendar_events using (((school_id = my_school()) AND event_visible(calendar_events.*)));
alter policy mod_takvim on calendar_events using ((is_admin() OR module_enabled('takvim'::text)));
alter policy exams_read on exams using ((school_id = my_school()));
alter policy exams_staff on exams using ((is_staff() AND (school_id = my_school()))) with check ((is_staff() AND (school_id = my_school())));
alter policy exams_visible on exams using ((is_staff() OR (status = 'yayinda'::text)));
alter policy mod_lgs_exams on exams using ((is_admin() OR module_enabled('lgs'::text)));
alter policy curriculum_read on curriculum_versions using ((is_approved() AND ((school_id IS NULL) OR (school_id = my_school()))));
alter policy outcomes2_read on learning_outcomes using ((is_approved() AND (EXISTS ( SELECT 1
   FROM curriculum_versions v
  WHERE ((v.id = learning_outcomes.curriculum_version_id) AND ((v.school_id IS NULL) OR (v.school_id = my_school())))))));
alter policy exam_items_read on exam_items using ((EXISTS ( SELECT 1
   FROM exams e
  WHERE (e.id = exam_items.exam_id))));
alter policy exam_items_staff on exam_items using ((is_staff() AND (EXISTS ( SELECT 1
   FROM exams e
  WHERE ((e.id = exam_items.exam_id) AND (e.school_id = my_school())))))) with check ((is_staff() AND (EXISTS ( SELECT 1
   FROM exams e
  WHERE ((e.id = exam_items.exam_id) AND (e.school_id = my_school()))))));
alter policy mod_lgs_items on exam_items using ((is_admin() OR module_enabled('lgs'::text)));
CREATE OR REPLACE FUNCTION public.event_visible(e calendar_events)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select e.school_id = my_school()
    and (not e.taslak or e.created_by = auth.uid() or is_staff())
    and (
      event_reaches(auth.uid(), e, true)
      or (e.type = 'deneme' and exists(
        select 1 from profiles p where p.id=auth.uid() and p.status='approved'
          and p.school_id=e.school_id and has_role(p.id, 'ogretmen')
      ))
    )
$function$
;
drop function etkinlik_ulasir_onbellekli(calendar_events);
drop function gorunen_odevlerim(), aile_odevlerim(), kontrol_odevlerim(), gorunen_ogrencilerim(), benim_ogrencim(), cocuklarim();
drop index timetable_teacher;
