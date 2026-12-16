-- 0124: Servis yoklaması. Okulun servisleri (güzergâh adıyla), her servisin servis rehberleri (öğretmen hesabı) ve öğrencileri
-- (durak adıyla). Servis rehberi her sabah "Bindi / Binmedi / Ailesi getirecek / …", okul çıkışında "Teslim edildi /
-- Ailesi aldı / …" işaretler. Aynı serviste birden çok rehber olabilir: liste tek, son işaretleyenin adı ve saati kalır.
--   * Sabah: "bindi" bildirimi rehber "Yoklamayı gönder" deyince toplu gider; ondan sonraki işaretler anında gider.
--     "Binmedi" veliye ayrıca gitmez: okul yoklamasında "gelmedi" bildirimi "servise binmedi ve okula gelmedi" olur
--     (tek bildirim). İdare panosunda "dikkat" olarak görünür.
--   * Çıkış: "Teslim edildi" ve "Ailesi aldı" anında veliye gider.
--   * Başka servisten öğrenci "misafir" olarak işaretlenir (yoklama kaydı bindiği servise yazılır).
--   * Veli "yarın binmeyecek / ailesi alacak / başka servisle dönecek" bildirir; servis rehberlerine bildirim gider.
--   * Modül (modul.servis) varsayılan kapalı; okul Ayarlar'dan açar. Bildirim türü "servis" (bildirim.servis).
-- Yalnız ekleme; mevcut veri değişmez. Okul yoklaması bildirimi yalnız servise binmeyen öğrencide metin olarak değişir.
-- Geri alma: supabase/geri-alma/0124_servis_yoklama_geri_al.sql

-- ---------- Ayarlar ----------
alter function setting_spec() rename to setting_spec_before_0124;
create function setting_spec() returns jsonb language sql immutable as $$
  select setting_spec_before_0124() || '{
    "modul.servis":{"type":"bool","default":false},
    "bildirim.servis":{"type":"bool","default":true}
  }'::jsonb
$$;
select ayar_varsayilan_yenile();

-- ---------- Tablolar ----------
create table servisler (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  ad text not null check (char_length(btrim(ad)) between 1 and 60),
  sira int not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, ad)
);

