-- Veli görüşme isteği: veli mesaj yazmadan öğretmeni, konuyu ve uygun günleri seçer; istek REHBERLİĞE gider.
-- Rehber öğretmen, istenen öğretmenin boş saatini seçip görüşmeyi planlar; bildirim o zaman öğretmene ve veliye gider.
-- Öğretmen isteği görmez, yalnız kendisine planlanan görüşmeyi görür. Yazma yalnız aşağıdaki işlevlerle.
-- meetings tablosuna yalnız boş bırakılabilen teacher_id eklenir; var olan satırlar ve hesaplar değişmez.
-- Geri alma: supabase/geri-alma/0146_gorusme_istegi_geri_al.sql

alter table meetings add column teacher_id uuid references profiles(id) on delete set null;
create index meetings_ogretmen on meetings (teacher_id, starts_at) where teacher_id is not null;

-- Hangi sınıf düzeyine hangi rehber öğretmen bakıyor; istek bildirimi ona gider. Kayıt yoksa bütün rehber öğretmenlere gider.
-- Yalnız yönlendirme: kimseye yeni yetki vermez ya da kısıtlamaz.
create table rehber_sinif (
  school_id uuid not null references schools(id) on delete cascade,
  grade int not null check (grade between 1 and 12),
  profile_id uuid not null references profiles(id) on delete cascade,
  primary key (school_id, grade)
);
alter table rehber_sinif enable row level security;
revoke all on rehber_sinif from anon, authenticated;
grant select, insert, update, delete on rehber_sinif to authenticated;
create policy rehber_sinif_oku on rehber_sinif for select to authenticated using (is_staff() and school_id = my_school());
create policy rehber_sinif_yaz on rehber_sinif for all to authenticated
  using (is_admin() and school_id = my_school())
  with check (is_admin() and school_id = my_school()
    and exists (select 1 from profiles p where p.id = profile_id and p.school_id = my_school() and p.status = 'approved' and p.branch = 'Rehberlik'));
create trigger audit_rehber_sinif after insert or update or delete on rehber_sinif for each row execute function audit_row();

create table gorusme_istegi (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  parent_id uuid not null references profiles(id) on delete cascade,
  -- null: rehberlik servisiyle görüşme
  teacher_id uuid references profiles(id) on delete cascade,
  konu text not null check (konu in ('ders', 'odev', 'deneme', 'uyum', 'diger')),
  gunler int[] not null check (cardinality(gunler) between 1 and 5 and gunler <@ array[1, 2, 3, 4, 5]),
  saat text not null check (saat in ('sabah', 'ogleden_sonra', 'okul_sonrasi')),
  nasil text not null check (nasil in ('okulda', 'telefon')),
  -- Velinin notunu yalnız rehberlik görür; öğretmene kendiliğinden gitmez
  veli_notu text check (char_length(veli_notu) <= 300),
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'planlandi', 'geri_cekildi', 'kapatildi')),
  meeting_id uuid references meetings(id) on delete set null,
  yanit text check (char_length(yanit) <= 300),
  yanit_at timestamptz,
  created_at timestamptz not null default now()
);
create index gorusme_istegi_okul on gorusme_istegi (school_id, created_at desc);
create index gorusme_istegi_ogrenci on gorusme_istegi (student_id);
-- Aynı öğretmen için tek bekleyen istek
create unique index gorusme_istegi_tek on gorusme_istegi (parent_id, student_id, coalesce(teacher_id, '00000000-0000-0000-0000-000000000000'::uuid)) where durum = 'bekliyor';

alter table gorusme_istegi enable row level security;
create policy gorusme_istegi_oku on gorusme_istegi for select to authenticated
  using (is_staff() or (parent_id = auth.uid() and is_parent_of(student_id) and ayar_bool('aile.gorusmeler')));
create policy security_school on gorusme_istegi as restrictive for all to authenticated
  using (school_id = my_school() and can_see_student(student_id)) with check (school_id = my_school() and can_see_student(student_id));
revoke all on gorusme_istegi from anon, authenticated;
grant select on gorusme_istegi to authenticated;

-- Öğretmen yalnız kendisine planlanan görüşmeyi okur (yazamaz)
create policy meetings_ogretmen on meetings for select to authenticated using (teacher_id = auth.uid() and is_teacher());

