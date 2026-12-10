-- Öğrenci/veli Etüt sayfası: etütlerin derse göre renklendirilmesi için etüdü veren öğretmenlerin branşı.
-- Öğrenci profiles tablosunu okuyamaz; yalnız kendi (veli: çocuğunun) yayımlanmış etütlerinin öğretmenleri ve branşı döner.
create or replace function public.etut_ogretmen_branslari(p_student uuid)
returns table (teacher_id uuid, branch text)
language sql stable security definer set search_path = public as $$
  select distinct p.id, p.branch
  from etut_ogrenciler eo
  join etut_hucreler h on h.id = eo.hucre_id
  join etut_gunler g on g.id = eo.gun_id
  join profiles p on p.id = h.teacher_id
  where can_see_student(p_student)
    and eo.student_id = p_student
    and g.durum = 'yayinda'
    and p.school_id = my_school()
$$;
revoke all on function public.etut_ogretmen_branslari(uuid) from public, anon;
grant execute on function public.etut_ogretmen_branslari(uuid) to authenticated;