create table servis_rehberleri (
  servis_id uuid not null references servisler(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  primary key (servis_id, profile_id)
);
create index servis_rehberleri_profil on servis_rehberleri (profile_id);

-- Bir öğrenci tek serviste kayıtlı (ev servisi); başka servise bindiği gün yoklamada misafir olur
create table servis_ogrencileri (
  student_id uuid primary key references students(id) on delete cascade,
  servis_id uuid not null references servisler(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  durak text check (durak is null or char_length(durak) <= 120),
  sira int not null default 0
);
create index servis_ogrencileri_servis on servis_ogrencileri (servis_id);

create table servis_yoklama (
  id bigint generated always as identity primary key,
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  day date not null,
  tur text not null check (tur in ('sabah', 'aksam')),
  -- Öğrencinin o gün işaretlendiği servis (misafirse bindiği servis)
  servis_id uuid not null references servisler(id) on delete cascade,
  durum text not null check (
    (tur = 'sabah' and durum in ('bindi', 'binmedi', 'ailesi_getirecek', 'baska_servis', 'izinli'))
    or (tur = 'aksam' and durum in ('teslim', 'ailesi_aldi', 'baska_servis', 'okulda_kaldi', 'izinli'))),
  not_metni text check (not_metni is null or char_length(not_metni) <= 200),
  isaretleyen uuid references profiles(id) on delete set null,
  at timestamptz not null default now(),
  -- Veliye en son bildirilen durum (null: bildirilmedi)
  bildirilen text,
  unique (student_id, day, tur)
);
create index servis_yoklama_gun on servis_yoklama (school_id, day);
create index servis_yoklama_servis on servis_yoklama (servis_id, day);

-- "Yoklamayı gönder" (sabah) / "Turu bitir" (çıkış)
create table servis_gonderim (
  servis_id uuid not null references servisler(id) on delete cascade,
  day date not null,
  tur text not null check (tur in ('sabah', 'aksam')),
  school_id uuid not null references schools(id) on delete cascade,
  profile_id uuid references profiles(id) on delete set null,
  at timestamptz not null default now(),
  primary key (servis_id, day, tur)
);

-- Velinin önceden bildirdiği durum
create table servis_veli_bildirim (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  day date not null,
  tur text not null check (tur in ('sabah', 'aksam', 'ikisi')),
  durum text not null check (durum in ('binmeyecek', 'ailesi_alacak', 'baska_servis')),
  not_metni text check (not_metni is null or char_length(not_metni) <= 200),
  created_by uuid references profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index servis_veli_bildirim_gun on servis_veli_bildirim (school_id, day);

-- ---------- Yardımcılar ----------
create function servis_rehberi_mi(p_servis uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from servis_rehberleri where servis_id = p_servis and profile_id = auth.uid())
$$;
-- Öğrencinin ev servisinin rehberi miyim
create function servis_ogrencisi_benim(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from servis_ogrencileri o join servis_rehberleri r on r.servis_id = o.servis_id
                  where o.student_id = p_student and r.profile_id = auth.uid())
$$;
revoke all on function servis_rehberi_mi(uuid), servis_ogrencisi_benim(uuid) from public, anon;
grant execute on function servis_rehberi_mi(uuid), servis_ogrencisi_benim(uuid) to authenticated;

-- ---------- RLS ----------
alter table servisler enable row level security;
alter table servis_rehberleri enable row level security;
alter table servis_ogrencileri enable row level security;
alter table servis_yoklama enable row level security;
alter table servis_gonderim enable row level security;
alter table servis_veli_bildirim enable row level security;

-- Servis adları ve rehberleri okulun herkesine (veli çocuğunun servisini görür); yönetimi rehber öğretmen / yönetici
create policy servisler_read on servisler for select to authenticated using (school_id = my_school());
create policy servisler_yaz on servisler for all to authenticated using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
create policy servis_rehberleri_read on servis_rehberleri for select to authenticated using (school_id = my_school() and is_teacher());
create policy servis_rehberleri_yaz on servis_rehberleri for all to authenticated using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
create policy servis_ogrencileri_read on servis_ogrencileri for select to authenticated using (
  school_id = my_school() and (is_staff() or servis_rehberi_mi(servis_id) or is_parent_of(student_id) or is_student_self(student_id)));
create policy servis_ogrencileri_yaz on servis_ogrencileri for all to authenticated using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
-- Yoklama yalnız fonksiyonla yazılır
create policy servis_yoklama_read on servis_yoklama for select to authenticated using (
  school_id = my_school() and (is_staff() or servis_rehberi_mi(servis_id) or servis_ogrencisi_benim(student_id)
                               or is_parent_of(student_id) or is_student_self(student_id)));
create policy servis_gonderim_read on servis_gonderim for select to authenticated using (school_id = my_school() and is_teacher());
create policy servis_veli_bildirim_read on servis_veli_bildirim for select to authenticated using (
  school_id = my_school() and (is_staff() or servis_ogrencisi_benim(student_id) or is_parent_of(student_id) or is_student_self(student_id)));

create policy mod_servisler on servisler as restrictive for all using (is_admin() or module_enabled('servis'));
create policy mod_servis_rehberleri on servis_rehberleri as restrictive for all using (is_admin() or module_enabled('servis'));
create policy mod_servis_ogrencileri on servis_ogrencileri as restrictive for all using (is_admin() or module_enabled('servis'));
create policy mod_servis_yoklama on servis_yoklama as restrictive for all using (is_admin() or module_enabled('servis'));
create policy mod_servis_gonderim on servis_gonderim as restrictive for all using (is_admin() or module_enabled('servis'));
create policy mod_servis_veli_bildirim on servis_veli_bildirim as restrictive for all using (is_admin() or module_enabled('servis'));

revoke all on servisler, servis_rehberleri, servis_ogrencileri, servis_yoklama, servis_gonderim, servis_veli_bildirim from anon;
grant select, insert, update, delete on servisler, servis_rehberleri, servis_ogrencileri to authenticated;
grant select on servis_yoklama, servis_gonderim, servis_veli_bildirim to authenticated;

-- ---------- Bildirim ----------
-- Bildirim türü: bağlantısı servis sayfası olanlar "servis" (gövde 0099'daki son tanım, yalnız bir satır eklendi)
create or replace function notification_type(p_text text, p_link jsonb) returns text language sql immutable as $$
  select case
    when p_text like 'Bursluluk%' then 'bursluluk'
    when p_text like 'Cumartesi etüdü%' then 'etut'
    when p_text like 'Öğretmen notu%' then 'not'
    when p_link ? 'event' then coalesce(p_link->>'kind', 'etkinlik')
    when p_link ? 'homework' then case when p_text like 'Yeni ödev%' then 'odev_yeni' when p_text like 'Ödev kontrol%' then 'odev_kontrol'
                                       when p_text like 'Ödev hatırlatma%' then 'odev_hatirlatma' else 'odev' end
    when p_link ? 'conversation' then 'mesaj'
    when p_link ? 'announcement' then 'duyuru'
    when p_link ? 'report' then 'rapor'
    when p_link ? 'meeting' or p_link->>'page' = 'gorusmeler' or p_link->>'tab' = 'gorusmeler' then 'gorusme'
    when p_link->>'page' = 'gorevler' or p_link->>'tab' = 'gorevler' then 'gorev'
    when p_link->>'tab' = 'notlar' then 'not'
    when p_link->>'page' = 'servis' then 'servis'
    when p_link->>'page' = 'okul' then 'devamsizlik'
    when p_link->>'page' in ('ozet', 'denemeler') then 'deneme'
    when p_link->>'page' = 'onaylar' then 'kayit'
    when p_link ? 'alarm' then 'sistem'
    else 'diger' end
$$;

-- Veliye/öğrenciye o anki duruma göre bildirir (gerekiyorsa "Düzeltme"); bildirilen durumu kaydeder.
create function servis_bildir(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare y servis_yoklama; s students; sv servisler; msg text; saat text;
begin
  select * into y from servis_yoklama where id = p_id for update;
  if y.id is null then return false; end if;
  select * into s from students where id = y.student_id;
  select * into sv from servisler where id = y.servis_id;
  saat := to_char(y.at at time zone 'Europe/Istanbul', 'HH24:MI');
  -- Bildirilen ile aynıysa bir şey yapma
  if y.bildirilen is not distinct from y.durum then return false; end if;
  if y.durum = 'bindi' then msg := s.full_name || ' servise bindi · ' || sv.ad || ' · ' || saat;
  elsif y.durum = 'teslim' then msg := s.full_name || ' servisle teslim edildi · ' || sv.ad || ' · ' || saat;
  elsif y.durum = 'ailesi_aldi' then msg := s.full_name || ' okuldan ailesi tarafından alındı · ' || saat;
  elsif y.bildirilen is not null then
    -- Önce bindi/teslim bildirildi, sonra değişti: düzeltme
    msg := 'Düzeltme: ' || s.full_name || case y.durum
      when 'binmedi' then ' bu sabah servise binmedi.'
      when 'ailesi_getirecek' then ' bu sabah servise binmedi; ailesi getirecek.'
      when 'baska_servis' then ' bugün başka servisle yolculuk ediyor.'
      when 'izinli' then ' bugün izinli.'
      when 'okulda_kaldi' then ' okulda kaldı; servise binmedi.'
      else ' servis kaydı değişti.' end;
  end if;
  if msg is null then return false; end if;
  if y.bildirilen is not null and y.durum in ('bindi', 'teslim', 'ailesi_aldi') then msg := 'Düzeltme: ' || msg; end if;
  perform notify_many(array(select parent_accounts(s.id)) || array(select student_accounts(s.id)), msg, jsonb_build_object('page', 'servis'));
  update servis_yoklama set bildirilen = y.durum where id = y.id;
  return true;
end $$;
revoke all on function servis_bildir(bigint) from public, anon, authenticated;

-- ---------- İşaretleme ----------
-- Rehber kendi servisinde bugün için işaretler (ev öğrencisi ya da misafir); rehber öğretmen / yönetici her gün için.
-- p_durum null: kaydı siler (işaret kaldırılır).
create function servis_isaretle(p_servis uuid, p_student uuid, p_tur text, p_durum text, p_not text default null, p_day date default null)
returns void language plpgsql security definer set search_path = public as $$
declare sv servisler; st students; v_day date := coalesce(p_day, tr_today()); yid bigint; gonderildi boolean;
begin
  if not (is_admin() or module_enabled('servis')) then raise exception 'Servis modülü kapalı.' using errcode = '42501'; end if;
  select * into sv from servisler where id = p_servis and school_id = my_school();
  if sv.id is null then raise exception 'Servis bulunamadı.' using errcode = '23503'; end if;
  if not (is_staff() or (is_teacher() and servis_rehberi_mi(p_servis))) then
    raise exception 'Bu servisin yoklamasını yalnız servis rehberi alır.' using errcode = '42501';
  end if;
  if v_day <> tr_today() and not is_staff() then raise exception 'Servis yoklaması yalnız bugün için alınır.' using errcode = '22023'; end if;
  select * into st from students where id = p_student and school_id = sv.school_id;
  if st.id is null then raise exception 'Öğrenci bulunamadı.' using errcode = '23503'; end if;
  if p_tur not in ('sabah', 'aksam') then raise exception 'Geçersiz yoklama.' using errcode = '22023'; end if;
  if p_durum is null then
    delete from servis_yoklama where student_id = p_student and day = v_day and tur = p_tur;
    return;
  end if;
  insert into servis_yoklama (school_id, student_id, day, tur, servis_id, durum, not_metni, isaretleyen, at)
  values (sv.school_id, p_student, v_day, p_tur, p_servis, p_durum, nullif(btrim(coalesce(p_not, '')), ''), auth.uid(), now())
  on conflict (student_id, day, tur) do update
    set servis_id = excluded.servis_id, durum = excluded.durum, not_metni = excluded.not_metni, isaretleyen = excluded.isaretleyen, at = now()
  returning id into yid;
  -- Sabah bildirimleri gönderimden sonra anında; çıkış bildirimleri her zaman anında
  gonderildi := p_tur = 'aksam' or exists (select 1 from servis_gonderim where servis_id = p_servis and day = v_day and tur = p_tur);
  if gonderildi then perform servis_bildir(yid); end if;
end $$;

-- Sabah "Yoklamayı gönder" / çıkış "Turu bitir": gönderim kaydı; sabah bekleyen "bindi" bildirimleri gider. Gönderilen bildirim sayısı.
create function servis_gonder(p_servis uuid, p_tur text, p_day date default null) returns int
language plpgsql security definer set search_path = public as $$
declare sv servisler; v_day date := coalesce(p_day, tr_today()); r record; n int := 0;
begin
  if not (is_admin() or module_enabled('servis')) then raise exception 'Servis modülü kapalı.' using errcode = '42501'; end if;
  select * into sv from servisler where id = p_servis and school_id = my_school();
  if sv.id is null then raise exception 'Servis bulunamadı.' using errcode = '23503'; end if;
  if not (is_staff() or (is_teacher() and servis_rehberi_mi(p_servis))) then
    raise exception 'Bu servisin yoklamasını yalnız servis rehberi alır.' using errcode = '42501';
  end if;
  if v_day <> tr_today() and not is_staff() then raise exception 'Servis yoklaması yalnız bugün için alınır.' using errcode = '22023'; end if;
  if p_tur not in ('sabah', 'aksam') then raise exception 'Geçersiz yoklama.' using errcode = '22023'; end if;
  insert into servis_gonderim (servis_id, day, tur, school_id, profile_id) values (p_servis, v_day, p_tur, sv.school_id, auth.uid())
  on conflict (servis_id, day, tur) do update set profile_id = excluded.profile_id, at = now();
  for r in select id from servis_yoklama where servis_id = p_servis and day = v_day and tur = p_tur and bildirilen is distinct from durum loop
    if servis_bildir(r.id) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Başka servisten öğrenci (misafir) aramak için: okulun öğrencileri ve ev servisleri (yalnız servis rehberi ve rehber öğretmen)
create function servis_ogrenci_ara(p_q text) returns table (id uuid, full_name text, class_name text, servis text)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name, coalesce(c.name, s.class_name), sv.ad
    from students s
    left join classes c on c.id = s.class_id
    left join servis_ogrencileri so on so.student_id = s.id
    left join servisler sv on sv.id = so.servis_id
   where s.school_id = my_school() and s.archived_at is null
     and (is_staff() or exists (select 1 from servis_rehberleri r where r.profile_id = auth.uid() and r.school_id = s.school_id))
     and char_length(btrim(coalesce(p_q, ''))) >= 2
     and lower(s.full_name) like '%' || lower(btrim(p_q)) || '%'
   order by s.full_name
   limit 20
$$;

-- Veli: önceden bildirim (bugün ya da önümüzdeki 14 gün). Servis rehberlerine bildirim gider.
create function servis_veli_bildir(p_student uuid, p_day date, p_tur text, p_durum text, p_not text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare st students; v_id uuid; rehberler uuid[]; msg text;
begin
  if not module_enabled('servis') then raise exception 'Servis modülü kapalı.' using errcode = '42501'; end if;
  if not is_parent_of(p_student) then raise exception 'Bu bildirimi yalnız öğrencinin velisi yapar.' using errcode = '42501'; end if;
  select * into st from students where id = p_student;
  if p_day < tr_today() or p_day > tr_today() + 14 then raise exception 'Bugün ya da önümüzdeki iki hafta için bildirilebilir.' using errcode = '22023'; end if;
  if p_tur not in ('sabah', 'aksam', 'ikisi') or p_durum not in ('binmeyecek', 'ailesi_alacak', 'baska_servis') then
    raise exception 'Geçersiz bildirim.' using errcode = '22023';
  end if;
  insert into servis_veli_bildirim (school_id, student_id, day, tur, durum, not_metni)
  values (st.school_id, p_student, p_day, p_tur, p_durum, nullif(btrim(coalesce(p_not, '')), ''))
  returning id into v_id;
  rehberler := array(select r.profile_id from servis_ogrencileri o join servis_rehberleri r on r.servis_id = o.servis_id where o.student_id = p_student);
  msg := 'Servis · veli bildirimi: ' || st.full_name || ' ' || to_char(p_day, 'DD.MM') || ' '
    || case p_tur when 'sabah' then 'sabah' when 'aksam' then 'okul çıkışı' else 'sabah ve okul çıkışı' end || ' '
    || case p_durum when 'binmeyecek' then 'servise binmeyecek.' when 'ailesi_alacak' then 'ailesi alacak.' else 'başka servisle yolculuk edecek.' end
    || coalesce(' Not: ' || nullif(btrim(coalesce(p_not, '')), ''), '');
  perform notify_many(rehberler, msg, jsonb_build_object('page', 'servis'));
  return v_id;
end $$;
create function servis_veli_bildirim_sil(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from servis_veli_bildirim where id = p_id and created_by = auth.uid() and day >= tr_today();
  if not found then raise exception 'Bildirim bulunamadı.' using errcode = '23503'; end if;
end $$;

-- Toplu kayıt (içe aktarma ve düzenleme): servisler adıyla eşleşir; verilen servislerin rehberleri ve öğrencileri yeniden yazılır.
-- p: [{ad, sira, rehberler:[profile_id], ogrenciler:[{student_id, durak}]}]. Yazılan servis sayısı.
create function servis_aktar(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare sch uuid := my_school(); x jsonb; o jsonb; v_id uuid; n int := 0; i int;
begin
  if not is_staff() then raise exception 'Servisleri rehber öğretmen ya da yönetici düzenler.' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'array' then raise exception 'Geçersiz veri.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(p) loop
    insert into servisler (school_id, ad, sira) values (sch, btrim(x->>'ad'), coalesce((x->>'sira')::int, 0))
    on conflict (school_id, ad) do update set sira = excluded.sira, aktif = true
    returning id into v_id;
    delete from servis_rehberleri where servis_id = v_id;
    insert into servis_rehberleri (servis_id, profile_id, school_id)
    select v_id, pr.id, sch from profiles pr
     where pr.id in (select (jsonb_array_elements_text(coalesce(x->'rehberler', '[]'::jsonb)))::uuid)
       and pr.school_id = sch and (has_role(pr.id, 'ogretmen') or has_role(pr.id, 'admin'))
    on conflict do nothing;
    delete from servis_ogrencileri where servis_id = v_id;
    i := 0;
    for o in select * from jsonb_array_elements(coalesce(x->'ogrenciler', '[]'::jsonb)) loop
      i := i + 1;
      insert into servis_ogrencileri (student_id, servis_id, school_id, durak, sira)
      select st.id, v_id, sch, nullif(left(btrim(coalesce(o->>'durak', '')), 120), ''), i
        from students st where st.id = (o->>'student_id')::uuid and st.school_id = sch
      on conflict (student_id) do update set servis_id = excluded.servis_id, durak = excluded.durak, sira = excluded.sira;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Günün servis listesi: rehber kendi servislerini, rehber öğretmen / yönetici (p_hepsi) bütün servisleri alır.
-- Her servis: rehberler, ev öğrencileri (durakla), o günün yoklaması (misafirler ve başka servise binen ev öğrencileri dahil),
-- gönderimler ve veli bildirimleri. Öğrenci adları buradan gelir (öğretmen öğrenci tablosunu sınıf dışı okuyamayabilir).
create function servis_gun(p_day date default null, p_hepsi boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  with gun as (select coalesce(p_day, tr_today()) d),
  sv as (
    select s.* from servisler s
     where s.school_id = my_school() and s.aktif and (is_admin() or module_enabled('servis'))
       and ((p_hepsi and is_staff()) or (is_teacher() and exists (select 1 from servis_rehberleri r where r.servis_id = s.id and r.profile_id = auth.uid())))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sv.id, 'ad', sv.ad, 'sira', sv.sira,
    'rehberler', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'ad', p.full_name) order by p.full_name)
                             from servis_rehberleri r join profiles p on p.id = r.profile_id where r.servis_id = sv.id), '[]'),
    'ogrenciler', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'ad', st.full_name, 'sinif', coalesce(c.name, st.class_name), 'durak', o.durak) order by o.sira, st.full_name)
                              from servis_ogrencileri o join students st on st.id = o.student_id left join classes c on c.id = st.class_id
                             where o.servis_id = sv.id and st.archived_at is null), '[]'),
    'yoklama', coalesce((select jsonb_agg(jsonb_build_object('student_id', y.student_id, 'ad', st.full_name, 'sinif', coalesce(c.name, st.class_name),
                              'tur', y.tur, 'durum', y.durum, 'servis_id', y.servis_id, 'servis', ys.ad, 'not', y.not_metni,
                              'at', y.at, 'kim', pr.full_name, 'bildirildi', y.bildirilen is not null))
                           from servis_yoklama y join students st on st.id = y.student_id left join classes c on c.id = st.class_id
                           join servisler ys on ys.id = y.servis_id left join profiles pr on pr.id = y.isaretleyen
                          where y.day = (select d from gun)
                            and (y.servis_id = sv.id or exists (select 1 from servis_ogrencileri o where o.student_id = y.student_id and o.servis_id = sv.id))), '[]'),
    'gonderim', coalesce((select jsonb_agg(jsonb_build_object('tur', g.tur, 'at', g.at, 'kim', pr.full_name))
                            from servis_gonderim g left join profiles pr on pr.id = g.profile_id where g.servis_id = sv.id and g.day = (select d from gun)), '[]'),
    'veli', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'student_id', b.student_id, 'tur', b.tur, 'durum', b.durum, 'not', b.not_metni) order by b.created_at)
                        from servis_veli_bildirim b join servis_ogrencileri o on o.student_id = b.student_id
                       where o.servis_id = sv.id and b.day = (select d from gun)), '[]')
  ) order by sv.sira, sv.ad), '[]')
  from sv
