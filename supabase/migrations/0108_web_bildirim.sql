-- 0108: Web bildirimi (telefon / bilgisayar). Uygulama içi bildirim (notifications) oluşunca, kişinin bildirime izin verdiği
-- her cihaza Web Push ile de gider. Şifreleme ve gönderim Edge Function'da (bildirim-gonder; VAPID anahtarı yalnız orada).
--
-- Akış: notifications'a satır eklenir → (bu migration) abonesi olan kişilerin bildirimleri push_kuyruk'a yazılır ve
-- gönderici pg_net ile uyandırılır → bildirim-gonder kuyruğu boşaltır (push_kuyruk_al), şifreler, push servisine yollar.
-- Uyandırma isteği hiçbir yetki taşımaz: gönderici yalnız kuyruğu boşaltır; kimin neyi alacağını veritabanı belirler.
-- pg_net başarısız olsa da bildirim eklemesi asla düşmez; kuyruk iki dakikada bir yeniden denenir (pg_cron).

create extension if not exists pg_net;

-- ---------- Abonelikler: kişi × cihaz (tarayıcı) ----------
create table push_abonelikler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  school_id uuid not null references schools(id),
  endpoint text not null unique check (endpoint ~ '^https?://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  cihaz text check (length(cihaz) <= 120),
  created_at timestamptz not null default now(),
  son_gorulme timestamptz not null default now()
);
create index on push_abonelikler (user_id);
alter table push_abonelikler enable row level security;
revoke all on push_abonelikler from anon, authenticated;
grant select, delete on push_abonelikler to authenticated;
-- Kişi yalnız kendi cihazlarını görür ve siler; ekleme yalnız push_abone_ol ile (onaylı hesap şartı orada).
create policy push_abonelik_kendi on push_abonelikler for select using (user_id = auth.uid());
create policy push_abonelik_sil on push_abonelikler for delete using (user_id = auth.uid());
create policy push_abonelik_mfa on push_abonelikler as restrictive for all to authenticated using (my_school() is not null);

