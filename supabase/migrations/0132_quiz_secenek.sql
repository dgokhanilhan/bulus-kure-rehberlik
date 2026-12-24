-- 0132: Quiz açarken yalnız sınıf seçilir; ders, ders programı ve ders atamasından gelir.
--   * Liste artık sınıfta gerçekten okutulan dersleri verir (öğretmeni, "benim dersim" işareti ve haftalık saatiyle);
--     Müdür gibi hiçbir sınıfa atanmamış kayıtlar çıkmaz. Sınıfta hiç ders tanımlı değilse seviyeye uygun dersler gelir.
--   * Yetki değişmez: yönetici bütün sınıflar; öğretmen kendi dersleri ve sınıf öğretmeni olduğu sınıf (quiz_girebilir ile aynı).
-- Yalnız okuma fonksiyonu değişir, veri değişmez. Geri alma: supabase/geri-alma/0132_quiz_secenek_geri_al.sql
drop function quiz_secenekler();
create function quiz_secenekler() returns table (class_id uuid, sinif text, course_id uuid, ders text, ogretmen text, benim boolean, saat int, ogrenci int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_modul();
  if not is_teacher() then return; end if;
  return query
    with s as (
      select c.* from classes c where c.school_id = my_school() and c.active
    ), v as (
      select a.class_id, a.course_id, a.teacher_id, 0 as h from teaching_assignments a join s on s.id = a.class_id
      union all
      select t.class_id, t.course_id, t.teacher_id, 1 from timetable t join s on s.id = t.class_id
    ), d as (
      select v.class_id, v.course_id,
             (select string_agg(p.full_name, ', ' order by p.full_name) from profiles p
              where p.id in (select w.teacher_id from v w where w.class_id = v.class_id and w.course_id = v.course_id)) as ogretmen,
             coalesce(bool_or(v.teacher_id = auth.uid()), false) as benim,
             (sum(v.h) filter (where v.teacher_id = auth.uid()))::int as saat
      from v join courses k on k.id = v.course_id and k.active and k.school_id = my_school()
      group by v.class_id, v.course_id
      union all
      select s.id, k.id, null, false, 0 from s join courses k on k.school_id = s.school_id and k.active
      where (cardinality(k.levels) = 0 or s.level = any(k.levels)) and not exists (select 1 from v where v.class_id = s.id)
    )
    select s.id, s.name, k.id, k.name, d.ogretmen, d.benim, coalesce(d.saat, 0),
           (select count(*)::int from students o where o.class_id = s.id and o.archived_at is null)
    from d join s on s.id = d.class_id join courses k on k.id = d.course_id
    where is_admin() or d.benim or s.homeroom_teacher_id = auth.uid()
    order by s.grade, s.section, k.sort, k.name;
end $$;
revoke all on function quiz_secenekler() from public, anon;
grant execute on function quiz_secenekler() to authenticated;
