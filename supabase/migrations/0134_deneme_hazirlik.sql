-- 0134: Deneme günü yoklaması boşa düşmesin. 19 ve 26 Aralık'ta gözetmenlik programa yalnız yazı olarak ("Sınav gözetmeni")
-- girildi; yoklama listesi oluşmadı ve kimse uyarılmadı.
--   * etut_deneme_eksikleri(okul, tarih): listesi olmayan gözetmen, listesiz deneme sınıfı, yayınlanmamış program,
--     takvimde olup programa eklenmemiş deneme
--   * etut_deneme_eksiklerim(): rehber / yönetici için yaklaşan (3 gün içindeki) Cumartesinin eksikleri (Bugün ekranı)
--   * etut_gozetmen_liste_ac(hucre, siniflar): sınav sabahı listesi olmayan gözetmen, kendi hücresinde sınıfını seçip listeyi açar
--   * etut_deneme_hatirlat(tarih): Cuma 14.00 ve Cumartesi 08.00 eksik bildirimi (rehber / yönetici; sabah listesiz gözetmene de)
--   * etut_deneme_yoklama_bekleyen(): başlangıçtan 15 dk sonra hiç yoklama yoksa gözetmene, 40 dk sonra rehbere bildirim
-- Yalnız ekleme; mevcut veri ve işlevler değişmez. Geri alma: supabase/geri-alma/0134_deneme_hazirlik_geri_al.sql

-- Aynı hatırlatma ikinci kez gitmesin
create table etut_hatirlatma (
  school_id uuid not null references schools(id) on delete cascade,
  anahtar text not null check (length(anahtar) between 1 and 300),
  at timestamptz not null default now(),
  primary key (school_id, anahtar)
);
alter table etut_hatirlatma enable row level security;
revoke all on etut_hatirlatma from anon, authenticated;

-- Yoklama alınabilen deneme listesi mi: denemeden türeyen, gözetmenin açtığı ya da elle yazılmış "… denemesi · yoklama" etüdü
create or replace function etut_deneme_listesi_mi(p_tur text, p_konu text, p_aciklama text) returns boolean
language sql immutable as $$
  select p_tur = 'etut' and (coalesce(p_aciklama, '') like 'Deneme yoklaması%' or coalesce(p_aciklama, '') = 'Gözetmen listesi'
                             or coalesce(p_konu, '') ~* 'deneme.*yoklama')
$$;
-- Elle yazılmış gözetmenlik hücresi mi (denemeden türeyen "Deneme gözetmeni · …" hücresi değil)
create or replace function etut_elle_gozetmen_mi(p_tur text, p_konu text, p_aciklama text) returns boolean
language sql immutable as $$
  select p_tur = 'mesgul' and coalesce(p_aciklama, '') ~* 'g(ö|Ö)zetmen' and coalesce(p_konu, '') not like 'Deneme gözetmeni%'
$$;

