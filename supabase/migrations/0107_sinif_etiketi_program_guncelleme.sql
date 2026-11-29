-- 1) Sınıf etiketi: yöneticinin sınıfa taktığı serbest ad (ör. "Bestem Hoca"). Sınıf adı (6/A) değişmez;
--    etiket yalnız görünür ad olarak yanına yazılır. Yazma yetkisi mevcut classes_admin politikasında.
alter table classes add column if not exists label text
  check (label is null or length(btrim(label)) between 1 and 40);

-- 2) Görselden ders programı güncelleme: değişen/yeni hücreler ve kaldırılacak saatler tek işlemde kaydedilir.
--    Hata olursa tamamı geri alınır. Öğretmen istemcide açıkça belirlenir (aynı ders → eski öğretmen,
--    taşınan ders → eski yerindeki öğretmen, değilse yönetici seçer); öğretmen kontrolü timetable_check_teacher'da.
--    Eski import_timetable_image eski istemciler için olduğu gibi kalır.
create or replace function update_timetable_image(p_class uuid, p_set jsonb, p_remove jsonb default '[]', p_courses jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = public as $$
declare school uuid := my_school(); level text; item jsonb; course uuid; ids jsonb := '{}'; n_set int := 0; n_del int := 0; changed int;
begin
  if not is_admin() then raise exception 'Ders programını yalnız yönetici yükleyebilir.' using errcode = '42501'; end if;
  select c.level into level from classes c where c.id = p_class and c.school_id = school and c.active;
  if level is null then raise exception 'Aktif sınıf bulunamadı.' using errcode = '22023'; end if;
  if p_set is null or p_remove is null or p_courses is null
     or jsonb_typeof(p_set) <> 'array' or jsonb_typeof(p_remove) <> 'array' or jsonb_typeof(p_courses) <> 'array' then
    raise exception 'Program verisi geçersiz.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_set) + jsonb_array_length(p_remove) not between 1 and 120 or jsonb_array_length(p_courses) > 120 then
    raise exception 'Program verisi geçersiz.' using errcode = '22023';
  end if;
  if exists (select 1 from (select c->>'weekday' w, c->>'period' p from jsonb_array_elements(p_set) c
                            union all select c->>'weekday', c->>'period' from jsonb_array_elements(p_remove) c) x
             group by w, p having count(*) > 1) then
    raise exception 'Aynı ders saati iki kez gönderilemez.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_courses) c group by c->>'key' having count(*) > 1) then
    raise exception 'Aynı yeni ders kısaltması iki kez gönderilemez.' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_courses) loop
    if coalesce(length(btrim(item->>'name')), 0) not between 2 and 60 or coalesce(item->>'key', '') = '' then
      raise exception 'Yeni dersin adı ve kısaltması gerekli.' using errcode = '22023';
    end if;
    if not exists (select 1 from jsonb_array_elements(p_set) c where c->>'new_key' = item->>'key') then
      raise exception 'Programda kullanılmayan yeni ders gönderilemez.' using errcode = '22023';
    end if;
    select c.id into course from courses c where c.school_id = school and lower(c.name) = lower(btrim(item->>'name')) and c.active;
    if course is null then
      insert into courses (school_id, name, short_name, levels)
      values (school, btrim(item->>'name'), left(item->>'key', 8), array[level]) returning id into course;
    end if;
    ids := ids || jsonb_build_object(item->>'key', course);
  end loop;
  for item in select * from jsonb_array_elements(p_set) loop
    if (item->>'weekday')::int not between 1 and 6 or (item->>'period')::int not between 1 and 12 then
      raise exception 'Gün ya da ders saati geçersiz.' using errcode = '22023';
    end if;
    course := coalesce((item->>'course_id')::uuid, (ids->>(item->>'new_key'))::uuid);
    if not exists (select 1 from courses c where c.id = course and c.school_id = school and c.active
                   and (cardinality(c.levels) = 0 or level = any(c.levels))) then
      raise exception 'Ders seçilen sınıfın kademesine uygun değil.' using errcode = '22023';
    end if;
    insert into timetable (school_id, class_id, weekday, period, subject, course_id, teacher_id)
    values (school, p_class, (item->>'weekday')::int, (item->>'period')::int, '', course, (item->>'teacher_id')::uuid)
    on conflict (class_id, weekday, period) do update set course_id = excluded.course_id, teacher_id = excluded.teacher_id;
    get diagnostics changed = row_count; n_set := n_set + changed;
  end loop;
  for item in select * from jsonb_array_elements(p_remove) loop
    if (item->>'weekday')::int not between 1 and 6 or (item->>'period')::int not between 1 and 12 then
      raise exception 'Gün ya da ders saati geçersiz.' using errcode = '22023';
    end if;
    delete from timetable t where t.class_id = p_class and t.school_id = school
      and t.weekday = (item->>'weekday')::int and t.period = (item->>'period')::int;
    get diagnostics changed = row_count; n_del := n_del + changed;
  end loop;
  return jsonb_build_object('set', n_set, 'removed', n_del);
end $$;
revoke all on function update_timetable_image(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function update_timetable_image(uuid, jsonb, jsonb, jsonb) to authenticated;
