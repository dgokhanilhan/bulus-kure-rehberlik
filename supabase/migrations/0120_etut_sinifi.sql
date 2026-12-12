-- 0120: Etüt sınıfı. Cumartesi programında boş saati olan öğrenciler seçilen sınıfa (ör. 11-A) yazılır; o saatte boş olan
-- havuz öğretmenlerinden biri gözetir. Hesap istemcide (src/lib/etutSinifi.ts), hücreler sıradan etüt hücresi olarak
-- etut_kaydet ile yazılır ve açıklamadaki "Etüt sınıfı (…)" işaretiyle tanınır.
--   * etut_sinifi: kademe başına ayar (sınıf, ikinci sınıf, öğretmen havuzu, hangi boş saatler, kalabalık sınırı)
--   * etut_sinifi_haric: o Cumartesi o saatte etüt sınıfına yazılmayacak öğrenci (elle çıkarılan; programa bağlı değil,
--     program silinip yeniden kurulsa da kalır)
--   * Sunucudaki yerleştirmeler etüt sınıfını engel saymaz: gruba etüt (Akıllı Etüt aktarımı ve birebir de bunu kullanır)
--     ve sabit dersler o saatin öğrencisini ve öğretmenini etüt sınıfından alır; Akıllı Etüt aktarımındaki öğretmen
--     doluluk denetimi etüt sınıfı hücresini saymaz. Program ekranında bir sonraki kayıtta etüt sınıfı yeniden hesaplanır.
-- Yalnız ekleme ve nokta yama; mevcut veri değişmez. Geri alma: supabase/geri-alma/0120_etut_sinifi_geri_al.sql

create table etut_sinifi (
  school_id uuid not null references schools(id) on delete cascade,
  kademe text not null check (kademe in ('ortaokul', 'lise')),
  aktif boolean not null default true,
  salon text not null default '' check (length(salon) <= 40),
  salon2 text check (salon2 is null or length(salon2) <= 40),
  ogretmenler uuid[] not null default '{}' check (cardinality(ogretmenler) <= 80),
  once boolean not null default true,
  ara boolean not null default true,
  sonra boolean not null default false,
  kapasite int not null default 30 check (kapasite between 1 and 200),
  updated_by uuid default auth.uid() references profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (school_id, kademe)
);

create table etut_sinifi_haric (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  tarih date not null check (extract(isodow from tarih) = 6),
  kademe text not null check (kademe in ('ortaokul', 'lise')),
  ders smallint not null check (ders between 1 and 5),
  student_id uuid not null references students(id) on delete cascade,
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, tarih, kademe, ders, student_id)
);
create index etut_sinifi_haric_gun on etut_sinifi_haric (school_id, tarih, kademe);

alter table etut_sinifi enable row level security;
alter table etut_sinifi_haric enable row level security;
create policy etut_sinifi_rehber on etut_sinifi for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff());
create policy etut_sinifi_haric_rehber on etut_sinifi_haric for all to authenticated
  using (school_id = my_school() and is_staff())
  with check (school_id = my_school() and is_staff()
              and exists (select 1 from students s where s.id = student_id and s.school_id = etut_sinifi_haric.school_id));
create policy mod_etut_sinifi on etut_sinifi as restrictive for all using (is_admin() or module_enabled('etut'));
create policy mod_etut_sinifi_haric on etut_sinifi_haric as restrictive for all using (is_admin() or module_enabled('etut'));
revoke all on etut_sinifi, etut_sinifi_haric from anon;
grant select, insert, update, delete on etut_sinifi, etut_sinifi_haric to authenticated;

