-- 0139: "Devamsızlık sınırına yaklaşanlar" listesi hızlandı; sonuç ve yetki aynı.
-- Önceki sorguda sınır hesabı (attendance_limits_of) aynı öğrenci için birkaç kez, görme yetkisi de yoklama kaydı
-- olmayan öğrenciler için çalışıyordu (canlıda ortalama 2 sn). Adımlar materialized: her biri öğrenci başına bir kez çalışır.
create or replace function attendance_watchlist()
returns table (student_id uuid, full_name text, class_name text, level text, ratio numeric, label text, used numeric, lim integer)
language sql stable security definer set search_path = public as $$
  with izin as materialized (
    select my_school() okul where is_teacher() and (is_admin() or module_enabled('yoklama'))
  ), kayitli as materialized (
    select s.id, s.full_name, s.class_name from izin join students s on s.school_id = izin.okul
    where s.archived_at is null and exists (select 1 from attendance a where a.student_id = s.id)
  ), gorunen as materialized (
    select k.* from kayitli k where can_see_student(k.id)
  ), x as materialized (
    select g.id, g.full_name, g.class_name, attendance_limits_of(g.id) r from gorunen g
  )
  select x.id, x.full_name, x.class_name, x.r->>'level', (x.r->>'ratio')::numeric, w->>'label', (w->>'used')::numeric, (w->>'limit')::int
  from x
  cross join lateral (
    select i w from jsonb_array_elements(x.r->'items') i
    where (i->>'current')::boolean and (i->>'limit')::int > 0
    order by (i->>'used')::numeric / (i->>'limit')::int desc limit 1) m
  where x.r->>'level' <> 'normal'
  order by (x.r->>'ratio')::numeric desc, x.full_name
$$;