$$;

-- Veli / öğrenci: çocukların servisi, bugünkü yoklama ve önümüzdeki veli bildirimleri
create function servis_aile() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'student_id', st.id, 'ad', st.full_name, 'servis', sv.ad, 'durak', o.durak,
    'rehberler', coalesce((select jsonb_agg(p.full_name order by p.full_name) from servis_rehberleri r join profiles p on p.id = r.profile_id where r.servis_id = sv.id), '[]'),
    'bugun', coalesce((select jsonb_agg(jsonb_build_object('tur', y.tur, 'durum', y.durum, 'servis', ys.ad, 'at', y.at) order by y.tur desc)
                         from servis_yoklama y join servisler ys on ys.id = y.servis_id where y.student_id = st.id and y.day = tr_today()), '[]'),
    'bildirimler', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'day', b.day, 'tur', b.tur, 'durum', b.durum, 'not', b.not_metni, 'benim', b.created_by = auth.uid()) order by b.day)
                               from servis_veli_bildirim b where b.student_id = st.id and b.day >= tr_today()), '[]')
  ) order by st.full_name), '[]')
  from students st join servis_ogrencileri o on o.student_id = st.id join servisler sv on sv.id = o.servis_id
  where module_enabled('servis') and (is_parent_of(st.id) or is_student_self(st.id))
