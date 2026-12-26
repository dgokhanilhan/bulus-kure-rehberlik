-- 0138 geri alma: sorular yeniden öğrenciyi görebilen bütün öğretmenlere açılır, bildirim branşı uyanlara gider.
create or replace function soru_talep_damga() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.school_id := my_school(); new.created_by := auth.uid(); new.created_at := now();
  new.durum := 'yeni'; new.yanit := null; new.yanitlayan := null; new.yanit_at := null;
  new.ders := btrim(new.ders); new.aciklama := nullif(btrim(coalesce(new.aciklama, '')), '');
  if not coalesce(ayar_bool('aile.soru_sor'), true) then raise exception 'Soru gönderme okulda kapalı.' using errcode = '42501'; end if;
  if new.foto not like new.school_id::text || '/' || new.student_id::text || '/%' then raise exception 'Fotoğraf yolu geçersiz.'; end if;
  if (select count(*) from soru_talep t where t.student_id = new.student_id and t.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Bir günde en çok 5 soru gönderebilirsin.';
  end if;
  return new;
end $$;
create or replace function soru_talep_bildir() returns trigger language plpgsql security definer set search_path = public as $$
declare ad text; sinif uuid;
begin
  select s.full_name, s.class_id into ad, sinif from students s where s.id = new.student_id;
  with ogr as (
    select p.id, (p.branch is not null and (new.ders ilike '%' || split_part(p.branch, ' ', 1) || '%' or p.branch ilike '%' || split_part(new.ders, ' ', 1) || '%')) as uyar
    from profiles p
    where p.school_id = new.school_id and p.status = 'approved' and has_role(p.id, 'ogretmen') and sinif = any(array(select teacher_classes(p.id)))
  )
  insert into notifications (user_id, text, link, type)
  select o.id, coalesce(ad, 'Bir öğrenci') || ' çözemediği bir ' || new.ders || ' sorusu gönderdi.',
         jsonb_build_object('page', 'ogretmenler-odasi'), 'soru'
  from ogr o where o.uyar or not exists (select 1 from ogr x where x.uyar);
  return null;
end $$;
create or replace function soru_talep_yanitla(p_id uuid, p_durum text, p_yanit text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare t soru_talep; ad text;
begin
  if not is_teacher() then raise exception 'Yalnız öğretmenler' using errcode = '42501'; end if;
  if p_durum not in ('goruldu', 'cozuldu') then raise exception 'Geçersiz durum'; end if;
  if p_yanit is not null and char_length(p_yanit) > 500 then raise exception 'Yanıt en çok 500 karakter olabilir.'; end if;
  select * into t from soru_talep where id = p_id and school_id = my_school() for update;
  if t.id is null or not can_see_student(t.student_id) then raise exception 'Soru bulunamadı.'; end if;
  update soru_talep set durum = p_durum, yanit = coalesce(nullif(btrim(coalesce(p_yanit, '')), ''), yanit),
         yanitlayan = auth.uid(), yanit_at = now() where id = p_id;
  if p_durum = 'cozuldu' or nullif(btrim(coalesce(p_yanit, '')), '') is not null then
    select full_name into ad from profiles where id = auth.uid();
    insert into notifications (user_id, text, link, type)
    select t.created_by, coalesce(ad, 'Öğretmenin') || ', gönderdiğin ' || t.ders || ' sorusuna yanıt verdi.', jsonb_build_object('page', 'ozet'), 'soru'
    where t.created_by is not null and t.created_by <> auth.uid();
  end if;
end $$;
drop policy soru_talep_oku on soru_talep;
create policy soru_talep_oku on soru_talep for select to authenticated
  using (school_id = my_school() and (is_teacher() or is_student_self(student_id) or is_parent_of(student_id)));
drop function soru_ogretmenleri(uuid);
drop function soru_ders_adi(text, text);
alter table soru_talep drop column ogretmen_id, drop column ogretmen_ad;
