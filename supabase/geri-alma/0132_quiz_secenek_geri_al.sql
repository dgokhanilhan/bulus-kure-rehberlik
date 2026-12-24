-- 0132 geri alma: quiz_secenekler 0131'deki hâline döner (veri değişmez).
drop function quiz_secenekler();
create function quiz_secenekler() returns table (class_id uuid, sinif text, course_id uuid, ders text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_modul();
  return query
    select c.id, c.name, k.id, k.name from classes c join courses k on k.school_id = c.school_id
    where c.school_id = my_school() and c.active and k.active and is_teacher() and quiz_girebilir(c.id, k.id)
      and (cardinality(k.levels) = 0 or c.level = any(k.levels)
           or exists (select 1 from teaching_assignments a where a.class_id = c.id and a.course_id = k.id)
           or exists (select 1 from timetable t where t.class_id = c.id and t.course_id = k.id))
    order by c.grade, c.section, k.sort, k.name;
end $$;
revoke all on function quiz_secenekler() from public, anon;
grant execute on function quiz_secenekler() to authenticated;
