-- 0131: Quiz sonuçları. Öğretmen sınıf içi kısa sınavın (quiz) sonucunu yanlış / boş olarak girer, doğruyu sistem hesaplar;
-- "Gönder" deyince her veliye yalnız kendi çocuğunun sonucu bildirim olarak gider.
--   * Yetki: yönetici her sınıfa; öğretmen yalnız ders verdiği sınıf + derse ya da sınıf öğretmeni olduğu sınıfa girer.
--     Rehber öğretmen hepsini okur. Veli ve öğrenci yalnız kendi sonucunu, yalnız gönderildikten sonra görür.
--   * Girilmemiş öğrenci boş sayılmaz: satırı olmaz. "Girmedi" ayrı durumdur; velisine bildirim gitmez.
--   * Gönderilmiş quizde sonuç değişirse yalnız o öğrencinin velisine "güncellendi" bildirimi gider.
--   * Quiz sonuçları deneme netlerine, puana ve kazanım analizine karışmaz. Sınıf ortalaması aileye verilmez.
--   * Tablolar istemciye kapalıdır; bütün okuma ve yazma aşağıdaki fonksiyonlardan geçer.
--   * Modül (modul.quiz) varsayılan kapalı; okul Yönetim → Modüller'den açar. Bildirim türü "quiz" (bildirim.quiz).
-- Yalnız ekleme; mevcut veri değişmez. Geri alma: supabase/geri-alma/0131_quizler_geri_al.sql

-- ---------- Ayarlar ----------
alter function setting_spec() rename to setting_spec_before_0131;
create function setting_spec() returns jsonb language sql immutable as $$
  select setting_spec_before_0131() || '{
    "modul.quiz":{"type":"bool","default":false},
    "bildirim.quiz":{"type":"bool","default":true}
  }'::jsonb
$$;