-- ---------- Gönderim kuyruğu ve gönderici adresi (yalnız sunucu) ----------
create table push_kuyruk (
  id bigint generated always as identity primary key,
  notification_id uuid not null references notifications(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table push_kuyruk enable row level security;
revoke all on push_kuyruk from anon, authenticated;

-- Göndericinin adresi: bildirim-gonder ilk çağrıldığında kendi adresini (SUPABASE_URL/functions/v1/bildirim-gonder) yazar.
create table bildirim_ayar (
  id smallint primary key default 1 check (id = 1),
  gonderici_url text check (gonderici_url ~ '^https?://'),
  guncellendi timestamptz not null default now()
);
insert into bildirim_ayar (id) values (1);
alter table bildirim_ayar enable row level security;
revoke all on bildirim_ayar from anon, authenticated;

-- ---------- Abone ol / çık (istemci) ----------
-- Aynı tarayıcı (endpoint) başka hesapla kalmışsa (çıkış yapılmadan kapatılan ortak bilgisayar) o kayıt bu kişiye geçer:
-- endpoint'i bilen, o tarayıcıya sahiptir. Kişi başı en çok 10 cihaz; fazlası en eskiden silinir.
create or replace function push_abone_ol(p_endpoint text, p_p256dh text, p_auth text, p_cihaz text default null)
returns void language plpgsql security definer set search_path = public as $$
declare sch uuid := my_school();
begin
  if auth.uid() is null or sch is null then
    raise exception 'Bildirim için onaylı hesapla giriş yapılmalı' using errcode = '42501';
  end if;
  delete from push_abonelikler where endpoint = p_endpoint and user_id <> auth.uid();
  insert into push_abonelikler (user_id, school_id, endpoint, p256dh, auth, cihaz)
  values (auth.uid(), sch, p_endpoint, p_p256dh, p_auth, left(nullif(btrim(coalesce(p_cihaz, '')), ''), 120))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, cihaz = excluded.cihaz, son_gorulme = now();
  delete from push_abonelikler where id in (
    select id from push_abonelikler where user_id = auth.uid() order by son_gorulme desc offset 10);
end $$;
revoke all on function push_abone_ol(text, text, text, text) from public, anon;
grant execute on function push_abone_ol(text, text, text, text) to authenticated;

create or replace function push_abonelik_sil(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_abonelikler where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke all on function push_abonelik_sil(text) from public, anon;
grant execute on function push_abonelik_sil(text) to authenticated;

-- ---------- Göndericiyi uyandır (hata bildirimi asla düşürmez) ----------
create or replace function bildirim_gondericiyi_uyandir() returns void
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  select gonderici_url into u from bildirim_ayar where id = 1;
  if u is null or not exists (select 1 from push_kuyruk) then return; end if;
  perform net.http_post(url := u, body := '{}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 10000);
exception when others then
  raise warning 'bildirim göndericisi uyandırılamadı: %', sqlerrm;
end $$;
revoke all on function bildirim_gondericiyi_uyandir() from public, anon, authenticated;

-- Bildirim eklenince (deyim başına bir kez; toplu bildirimde tek istek): abonesi olanlar kuyruğa.
create or replace function bildirim_push_kuyrukla() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into push_kuyruk (notification_id)
  select y.id from yeni y where exists (select 1 from push_abonelikler a where a.user_id = y.user_id);
  get diagnostics n = row_count;
  if n > 0 then perform bildirim_gondericiyi_uyandir(); end if;
  return null;
exception when others then
  raise warning 'bildirim kuyruğa yazılamadı: %', sqlerrm;
  return null;
end $$;
revoke all on function bildirim_push_kuyrukla() from public, anon, authenticated;
create trigger bildirim_push after insert on notifications
  referencing new table as yeni for each statement execute function bildirim_push_kuyrukla();

-- ---------- Gönderici (yalnız service_role): kuyruktan al ----------
-- Alınan satır kuyruktan silinir (iki gönderici aynı bildirimi iki kez yollamaz). Bir günden eski, onaylı olmayan kişiye
-- ait ya da artık abonesi olmayan bildirim gönderilmez.
create or replace function push_kuyruk_al(p_limit int default 200)
returns table (notification_id uuid, metin text, tur text, abonelik_id uuid, endpoint text, p256dh text, auth text)
language sql security definer set search_path = public as $$
  with alinan as (
    delete from push_kuyruk where id in (select id from push_kuyruk order by id limit least(greatest(p_limit, 1), 500) for update skip locked)
    returning notification_id, created_at
  )
  select n.id, n.text, n.type, a.id, a.endpoint, a.p256dh, a.auth
    from alinan k
    join notifications n on n.id = k.notification_id
    join profiles p on p.id = n.user_id and p.status = 'approved'
    join push_abonelikler a on a.user_id = n.user_id
   where k.created_at > now() - interval '1 day'
$$;
revoke all on function push_kuyruk_al(int) from public, anon, authenticated;
grant execute on function push_kuyruk_al(int) to service_role;

-- Gönderici kendi adresini yazar (yalnız service_role).
create or replace function bildirim_gonderici_kaydet(p_url text) returns void
language sql security definer set search_path = public as $$
  update bildirim_ayar set gonderici_url = p_url, guncellendi = now()
   where id = 1 and gonderici_url is distinct from p_url and p_url ~ '^https?://';
$$;
revoke all on function bildirim_gonderici_kaydet(text) from public, anon, authenticated;
grant execute on function bildirim_gonderici_kaydet(text) to service_role;

-- Push servisi "bu abonelik artık yok" (404/410) derse gönderici siler.
grant delete on push_abonelikler to service_role;

-- Yedek: uyandırma kaçarsa (ağ, yeniden başlatma) kuyruk iki dakikada bir denenir.
select cron.schedule('bildirim-push-yedek', '*/2 * * * *', $$select public.bildirim_gondericiyi_uyandir()$$);
