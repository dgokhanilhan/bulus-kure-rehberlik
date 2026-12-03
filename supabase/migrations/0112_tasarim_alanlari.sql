-- Tasarım dalgası 6: görüşme durumu, duyuru sabitleme / düzenleme / okunma kaydı, kazanım ve deneme kısa adı.
-- Hepsi eklemeli: mevcut satırlara dokunulmaz, var olan RLS gevşetilmez.

-- ---------- Görüşme durumu ----------
-- null: işaretlenmedi (geçmiş görüşmede ekranda notu varsa "Yapıldı", yoksa "Not girilmedi" görünür)
alter table meetings add column if not exists durum text check (durum in ('yapildi', 'gelinmedi', 'ertelendi'));

-- Veli yalnız yanıt verir: durum da korunan alanlara eklendi (gövde 0002'den).
create or replace function guard_meeting_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() then return new; end if;
  if (new.id, new.student_id, new.with_whom, new.starts_at, new.note, new.canceled_at, new.created_by, new.created_at, new.durum)
     is distinct from
     (old.id, old.student_id, old.with_whom, old.starts_at, old.note, old.canceled_at, old.created_by, old.created_at, old.durum) then
    raise exception 'Görüşmede yalnız yanıt verilebilir' using errcode = '42501';
  end if;
  new.replied_by := auth.uid();
  return new;
end $$;

-- ---------- Duyuru: sabitleme ve düzenleme ----------
alter table announcements add column if not exists pinned_at timestamptz;
alter table announcements add column if not exists updated_at timestamptz;

-- Yazan ya da yönetici düzenler; yalnız başlık, metin ve sabitleme değişir (kitle, kapsam, yazan değişmez).
create policy ann_update on announcements for update
  using (school_id = my_school() and (is_admin() or created_by = auth.uid()))
  with check (school_id = my_school() and (is_admin() or created_by = auth.uid()));

create or replace function guard_announcement_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.id, new.school_id, new.scope, new.level, new.class_id, new.audience, new.created_by, new.author_name, new.created_at)
     is distinct from
     (old.id, old.school_id, old.scope, old.level, old.class_id, old.audience, old.created_by, old.author_name, old.created_at) then
    raise exception 'Duyuruda yalnız başlık, metin ve sabitleme değişir' using errcode = '42501';
  end if;
  if (new.title, new.body) is distinct from (old.title, old.body) then new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists announcements_update_guard on announcements;
create trigger announcements_update_guard before update on announcements
  for each row execute function guard_announcement_update();

drop trigger if exists audit_announcements on announcements;
create trigger audit_announcements after insert or update or delete on announcements for each row execute function audit_row();

create index if not exists announcements_pinned on announcements (school_id, pinned_at desc) where pinned_at is not null;

-- ---------- Duyuru okunma kaydı ----------
create table if not exists announcement_reads (
  announcement_id uuid not null references announcements(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  read_at timestamptz not null default now(),
  primary key (announcement_id, profile_id)
);
create index if not exists announcement_reads_profile on announcement_reads (profile_id);
alter table announcement_reads enable row level security;

-- Herkes yalnız kendi okuma kaydını yazar ve görür; yalnız görebildiği duyuru için (ann_read üzerinden).
create policy ann_reads_select on announcement_reads for select using (profile_id = auth.uid());
create policy ann_reads_insert on announcement_reads for insert with check (
  profile_id = auth.uid() and exists (select 1 from announcements a where a.id = announcement_id));

-- Okunma oranı: yalnız duyuruyu yazan ve yönetici görür. Kişi listesi değil, yalnız sayı döner.
create or replace function duyuru_okunma(ids uuid[])
returns table (announcement_id uuid, okuyan int, hedef int)
language sql stable security definer set search_path = public as $$
  select a.id,
    (select count(*)::int from announcement_reads r where r.announcement_id = a.id),
    (select count(*)::int from profiles p where p.school_id = a.school_id and p.status = 'approved' and announcement_reaches(p.id, a))
  from announcements a
  where a.id = any(ids) and a.school_id = my_school() and (is_admin() or a.created_by = auth.uid())
$$;
revoke all on function duyuru_okunma(uuid[]) from public, anon;
grant execute on function duyuru_okunma(uuid[]) to authenticated;

-- ---------- Kısa adlar ----------
-- Kazanım kısa Türkçe konu adı (ekranda); yoksa ekran ünite / kazanım adını gösterir, ad uydurulmaz.
alter table outcomes add column if not exists short_name text check (short_name is null or length(btrim(short_name)) between 2 and 60);
-- Deneme kısa adı (grafik ve tablo başlıkları); yoksa tam ad kısaltılmadan gösterilir.
alter table exams add column if not exists short_name text check (short_name is null or length(btrim(short_name)) between 1 and 24);
