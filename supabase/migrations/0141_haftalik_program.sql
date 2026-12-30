-- Haftalık çalışma programı: rehberlik öğrencinin bir haftalık çalışma işlerini hazırlar (sitede ya da Excel'den),
-- yayınlayınca öğrenci ve velisi görür; öğrenci işlerini işaretler (yaptım / yarım / yapamadım, soru sayısı, kitap).
-- Yetki: yazan ve bütün programları gören yalnız rehberlik + yönetici (is_staff). Branş öğretmeni HİÇBİR satırı göremez.
-- Aile yalnız yayındaki programı görür; öğrenci işareti yalnız haftalik_isaretle ile yazılır, veli yazamaz.
-- Yalnız ekleme: var olan tablo ve veriye dokunmaz. Geri alma: supabase/geri-alma/0141_haftalik_program_geri_al.sql

create table haftalik_program (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  baslangic date not null,
  gun_sayisi int not null default 7 check (gun_sayisi between 1 and 14),
  durum text not null default 'taslak' check (durum in ('taslak', 'yayinda')),
  -- Ailenin gördüğü hafta notu (ör. kitap okuma hedefi)
  aciklama text check (char_length(aciklama) <= 500),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  yayin_at timestamptz,
  unique (student_id, baslangic)
);
create index haftalik_program_okul on haftalik_program (school_id, baslangic desc);

-- Rehberlik notu ayrı tabloda: aile programı okurken bu metne hiçbir yoldan ulaşamaz
create table haftalik_program_not (
  program_id uuid primary key references haftalik_program(id) on delete cascade,
  metin text not null check (char_length(btrim(metin)) between 1 and 1000)
);

create table haftalik_is (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references haftalik_program(id) on delete cascade,
  gun date not null,
  ders text not null check (char_length(btrim(ders)) between 1 and 60),
  konu text not null check (char_length(btrim(konu)) between 1 and 300),
  -- Kitap, sayfa ve test (ör. "Mozaik · s. 26 · Test 11-12")
  kaynak text check (char_length(kaynak) <= 300),
  aciklama text check (char_length(aciklama) <= 300),
  sira int not null default 0,
  -- Öğrencinin işareti
  durum text check (durum in ('yapti', 'yarim', 'yapamadi')),
  soru int check (soru between 0 and 1000),
  zorluk text check (zorluk in ('kolay', 'orta', 'zor')),
  kitap text check (char_length(kitap) <= 120),
  sayfa int check (sayfa between 0 and 1000),
  isaret_at timestamptz,
  -- Sonraki haftaya taşındıysa bir daha taşınmaz
  tasindi_at timestamptz
);
create index haftalik_is_program on haftalik_is (program_id, gun, sira);

create function haftalik_program_damga() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.school_id := my_school(); new.created_by := auth.uid(); new.created_at := now();
  new.durum := 'taslak'; new.yayin_at := null; -- yayın yalnız haftalik_yayinla ile (bildirim gider)
  return new;
end $$;
create trigger haftalik_program_damga before insert on haftalik_program for each row execute function haftalik_program_damga();

create function haftalik_is_denetle() returns trigger language plpgsql security definer set search_path = public as $$
declare p haftalik_program;
begin
  select * into p from haftalik_program where id = new.program_id;
  if new.gun < p.baslangic or new.gun >= p.baslangic + p.gun_sayisi then
    raise exception 'Gün bu haftanın dışında.' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and (select count(*) from haftalik_is where program_id = new.program_id) >= 200 then
    raise exception 'Bir haftaya en çok 200 iş eklenebilir.' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger haftalik_is_denetle before insert or update of gun on haftalik_is for each row execute function haftalik_is_denetle();
revoke all on function haftalik_program_damga() from public, anon, authenticated;
revoke all on function haftalik_is_denetle() from public, anon, authenticated;

-- ---------- Yetki ----------
alter table haftalik_program enable row level security;
alter table haftalik_program_not enable row level security;
alter table haftalik_is enable row level security;

create policy haftalik_program_oku on haftalik_program for select to authenticated
  using (is_staff() or (durum = 'yayinda' and (is_student_self(student_id) or is_parent_of(student_id))));
create policy haftalik_program_ekle on haftalik_program for insert to authenticated with check (is_staff());
create policy haftalik_program_degistir on haftalik_program for update to authenticated using (is_staff()) with check (is_staff());
create policy haftalik_program_sil on haftalik_program for delete to authenticated using (is_staff());
create policy security_school on haftalik_program as restrictive for all to authenticated
  using (school_id = my_school() and can_see_student(student_id)) with check (school_id = my_school() and can_see_student(student_id));

-- Alt tablolar programın görünürlüğünü devralır (alt sorgu da haftalik_program'ın RLS'inden geçer)
create policy haftalik_not_staff on haftalik_program_not for all to authenticated
  using (is_staff() and exists (select 1 from haftalik_program p where p.id = program_id))
  with check (is_staff() and exists (select 1 from haftalik_program p where p.id = program_id));
create policy haftalik_is_oku on haftalik_is for select to authenticated
  using (exists (select 1 from haftalik_program p where p.id = program_id));
create policy haftalik_is_staff on haftalik_is for all to authenticated
  using (is_staff() and exists (select 1 from haftalik_program p where p.id = program_id))
  with check (is_staff() and exists (select 1 from haftalik_program p where p.id = program_id));

revoke all on haftalik_program, haftalik_program_not, haftalik_is from anon, authenticated;
grant select, delete on haftalik_program to authenticated;
grant insert (student_id, baslangic, gun_sayisi, aciklama) on haftalik_program to authenticated;
grant update (aciklama) on haftalik_program to authenticated;
grant select, insert, update, delete on haftalik_program_not to authenticated;
-- Öğrencinin işareti (durum, soru…) rehberlik tarafından değiştirilemez
grant select, delete on haftalik_is to authenticated;
grant insert (program_id, gun, ders, konu, kaynak, aciklama, sira) on haftalik_is to authenticated;
grant update (gun, ders, konu, kaynak, aciklama, sira) on haftalik_is to authenticated;

-- ---------- Yayınla / geri çek ----------
create function haftalik_yayinla(p_id uuid, p_yayinda boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare p haftalik_program; ad text;
begin
  if not is_staff() then raise exception 'Bu işlem yalnız rehberlik ve yönetime açıktır.' using errcode = '42501'; end if;
  select * into p from haftalik_program where id = p_id and school_id = my_school() for update;
  if p.id is null then raise exception 'Program bulunamadı.' using errcode = 'P0002'; end if;
  if not p_yayinda then
    update haftalik_program set durum = 'taslak' where id = p_id;
    return;
  end if;
  if not exists (select 1 from haftalik_is where program_id = p_id) then
    raise exception 'Boş program yayınlanamaz. Önce iş ekle.' using errcode = '22023';
  end if;
  update haftalik_program set durum = 'yayinda', yayin_at = coalesce(yayin_at, now()) where id = p_id;
  -- Bildirim yalnız ilk yayında gider
  if p.yayin_at is null then
    select split_part(full_name, ' ', 1) into ad from students where id = p.student_id;
    insert into notifications (user_id, text, link, type)
    select u, 'Yeni haftalık programın hazır.', jsonb_build_object('page', 'haftalik-program'), 'program' from student_accounts(p.student_id) u
    union all
    select u, ad || ' için yeni haftalık çalışma programı yayınlandı.', jsonb_build_object('page', 'haftalik-program', 'sid', p.student_id), 'program'
    from parent_accounts(p.student_id) u;
  end if;
end $$;

-- ---------- Toplu kayıt (Excel'den aktarma, haftayı kopyalama): tek işlemde, yarım kalmaz ----------
create function haftalik_program_kaydet(p_student uuid, p_baslangic date, p_gun_sayisi int, p_aciklama text, p_isler jsonb,
                                        p_degistir boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not is_staff() or not can_see_student(p_student) then
    raise exception 'Bu işlem yalnız rehberlik ve yönetime açıktır.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_isler) <> 'array' or jsonb_array_length(p_isler) > 200 then
    raise exception 'Bir haftaya en çok 200 iş eklenebilir.' using errcode = '22023';
  end if;
  select id into v_id from haftalik_program where student_id = p_student and baslangic = p_baslangic for update;
  if v_id is not null and not p_degistir then
    raise exception 'Bu tarihte başlayan bir program zaten var.' using errcode = '23505';
  end if;
  if v_id is null then
    insert into haftalik_program (student_id, school_id, baslangic, gun_sayisi, aciklama)
    values (p_student, my_school(), p_baslangic, p_gun_sayisi, nullif(btrim(p_aciklama), '')) returning id into v_id;
  else
    delete from haftalik_is where program_id = v_id;
    update haftalik_program set gun_sayisi = p_gun_sayisi, aciklama = nullif(btrim(p_aciklama), '') where id = v_id;
  end if;
  insert into haftalik_is (program_id, gun, ders, konu, kaynak, aciklama, sira)
  select v_id, (x.v ->> 'gun')::date, btrim(x.v ->> 'ders'), btrim(x.v ->> 'konu'), nullif(btrim(x.v ->> 'kaynak'), ''), nullif(btrim(x.v ->> 'aciklama'), ''), x.i::int
  from jsonb_array_elements(p_isler) with ordinality x(v, i);
  return v_id;
end $$;

-- ---------- Kalanları sonraki haftaya taşı ----------
-- Yarım kalan, yapılamayan ve günü geçtiği hâlde işaretlenmeyen işler aynı sıradaki güne kopyalanır; bu haftadaki kayıt durur.
create function haftalik_kalani_tasi(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p haftalik_program; h haftalik_program; n int; bugun date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if not is_staff() then raise exception 'Bu işlem yalnız rehberlik ve yönetime açıktır.' using errcode = '42501'; end if;
  select * into p from haftalik_program where id = p_id and school_id = my_school() for update;
  if p.id is null then raise exception 'Program bulunamadı.' using errcode = 'P0002'; end if;
  if not exists (select 1 from haftalik_is where program_id = p_id and tasindi_at is null and ders <> 'Kitap okuma'
                 and (durum in ('yarim', 'yapamadi') or (durum is null and gun < bugun))) then
    raise exception 'Taşınacak iş yok.' using errcode = '22023';
  end if;
  -- Bu haftadan sonra başlayan ilk program; yoksa hemen ardından gelen hafta için taslak açılır
  select * into h from haftalik_program where student_id = p.student_id and baslangic >= p.baslangic + p.gun_sayisi order by baslangic limit 1 for update;
  if h.id is null then
    insert into haftalik_program (student_id, school_id, baslangic, gun_sayisi) values (p.student_id, p.school_id, p.baslangic + p.gun_sayisi, p.gun_sayisi)
    returning * into h;
  end if;
  with kalan as (
    update haftalik_is set tasindi_at = now()
    where program_id = p_id and tasindi_at is null and ders <> 'Kitap okuma' and (durum in ('yarim', 'yapamadi') or (durum is null and gun < bugun))
    returning gun, ders, konu, kaynak, aciklama, sira
  )
  insert into haftalik_is (program_id, gun, ders, konu, kaynak, aciklama, sira)
  select h.id, h.baslangic + least(k.gun - p.baslangic, h.gun_sayisi - 1), k.ders, k.konu, k.kaynak, k.aciklama, k.sira from kalan k;
  get diagnostics n = row_count;
  return jsonb_build_object('adet', n, 'program', h.id, 'baslangic', h.baslangic);
end $$;

-- ---------- Öğrencinin işareti ----------
create function haftalik_isaretle(p_is uuid, p_durum text, p_soru int default null, p_zorluk text default null, p_kitap text default null, p_sayfa int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_durum is not null and p_durum not in ('yapti', 'yarim', 'yapamadi') then raise exception 'Geçersiz durum.' using errcode = '22023'; end if;
  if not exists (select 1 from haftalik_is i join haftalik_program p on p.id = i.program_id
                 where i.id = p_is and p.durum = 'yayinda' and p.school_id = my_school() and is_student_self(p.student_id)) then
    raise exception 'İş bulunamadı.' using errcode = '42501';
  end if;
  -- İşaret geri alınınca (p_durum boş) ayrıntılar da temizlenir
  update haftalik_is set durum = p_durum, isaret_at = case when p_durum is null then null else now() end,
    soru = case when p_durum is null then null else p_soru end, zorluk = case when p_durum is null then null else p_zorluk end,
    kitap = case when p_durum is null then null else nullif(btrim(p_kitap), '') end, sayfa = case when p_durum is null then null else p_sayfa end
  where id = p_is;
end $$;

revoke all on function haftalik_yayinla(uuid, boolean) from public, anon;
revoke all on function haftalik_program_kaydet(uuid, date, int, text, jsonb, boolean) from public, anon;
revoke all on function haftalik_kalani_tasi(uuid) from public, anon;
revoke all on function haftalik_isaretle(uuid, text, int, text, text, int) from public, anon;
grant execute on function haftalik_yayinla(uuid, boolean) to authenticated;
grant execute on function haftalik_program_kaydet(uuid, date, int, text, jsonb, boolean) to authenticated;
grant execute on function haftalik_kalani_tasi(uuid) to authenticated;
grant execute on function haftalik_isaretle(uuid, text, int, text, text, int) to authenticated;