$$;

-- Rapor (rehber öğretmen / yönetici): tarih aralığındaki bütün servis yoklamaları (en çok 93 gün)
create function servis_rapor(p_bas date, p_bit date) returns table (
  day date, tur text, servis text, ogrenci text, sinif text, ev_servis text, durum text, not_metni text, isaretleyen text, saat timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Raporu rehber öğretmen ya da yönetici alır.' using errcode = '42501'; end if;
  if p_bit < p_bas or p_bit - p_bas > 93 then raise exception 'Tarih aralığı en çok 3 ay olabilir.' using errcode = '22023'; end if;
  return query
  select y.day, y.tur, sv.ad, st.full_name, coalesce(c.name, st.class_name), ev.ad, y.durum, y.not_metni, pr.full_name, y.at
    from servis_yoklama y join servisler sv on sv.id = y.servis_id join students st on st.id = y.student_id
    left join classes c on c.id = st.class_id
    left join servis_ogrencileri o on o.student_id = y.student_id left join servisler ev on ev.id = o.servis_id
    left join profiles pr on pr.id = y.isaretleyen
   where y.school_id = my_school() and y.day between p_bas and p_bit
   order by y.day, y.tur desc, sv.sira, sv.ad, st.full_name;
end $$;

revoke all on function servis_gun(date, boolean), servis_aile(), servis_rapor(date, date) from public, anon;
grant execute on function servis_gun(date, boolean), servis_aile(), servis_rapor(date, date) to authenticated;

revoke all on function servis_isaretle(uuid, uuid, text, text, text, date), servis_gonder(uuid, text, date), servis_ogrenci_ara(text),
  servis_veli_bildir(uuid, date, text, text, text), servis_veli_bildirim_sil(uuid), servis_aktar(jsonb) from public, anon;
grant execute on function servis_isaretle(uuid, uuid, text, text, text, date), servis_gonder(uuid, text, date), servis_ogrenci_ara(text),
  servis_veli_bildir(uuid, date, text, text, text), servis_veli_bildirim_sil(uuid), servis_aktar(jsonb) to authenticated;

-- ---------- Okul yoklamasıyla tek bildirim ----------
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
-- İlk "gelmedi" bildirimi: o sabah servise binmediyse tek cümlede söylenir
select pg_temp.patch_function('yoklama_bildir(uuid,date)',
  $x$case cur when 'devamsiz' then 'okula gelmedi.' else 'okula geç geldi.' end;$x$,
  $x$case cur when 'devamsiz' then case when exists (select 1 from servis_yoklama sy where sy.student_id = p_student and sy.day = p_day
                                                             and sy.tur = 'sabah' and sy.durum = 'binmedi')
                                         then 'servise binmedi ve okula gelmedi.' else 'okula gelmedi.' end
                 else 'okula geç geldi.' end;$x$);
