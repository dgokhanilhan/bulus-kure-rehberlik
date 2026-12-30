-- 0142: Yoklama, seçilen yöneticinin sol menüsünde ayrı sayfa olarak görünür (Yönetim → Yoklama ayarları).
-- Yalnız menü görünümü: kimseye yeni yetki vermez, yoklama yetkileri (attendance politikaları) değişmez.
-- Yalnız ekleme; mevcut veri ve işlevler değişmez. Geri alma: supabase/geri-alma/0142_yoklama_menusu_geri_al.sql
create table yoklama_menusu (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  profile_id uuid not null unique references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table yoklama_menusu enable row level security;
revoke all on yoklama_menusu from anon, authenticated;
grant select, insert, delete on yoklama_menusu to authenticated;

create policy yoklama_menusu_oku on yoklama_menusu for select to authenticated
  using ((select is_admin()) and school_id = (select my_school()));
-- Yalnız kendi okulunun onaylı yöneticisi seçilebilir
create policy yoklama_menusu_ekle on yoklama_menusu for insert to authenticated
  with check ((select is_admin()) and school_id = (select my_school())
    and exists (select 1 from profiles p join profile_roles r on r.profile_id = p.id
                 where p.id = yoklama_menusu.profile_id and p.school_id = yoklama_menusu.school_id and p.status = 'approved' and r.role = 'admin'));
create policy yoklama_menusu_sil on yoklama_menusu for delete to authenticated
  using ((select is_admin()) and school_id = (select my_school()));

create trigger audit_yoklama_menusu after insert or delete on yoklama_menusu for each row execute function audit_row();
