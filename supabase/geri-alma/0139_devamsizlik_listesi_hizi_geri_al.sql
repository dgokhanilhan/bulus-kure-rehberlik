-- 0139 geri alma: liste 0023'teki sorguya döner (sonuç aynı, daha yavaş).
create or replace function attendance_watchlist()
returns table (student_id uuid, full_name text, class_name text, level text, ratio numeric, label text, used numeric, lim integer)
language sql stable security definer set search_path = public as $$
  select x.id, x.full_name, x.class_name, x.r->>'level', (x.r->>'ratio')::numeric, w->>'label', (w->>'used')::numeric, (w->>'limit')::int
  from (select s.id, s.full_name, s.class_name, attendance_limits_of(s.id) r
        from students s where s.school_id = my_school() and s.archived_at is null and can_see_student(s.id)
          and exists (select 1 from attendance a where a.student_id = s.id)) x
  cross join lateral (
    select i w from jsonb_array_elements(x.r->'items') i
    where (i->>'current')::boolean and (i->>'limit')::int > 0
    order by (i->>'used')::numeric / (i->>'limit')::int desc limit 1) m
  where is_teacher() and (is_admin() or module_enabled('yoklama')) and x.r->>'level' <> 'normal'
  order by (x.r->>'ratio')::numeric desc, x.full_name
$$;