create or replace function etut_deneme_eksikleri(p_school uuid, p_tarih date)
returns table (tur text, kademe text, teacher_id uuid, metin text)
language sql stable security definer set search_path = public as $$
  with gun as (select * from etut_gunler where school_id = p_school and tarih = p_tarih),
  huc as (select h.*, g.kademe gk from etut_hucreler h join gun g on g.id = h.gun_id),
  dn as (select * from etut_denemeler where school_id = p_school and tarih = p_tarih),
  gorevli as (
    select gz.value tid from dn cross join lateral jsonb_array_elements(dn.oturumlar) o
      cross join lateral jsonb_each_text(case when jsonb_typeof(o->'gozetmen') = 'object' then o->'gozetmen' else '{}'::jsonb end) gz),
  listeli as (
    select distinct s.class_id from huc h join etut_ogrenciler eo on eo.hucre_id = h.id join students s on s.id = eo.student_id
     where etut_deneme_listesi_mi(h.tur, h.konu, h.aciklama))
  select 'listesiz', min(h.gk), h.teacher_id, h.teacher_name || ': gözetmen yazılmış, yoklama listesi yok'
    from huc h
   where etut_elle_gozetmen_mi(h.tur, h.konu, h.aciklama)
     and not exists (select 1 from gorevli g where g.tid = h.teacher_id::text)
     and not exists (select 1 from huc l where etut_deneme_listesi_mi(l.tur, l.konu, l.aciklama) and lower(btrim(l.teacher_name)) = lower(btrim(h.teacher_name)))
   group by h.teacher_id, h.teacher_name
  union all
  select 'sinif', d.kademe, null::uuid, d.ad || ': ' || string_agg(c.name, ', ' order by c.name) || ' için yoklama listesi yok'
    from dn d join classes c on c.id = any (d.class_ids)
   where exists (select 1 from students s where s.class_id = c.id and s.archived_at is null)
     and not exists (select 1 from listeli l where l.class_id = c.id)
   group by d.id, d.kademe, d.ad
  union all
  select 'taslak', d.kademe, null::uuid, case d.kademe when 'lise' then 'Lise' else 'Ortaokul' end || ' programı yayınlanmadı, deneme yoklaması alınamaz'
    from (select distinct dn.kademe from dn) d
   where not exists (select 1 from gun g where g.kademe = d.kademe and g.durum = 'yayinda')
  union all
  select 'takvim', null, null::uuid, e.title || ': takvimde var, etüt programına eklenmedi'
    from calendar_events e
   where e.school_id = p_school and e.type = 'deneme' and not e.taslak and p_tarih between e.starts_on and e.ends_on
     and (e.target = 'okul' or (e.target = 'kademe' and e.level in ('ortaokul', 'lise')) or e.target = 'sinif')
     and not exists (
       select 1 from dn d where d.takvim_id = e.id
          or (e.target = 'okul') or (e.target = 'kademe' and d.kademe = e.level)
          or (e.target = 'sinif' and d.class_ids && (coalesce(e.class_ids, '{}') || array_remove(array[e.class_id], null))))
     and not exists (
       select 1 from listeli l where e.target = 'sinif' and l.class_id = any (coalesce(e.class_ids, '{}') || array_remove(array[e.class_id], null)))
$$;

create or replace function etut_deneme_eksiklerim() returns table (tarih date, tur text, kademe text, metin text)
language plpgsql stable security definer set search_path = public as $$
declare v_cmt date := tr_today() + ((6 - extract(isodow from tr_today())::int + 7) % 7);
begin
  if not is_staff() or not (is_admin() or module_enabled('etut')) or v_cmt > tr_today() + 3 then return; end if;
  return query select v_cmt, e.tur, e.kademe, e.metin from etut_deneme_eksikleri(my_school(), v_cmt) e;
end $$;

