-- Öğrenci davet kodu: öğrenciye özel kayıt bağlantısı (/o/<kod>). Veli davetinin (0103) öğrenci hesabı için olanı.
-- Kod 14 gün geçerli ve 1 kez kullanılır. Sayfa yalnız kısaltılmış adı ve sınıfı gösterir. Kayıt Onaylar'a öğrencisi seçili düşer;
-- otomatik onay yok. Ad, sınıf ve okul no koddan yazılır, kayıt olan değiştiremez.
-- Geri alma: supabase/geri-alma/0127_ogrenci_davet_kodu_geri_al.sql

create table ogrenci_davet (
  student_id uuid primary key references students(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  kod text not null unique check (kod ~ '^[A-HJ-NP-Z2-9]{10}$'),
  olustu timestamptz not null default now(),
  son timestamptz not null,
  kullanim int not null default 0,
  olusturan uuid references profiles(id) on delete set null
);
create index ogrenci_davet_okul on ogrenci_davet (school_id);
alter table ogrenci_davet enable row level security;
revoke all on ogrenci_davet from anon, authenticated;

create function ogrenci_hesabi_var(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where student_id = p_student and role = 'ogrenci' and status = 'approved')
$$;
revoke all on function ogrenci_hesabi_var(uuid) from public, anon, authenticated;

-- Geçerli davet (süresi geçmemiş, kullanılmamış, öğrencisi arşivde değil ve hesabı yok); yoksa null
create function ogrenci_davet_gecerli(p_kod text) returns ogrenci_davet
language sql stable security definer set search_path = public as $$
  select d.* from ogrenci_davet d join students s on s.id = d.student_id
  where d.kod = tahta_kod_norm(p_kod) and d.son > now() and d.kullanim < 1 and s.archived_at is null and not ogrenci_hesabi_var(s.id)
$$;
revoke all on function ogrenci_davet_gecerli(text) from public, anon, authenticated;

-- ---------- Öğrencinin sayfası (giriş yok) ----------
create function ogrenci_davet_bilgi(p_kod text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d ogrenci_davet; s students; ham ogrenci_davet;
begin
  d := ogrenci_davet_gecerli(p_kod);
  if d.student_id is null then
    select * into ham from ogrenci_davet where kod = tahta_kod_norm(p_kod);
    return jsonb_build_object('gecerli', false, 'neden',
      case when ham.student_id is null then 'yok' when ham.kullanim >= 1 or ogrenci_hesabi_var(ham.student_id) then 'dolu' else 'suresi' end);
  end if;
  select * into s from students where id = d.student_id;
  return jsonb_build_object('gecerli', true,
    'ad', case when btrim(s.full_name) ~ '\s'
               then split_part(btrim(s.full_name), ' ', 1) || ' ' || left(regexp_replace(btrim(s.full_name), '^.*\s', ''), 1) || '.'
               else btrim(s.full_name) end,
    'sinif', coalesce((select name from classes where id = s.class_id), s.class_name),
    'son', d.son);
end $$;
revoke all on function ogrenci_davet_bilgi(text) from public;
grant execute on function ogrenci_davet_bilgi(text) to anon, authenticated;

-- ---------- Kayıt ----------
-- Kayıt kapalı / davet zorunlu denetimi: geçerli öğrenci davet koduyla gelen kayıt da geçer. Gövde 0103'ten alındı.
create or replace function handle_new_user_kayit() returns trigger
language plpgsql security definer set search_path = public as $$
declare sch uuid; invited boolean;
begin
  if session_user <> 'supabase_auth_admin' then return new; end if;
  invited := exists (select 1 from invite_intents i where i.email = lower(new.email) and i.created_at > now() - interval '10 minutes');
  if invited then return new; end if;
  select id into sch from schools where slug = new.raw_user_meta_data->>'school';
  if sch is null then return new; end if;
  if new.raw_user_meta_data->>'role' = 'veli' and (veli_davet_gecerli(new.raw_user_meta_data->>'davet')).school_id = sch then return new; end if;
  if new.raw_user_meta_data->>'role' = 'ogrenci' and (ogrenci_davet_gecerli(new.raw_user_meta_data->>'ogrenci_davet')).school_id = sch then return new; end if;
  if not coalesce((school_setting(sch, 'kayit.acik'))::text::boolean, true)
     or coalesce((school_setting(sch, 'kayit.davet_zorunlu'))::text::boolean, false) then
    raise exception 'Okul şu an yeni kayıt almıyor.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Profil oluştuktan sonra: ad, sınıf, okul no ve eşleşme koddan yazılır; kod kullanılmış olur.
create function ogrenci_davet_kayit() returns trigger
language plpgsql security definer set search_path = public as $$
declare d ogrenci_davet; s students; sch uuid;
begin
  if coalesce(new.raw_user_meta_data->>'ogrenci_davet', '') = '' then return new; end if;
  if new.raw_user_meta_data->>'role' is distinct from 'ogrenci' then
    raise exception 'Bu davet kodu yalnız öğrenci kaydı içindir.' using errcode = '22023';
  end if;
  select school_id into sch from profiles where id = new.id;
  select * into d from ogrenci_davet where kod = tahta_kod_norm(new.raw_user_meta_data->>'ogrenci_davet') for update;
  if d.student_id is null or d.son <= now() or d.kullanim >= 1 or d.school_id is distinct from sch or ogrenci_hesabi_var(d.student_id) then
    raise exception 'Davet kodu geçersiz ya da süresi dolmuş.' using errcode = '22023';
  end if;
  select * into s from students where id = d.student_id and archived_at is null;
  if s.id is null then raise exception 'Davet kodu geçersiz ya da süresi dolmuş.' using errcode = '22023'; end if;
  update profiles set full_name = s.full_name,
    declared = coalesce(declared, '{}'::jsonb) || jsonb_build_object(
      'className', coalesce((select name from classes where id = s.class_id), s.class_name),
      'schoolNo', coalesce(s.school_no, ''),
      'davetOgrenci', s.id)
  where id = new.id;
  update ogrenci_davet set kullanim = kullanim + 1 where student_id = d.student_id;
  return new;
end $$;
revoke all on function ogrenci_davet_kayit() from public, anon, authenticated;
create trigger on_auth_user_zzz_ogrenci_davet after insert on auth.users for each row execute function ogrenci_davet_kayit();

-- ---------- Yönetici ----------
-- Seçilen sınıfların öğrencileri: hesabı olan ('hesap') ve onay bekleyen ('bekliyor') öğrenciye kod verilmez; diğerlerinde geçerli kod
-- varsa aynısı döner, süresi dolmuş ya da kullanılmışsa (kayıt reddedildiyse) yenisi üretilir.
create function ogrenci_davet_hazirla(p_classes uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare sid uuid := veli_davet_yetki(); s record; d ogrenci_davet; k text; n int := 0; durum text; r jsonb := '[]';
begin
  if coalesce(array_length(p_classes, 1), 0) = 0 or array_length(p_classes, 1) > 60 then
    raise exception 'Sınıf seçilmedi.' using errcode = '22023';
  end if;
  for s in select st.id, st.full_name, c.name sinif
           from students st join classes c on c.id = st.class_id
           where c.id = any(p_classes) and c.school_id = sid and st.school_id = sid and st.archived_at is null
           order by c.grade, c.section, st.school_no nulls last, st.full_name loop
    durum := case when ogrenci_hesabi_var(s.id) then 'hesap'
                  when exists (select 1 from profiles p where p.school_id = sid and p.status = 'pending' and p.declared->>'davetOgrenci' = s.id::text) then 'bekliyor'
                  else 'hazir' end;
    d := null;
    if durum = 'hazir' then
      select * into d from ogrenci_davet where student_id = s.id and son > now() and kullanim < 1;
      if d.student_id is null then
        loop
          k := veli_davet_kod_uret();
          exit when not exists (select 1 from ogrenci_davet where kod = k) and not exists (select 1 from veli_davet where kod = k);
        end loop;
        insert into ogrenci_davet (student_id, school_id, kod, son, olusturan)
        values (s.id, sid, k, now() + interval '14 days', auth.uid())
        on conflict (student_id) do update set kod = excluded.kod, olustu = now(), son = excluded.son, kullanim = 0, olusturan = excluded.olusturan
        returning * into d;
        n := n + 1;
      end if;
    end if;
    r := r || jsonb_build_object('id', s.id, 'ad', s.full_name, 'sinif', s.sinif, 'durum', durum, 'kod', d.kod, 'son', d.son);
  end loop;
  if n > 0 then
    insert into audit_log (user_id, action, entity, entity_id, meta)
    values (auth.uid(), 'ogrenci_davet', 'ogrenci_davet', null, jsonb_build_object('yeni_kod', n));
  end if;
  return r;
end $$;
revoke all on function ogrenci_davet_hazirla(uuid[]) from public, anon;
grant execute on function ogrenci_davet_hazirla(uuid[]) to authenticated;