-- ---------- Tablolar ----------
create table quizler (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  course_id uuid not null references courses(id) on delete restrict,
  teacher_id uuid references profiles(id) on delete set null,
  konu text not null check (char_length(btrim(konu)) between 2 and 120),
  soru int not null check (soru between 1 and 200),
  tarih date not null,
  ortak_not text check (ortak_not is null or char_length(ortak_not) <= 500),
  gonderildi timestamptz,
  gonderen uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quizler_okul on quizler (school_id, tarih desc);
create index quizler_sinif on quizler (class_id);
create index quizler_ogretmen on quizler (teacher_id);

create table quiz_sonuclari (
  quiz_id uuid not null references quizler(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  yanlis int check (yanlis >= 0),
  bos int check (bos >= 0),
  girmedi boolean not null default false,
  not_metni text check (not_metni is null or char_length(not_metni) <= 300),
  -- Veliye en son bildirilen sonuç (quiz_imza); null: bildirilmedi
  bildirilen text,
  updated_at timestamptz not null default now(),
  primary key (quiz_id, student_id),
  check ((girmedi and yanlis is null and bos is null) or (not girmedi and yanlis is not null and bos is not null))
);
create index quiz_sonuclari_ogrenci on quiz_sonuclari (student_id);

alter table quizler enable row level security;
alter table quiz_sonuclari enable row level security;
revoke all on quizler, quiz_sonuclari from public, anon, authenticated;

-- ---------- Yardımcılar (yalnız içeriden) ----------
create function quiz_modul() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if my_school() is null then raise exception 'Bu işlem için onaylı hesapla giriş yapılmalı.' using errcode = '42501'; end if;
  if not (is_admin() or module_enabled('quiz')) then raise exception 'Quiz modülü kapalı.' using errcode = '42501'; end if;
end $$;

-- Bu sınıf + derse quiz girebilir mi (okul denetimi çağıranda)
create function quiz_girebilir(p_class uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (is_teacher() and (
       exists (select 1 from teaching_assignments a where a.class_id = p_class and a.course_id = p_course and a.teacher_id = auth.uid())
    or exists (select 1 from timetable t where t.class_id = p_class and t.course_id = p_course and t.teacher_id = auth.uid())
    or exists (select 1 from classes c where c.id = p_class and c.homeroom_teacher_id = auth.uid())))
$$;

-- 'yaz' | 'oku' | null
create function quiz_yetki(q quizler) returns text
language sql stable security definer set search_path = public as $$
  select case
    when q.id is null or q.school_id is distinct from my_school() then null
    when is_admin() or (is_teacher() and (q.teacher_id = auth.uid() or quiz_girebilir(q.class_id, q.course_id))) then 'yaz'
    when is_staff() then 'oku' end
$$;

-- Yazma için quizi kilitleyip döndürür
create function quiz_kilitle(p_quiz uuid) returns quizler
language plpgsql security definer set search_path = public as $$
declare q quizler;
begin
  perform quiz_modul();
  select * into q from quizler where id = p_quiz and school_id = my_school() for update;
  if q.id is null then raise exception 'Quiz bulunamadı.' using errcode = 'P0002'; end if;
  if quiz_yetki(q) is distinct from 'yaz' then raise exception 'Bu quizin sonuçlarını girme yetkin yok.' using errcode = '42501'; end if;
  return q;
end $$;

create function quiz_imza(p_soru int, r quiz_sonuclari) returns text language sql immutable as $$
  select case when r.girmedi then 'girmedi' else p_soru || '/' || r.yanlis || '/' || r.bos end
$$;

-- Bildirilenden farklı sonuçları velilere bildirir; bildirim giden veli sayısını döndürür. "Girmedi" yalnız daha önce sonuç bildirildiyse gider.
create function quiz_bildir(p_quiz uuid) returns int
language plpgsql security definer set search_path = public as $$
declare q quizler; v_ders text; r quiz_sonuclari; v_ad text; veliler uuid[]; hepsi uuid[] := '{}'; msg text;
begin
  select * into q from quizler where id = p_quiz;
  select name into v_ders from courses where id = q.course_id;
  for r in select * from quiz_sonuclari s where s.quiz_id = q.id and s.bildirilen is distinct from quiz_imza(q.soru, s)
             and not (s.girmedi and s.bildirilen is null) loop
    select full_name into v_ad from students where id = r.student_id;
    veliler := array(select parent_accounts(r.student_id));
    msg := v_ad || ', ' || v_ders || case when r.bildirilen is null then ' quizi: ' else ' quizinin sonucu güncellendi: ' end
      || case when r.girmedi then 'quize katılmadı.'
              else q.soru || ' soruda ' || (q.soru - r.yanlis - r.bos) || ' doğru, ' || r.yanlis || ' yanlış, ' || r.bos || ' boş.' end
      || ' Konu: ' || rtrim(q.konu, '. ') || '.';
    perform notify_many(veliler, msg, jsonb_build_object('page', 'quizler', 'quiz', q.id, 'sid', r.student_id));
    update quiz_sonuclari set bildirilen = quiz_imza(q.soru, r) where quiz_id = q.id and student_id = r.student_id;
    hepsi := hepsi || veliler;
  end loop;
  return (select count(distinct u)::int from unnest(hepsi) u);
end $$;
revoke all on function quiz_modul(), quiz_girebilir(uuid, uuid), quiz_yetki(quizler), quiz_kilitle(uuid), quiz_imza(int, quiz_sonuclari), quiz_bildir(uuid)
  from public, anon, authenticated;

-- ---------- Öğretmen / yönetici ----------
-- Quiz girebileceğim sınıf + dersler
create function quiz_secenekler() returns table (class_id uuid, sinif text, course_id uuid, ders text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_modul();
  return query
    select c.id, c.name, k.id, k.name from classes c join courses k on k.school_id = c.school_id
    where c.school_id = my_school() and c.active and k.active and is_teacher() and quiz_girebilir(c.id, k.id)
      and (cardinality(k.levels) = 0 or c.level = any(k.levels)
           or exists (select 1 from teaching_assignments a where a.class_id = c.id and a.course_id = k.id)
           or exists (select 1 from timetable t where t.class_id = c.id and t.course_id = k.id))
    order by c.grade, c.section, k.sort, k.name;
end $$;

create function quiz_liste() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_modul();
  if not is_teacher() then raise exception 'Bu listeyi yalnız öğretmenler görür.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.j order by x.tarih desc, x.created_at desc) from (
    select q.tarih, q.created_at, jsonb_build_object('id', q.id, 'class_id', q.class_id, 'sinif', c.name, 'ders', k.name, 'konu', q.konu, 'soru', q.soru,
      'tarih', q.tarih, 'gonderildi', q.gonderildi, 'ogretmen', p.full_name, 'benim', q.teacher_id is not distinct from auth.uid(),
      'girilen', (select count(*) from quiz_sonuclari s where s.quiz_id = q.id),
      'toplam', (select count(*) from students s where (s.class_id = q.class_id and s.archived_at is null)
                    or exists (select 1 from quiz_sonuclari r where r.quiz_id = q.id and r.student_id = s.id))) j
    from quizler q join classes c on c.id = q.class_id join courses k on k.id = q.course_id left join profiles p on p.id = q.teacher_id
    where q.school_id = my_school() and quiz_yetki(q) is not null
    order by q.tarih desc, q.created_at desc limit 300) x), '[]');
end $$;

create function quiz_detay(p_quiz uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q quizler; y text;
begin
  perform quiz_modul();
  select * into q from quizler where id = p_quiz and school_id = my_school();
  y := quiz_yetki(q);
  if y is null then raise exception 'Quiz bulunamadı.' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', q.id, 'class_id', q.class_id, 'course_id', q.course_id, 'konu', q.konu, 'soru', q.soru, 'tarih', q.tarih,
    'ortak_not', q.ortak_not, 'gonderildi', q.gonderildi, 'yaz', y = 'yaz',
    'sinif', (select name from classes where id = q.class_id), 'ders', (select name from courses where id = q.course_id),
    'ogretmen', (select full_name from profiles where id = q.teacher_id),
    'veli_sayisi', (select count(distinct v) from quiz_sonuclari r, parent_accounts(r.student_id) v where r.quiz_id = q.id and not r.girmedi),
    'ogrenciler', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'ad', s.full_name, 'veli', (select count(*) from parent_accounts(s.id)),
               'girildi', r.student_id is not null, 'yanlis', r.yanlis, 'bos', r.bos, 'girmedi', coalesce(r.girmedi, false), 'not', r.not_metni)
             order by s.full_name collate "tr-x-icu")
      from students s left join quiz_sonuclari r on r.quiz_id = q.id and r.student_id = s.id
      where (s.class_id = q.class_id and s.archived_at is null) or r.student_id is not null), '[]'));