-- Listeyi yazan çekirdek (yetki ve gün denetimi etut_gozetmen_liste_ac'ta; istemciye kapalı)
create or replace function etut_gozetmen_liste_yaz(p_hucre uuid, p_siniflar uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare h etut_hucreler; g etut_gunler; v_ad text; v_sahip text; n int;
begin
  select * into h from etut_hucreler where id = p_hucre for update;
  select * into g from etut_gunler where id = h.gun_id;
  if h.id is null or not etut_elle_gozetmen_mi(h.tur, h.konu, h.aciklama) then raise exception 'Bu saatte gözetmenliğin yok.' using errcode = '22023'; end if;
  if coalesce(cardinality(p_siniflar), 0) not between 1 and 6 then raise exception '1–6 sınıf seç.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_siniflar) x where not exists (select 1 from classes c where c.id = x and c.school_id = h.school_id)) then
    raise exception 'Sınıf bulunamadı.' using errcode = '23503';
  end if;
  -- İki gözetmen aynı anda açmasın
  perform pg_advisory_xact_lock(hashtextextended(h.school_id::text || g.tarih::text, 134));
  select min(l.teacher_name) into v_sahip
    from etut_hucreler l join etut_gunler lg on lg.id = l.gun_id join etut_ogrenciler o on o.hucre_id = l.id join students s on s.id = o.student_id
   where lg.school_id = h.school_id and lg.tarih = g.tarih and lg.durum = 'yayinda' and s.class_id = any (p_siniflar)
     and etut_deneme_listesi_mi(l.tur, l.konu, l.aciklama);
  if v_sahip is not null then raise exception 'Bu sınıfın yoklama listesi zaten açık: %.', v_sahip using errcode = '23505'; end if;
  select string_agg(c.name, ', ' order by c.name) into v_ad from classes c where c.id = any (p_siniflar);
  update etut_hucreler set tur = 'etut', konu = left('Deneme · ' || v_ad, 120), salon = null, aciklama = 'Gözetmen listesi' where id = h.id;
  insert into etut_ogrenciler (hucre_id, gun_id, school_id, ders, student_id, student_name, class_name)
  select h.id, h.gun_id, h.school_id, h.ders, s.id, s.full_name, s.class_name
    from students s where s.school_id = h.school_id and s.class_id = any (p_siniflar) and s.archived_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Seçilen sınıfta öğrenci yok.' using errcode = '22023'; end if;
  return n;
end $$;

-- Sınav sabahı yedek yol: yalnız kendi elle yazılmış gözetmenlik hücresi, yalnız bugün, yalnız yayındaki program
create or replace function etut_gozetmen_liste_ac(p_hucre uuid, p_siniflar uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare h etut_hucreler; n int;
begin
  perform etut_modul_acik();
  select * into h from etut_hucreler where id = p_hucre and school_id = my_school();
  if h.id is null or h.teacher_id is distinct from auth.uid() or not is_teacher() then
    raise exception 'Yalnız kendi gözetmenliğin için liste açabilirsin.' using errcode = '42501';
  end if;
  if not ayar_bool('etut.yoklama_ogretmen') and not is_staff() then
    raise exception 'Yoklamayı rehber öğretmen giriyor.' using errcode = '42501';
  end if;
  if not exists (select 1 from etut_gunler g where g.id = h.gun_id and g.durum = 'yayinda' and g.tarih = tr_today()) then
    raise exception 'Liste yalnız sınav günü açılır.' using errcode = '22023';
  end if;
  n := etut_gozetmen_liste_yaz(h.id, p_siniflar);
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'etut_gozetmen_liste_ac', 'etut_hucreler', h.id, jsonb_build_object('siniflar', p_siniflar, 'ogrenci', n));
  return h.id;
end $$;

create or replace function etut_rehberlere_bildir(p_school uuid, p_text text) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into notifications (user_id, text, link, type)
  select p.id, left(p_text, 500), '{"page":"etut"}'::jsonb, 'etut' from profiles p
   where p.school_id = p_school and p.status = 'approved'
     and (p.role = 'admin' or has_role(p.id, 'admin') or (has_role(p.id, 'ogretmen') and p.branch = 'Rehberlik'));
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function etut_deneme_hatirlat(p_tarih date) returns integer
language plpgsql security definer set search_path = public as $$
declare o record; r record; v_metin text; v_bugun boolean := p_tarih = tr_today(); n int := 0;
begin
  for o in
    select s.id from schools s
     where coalesce((select (x.value)::text::boolean from school_settings x where x.school_id = s.id and x.key = 'modul.etut'), true)
  loop
    select string_agg(e.metin, '; ' order by e.tur, e.metin) into v_metin from etut_deneme_eksikleri(o.id, p_tarih) e;
    if v_metin is null then continue; end if;
    insert into etut_hatirlatma (school_id, anahtar) values (o.id, p_tarih || '|eksik|' || tr_today()) on conflict do nothing;
    if not found then continue; end if;
    n := n + etut_rehberlere_bildir(o.id, case when v_bugun then 'Bugünkü' else 'Yarınki' end || ' deneme için eksik var: ' || v_metin || '. Etüt sayfasından tamamla.');
    if v_bugun then
      for r in select distinct e.teacher_id tid from etut_deneme_eksikleri(o.id, p_tarih) e
                 join etut_hucreler h on h.teacher_id = e.teacher_id join etut_gunler g on g.id = h.gun_id
                where e.tur = 'listesiz' and g.tarih = p_tarih and g.durum = 'yayinda' loop
        insert into notifications (user_id, text, link, type)
        values (r.tid, 'Bugün gözetmensin ama yoklama listen hazırlanmamış. Etüt sayfasında sınıfını seçip listeyi açabilirsin.', '{"page":"etut"}', 'etut');
        n := n + 1;
      end loop;
    end if;
  end loop;
  return n;
end $$;

create or replace function etut_deneme_yoklama_bekleyen(p_an timestamptz default now()) returns integer
language plpgsql security definer set search_path = public as $$
declare v timestamp := p_an at time zone 'Europe/Istanbul'; r record; v_dk int; v_anahtar text; n int := 0; k int;
begin
  for r in
    select h.id, h.school_id, h.teacher_id, h.teacher_name, g.id gun, g.kademe, h.ders,
           coalesce(substring(h.aciklama from '\((\d{2}:\d{2})'), g.saatler->(h.ders - 1)->>'bas')::time bas,
           (select string_agg(distinct eo.class_name, ', ') from etut_ogrenciler eo where eo.hucre_id = h.id) siniflar
      from etut_hucreler h join etut_gunler g on g.id = h.gun_id
     where g.tarih = v::date and g.durum = 'yayinda' and etut_deneme_listesi_mi(h.tur, h.konu, h.aciklama)
       and exists (select 1 from etut_ogrenciler eo where eo.hucre_id = h.id)
       and not exists (select 1 from etut_ogrenciler eo where eo.hucre_id = h.id and eo.yoklama is not null)
       and coalesce((select (x.value)::text::boolean from school_settings x where x.school_id = h.school_id and x.key = 'modul.etut'), true)
  loop
    v_dk := extract(epoch from (v::time - r.bas))::int / 60;
    if v_dk < 15 or v_dk > 240 then continue; end if;
    v_anahtar := v::date || '|' || r.kademe || '|' || r.ders || '|' || lower(r.teacher_name) || '|' || coalesce(r.siniflar, '');
    insert into etut_hatirlatma (school_id, anahtar) values (r.school_id, left(v_anahtar || '|ogretmen', 300)) on conflict do nothing;
    if found then
      insert into notifications (user_id, text, link, type)
      select x.tid, 'Deneme yoklaması bekleniyor: ' || r.siniflar || '. Etüt sayfasından alabilirsin.', '{"page":"etut"}', 'etut'
        from (select r.teacher_id tid
              union
              select p.id from etut_denemeler d cross join lateral jsonb_array_elements(d.oturumlar) o
                cross join lateral jsonb_each_text(case when jsonb_typeof(o->'gozetmen') = 'object' then o->'gozetmen' else '{}'::jsonb end) gz
                join profiles p on p.id::text = gz.value and p.school_id = r.school_id
               where d.school_id = r.school_id and d.tarih = v::date and d.kademe = r.kademe
                 and gz.key in (select s.class_id::text from etut_ogrenciler eo join students s on s.id = eo.student_id where eo.hucre_id = r.id)) x
       where x.tid is not null;
      get diagnostics k = row_count;
      n := n + k;
    end if;
    if v_dk >= 40 then
      insert into etut_hatirlatma (school_id, anahtar) values (r.school_id, left(v_anahtar || '|rehber', 300)) on conflict do nothing;
      if found then
        n := n + etut_rehberlere_bildir(r.school_id, 'Deneme yoklaması hâlâ alınmadı: ' || r.siniflar || ' (' || r.teacher_name || '). Etüt sayfasından sen de alabilirsin.');
      end if;
    end if;
  end loop;
  return n;
end $$;

revoke all on function etut_deneme_listesi_mi(text, text, text), etut_elle_gozetmen_mi(text, text, text), etut_deneme_eksikleri(uuid, date),
  etut_rehberlere_bildir(uuid, text), etut_deneme_hatirlat(date), etut_deneme_yoklama_bekleyen(timestamptz), etut_gozetmen_liste_yaz(uuid, uuid[]) from public, anon, authenticated;
revoke all on function etut_deneme_eksiklerim(), etut_gozetmen_liste_ac(uuid, uuid[]) from public, anon;
grant execute on function etut_deneme_eksiklerim(), etut_gozetmen_liste_ac(uuid, uuid[]) to authenticated;
grant execute on function etut_gozetmen_liste_yaz(uuid, uuid[]), etut_deneme_eksikleri(uuid, date), etut_deneme_hatirlat(date), etut_deneme_yoklama_bekleyen(timestamptz) to service_role;

-- Türkiye = UTC+3: Cuma 14.00, Cumartesi 08.00; bekleyen yoklama Cumartesi 08.00–15.50 arası 10 dakikada bir
select cron.schedule('etut-deneme-eksik-cuma', '0 11 * * 5', $$select public.etut_deneme_hatirlat(public.tr_today() + 1)$$);
select cron.schedule('etut-deneme-eksik-cumartesi', '0 5 * * 6', $$select public.etut_deneme_hatirlat(public.tr_today())$$);
select cron.schedule('etut-deneme-yoklama-bekleyen', '*/10 5-12 * * 6', $$select public.etut_deneme_yoklama_bekleyen()$$);
