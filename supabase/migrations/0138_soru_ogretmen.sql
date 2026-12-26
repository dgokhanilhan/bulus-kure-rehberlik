-- Çözemedim: öğrenci dersi ve o derse giren öğretmeni seçer; soru YALNIZ o öğretmene gider.
-- Eskiden sınıfa giren bütün öğretmenler ile yönetim her soruyu görüyor, bildirim branşı uyan herkese gidiyordu.
-- Artık soruyu gönderen aile ve seçilen öğretmen görür (fotoğraf deposu soru_talep'i görebilene açık olduğundan o da daralır).
-- Seçilen öğretmenin hesabı silinmişse (ogretmen_id boş) soru sahipsiz kalmasın diye yönetici görür ve yanıtlayabilir.
-- Geri alma: supabase/geri-alma/0138_soru_ogretmen_geri_al.sql

alter table soru_talep add column ogretmen_id uuid references profiles(id) on delete set null;
-- Öğrenci ve veli öğretmen profillerini okuyamaz; ekranda gösterilecek ad soruyla birlikte saklanır
alter table soru_talep add column ogretmen_ad text;
create index soru_talep_ogretmen on soru_talep (ogretmen_id, created_at desc);
-- Eski sorular yanıtlayan öğretmenin olur
update soru_talep t set ogretmen_id = t.yanitlayan, ogretmen_ad = p.full_name from profiles p where p.id = t.yanitlayan;

-- Ders programındaki adı öğrencinin tanıdığı derse çevirir: "TYT Matematik", "MU", "P-S-K" → Matematik. Boş = soru sorulmayan ders.
create function soru_ders_adi(p_ders text, p_brans text) returns text language sql immutable set search_path = public as $$
  select case
    when p_ders ~* '(rehberlik|mentörlük|beden eğitimi|görsel sanatlar|müzik|kulüp)' then null
    when p_ders ~* 'matematik' then 'Matematik'
    when p_ders ~* 'geometri' then 'Geometri'
    when p_ders ~* 'fizik' then 'Fizik'
    when p_ders ~* 'türkçe' then 'Türkçe'
    when p_ders ~* 'edebiyat' then 'Türk Dili ve Edebiyatı'
    when p_ders ~* 'nk[ıi]lap' then 'İnkılap Tarihi'
    when p_ders ~* '(ngilizce|speaking)' then 'İngilizce'
    -- Kısaltmalı ve karma dersler (MU, M-, P-S-K, PÇ, Soru Çözüm, Tarih / Coğrafya) öğretmenin branşıyla anılır
    when char_length(btrim(p_ders)) <= 5 and btrim(p_ders) = upper(btrim(p_ders)) or p_ders ~* 'soru çözüm' or p_ders like '%/%'
      then case when p_brans ~* 'rehberlik' then null else nullif(btrim(coalesce(p_brans, '')), '') end
    else btrim(p_ders)
  end
$$;
revoke all on function soru_ders_adi(text, text) from public, anon;

-- Öğrencinin sınıfına ders veren onaylı öğretmenler. Yalnız öğrencinin kendisi ve velisi (soruyu gönderebilenler) okur.
create function soru_ogretmenleri(p_student uuid) returns table (ders text, ogretmen_id uuid, ad text)
language sql stable security definer set search_path = public as $$
  select distinct x.ders, x.id, x.full_name
  from (
    select soru_ders_adi(co.name, p.branch) as ders, p.id, p.full_name
    from students s
    join teaching_assignments a on a.class_id = s.class_id
    join courses co on co.id = a.course_id
    join profiles p on p.id = a.teacher_id and p.school_id = s.school_id and p.status = 'approved'
    where s.id = p_student and s.school_id = my_school() and (is_student_self(p_student) or is_parent_of(p_student))
  ) x
  where x.ders is not null
  order by 1, 3
$$;
revoke all on function soru_ogretmenleri(uuid) from public, anon;
grant execute on function soru_ogretmenleri(uuid) to authenticated;

create or replace function soru_talep_damga() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  new.school_id := my_school(); new.created_by := auth.uid(); new.created_at := now();
  new.durum := 'yeni'; new.yanit := null; new.yanitlayan := null; new.yanit_at := null; new.ogretmen_ad := null;
  new.ders := btrim(new.ders); new.aciklama := nullif(btrim(coalesce(new.aciklama, '')), '');
  if not coalesce(ayar_bool('aile.soru_sor'), true) then raise exception 'Soru gönderme okulda kapalı.' using errcode = '42501'; end if;
  if new.foto not like new.school_id::text || '/' || new.student_id::text || '/%' then raise exception 'Fotoğraf yolu geçersiz.'; end if;
  -- Sayfanın eski sürümü öğretmen göndermez: dersin tek öğretmeni varsa o yazılır, değilse seçmesi istenir
  if new.ogretmen_id is null then
    select count(*), (array_agg(o.ogretmen_id))[1] into n, new.ogretmen_id from soru_ogretmenleri(new.student_id) o where o.ders = new.ders;
    if n <> 1 then raise exception 'Öğretmenini seçmelisin. Sayfayı yenileyip yeniden dene.' using errcode = '22023'; end if;
  end if;
  select o.ad into new.ogretmen_ad from soru_ogretmenleri(new.student_id) o where o.ogretmen_id = new.ogretmen_id and o.ders = new.ders;
  if new.ogretmen_ad is null then raise exception 'Seçilen öğretmen bu dersine girmiyor.' using errcode = '22023'; end if;
  if (select count(*) from soru_talep t where t.student_id = new.student_id and t.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Bir günde en çok 5 soru gönderebilirsin.';
  end if;
  return new;
end $$;

-- Bildirim yalnız seçilen öğretmene
create or replace function soru_talep_bildir() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, text, link, type)
  select new.ogretmen_id, coalesce(s.full_name, 'Bir öğrenci') || ' sana çözemediği bir ' || new.ders || ' sorusu gönderdi.',
         jsonb_build_object('page', 'ogretmenler-odasi'), 'soru'
  from students s where s.id = new.student_id and new.ogretmen_id is not null;
  return null;
end $$;

drop policy soru_talep_oku on soru_talep;
create policy soru_talep_oku on soru_talep for select to authenticated
  using (school_id = my_school() and (
    ogretmen_id = auth.uid() or is_student_self(student_id) or is_parent_of(student_id) or (ogretmen_id is null and is_admin())));

create or replace function soru_talep_yanitla(p_id uuid, p_durum text, p_yanit text default null) returns void
language plpgsql volatile security definer set search_path = public as $$
declare t soru_talep; ad text;
begin
  if not is_teacher() then raise exception 'Yalnız öğretmenler' using errcode = '42501'; end if;
  if p_durum not in ('goruldu', 'cozuldu') then raise exception 'Geçersiz durum'; end if;
  if p_yanit is not null and char_length(p_yanit) > 500 then raise exception 'Yanıt en çok 500 karakter olabilir.'; end if;
  select * into t from soru_talep where id = p_id and school_id = my_school() for update;
  if t.id is null or not can_see_student(t.student_id) or not (t.ogretmen_id is not distinct from auth.uid() or (t.ogretmen_id is null and is_admin())) then
    raise exception 'Soru bulunamadı.';
  end if;
  update soru_talep set durum = p_durum, yanit = coalesce(nullif(btrim(coalesce(p_yanit, '')), ''), yanit),
         yanitlayan = auth.uid(), yanit_at = now() where id = p_id;
  if p_durum = 'cozuldu' or nullif(btrim(coalesce(p_yanit, '')), '') is not null then
    select full_name into ad from profiles where id = auth.uid();
    insert into notifications (user_id, text, link, type)
    select t.created_by, coalesce(ad, 'Öğretmenin') || ', gönderdiğin ' || t.ders || ' sorusuna yanıt verdi.', jsonb_build_object('page', 'ozet'), 'soru'
    where t.created_by is not null and t.created_by <> auth.uid();
  end if;
end $$;