end $$;

-- p_id null: yeni quiz. Gönderilmiş quizde soru sayısı değişirse sonucu değişen velilere düzeltme gider.
create function quiz_kaydet(p_id uuid, p_class uuid, p_course uuid, p_konu text, p_soru int, p_tarih date, p_not text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare q quizler; v_konu text := btrim(coalesce(p_konu, '')); v_not text := nullif(btrim(coalesce(p_not, '')), '');
begin
  perform quiz_modul();
  if char_length(v_konu) not between 2 and 120 then raise exception 'Konu 2 ile 120 harf arasında olmalı.' using errcode = '22023'; end if;
  if p_soru is null or p_soru not between 1 and 200 then raise exception 'Soru sayısı 1 ile 200 arasında olmalı.' using errcode = '22023'; end if;
  if p_tarih is null or p_tarih > tr_today() or p_tarih < tr_today() - 400 then raise exception 'Quiz tarihi bugün ya da geçmiş bir gün olmalı.' using errcode = '22023'; end if;
  if char_length(v_not) > 500 then raise exception 'Not en fazla 500 karakter olabilir.' using errcode = '22023'; end if;
  if p_id is null then
    if not exists (select 1 from classes where id = p_class and school_id = my_school() and active)
       or not exists (select 1 from courses where id = p_course and school_id = my_school()) then
      raise exception 'Sınıf ya da ders bulunamadı.' using errcode = '23503';
    end if;
    if not quiz_girebilir(p_class, p_course) then raise exception 'Bu sınıf ve derse quiz girme yetkin yok.' using errcode = '42501'; end if;
    insert into quizler (school_id, class_id, course_id, teacher_id, konu, soru, tarih, ortak_not)
    values (my_school(), p_class, p_course, auth.uid(), v_konu, p_soru, p_tarih, v_not) returning * into q;
    insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'insert', 'quizler', q.id, jsonb_build_object('class_id', q.class_id));
    return q.id;
  end if;
  q := quiz_kilitle(p_id);
  if exists (select 1 from quiz_sonuclari where quiz_id = q.id and yanlis + bos > p_soru) then
    raise exception 'Girilen sonuçlarda yanlış ve boş toplamı % sorudan fazla. Önce sonuçları düzelt.', p_soru using errcode = '22023';
  end if;
  update quizler set konu = v_konu, soru = p_soru, tarih = p_tarih, ortak_not = v_not, updated_at = now() where id = q.id;
  if q.gonderildi is not null then
    perform quiz_bildir(q.id);
    insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'update', 'quizler', q.id, jsonb_build_object('soru', p_soru));
  end if;
  return q.id;
