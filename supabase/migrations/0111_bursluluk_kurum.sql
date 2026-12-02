-- Bursluluk 3.0: düzenleyen kurum (ad, logo, adres, ayrı başvuru adresi, takip kodu öneki), isteğe bağlı tanıtım rızası,
-- "bizi nereden duydunuz", bekleme listesi (yedek), salonlar ve otomatik dağıtım, sınav günü girişi (QR / kod),
-- sonuç ve burs baremi, sonucun takip koduyla gösterilmesi, kayıt takibi ve süre dolunca otomatik silme.
-- Yalnız ekleme: tablo/sütun düşürmez, mevcut başvuruları değiştirmez. Eski davranış korunur: kurum alanları boşsa okulun
-- adı, öneki BK, başvuru adresi /bursluluk; bekleme listesi, rıza ve kaynak sorusu sınavda açılmadıkça görünmez.
-- Yeniden tanımlanan fonksiyonların gövdesi 0021'den alınmıştır (en son tanım).

-- ---------- Sınav: kurum, form seçenekleri, sonuç ----------
alter table scholarship_exams add column if not exists org_name text;
alter table scholarship_exams add column if not exists org_logo text;
alter table scholarship_exams add column if not exists org_address text;
alter table scholarship_exams add column if not exists org_phone text;
alter table scholarship_exams add column if not exists page_slug text;
alter table scholarship_exams add column if not exists code_prefix text not null default 'BK';
alter table scholarship_exams add column if not exists marketing_consent boolean not null default false;
alter table scholarship_exams add column if not exists ask_source boolean not null default false;
alter table scholarship_exams add column if not exists waitlist boolean not null default false;
alter table scholarship_exams add column if not exists rules text;
alter table scholarship_exams add column if not exists result_date date;
alter table scholarship_exams add column if not exists results_published boolean not null default false;
alter table scholarship_exams add column if not exists enroll_until date;
alter table scholarship_exams add column if not exists base_rate smallint;
alter table scholarship_exams add column if not exists barem jsonb not null default '[]'::jsonb;
alter table scholarship_exams add column if not exists retention_months smallint not null default 6;

-- Barem ve salon listesi biçim denetimi (tablo denetiminde kullanılır; yalnız biçim, veri okumaz)
create or replace function sch_barem_ok(b jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(b) = 'array' and jsonb_array_length(b) <= 20 and not exists (
    select 1 from jsonb_array_elements(b) x
     where jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'min') <> 'number' or jsonb_typeof(x->'rate') <> 'number'
        or (x->>'min')::numeric not between 0 and 1000 or (x->>'rate')::numeric not between 1 and 100
        or (x->>'rate')::numeric <> trunc((x->>'rate')::numeric))
$$;
create or replace function sch_halls_ok(h jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(h) = 'array' and jsonb_array_length(h) <= 60 and not exists (
    select 1 from jsonb_array_elements(h) x
     where jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'name') <> 'string' or length(btrim(x->>'name')) not between 1 and 60
        or jsonb_typeof(x->'capacity') <> 'number' or (x->>'capacity')::numeric not between 0 and 500
        or (x ? 'proctor' and (jsonb_typeof(x->'proctor') not in ('string', 'null') or length(x->>'proctor') > 80))
        or (x ? 'note' and (jsonb_typeof(x->'note') not in ('string', 'null') or length(x->>'note') > 120)))
    and (select count(distinct x->>'name') = count(*) from jsonb_array_elements(h) x)
$$;