-- Aile yanıt verirken teacher_id de değişemez (gövde 0112'den)
create or replace function guard_meeting_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() then return new; end if;
  if (new.id, new.student_id, new.with_whom, new.starts_at, new.note, new.canceled_at, new.created_by, new.created_at, new.durum, new.teacher_id)
     is distinct from
     (old.id, old.student_id, old.with_whom, old.starts_at, old.note, old.canceled_at, old.created_by, old.created_at, old.durum, old.teacher_id) then
    raise exception 'Görüşmede yalnız yanıt verilebilir' using errcode = '42501';
  end if;
  new.replied_by := auth.uid();
  return new;
end $$;

-- ---------- Öğretmene bildirim ----------
-- Aile bildirimleri meetings_after_write'ta (0003) olduğu gibi kalır.
create function meetings_ogretmen_bildir() returns trigger
language plpgsql security definer set search_path = public as $$
declare ad text; ne text; zaman text := tr_dw(tr_local(new.starts_at)::date) || ' ' || tr_hm(new.starts_at); sayfa text;
begin
  select full_name into ad from students where id = new.student_id;
  select case when role = 'admin' then 'bugun' else 'panel' end into sayfa
  from profiles p where p.id = new.teacher_id and p.status = 'approved' and p.school_id = (select school_id from students where id = new.student_id);
  if sayfa is null then return null; end if;
  if tg_op = 'INSERT' then
    ne := 'Veli görüşmen planlandı: ' || ad || ' · ' || zaman || coalesce(' · ' || nullif(new.note, ''), '');
  elsif new.canceled_at is not null and old.canceled_at is null then
    ne := 'Veli görüşmen iptal edildi: ' || ad || ' · ' || zaman;
  elsif new.canceled_at is null and new.starts_at is distinct from old.starts_at then
    ne := 'Veli görüşmenin saati değişti: ' || ad || ' · ' || zaman;
  elsif new.reply = 'no' and old.reply is distinct from new.reply then
    ne := 'Veli başka bir zaman istedi: ' || ad || ' · ' || zaman || ' · yeni saati rehberlik belirleyecek';
  end if;
  if ne is not null and new.teacher_id is distinct from auth.uid() then
    perform notify_many(array[new.teacher_id], ne, jsonb_build_object('page', sayfa, 'meeting', new.id));
  end if;
  return null;
end $$;
revoke all on function meetings_ogretmen_bildir() from public, anon, authenticated;
create trigger meetings_ogretmen_bildir after insert or update on meetings
  for each row when (new.teacher_id is not null) execute function meetings_ogretmen_bildir();

-- ---------- Veli: istek oluştur / geri çek ----------
create function gorusme_iste(p_student uuid, p_teacher uuid, p_konu text, p_gunler int[], p_saat text, p_nasil text, p_not text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; ad text; ogr text; kime uuid[];
begin
  if my_school() is null or not is_parent_of(p_student) or not ayar_bool('aile.gorusmeler') then
    raise exception 'Bu öğrenci için görüşme isteyemezsiniz.' using errcode = '42501';
  end if;
  select full_name into ad from students where id = p_student and school_id = my_school() and archived_at is null;
  if ad is null then raise exception 'Öğrenci bulunamadı.' using errcode = 'P0002'; end if;
  if p_teacher is not null then
    select full_name into ogr from profiles p
    where p.id = p_teacher and p.school_id = my_school() and p.status = 'approved'
      and (p.role = 'admin' or has_role(p.id, 'ogretmen')) and teaches_student(p.id, p_student);
    if ogr is null then raise exception 'Bu öğretmen çocuğunuzun dersine girmiyor.' using errcode = '22023'; end if;
  end if;
  if (select count(*) from gorusme_istegi where parent_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Bir günde en çok 10 istek gönderebilirsiniz.' using errcode = '22023';
  end if;
  begin
    insert into gorusme_istegi (school_id, student_id, parent_id, teacher_id, konu, gunler, saat, nasil, veli_notu)
    values (my_school(), p_student, auth.uid(), p_teacher, p_konu, array(select distinct g from unnest(p_gunler) g order by 1), p_saat, p_nasil, nullif(btrim(p_not), ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Bu görüşme için yanıt bekleyen bir isteğiniz zaten var.' using errcode = '23505';
  end;
  -- Öğrencinin sınıfına bakan rehber öğretmene; kayıt yoksa bütün rehberliğe; rehber öğretmen hesabı yoksa yönetime
  kime := array(select r.profile_id from rehber_sinif r join profiles p on p.id = r.profile_id and p.status = 'approved' and p.branch = 'Rehberlik'
                join students s on s.id = p_student join classes c on c.id = s.class_id where r.school_id = my_school() and r.grade = c.grade);
  if cardinality(kime) = 0 then kime := array(select id from profiles where school_id = my_school() and status = 'approved' and branch = 'Rehberlik' and has_role(id, 'ogretmen')); end if;
  if cardinality(kime) = 0 then kime := array(select admin_accounts(my_school())); end if;
  insert into notifications (user_id, text, link, type)
  select u, 'Görüşme isteği: ' || ad || ' velisi ' || coalesce(ogr, 'rehberlik servisi') || ' ile görüşmek istiyor.', jsonb_build_object('page', 'bugun'), 'gorusme'
  from unnest(kime) u;
  return v_id;
end $$;

create function gorusme_istegi_geri_cek(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update gorusme_istegi set durum = 'geri_cekildi', yanit_at = now()
  where id = p_id and parent_id = auth.uid() and school_id = my_school() and durum = 'bekliyor';
  if not found then raise exception 'Bu istek artık geri çekilemez.' using errcode = '22023'; end if;
end $$;

-- ---------- Rehberlik: planla / kapat ----------
create function gorusme_istegi_planla(p_id uuid, p_starts timestamptz, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i gorusme_istegi; m uuid;
begin
  if not is_staff() then raise exception 'Bu işlem yalnız rehberlik ve yönetime açıktır.' using errcode = '42501'; end if;
  select * into i from gorusme_istegi where id = p_id and school_id = my_school() for update;
  if i.id is null then raise exception 'İstek bulunamadı.' using errcode = 'P0002'; end if;
  if i.durum <> 'bekliyor' then raise exception 'Bu istek daha önce yanıtlandı ya da geri çekildi.' using errcode = '22023'; end if;
  if p_starts is null or p_starts <= now() then raise exception 'Geçmiş bir saat seçilemez.' using errcode = '22023'; end if;
  if char_length(p_note) > 500 then raise exception 'Not en çok 500 karakter olabilir.' using errcode = '22023'; end if;
  if i.teacher_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('gorusme:' || i.teacher_id, 0));
    if exists (select 1 from meetings where teacher_id = i.teacher_id and canceled_at is null
               and starts_at > p_starts - interval '20 minutes' and starts_at < p_starts + interval '20 minutes') then
      raise exception 'Öğretmenin bu saatte başka bir görüşmesi var.' using errcode = '23505';
    end if;
  end if;
  insert into meetings (student_id, with_whom, starts_at, note, created_by, teacher_id)
  values (i.student_id, 'veli', p_starts, nullif(btrim(p_note), ''), auth.uid(), i.teacher_id) returning id into m;
  update gorusme_istegi set durum = 'planlandi', meeting_id = m, yanit_at = now() where id = p_id;
  return m;
end $$;

create function gorusme_istegi_kapat(p_id uuid, p_yanit text) returns void
language plpgsql security definer set search_path = public as $$
declare i gorusme_istegi;
begin
  if not is_staff() then raise exception 'Bu işlem yalnız rehberlik ve yönetime açıktır.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_yanit, ''))) not between 3 and 300 then raise exception 'Veliye kısa bir yanıt yaz.' using errcode = '22023'; end if;
  update gorusme_istegi set durum = 'kapatildi', yanit = btrim(p_yanit), yanit_at = now()
  where id = p_id and school_id = my_school() and durum = 'bekliyor' returning * into i;
  if i.id is null then raise exception 'Bu istek daha önce yanıtlandı ya da geri çekildi.' using errcode = '22023'; end if;
  insert into notifications (user_id, text, link, type)
  values (i.parent_id, 'Görüşme isteğinize yanıt: ' || i.yanit, jsonb_build_object('page', 'gorusmeler'), 'gorusme');
end $$;

revoke all on function gorusme_iste(uuid, uuid, text, int[], text, text, text) from public, anon;
revoke all on function gorusme_istegi_geri_cek(uuid) from public, anon;
revoke all on function gorusme_istegi_planla(uuid, timestamptz, text) from public, anon;
revoke all on function gorusme_istegi_kapat(uuid, text) from public, anon;
grant execute on function gorusme_iste(uuid, uuid, text, int[], text, text, text) to authenticated;
grant execute on function gorusme_istegi_geri_cek(uuid) to authenticated;
grant execute on function gorusme_istegi_planla(uuid, timestamptz, text) to authenticated;
grant execute on function gorusme_istegi_kapat(uuid, text) to authenticated;
