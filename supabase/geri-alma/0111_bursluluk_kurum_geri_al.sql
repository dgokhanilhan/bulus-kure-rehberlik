-- 0111 geri alma: bursluluk kurum / yedek / giriş / sonuç / kayıt takibi / otomatik silme kaldırılır.
-- Fonksiyonlar 0021'deki hâline döner. DİKKAT: eklenen sütunlar (kurum, sonuç, kayıt takibi) düşürülür; bu alanlara girilmiş veri kaybolur.
-- "yedek" durumundaki başvurular "iptal" yapılır (eski durum listesinde yedek yok).
select cron.unschedule('bursluluk-silme') where exists (select 1 from cron.job where jobname = 'bursluluk-silme');
drop trigger if exists sch_app_promote on scholarship_applications;
drop trigger if exists sch_quota_promote on scholarship_session_quotas;
drop trigger if exists sch_exam_rerate on scholarship_exams;
drop trigger if exists sch_followup_at on scholarship_applications;
drop function if exists sch_app_promote();
drop function if exists sch_quota_promote();
drop function if exists sch_exam_rerate();
drop function if exists sch_followup_at();
drop function if exists sch_promote(uuid, int);
drop function if exists sch_purge();
drop function if exists sch_save_results(uuid, jsonb);
drop function if exists sch_assign_halls(uuid, jsonb);
drop function if exists sch_checkin(text, boolean);
drop function if exists sch_barem_rate(scholarship_exams, numeric, boolean);
drop function if exists public_scholarship_page(text, text);
drop function if exists public_scholarship_exams(text, text);
drop function if exists sch_tracking_code(text);

update scholarship_applications set status = 'iptal' where status = 'yedek';
alter table scholarship_applications drop constraint if exists scholarship_applications_status_check;
alter table scholarship_applications add constraint scholarship_applications_status_check
  check (status in ('bekliyor', 'onaylandi', 'reddedildi', 'iptal'));

create or replace function sch_app_capacity() returns trigger language plpgsql security definer set search_path = public as $$
declare q scholarship_session_quotas; s scholarship_sessions; used int;
begin
  if tg_op = 'INSERT' and new.tracking_code is null then
    loop
      new.tracking_code := sch_tracking_code();
      exit when not exists (select 1 from scholarship_applications where tracking_code = new.tracking_code);
    end loop;
  end if;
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

create or replace function public_scholarship_exams(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'exam_date', e.exam_date, 'starts_at', e.starts_at,
           'ends_at', e.ends_at, 'grades', e.grades, 'location', e.location, 'description', e.description, 'apply_until', e.apply_until,
           'full', e.quota is not null and (select count(*) from scholarship_applications a where a.exam_id = e.id and a.status in ('bekliyor', 'onaylandi')) >= e.quota,
           'sessions', sch_sessions_json(e.id))
         order by e.exam_date), '[]'::jsonb)
  from scholarship_exams e join schools s on s.id = e.school_id
  where s.slug = p_slug and e.active and e.applications_open
    and (school_setting(s.id, 'modul.bursluluk'))::text::boolean and (school_setting(s.id, 'bursluluk.basvuru_acik'))::text::boolean
    and (now() at time zone 'Europe/Istanbul')::date between e.apply_from and e.apply_until
$$;
revoke all on function public_scholarship_exams(text) from public;
grant execute on function public_scholarship_exams(text) to anon, authenticated;

create or replace function apply_scholarship(p_slug text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e scholarship_exams; s schools; ses scholarship_sessions; a scholarship_applications; n int;
  today date := (now() at time zone 'Europe/Istanbul')::date;
  v_name text := btrim(regexp_replace(coalesce(p->>'student_name', ''), '\s+', ' ', 'g'));
  v_parent text := btrim(regexp_replace(coalesce(p->>'parent_name', ''), '\s+', ' ', 'g'));
  v_phone text := btrim(coalesce(p->>'phone', ''));
  v_digits text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(p->>'email', ''))), '');
  v_grade int; v_session uuid;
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
  -- Seans × sınıf kontenjanı sch_app_capacity tetikleyicisinde (kilitli)
  insert into scholarship_applications (exam_id, school_id, session_id, student_name, grade, current_school, parent_name, phone, email, consent_version, source)
  values (e.id, s.id, ses.id, v_name, v_grade, nullif(btrim(coalesce(p->>'current_school', '')), ''), v_parent, v_phone, v_email,
          left(p->>'consent_version', 40), 'form')
  returning * into a;
  perform notify_many(array(select admin_accounts(s.id)), 'Bursluluk başvurusu: ' || v_name || ' (' || v_grade || '. sınıf) · ' || e.name,
                      jsonb_build_object('page', 'yonetim', 'tab', 'bursluluk'));
  return jsonb_build_object('code', a.code, 'tracking_code', a.tracking_code, 'exam', e.name, 'exam_date', e.exam_date,
    'student_name', a.student_name, 'grade', a.grade,
    'session', jsonb_build_object('name', ses.name, 'date', ses.session_date, 'starts_at', ses.starts_at, 'ends_at', ses.ends_at, 'location', ses.location));