do $$ begin
  alter table scholarship_exams add constraint sch_exam_org_name check (org_name is null or length(btrim(org_name)) between 3 and 120);
  -- Yalnız PNG/JPEG/WebP (SVG içinde betik olabilir); arayüz logoyu PNG'ye çevirir
  alter table scholarship_exams add constraint sch_exam_org_logo
    check (org_logo is null or (org_logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$' and length(org_logo) <= 200000));
  alter table scholarship_exams add constraint sch_exam_org_address check (org_address is null or length(org_address) <= 200);
  alter table scholarship_exams add constraint sch_exam_org_phone check (org_phone is null or length(org_phone) <= 80);
  alter table scholarship_exams add constraint sch_exam_page_slug check (page_slug is null or (page_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(page_slug) <= 40));
  alter table scholarship_exams add constraint sch_exam_code_prefix check (code_prefix ~ '^[A-Z]{2,3}$');
  alter table scholarship_exams add constraint sch_exam_rules check (rules is null or length(rules) <= 2000);
  alter table scholarship_exams add constraint sch_exam_base_rate check (base_rate is null or base_rate between 0 and 100);
  alter table scholarship_exams add constraint sch_exam_barem check (sch_barem_ok(barem));
  alter table scholarship_exams add constraint sch_exam_retention check (retention_months between 1 and 36);
  alter table scholarship_exams add constraint sch_exam_result_date check (result_date is null or result_date >= exam_date);
exception when duplicate_object then null; end $$;
create unique index if not exists sch_exam_page on scholarship_exams (school_id, page_slug) where page_slug is not null;

-- ---------- Seans: salonlar ----------
alter table scholarship_sessions add column if not exists halls jsonb not null default '[]'::jsonb;
do $$ begin
  alter table scholarship_sessions add constraint sch_session_halls check (sch_halls_ok(halls));
exception when duplicate_object then null; end $$;

-- ---------- Başvuru: rıza, kaynak, yedek, giriş, sonuç, kayıt takibi ----------
alter table scholarship_applications add column if not exists marketing_consent boolean not null default false;
alter table scholarship_applications add column if not exists marketing_consent_at timestamptz;
alter table scholarship_applications add column if not exists marketing_consent_version text;
alter table scholarship_applications add column if not exists heard_from text;
alter table scholarship_applications add column if not exists waitlisted_at timestamptz;
alter table scholarship_applications add column if not exists checked_in_at timestamptz;
alter table scholarship_applications add column if not exists checked_in_by uuid references profiles(id) on delete set null;
alter table scholarship_applications add column if not exists score numeric(7,3);
alter table scholarship_applications add column if not exists correct smallint;
alter table scholarship_applications add column if not exists wrong smallint;
alter table scholarship_applications add column if not exists blank smallint;
alter table scholarship_applications add column if not exists rate smallint;
alter table scholarship_applications add column if not exists rate_manual boolean not null default false;
alter table scholarship_applications add column if not exists followup text;
alter table scholarship_applications add column if not exists followup_note text;
alter table scholarship_applications add column if not exists followup_at timestamptz;
alter table scholarship_applications add column if not exists enrolled_student_id uuid references students(id) on delete set null;

alter table scholarship_applications drop constraint if exists scholarship_applications_status_check;
do $$ begin
  alter table scholarship_applications add constraint scholarship_applications_status_check
    check (status in ('bekliyor', 'onaylandi', 'reddedildi', 'iptal', 'yedek'));
  alter table scholarship_applications add constraint sch_app_heard_from
    check (heard_from is null or heard_from in ('instagram', 'facebook', 'whatsapp', 'afis', 'okul', 'tavsiye', 'internet', 'diger'));
  alter table scholarship_applications add constraint sch_app_mconsent_version check (marketing_consent_version is null or length(marketing_consent_version) <= 40);
  alter table scholarship_applications add constraint sch_app_score check (score is null or score between 0 and 1000);
  alter table scholarship_applications add constraint sch_app_counts check ((correct is null or correct between 0 and 500) and (wrong is null or wrong between 0 and 500) and (blank is null or blank between 0 and 500));
  alter table scholarship_applications add constraint sch_app_rate check (rate is null or rate between 0 and 100);
  alter table scholarship_applications add constraint sch_app_followup check (followup is null or followup in ('aranacak', 'arandi', 'gorusme', 'kayit', 'vazgecti'));
  alter table scholarship_applications add constraint sch_app_followup_note check (followup_note is null or length(followup_note) <= 300);
exception when duplicate_object then null; end $$;
create index if not exists sch_app_waitlist on scholarship_applications (session_id, grade, waitlisted_at) where status = 'yedek';

-- ---------- Takip kodu: sınavın öneki ----------
create or replace function sch_tracking_code(p_prefix text) returns text language plpgsql volatile set search_path = public as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(8); c text := ''; i int;
begin
  for i in 0..7 loop c := c || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return coalesce(p_prefix, 'BK') || '-' || substr(c, 1, 4) || '-' || substr(c, 5, 4);
end $$;
revoke all on function sch_tracking_code(text) from public, anon, authenticated;

-- Kontenjan (0021'den): kod sınavın önekiyle üretilir; "yedek" kontenjanı doldurmaz.
create or replace function sch_app_capacity() returns trigger language plpgsql security definer set search_path = public as $$
declare q scholarship_session_quotas; s scholarship_sessions; used int; v_prefix text;
begin
  if tg_op = 'INSERT' and new.tracking_code is null then
    select code_prefix into v_prefix from scholarship_exams where id = new.exam_id;
    loop
      new.tracking_code := sch_tracking_code(v_prefix);
      exit when not exists (select 1 from scholarship_applications where tracking_code = new.tracking_code);
    end loop;
  end if;
  if new.status = 'yedek' and new.waitlisted_at is null then new.waitlisted_at := now(); end if;
  if new.session_id is null or new.status not in ('bekliyor', 'onaylandi') then return new; end if;
  if tg_op = 'UPDATE' and new.session_id is not distinct from old.session_id and new.grade = old.grade
     and old.status in ('bekliyor', 'onaylandi') then
    return new; -- yer değişmedi
  end if;
  select * into s from scholarship_sessions where id = new.session_id;
  if s.id is null or s.exam_id <> new.exam_id then raise exception 'Seans bu sınava ait değil.' using errcode = '22023'; end if;
  select * into q from scholarship_session_quotas where session_id = new.session_id and grade = new.grade for update;
  if q.id is null or not q.enabled then
    raise exception 'Bu seans seçilen sınıf seviyesine açık değil.' using errcode = '22023';
  end if;
  select count(*) into used from scholarship_applications
   where session_id = new.session_id and grade = new.grade and status in ('bekliyor', 'onaylandi') and id <> new.id;
  if used >= q.capacity then raise exception 'Bu seans için kontenjan doldu.' using errcode = '22023'; end if;
  new.session_time := s.starts_at; -- eski ekranlar ve bildirim için
  return new;
end $$;

-- ---------- Bekleme listesi: yer açılınca sıradaki yedek "bekliyor"a geçer ----------
create or replace function sch_promote(p_session uuid, p_grade int) returns int
language plpgsql security definer set search_path = public as $$
declare q scholarship_session_quotas; e scholarship_exams; used int; n int := 0; nxt scholarship_applications;
begin
  if p_session is null or p_grade is null then return 0; end if;
  select x.* into e from scholarship_exams x join scholarship_sessions s on s.exam_id = x.id where s.id = p_session;
  if e.id is null or not e.waitlist then return 0; end if;
  select * into q from scholarship_session_quotas where session_id = p_session and grade = p_grade for update;
  if q.id is null or not q.enabled then return 0; end if;
  loop
    select count(*) into used from scholarship_applications where session_id = p_session and grade = p_grade and status in ('bekliyor', 'onaylandi');
    exit when used >= q.capacity;
    -- Sınav geneli üst sınır (eski alan) de aşılmaz
    exit when e.quota is not null and (select count(*) from scholarship_applications x where x.exam_id = e.id and x.status in ('bekliyor', 'onaylandi')) >= e.quota;
    select * into nxt from scholarship_applications where session_id = p_session and grade = p_grade and status = 'yedek'
     order by waitlisted_at, created_at limit 1 for update skip locked;
    exit when nxt.id is null;
    update scholarship_applications set status = 'bekliyor' where id = nxt.id;
    n := n + 1;
    perform notify_many(array(select admin_accounts(e.school_id)),
      'Bursluluk: yedek listeden yer açıldı · ' || nxt.student_name || ' (' || nxt.grade || '. sınıf) · ' || e.name,
      jsonb_build_object('page', 'yonetim', 'tab', 'bursluluk'));
  end loop;
  return n;
end $$;
revoke all on function sch_promote(uuid, int) from public, anon, authenticated;

create or replace function sch_app_promote() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.status in ('bekliyor', 'onaylandi')
     and (tg_op = 'DELETE' or new.status not in ('bekliyor', 'onaylandi') or new.session_id is distinct from old.session_id or new.grade <> old.grade) then
    perform sch_promote(old.session_id, old.grade);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.status = 'yedek' then
    perform sch_promote(new.session_id, new.grade);
  end if;
  return null;
end $$;
drop trigger if exists sch_app_promote on scholarship_applications;
create trigger sch_app_promote after insert or update of status, session_id, grade or delete on scholarship_applications
  for each row execute function sch_app_promote();

-- Kontenjan artırılınca yedekler ilerler
create or replace function sch_quota_promote() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform sch_promote(new.session_id, new.grade);
  return null;
end $$;
drop trigger if exists sch_quota_promote on scholarship_session_quotas;
create trigger sch_quota_promote after insert or update of capacity, enabled on scholarship_session_quotas
  for each row execute function sch_quota_promote();

-- ---------- Herkese açık: açık sınavlar (başvuru adresine göre) ----------
-- Eski tek parametreli sürüm kaldırılır: iki parametreli (varsayılanlı) sürümle aynı çağrı belirsiz olurdu (veri değil, fonksiyon).
drop function if exists public_scholarship_exams(text);
create or replace function public_scholarship_exams(p_slug text, p_page text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'exam_date', e.exam_date, 'starts_at', e.starts_at,
           'ends_at', e.ends_at, 'grades', e.grades, 'location', e.location, 'description', e.description, 'apply_until', e.apply_until,
           'full', e.quota is not null and (select count(*) from scholarship_applications a where a.exam_id = e.id and a.status in ('bekliyor', 'onaylandi')) >= e.quota,
           'sessions', sch_sessions_json(e.id),
           'org', jsonb_build_object('name', coalesce(e.org_name, s.name), 'logo', e.org_logo, 'address', e.org_address, 'phone', e.org_phone, 'school', e.org_name is null),
           'marketing_consent', e.marketing_consent, 'ask_source', e.ask_source, 'waitlist', e.waitlist)
         order by e.exam_date), '[]'::jsonb)
  from scholarship_exams e join schools s on s.id = e.school_id
  where s.slug = p_slug and e.active and e.applications_open
    and e.page_slug is not distinct from nullif(btrim(lower(coalesce(p_page, ''))), '')
    and (school_setting(s.id, 'modul.bursluluk'))::text::boolean and (school_setting(s.id, 'bursluluk.basvuru_acik'))::text::boolean
    and (now() at time zone 'Europe/Istanbul')::date between e.apply_from and e.apply_until
$$;
revoke all on function public_scholarship_exams(text, text) from public;
grant execute on function public_scholarship_exams(text, text) to anon, authenticated;

-- Başvuru adresinin başlığı (sınav kapalıyken de kurum adı görünsün)
create or replace function public_scholarship_page(p_slug text, p_page text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', coalesce(e.org_name, s.name), 'logo', e.org_logo, 'address', e.org_address, 'phone', e.org_phone, 'school', e.org_name is null)
  from scholarship_exams e join schools s on s.id = e.school_id
  where s.slug = p_slug and e.page_slug = nullif(btrim(lower(coalesce(p_page, ''))), '') and e.active
    and (school_setting(s.id, 'modul.bursluluk'))::text::boolean
  order by e.exam_date desc limit 1
$$;
revoke all on function public_scholarship_page(text, text) from public;
grant execute on function public_scholarship_page(text, text) to anon, authenticated;

-- ---------- Başvuru (0021'den): tanıtım rızası, kaynak, bekleme listesi ----------
create or replace function apply_scholarship(p_slug text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e scholarship_exams; s schools; ses scholarship_sessions; a scholarship_applications; n int; q scholarship_session_quotas;
  today date := (now() at time zone 'Europe/Istanbul')::date;
  v_name text := btrim(regexp_replace(coalesce(p->>'student_name', ''), '\s+', ' ', 'g'));
  v_parent text := btrim(regexp_replace(coalesce(p->>'parent_name', ''), '\s+', ' ', 'g'));
  v_phone text := btrim(coalesce(p->>'phone', ''));
  v_digits text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(p->>'email', ''))), '');
  v_grade int; v_session uuid; v_status text := 'bekliyor'; v_mc boolean := false; v_heard text; v_pos int;
begin
  select * into s from schools where slug = p_slug;
  begin select * into e from scholarship_exams where id = (p->>'exam_id')::uuid and school_id = s.id;
  exception when others then e := null; end;
  if s.id is null or e.id is null or not e.active or not e.applications_open
     or not (school_setting(s.id, 'modul.bursluluk'))::text::boolean or not (school_setting(s.id, 'bursluluk.basvuru_acik'))::text::boolean then
    raise exception 'Bu sınav için başvuru alınmıyor.' using errcode = '22023';
  end if;
  if today < e.apply_from or today > e.apply_until then raise exception 'Başvuru tarihleri dışında.' using errcode = '22023'; end if;
  perform sch_rate_hit(s.id, 'basvuru', 30, interval '1 hour');
  if coalesce(p->>'consent_version', '') = '' then raise exception 'Aydınlatma metni onaylanmalı.' using errcode = '22023'; end if;
  begin v_grade := (p->>'grade')::int; exception when others then v_grade := null; end;
  if v_grade is null or not (v_grade = any(e.grades)) then raise exception 'Bu sınav seçilen sınıf seviyesi için değil.' using errcode = '22023'; end if;
  if length(v_name) < 3 or length(v_name) > 80 or length(v_parent) < 3 or length(v_parent) > 80 then
    raise exception 'Öğrenci ve veli adını yaz.' using errcode = '22023';
  end if;
  if length(v_digits) < 10 or length(v_digits) > 13 then raise exception 'Telefon numarası geçersiz.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'E-posta geçersiz.' using errcode = '22023'; end if;
  -- Tanıtım rızası yalnız sınavda soruluyorsa ve sürümüyle birlikte gelirse kaydedilir; başvuru buna bağlı değildir
  v_mc := e.marketing_consent and coalesce((p->>'marketing_consent')::boolean, false) and coalesce(p->>'marketing_consent_version', '') <> '';
  v_heard := case when e.ask_source then nullif(p->>'heard_from', '') end;
  if v_heard is not null and v_heard not in ('instagram', 'facebook', 'whatsapp', 'afis', 'okul', 'tavsiye', 'internet', 'diger') then v_heard := null; end if;
  -- Seans: sınavda tanımlı ve etkin seanslardan biri seçilmeli
  if not exists (select 1 from scholarship_sessions where exam_id = e.id and active) then
    raise exception 'Bu sınav için henüz seans tanımlanmamış.' using errcode = '22023';
  end if;
  begin v_session := (p->>'session_id')::uuid; exception when others then v_session := null; end;
  select * into ses from scholarship_sessions where id = v_session and exam_id = e.id and active;
  if ses.id is null then raise exception 'Seans seç.' using errcode = '22023'; end if;
  -- Kötüye kullanım: aynı telefondan son 1 saatte en fazla 5 başvuru; sınav başına dakikada en fazla 30
  select count(*) into n from scholarship_applications where regexp_replace(phone, '\D', '', 'g') = v_digits and created_at > now() - interval '1 hour';
  if n >= 5 then raise exception 'Çok fazla başvuru yapıldı; biraz sonra tekrar dene.' using errcode = '54000'; end if;
  select count(*) into n from scholarship_applications where exam_id = e.id and created_at > now() - interval '1 minute';
  if n >= 30 then raise exception 'Şu an çok yoğun; birkaç dakika sonra tekrar dene.' using errcode = '54000'; end if;
  -- Aynı öğrenci (ad + telefon) aynı sınava bir kez — seans farklı olsa da
  if exists (select 1 from scholarship_applications x where x.exam_id = e.id and lower(x.student_name) = lower(v_name)
             and regexp_replace(x.phone, '\D', '', 'g') = v_digits and x.status <> 'iptal') then
    raise exception 'Bu öğrenci için bu sınava zaten başvuru yapılmış.' using errcode = '23505';
  end if;
  -- Sınav geneli üst sınır (eski alan, isteğe bağlı): sınav satırı kilitlenerek sayılır
  if e.quota is not null then
    perform 1 from scholarship_exams where id = e.id for update;
    if (select count(*) from scholarship_applications x where x.exam_id = e.id and x.status in ('bekliyor', 'onaylandi')) >= e.quota then
      raise exception 'Kontenjan doldu.' using errcode = '22023';
    end if;
  end if;
  -- Bekleme listesi: seans × sınıf satırı kilitlenip sayılır; doluysa ve sınavda yedek açıksa "yedek" olarak alınır
  if e.waitlist then
    select * into q from scholarship_session_quotas where session_id = ses.id and grade = v_grade for update;
    if q.id is not null and q.enabled and (select count(*) from scholarship_applications x where x.session_id = ses.id and x.grade = v_grade
                                             and x.status in ('bekliyor', 'onaylandi')) >= q.capacity then
      v_status := 'yedek';
    end if;
  end if;
  -- Seans × sınıf kontenjanı sch_app_capacity tetikleyicisinde (kilitli)
  insert into scholarship_applications (exam_id, school_id, session_id, student_name, grade, current_school, parent_name, phone, email,
                                        consent_version, source, status, marketing_consent, marketing_consent_at, marketing_consent_version, heard_from)
  values (e.id, s.id, ses.id, v_name, v_grade, nullif(btrim(coalesce(p->>'current_school', '')), ''), v_parent, v_phone, v_email,
          left(p->>'consent_version', 40), 'form', v_status, v_mc, case when v_mc then now() end,
          case when v_mc then left(p->>'marketing_consent_version', 40) end, v_heard)
  returning * into a;
  if a.status = 'yedek' then
    select count(*) into v_pos from scholarship_applications x where x.session_id = a.session_id and x.grade = a.grade and x.status = 'yedek'
       and (x.waitlisted_at, x.created_at) <= (a.waitlisted_at, a.created_at);
  end if;
  perform notify_many(array(select admin_accounts(s.id)), 'Bursluluk başvurusu' || case when a.status = 'yedek' then ' (yedek)' else '' end || ': '
                      || v_name || ' (' || v_grade || '. sınıf) · ' || e.name,
                      jsonb_build_object('page', 'yonetim', 'tab', 'bursluluk'));
  return jsonb_build_object('code', a.code, 'tracking_code', a.tracking_code, 'exam', e.name, 'exam_date', e.exam_date,
    'student_name', a.student_name, 'grade', a.grade, 'status', a.status, 'waitlist_position', v_pos,
    'session', jsonb_build_object('name', ses.name, 'date', ses.session_date, 'starts_at', ses.starts_at, 'ends_at', ses.ends_at, 'location', coalesce(ses.location, e.location)));
end $$;
revoke all on function apply_scholarship(text, jsonb) from public;
grant execute on function apply_scholarship(text, jsonb) to anon, authenticated;

-- ---------- Takip (0021'den): önek sınava göre değişebilir ----------
-- Kod, önekli ("KK-7K4P-92MX") ya da öneksiz ("7K4P92MX") yazılabilir; harf ve rakam dışındakiler yok sayılır.
create or replace function sch_find(p_slug text, p_code text) returns scholarship_applications
language plpgsql security definer set search_path = public as $$
declare s schools; a scholarship_applications; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into s from schools where slug = p_slug;
  if s.id is null then return null; end if;
  perform sch_rate_hit(s.id, 'takip', 20, interval '10 minutes');
  if length(c) < 8 or length(c) > 11 or not (school_setting(s.id, 'modul.bursluluk'))::text::boolean then return null; end if;
  if length(c) > 8 then
    select * into a from scholarship_applications
     where school_id = s.id and tracking_code = substr(c, 1, length(c) - 8) || '-' || substr(c, length(c) - 7, 4) || '-' || right(c, 4);
  else
    select * into a from scholarship_applications
     where school_id = s.id and tracking_code like '%-' || substr(c, 1, 4) || '-' || substr(c, 5, 4);
  end if;
  return a;
end $$;
revoke all on function sch_find(text, text) from public, anon, authenticated;

-- Burs oranı: baremde puanın girdiği en yüksek oran; sınava girdiyse en az taban oran
create or replace function sch_barem_rate(e scholarship_exams, p_score numeric, p_attended boolean) returns smallint
language sql immutable as $$
  select nullif(greatest(
           case when p_attended then coalesce(e.base_rate, 0) else 0 end,
           coalesce((select max((b->>'rate')::int) from jsonb_array_elements(e.barem) b
                     where p_score is not null and p_score >= (b->>'min')::numeric), 0)), 0)::smallint
$$;

create or replace function sch_view(a scholarship_applications) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e scholarship_exams; ses scholarship_sessions; sc schools; today date := (now() at time zone 'Europe/Istanbul')::date; can boolean;
        v_pos int; v_res boolean; v_hall jsonb;
begin
  select * into e from scholarship_exams where id = a.exam_id;
  select * into ses from scholarship_sessions where id = a.session_id;
  select * into sc from schools where id = a.school_id;
  can := e.self_edit and e.edit_until is not null and today <= e.edit_until and a.status in ('bekliyor', 'onaylandi', 'yedek') and e.active;
  if a.status = 'yedek' then
    select count(*) into v_pos from scholarship_applications x where x.session_id = a.session_id and x.grade = a.grade and x.status = 'yedek'
       and (x.waitlisted_at, x.created_at) <= (a.waitlisted_at, a.created_at);
  end if;
  v_res := e.results_published and (e.result_date is null or today >= e.result_date) and a.status in ('bekliyor', 'onaylandi')
           and (a.score is not null or a.rate is not null or a.checked_in_at is not null);
  select h into v_hall from jsonb_array_elements(coalesce(ses.halls, '[]'::jsonb)) h where h->>'name' = a.hall limit 1;
  return jsonb_build_object(
    'tracking_code', a.tracking_code, 'student_name', a.student_name, 'grade', a.grade, 'current_school', a.current_school,
    'parent_name', a.parent_name, 'phone_masked', sch_mask_phone(a.phone), 'email_masked', sch_mask_email(a.email),
    'exam', e.name, 'exam_date', e.exam_date, 'location', coalesce(ses.location, e.location),
    'session', case when ses.id is null then null else jsonb_build_object('id', ses.id, 'name', ses.name, 'date', ses.session_date,
                 'starts_at', ses.starts_at, 'ends_at', ses.ends_at) end,
    'hall', a.hall, 'hall_note', v_hall->>'note', 'status', a.status, 'created_at', a.created_at, 'waitlist_position', v_pos,
    'grades', e.grades, 'edit_until', e.edit_until, 'can_edit', can,
    'edit_fields', case when can then (case when a.status = 'yedek' then '[]'::jsonb else to_jsonb(e.edit_fields) end) else '[]'::jsonb end,
    'sessions', case when can and a.status <> 'yedek' and 'session' = any(e.edit_fields) then sch_sessions_json(e.id, a.id) else '[]'::jsonb end,
    'org', jsonb_build_object('name', coalesce(e.org_name, sc.name), 'logo', e.org_logo, 'address', e.org_address, 'phone', e.org_phone, 'school', e.org_name is null),
    'rules', e.rules, 'result_date', e.result_date,
    'result', case when v_res then jsonb_build_object('score', a.score, 'correct', a.correct, 'wrong', a.wrong, 'blank', a.blank,
                 'rate', a.rate, 'attended', a.checked_in_at is not null or a.score is not null, 'enroll_until', e.enroll_until) end);
end $$;
revoke all on function sch_view(scholarship_applications) from public, anon, authenticated;

-- Başvuranın düzenlemesi (0021'den): yedek yalnız iptal edebilir
create or replace function edit_scholarship(p_slug text, p_code text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a scholarship_applications := sch_find(p_slug, p_code); e scholarship_exams; f text[];
  today date := (now() at time zone 'Europe/Istanbul')::date;
  v_name text; v_parent text; v_phone text; v_digits text; v_email text; v_grade int; v_session uuid; v_school text;
begin
  if a.id is null then return jsonb_build_object('error', 'Başvuru bulunamadı.'); end if;
  select * into a from scholarship_applications where id = a.id for update;
  select * into e from scholarship_exams where id = a.exam_id;
  if not (e.self_edit and e.active and e.edit_until is not null and today <= e.edit_until) then
    raise exception 'Düzenleme süresi sona ermiştir.' using errcode = '22023';
  end if;
  if a.status not in ('bekliyor', 'onaylandi', 'yedek') then raise exception 'Bu başvuru düzenlenemez.' using errcode = '22023'; end if;
  perform sch_rate_hit(a.school_id, 'duzenle', 10, interval '1 hour');
  f := e.edit_fields;

  if coalesce((p->>'cancel')::boolean, false) then
    update scholarship_applications set status = 'iptal', self_edited_at = now() where id = a.id returning * into a;
    return sch_view(a);
  end if;
  if a.status = 'yedek' then raise exception 'Yedek listedeki başvuru yalnız iptal edilebilir.' using errcode = '22023'; end if;

  v_name := case when 'student_name' = any(f) and p ? 'student_name' then btrim(regexp_replace(p->>'student_name', '\s+', ' ', 'g')) else a.student_name end;
  v_parent := case when 'parent_name' = any(f) and p ? 'parent_name' then btrim(regexp_replace(p->>'parent_name', '\s+', ' ', 'g')) else a.parent_name end;
  v_school := case when 'current_school' = any(f) and p ? 'current_school' then nullif(btrim(p->>'current_school'), '') else a.current_school end;
  v_phone := case when 'phone' = any(f) and coalesce(p->>'phone', '') <> '' then btrim(p->>'phone') else a.phone end;
  v_email := case when 'email' = any(f) and p ? 'email' then nullif(lower(btrim(p->>'email')), '') else a.email end;
  begin
    v_grade := case when 'grade' = any(f) and p ? 'grade' then (p->>'grade')::int else a.grade end;
    v_session := case when 'session' = any(f) and p ? 'session_id' then (p->>'session_id')::uuid else a.session_id end;
  exception when others then raise exception 'Geçersiz değer.' using errcode = '22023';
  end;
  v_digits := regexp_replace(v_phone, '\D', '', 'g');
  if length(v_name) < 3 or length(v_name) > 80 or length(v_parent) < 3 or length(v_parent) > 80 then
    raise exception 'Öğrenci ve veli adını yaz.' using errcode = '22023';
  end if;
  if length(v_digits) < 10 or length(v_digits) > 13 then raise exception 'Telefon numarası geçersiz.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'E-posta geçersiz.' using errcode = '22023'; end if;
  if v_grade is null or not (v_grade = any(e.grades)) then raise exception 'Bu sınav seçilen sınıf seviyesi için değil.' using errcode = '22023'; end if;
  if v_session is not null and not exists (select 1 from scholarship_sessions where id = v_session and exam_id = e.id and active) then
    raise exception 'Seans seç.' using errcode = '22023';
  end if;
  if exists (select 1 from scholarship_applications x where x.exam_id = e.id and x.id <> a.id and x.status <> 'iptal'
             and lower(x.student_name) = lower(v_name) and regexp_replace(x.phone, '\D', '', 'g') = v_digits) then
    raise exception 'Bu öğrenci için bu sınava zaten başvuru yapılmış.' using errcode = '23505';
  end if;
  update scholarship_applications set student_name = v_name, parent_name = v_parent, current_school = v_school, phone = v_phone,
         email = v_email, grade = v_grade, session_id = v_session, self_edited_at = now()
   where id = a.id returning * into a;  -- kontenjan: sch_app_capacity (kilitli)
  return sch_view(a);
end $$;
revoke all on function edit_scholarship(text, text, jsonb) from public;
grant execute on function edit_scholarship(text, text, jsonb) to anon, authenticated;

-- ---------- Sınav günü girişi: görevli (okulun öğretmeni / yöneticisi) kodu ya da QR'ı okutur ----------
create or replace function sch_checkin(p_code text, p_undo boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a scholarship_applications; e scholarship_exams; ses scholarship_sessions; v_new boolean := false; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not is_teacher() then raise exception 'Bu işlem için okul görevlisi girişi gerekir.' using errcode = '42501'; end if;
  if length(c) between 10 and 11 then
    select * into a from scholarship_applications
     where school_id = my_school() and tracking_code = substr(c, 1, length(c) - 8) || '-' || substr(c, length(c) - 7, 4) || '-' || right(c, 4) for update;
  end if;
  if a.id is null then return jsonb_build_object('error', 'Başvuru bulunamadı.'); end if;
  select * into e from scholarship_exams where id = a.exam_id;
  select * into ses from scholarship_sessions where id = a.session_id;
  if a.status not in ('bekliyor', 'onaylandi') then
    return jsonb_build_object('error', case a.status when 'yedek' then 'Bu başvuru yedek listede; sınava girişi yok.' else 'Bu başvuru iptal edilmiş ya da reddedilmiş.' end,
                              'student_name', a.student_name, 'grade', a.grade);
  end if;
  if p_undo then
    if not is_admin() then raise exception 'Girişi yalnız yönetici geri alır.' using errcode = '42501'; end if;
    update scholarship_applications set checked_in_at = null, checked_in_by = null where id = a.id returning * into a;
  elsif a.checked_in_at is null then v_new := true;
    update scholarship_applications set checked_in_at = now(), checked_in_by = auth.uid() where id = a.id returning * into a;
  end if;
  return jsonb_build_object('id', a.id, 'student_name', a.student_name, 'grade', a.grade, 'exam', e.name, 'hall', a.hall,
    'session', case when ses.id is null then null else jsonb_build_object('name', ses.name, 'date', ses.session_date, 'starts_at', ses.starts_at, 'ends_at', ses.ends_at) end,
    'checked_in_at', a.checked_in_at, 'first', v_new, 'today', ses.session_date = (now() at time zone 'Europe/Istanbul')::date);
end $$;
revoke all on function sch_checkin(text, boolean) from public, anon;
grant execute on function sch_checkin(text, boolean) to authenticated;

-- ---------- Salon dağıtımı: tek işlemde (yönetici) ----------
create or replace function sch_assign_halls(p_session uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare ses scholarship_sessions; r jsonb; n int := 0;
begin
  if not is_admin() then raise exception 'Bu işlem için yönetici yetkisi ve iki adımlı doğrulama gerekir' using errcode = '42501'; end if;
  select * into ses from scholarship_sessions where id = p_session and school_id = my_school();
  if ses.id is null then raise exception 'Seans bulunamadı.' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Geçersiz liste.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if r->>'hall' is not null and length(r->>'hall') > 60 then raise exception 'Salon adı en fazla 60 karakter.' using errcode = '22023'; end if;
    update scholarship_applications set hall = nullif(btrim(r->>'hall'), '')
     where id = (r->>'id')::uuid and session_id = ses.id and school_id = ses.school_id;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function sch_assign_halls(uuid, jsonb) from public, anon;
grant execute on function sch_assign_halls(uuid, jsonb) to authenticated;

-- ---------- Sonuçlar: tek işlemde (yönetici); oran elle girilmediyse baremden ----------
create or replace function sch_save_results(p_exam uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare e scholarship_exams; r jsonb; n int := 0; a scholarship_applications; v_score numeric; v_manual boolean; v_rate int;
        v_correct smallint; v_wrong smallint; v_blank smallint;
begin
  if not is_admin() then raise exception 'Bu işlem için yönetici yetkisi ve iki adımlı doğrulama gerekir' using errcode = '42501'; end if;
  select * into e from scholarship_exams where id = p_exam and school_id = my_school();
  if e.id is null then raise exception 'Sınav bulunamadı.' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Geçersiz liste.' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'Bir seferde en fazla 5000 sonuç kaydedilir.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      select * into a from scholarship_applications where id = (r->>'id')::uuid and exam_id = e.id for update;
    exception when others then raise exception 'Geçersiz başvuru.' using errcode = '22023';
    end;
    if a.id is null then continue; end if;
    begin
      v_score := nullif(r->>'score', '')::numeric;
      v_correct := nullif(r->>'correct', '')::smallint; v_wrong := nullif(r->>'wrong', '')::smallint; v_blank := nullif(r->>'blank', '')::smallint;
      v_manual := coalesce((r->>'rate_manual')::boolean, false);
      v_rate := case when v_manual then nullif(r->>'rate', '')::int
                     else sch_barem_rate(e, v_score, a.checked_in_at is not null or v_score is not null) end;
    exception when others then raise exception '% için değer geçersiz.', a.student_name using errcode = '22023';
    end;
    if (v_score is not null and v_score not between 0 and 1000) or (v_rate is not null and v_rate not between 0 and 100)
       or least(v_correct, v_wrong, v_blank) < 0 or greatest(v_correct, v_wrong, v_blank) > 500 then
      raise exception '% için değer aralık dışında (puan 0–1000, oran 0–100).', a.student_name using errcode = '22023';
    end if;
    update scholarship_applications set score = v_score,
           correct = v_correct, wrong = v_wrong, blank = v_blank,
           rate = v_rate, rate_manual = v_manual,
           checked_in_at = case when v_score is not null and checked_in_at is null then now() else checked_in_at end,
           followup = case when v_score is not null and followup is null then 'aranacak' else followup end
     where id = a.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function sch_save_results(uuid, jsonb) from public, anon;
grant execute on function sch_save_results(uuid, jsonb) to authenticated;

-- Barem değişince elle girilmemiş oranlar yeniden hesaplanır
create or replace function sch_exam_rerate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.barem is distinct from old.barem or new.base_rate is distinct from old.base_rate then
    update scholarship_applications a set rate = sch_barem_rate(new, a.score, a.checked_in_at is not null or a.score is not null)
     where a.exam_id = new.id and not a.rate_manual and (a.score is not null or a.checked_in_at is not null);
  end if;
  return null;
end $$;
drop trigger if exists sch_exam_rerate on scholarship_exams;
create trigger sch_exam_rerate after update of barem, base_rate on scholarship_exams for each row execute function sch_exam_rerate();

-- Kayıt takibi alanı değişince zamanı
create or replace function sch_followup_at() returns trigger language plpgsql as $$
begin
  if new.followup is distinct from old.followup or new.followup_note is distinct from old.followup_note then new.followup_at := now(); end if;
  return new;
end $$;
drop trigger if exists sch_followup_at on scholarship_applications;
create trigger sch_followup_at before update of followup, followup_note on scholarship_applications for each row execute function sch_followup_at();

-- ---------- Otomatik silme: sınavdan "saklama süresi" kadar sonra, kayıt yaptırmayanlar ----------
-- Okulun kendi öğrencisi (student_id) ve kayıt yaptıran (followup = kayit / enrolled_student_id) silinmez.
-- Silinen başvurunun denetim kaydındaki kişisel bilgiler de silinir (yalnız bu başvurulara ait satırlar).
-- Yöneticilere giden "Bursluluk…" bildirimleri başvuranın adını taşır: 90 günden eskileri silinir (en kısa saklama süresi 1 ay
-- olsa da bildirim yalnız yöneticinin kendi listesindedir; başvuru kaydı kendi süresine göre silinir).
create index if not exists audit_log_bursluluk on audit_log (entity_id, created_at) where entity = 'scholarship_applications';
create or replace function sch_purge() returns int language plpgsql security definer set search_path = public as $$
declare ids uuid[]; today date := (now() at time zone 'Europe/Istanbul')::date;
begin
  delete from scholarship_rate where at < now() - interval '1 day';
  delete from notifications where text like 'Bursluluk%' and link->>'tab' = 'bursluluk' and created_at < now() - interval '90 days';
  -- Yöneticinin sildiği başvuru ya da sınavla birlikte silinenler: denetim kaydındaki kopya 30 gün sonra silinir
  delete from audit_log l where l.entity = 'scholarship_applications' and l.created_at < now() - interval '30 days'
     and not exists (select 1 from scholarship_applications a where a.id = l.entity_id);
  select coalesce(array_agg(a.id), '{}') into ids
    from scholarship_applications a join scholarship_exams e on e.id = a.exam_id
   where e.exam_date + make_interval(months => e.retention_months) < today
     and a.student_id is null and a.enrolled_student_id is null and a.followup is distinct from 'kayit';
  if cardinality(ids) = 0 then return 0; end if;
  delete from scholarship_applications where id = any(ids);
  delete from audit_log where entity = 'scholarship_applications' and entity_id = any(ids);
  return cardinality(ids);
end $$;
revoke all on function sch_purge() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule('bursluluk-silme');
exception when others then null; end $$;
select cron.schedule('bursluluk-silme', '40 3 * * *', $$select public.sch_purge()$$);