end $$;

-- p_items: [{"student_id", "yanlis", "bos", "girmedi", "not"}] ya da {"student_id", "sil": true} (yalnız taslakta).
-- Taslakta sessizdir (0 döner); gönderilmiş quizde değişen sonuç velisine bildirilir ve bildirim giden veli sayısı döner.
create function quiz_sonuc_kaydet(p_quiz uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare q quizler; it jsonb; sid uuid; y int; b int; g boolean; n text; veli int;
begin
  q := quiz_kilitle(p_quiz);
  if jsonb_array_length(coalesce(p_items, '[]')) > 200 then raise exception 'Tek seferde en fazla 200 öğrenci kaydedilir.' using errcode = '22023'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    sid := (it->>'student_id')::uuid;
    if not exists (select 1 from students where id = sid and class_id = q.class_id and archived_at is null)
       and not exists (select 1 from quiz_sonuclari where quiz_id = q.id and student_id = sid) then
      raise exception 'Öğrenci bu sınıfta değil.' using errcode = 'P0002';
    end if;
    if coalesce((it->>'sil')::boolean, false) then
      if q.gonderildi is not null then raise exception 'Gönderilmiş sonuç silinemez; düzeltebilir ya da "Girmedi" yapabilirsin.' using errcode = '22023'; end if;
      delete from quiz_sonuclari where quiz_id = q.id and student_id = sid;
      continue;
    end if;
    g := coalesce((it->>'girmedi')::boolean, false);
    y := case when g then null else (it->>'yanlis')::int end;
    b := case when g then null else (it->>'bos')::int end;
    n := nullif(btrim(coalesce(it->>'not', '')), '');
    if not g and (y is null or b is null or y < 0 or b < 0 or y + b > q.soru) then
      raise exception 'Yanlış ve boş toplamı % soruyu geçemez.', q.soru using errcode = '22023';
    end if;
    if char_length(n) > 300 then raise exception 'Not en fazla 300 karakter olabilir.' using errcode = '22023'; end if;
    insert into quiz_sonuclari (quiz_id, student_id, yanlis, bos, girmedi, not_metni) values (q.id, sid, y, b, g, n)
    on conflict (quiz_id, student_id) do update
      set yanlis = excluded.yanlis, bos = excluded.bos, girmedi = excluded.girmedi, not_metni = excluded.not_metni, updated_at = now();
  end loop;
  if q.gonderildi is null then return 0; end if;
  veli := quiz_bildir(q.id);
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'update', 'quizler', q.id, jsonb_build_object('ogrenci', jsonb_array_length(coalesce(p_items, '[]')), 'veli', veli));
  return veli;