-- Bir saatte etüt sınıfını boşalt: öğretmenin etüt sınıfı hücresi kalkar, verilen öğrenciler etüt sınıfından çıkar
-- (boş kalan etüt sınıfı hücresi silinir). Yalnız sunucudaki yerleştirme fonksiyonları çağırır.
create or replace function etut_sinifi_bosalt(p_gun uuid, p_ders int, p_teacher uuid, p_ogr uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_teacher is not null then
    delete from etut_hucreler x
     where x.gun_id = p_gun and x.ders = p_ders and x.tur = 'etut' and x.aciklama like 'Etüt sınıfı (%'
       and (x.teacher_id = p_teacher or lower(btrim(x.teacher_name)) = (select lower(btrim(full_name)) from profiles where id = p_teacher));
  end if;
  if coalesce(cardinality(p_ogr), 0) > 0 then
    delete from etut_ogrenciler o using etut_hucreler x
     where x.id = o.hucre_id and o.gun_id = p_gun and o.ders = p_ders and o.student_id = any(p_ogr)
       and x.tur = 'etut' and x.aciklama like 'Etüt sınıfı (%';
    delete from etut_hucreler x
     where x.gun_id = p_gun and x.ders = p_ders and x.tur = 'etut' and x.aciklama like 'Etüt sınıfı (%'
       and not exists (select 1 from etut_ogrenciler o where o.hucre_id = x.id);
  end if;
end $$;
revoke all on function etut_sinifi_bosalt(uuid, int, uuid, uuid[]) from public, anon, authenticated;

create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  -- Dosya CRLF ile açılsa da eşleşsin
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;

-- Gruba etüt: öğretmenin o saatteki etüt sınıfı hücresi ve öğrencilerin o saatteki etüt sınıfı kaydı önce kalkar
-- (aksi hâlde öğrenci "çakışan" sayılıp eklenmez, öğretmenin grubu etüt sınıfı hücresine birleşirdi)
select pg_temp.patch_function('etut_grup_ekle(jsonb)',
  $x$  -- Hücre: aynı öğretmen + ders varsa ona eklenir; meşgulse eklenmez
$x$,
  $x$  -- 0120: etüt sınıfı engel değil; öğretmen ve öğrenciler o saatte etüt sınıfından alınır
  perform etut_sinifi_bosalt(g.id, v_ders, tp.id, array(select (x)::uuid from jsonb_array_elements_text(p->'ogrenciler') x));
  -- Hücre: aynı öğretmen + ders varsa ona eklenir; meşgulse eklenmez
$x$);

-- Akıllı Etüt aktarımı: öğretmen doluluğunda etüt sınıfı hücresi sayılmaz (yerleştirme etut_grup_ekle ile boşaltır)
select pg_temp.patch_function('akilli_etut_aktar(uuid,jsonb)',
  $x$     where g.school_id = v_school and g.tarih = pl.tarih
$x$,
  $x$     where g.school_id = v_school and g.tarih = pl.tarih and coalesce(h.aciklama, '') not like 'Etüt sınıfı (%'
$x$);

-- Sabit dersler: etüt sınıfındaki öğrenci ve öğretmen boş sayılır; yerleşince o saatte etüt sınıfından alınır
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)',
  $x$o.student_id = any(v_ogr)) then continue; end if;$x$,
  $x$o.student_id = any(v_ogr)
          and not exists (select 1 from etut_hucreler e where e.id = o.hucre_id and e.aciklama like 'Etüt sınıfı (%')) then continue; end if;$x$);
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)',
  $x$           where d.school_id = p_school and d.tarih = p_tarih
$x$,
  $x$           where d.school_id = p_school and d.tarih = p_tarih and coalesce(x.aciklama, '') not like 'Etüt sınıfı (%'
$x$);
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)',
  $x$    foreach v_tid in array v_tps loop
      select * into tp from profiles where id = v_tid;
$x$,
  $x$    foreach v_tid in array v_tps loop
      select * into tp from profiles where id = v_tid;
      perform etut_sinifi_bosalt(g.id, v_saat, v_tid, case when cardinality(v_tps) = 1 then v_ogr else '{}'::uuid[] end);
$x$);