end $$;
revoke all on function apply_scholarship(text, jsonb) from public;
grant execute on function apply_scholarship(text, jsonb) to anon, authenticated;

create or replace function sch_find(p_slug text, p_code text) returns scholarship_applications
language plpgsql security definer set search_path = public as $$
declare s schools; a scholarship_applications; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into s from schools where slug = p_slug;
  if s.id is null then return null; end if;
  perform sch_rate_hit(s.id, 'takip', 20, interval '10 minutes');
  if c like 'BK%' then c := substr(c, 3); end if;
  if length(c) <> 8 or not (school_setting(s.id, 'modul.bursluluk'))::text::boolean then return null; end if;
  select * into a from scholarship_applications
   where tracking_code = 'BK-' || substr(c, 1, 4) || '-' || substr(c, 5, 4) and school_id = s.id;
  return a;
end $$;
revoke all on function sch_find(text, text) from public, anon, authenticated;

create or replace function sch_view(a scholarship_applications) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e scholarship_exams; ses scholarship_sessions; today date := (now() at time zone 'Europe/Istanbul')::date; can boolean;
begin
  select * into e from scholarship_exams where id = a.exam_id;
  select * into ses from scholarship_sessions where id = a.session_id;
  can := e.self_edit and e.edit_until is not null and today <= e.edit_until and a.status in ('bekliyor', 'onaylandi') and e.active;
  return jsonb_build_object(
    'tracking_code', a.tracking_code, 'student_name', a.student_name, 'grade', a.grade, 'current_school', a.current_school,
    'parent_name', a.parent_name, 'phone_masked', sch_mask_phone(a.phone), 'email_masked', sch_mask_email(a.email),
    'exam', e.name, 'exam_date', e.exam_date, 'location', coalesce(ses.location, e.location),
    'session', case when ses.id is null then null else jsonb_build_object('id', ses.id, 'name', ses.name, 'date', ses.session_date,
                 'starts_at', ses.starts_at, 'ends_at', ses.ends_at) end,
    'hall', a.hall, 'status', a.status, 'created_at', a.created_at,
    'grades', e.grades, 'edit_until', e.edit_until, 'can_edit', can,
    'edit_fields', case when can then to_jsonb(e.edit_fields) else '[]'::jsonb end,
    'sessions', case when can and 'session' = any(e.edit_fields) then sch_sessions_json(e.id, a.id) else '[]'::jsonb end);
end $$;
revoke all on function sch_view(scholarship_applications) from public, anon, authenticated;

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
  if a.status not in ('bekliyor', 'onaylandi') then raise exception 'Bu başvuru düzenlenemez.' using errcode = '22023'; end if;
  perform sch_rate_hit(a.school_id, 'duzenle', 10, interval '1 hour');
  f := e.edit_fields;

  if coalesce((p->>'cancel')::boolean, false) then
    update scholarship_applications set status = 'iptal', self_edited_at = now() where id = a.id returning * into a;
    return sch_view(a);
  end if;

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

drop index if exists sch_app_waitlist;
drop index if exists sch_exam_page;
drop index if exists audit_log_bursluluk;
alter table scholarship_applications
  drop column if exists marketing_consent, drop column if exists marketing_consent_at, drop column if exists marketing_consent_version,
  drop column if exists heard_from, drop column if exists waitlisted_at, drop column if exists checked_in_at, drop column if exists checked_in_by,
  drop column if exists score, drop column if exists correct, drop column if exists wrong, drop column if exists blank,
  drop column if exists rate, drop column if exists rate_manual, drop column if exists followup, drop column if exists followup_note,
  drop column if exists followup_at, drop column if exists enrolled_student_id;
alter table scholarship_sessions drop column if exists halls;
alter table scholarship_exams
  drop column if exists org_name, drop column if exists org_logo, drop column if exists org_address, drop column if exists org_phone,
  drop column if exists page_slug, drop column if exists code_prefix, drop column if exists marketing_consent, drop column if exists ask_source,
  drop column if exists waitlist, drop column if exists rules, drop column if exists result_date, drop column if exists results_published,
  drop column if exists enroll_until, drop column if exists base_rate, drop column if exists barem, drop column if exists retention_months;
-- Biçim denetimi fonksiyonları (sütunlarla birlikte denetimler kalktıktan sonra)
drop function if exists sch_barem_ok(jsonb);
drop function if exists sch_halls_ok(jsonb);