end $$;

create function quiz_gonder(p_quiz uuid) returns int
language plpgsql security definer set search_path = public as $$
declare q quizler; veli int;
begin
  q := quiz_kilitle(p_quiz);
  if q.gonderildi is not null then raise exception 'Bu quiz zaten gönderildi.' using errcode = '22023'; end if;
  if not exists (select 1 from quiz_sonuclari where quiz_id = q.id and not girmedi) then
    raise exception 'Önce en az bir öğrencinin sonucunu gir.' using errcode = '22023';
  end if;
  update quizler set gonderildi = now(), gonderen = auth.uid(), updated_at = now() where id = q.id;
  veli := quiz_bildir(q.id);
  insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'quiz_gonder', 'quizler', q.id, jsonb_build_object('veli', veli));
  return veli;
end $$;

create function quiz_sil(p_quiz uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q quizler;
begin
  q := quiz_kilitle(p_quiz);
  delete from quizler where id = q.id;
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'delete', 'quizler', q.id, jsonb_build_object('class_id', q.class_id, 'gonderildi', q.gonderildi));
end $$;

-- ---------- Veli / öğrenci ----------
-- Yalnız gönderilmiş quizler ve yalnız bu öğrencinin satırı; sınıf ortalaması yok. "Girmedi" yalnız düzeltme olarak bildirildiyse görünür.
create function quiz_aile(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_modul();
  if not (is_parent_of(p_student) or is_student_self(p_student)) then
    raise exception 'Bu öğrencinin sonuçlarını görme yetkin yok.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(x.j order by x.tarih desc, x.gonderildi desc) from (
    select q.tarih, q.gonderildi, jsonb_build_object('id', q.id, 'ders', k.name, 'konu', q.konu, 'tarih', q.tarih, 'soru', q.soru, 'girmedi', r.girmedi,
      'dogru', q.soru - r.yanlis - r.bos, 'yanlis', r.yanlis, 'bos', r.bos, 'ortak_not', q.ortak_not, 'not', r.not_metni) j
    from quiz_sonuclari r join quizler q on q.id = r.quiz_id join courses k on k.id = q.course_id
    where r.student_id = p_student and q.school_id = my_school() and q.gonderildi is not null and (not r.girmedi or r.bildirilen is not null)
    order by q.tarih desc, q.gonderildi desc limit 200) x), '[]');
end $$;

revoke all on function quiz_secenekler(), quiz_liste(), quiz_detay(uuid), quiz_kaydet(uuid, uuid, uuid, text, int, date, text),
  quiz_sonuc_kaydet(uuid, jsonb), quiz_gonder(uuid), quiz_sil(uuid), quiz_aile(uuid) from public, anon;
grant execute on function quiz_secenekler(), quiz_liste(), quiz_detay(uuid), quiz_kaydet(uuid, uuid, uuid, text, int, date, text),
  quiz_sonuc_kaydet(uuid, jsonb), quiz_gonder(uuid), quiz_sil(uuid), quiz_aile(uuid) to authenticated;

-- ---------- Açılış penceresi "yalnız Quizler açıksa" seçeneği ----------
alter table acilis_pencereleri drop constraint acilis_pencereleri_modul_check;
alter table acilis_pencereleri add constraint acilis_pencereleri_modul_check check (modul is null or modul in
  ('lgs','yoklama','ders_programi','yemek','duyuru','mesaj','odev','takvim','bursluluk','galeri','etut','oda','quiz'));

-- ---------- Bildirim türü ----------
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
select pg_temp.patch_function('notification_type(text,jsonb)',
  $x$    when p_link->>'page' = 'servis' then 'servis'$x$,
  $x$    when p_link->>'page' = 'servis' then 'servis'
    when p_link->>'page' = 'quizler' then 'quiz'$x$);

select ayar_varsayilan_yenile();
