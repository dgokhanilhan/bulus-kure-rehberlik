-- 0118: Etüt bildirimleri toplu. Yayındaki programda "Kaydet", gruba etüt ve Akıllı Etüt aktarımı artık bildirim göndermez.
-- Rehber hazır olunca "Değişiklikleri bildir"e basar: son bildirimden bu yana etüdü gerçekten değişen her öğrenci (ve
-- velisi) tek bildirim alır; programdan çıkarılana "iptal" gider. Değişip eski hâline dönen öğrenci sayılmaz.
-- Cuma 18.00 (Türkiye): ertesi gün etüdü olan her öğrenciye ve velisine o günün programı hatırlatılır.
-- İlk yayın (etut_yayinla) ve yayındaki programı silme (etut_sil) eskisi gibi hemen bildirir.

-- Öğrencinin en son bildirilen etüt imzası (etut_imza). Yalnız güvenli fonksiyonlar okur/yazar.
create table etut_bildirim_imza (
  gun_id uuid not null references etut_gunler(id) on delete cascade,
  student_id uuid not null,
  school_id uuid not null references schools(id) on delete cascade,
  imza text not null,
  primary key (gun_id, student_id)
);
alter table etut_bildirim_imza enable row level security;
revoke all on table etut_bildirim_imza from public, anon, authenticated;

-- Bildirilenden farklı olan öğrenciler (imza '' = artık etüdü yok)
create function etut_bildirim_farki(p_gun uuid) returns table (student_id uuid, imza text)
language sql stable security definer set search_path = public as $$
  select x.sid, etut_imza(p_gun, x.sid)
  from (select b.student_id sid from etut_bildirim_imza b where b.gun_id = p_gun
        union select o.student_id from etut_ogrenciler o where o.gun_id = p_gun) x
  where coalesce((select b.imza from etut_bildirim_imza b where b.gun_id = p_gun and b.student_id = x.sid), '')
        is distinct from etut_imza(p_gun, x.sid)
$$;

-- Şu anki program "bildirildi" olarak işaretlenir
create function etut_bildirim_imzala(p_gun uuid) returns void
language sql security definer set search_path = public as $$
  delete from etut_bildirim_imza where gun_id = p_gun;
  insert into etut_bildirim_imza (gun_id, student_id, school_id, imza)
  select p_gun, x.student_id, g.school_id, etut_imza(p_gun, x.student_id)
  from (select distinct student_id from etut_ogrenciler where gun_id = p_gun) x
  cross join etut_gunler g where g.id = p_gun;
$$;
revoke all on function etut_bildirim_farki(uuid), etut_bildirim_imzala(uuid) from public, anon, authenticated;

-- Yayındaki mevcut programlar şimdiye kadar her kayıtta bildirildi: bugünkü hâlleri bildirilmiş sayılır
do $$
declare g uuid;
begin
  for g in select id from etut_gunler where durum = 'yayinda' loop
    perform etut_bildirim_imzala(g);
  end loop;
end $$;

-- Rehber/yönetici: bildirimi bekleyen öğrenci sayısı (düğmedeki sayı)
create function etut_bekleyen_bildirim(p_gun uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Bu bilgiyi rehber öğretmen ya da yönetici görür.' using errcode = '42501'; end if;
  if not exists (select 1 from etut_gunler where id = p_gun and school_id = my_school() and durum = 'yayinda') then return 0; end if;
  return (select count(*)::int from etut_bildirim_farki(p_gun));
end $$;

-- Rehber/yönetici: değişen öğrencilere ve velilerine tek bildirim
create function etut_degisiklikleri_bildir(p_gun uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare g etut_gunler; r record; n int := 0;
begin
  if not is_staff() then raise exception 'Bildirimi rehber öğretmen ya da yönetici gönderir.' using errcode = '42501'; end if;
  perform etut_modul_acik();
  select * into g from etut_gunler where id = p_gun and school_id = my_school() for update;
  if g.id is null then raise exception 'Etüt programı bulunamadı.' using errcode = '23503'; end if;
  if g.durum <> 'yayinda' then raise exception 'Program yayınlanmadan bildirim gönderilmez.' using errcode = '22023'; end if;
  for r in select * from etut_bildirim_farki(g.id) loop
    perform etut_bildir_ogrenci(r.student_id,
      case when r.imza = '' then 'Etüt iptal edildi: ' else 'Etüt programı güncellendi: ' end || tr_dw(g.tarih));
    n := n + 1;
  end loop;
  perform etut_bildirim_imzala(g.id);
  insert into audit_log (user_id, action, entity, entity_id, meta)
  values (auth.uid(), 'etut_degisiklikleri_bildir', 'etut_gunler', g.id, jsonb_build_object('ogrenci', n));
  return n;
end $$;
revoke all on function etut_bekleyen_bildirim(uuid), etut_degisiklikleri_bildir(uuid) from public, anon;
grant execute on function etut_bekleyen_bildirim(uuid), etut_degisiklikleri_bildir(uuid) to authenticated;

-- Fonksiyon gövdelerine nokta değişiklik (metin bulunamazsa migration durur)
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;

-- Kaydet: yayındaki programda artık bildirim yok
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$  -- Yayındaki program değiştiyse yalnız etüdü değişen öğrenciler (ve velileri) bildirim alır
  if v_gun.durum = 'yayinda' then$x$,
  $x$  -- 0118: kayıt sessiz; değişen öğrencilere bildirim etut_degisiklikleri_bildir ya da Cuma hatırlatmasıyla gider
  if false then$x$);

-- Gruba etüt (Akıllı Etüt aktarımı da bunu kullanır): bildirim yok
select pg_temp.patch_function('etut_grup_ekle(jsonb)',
  $x$    if g.durum = 'yayinda' then
      perform etut_bildir_ogrenci(st.id, 'Etüt programı güncellendi: ' || tr_dw(v_tarih));
    end if;
$x$, '');

-- İlk yayın herkese bildirir; o an "bildirildi" sayılır
select pg_temp.patch_function('etut_yayinla(uuid)',
  $x$    perform etut_bildir_ogrenci(sid, 'Cumartesi etüt programı yayınlandı: ' || tr_dw(g.tarih));
  end loop;$x$,
  $x$    perform etut_bildir_ogrenci(sid, 'Cumartesi etüt programı yayınlandı: ' || tr_dw(g.tarih));
  end loop;
  perform etut_bildirim_imzala(g.id);$x$);

-- Cuma hatırlatması: yarın (Cumartesi) yayındaki programda etüdü olan her öğrenci ve velisi o günün programını alır.
-- Bildirilmemiş çıkarmalar "iptal" olarak gider; ardından program bildirilmiş sayılır. Etüt modülü kapalı okul atlanır.
-- p_tarih yalnız test için (varsayılan: yarın).
create function etut_cuma_hatirlat(p_tarih date default null) returns integer
language plpgsql security definer set search_path = public as $$
declare g etut_gunler; r record; n int := 0;
begin
  for g in
    select * from etut_gunler eg
    where eg.tarih = coalesce(p_tarih, tr_today() + 1) and eg.durum = 'yayinda'
      and coalesce((select (s.value)::text::boolean from school_settings s where s.school_id = eg.school_id and s.key = 'modul.etut'), true)
  loop
    for r in select f.student_id from etut_bildirim_farki(g.id) f where f.imza = '' loop
      perform etut_bildir_ogrenci(r.student_id, 'Etüt iptal edildi: ' || tr_dw(g.tarih));
      n := n + 1;
    end loop;
    for r in
      select o.student_id,
             string_agg((g.saatler->(o.ders - 1)->>'bas') || ' '
                         || case when coalesce(lower(btrim(p.branch)), '') in ('', 'rehberlik') then 'Etüt' else btrim(p.branch) end,
                         ' · ' order by o.ders) metin
      from etut_ogrenciler o join etut_hucreler h on h.id = o.hucre_id left join profiles p on p.id = h.teacher_id
      where o.gun_id = g.id group by o.student_id
    loop
      perform etut_bildir_ogrenci(r.student_id, 'Yarın etüt var (' || tr_dw(g.tarih) || '): ' || r.metin);
      n := n + 1;
    end loop;
    perform etut_bildirim_imzala(g.id);
  end loop;
  return n;
end $$;
revoke all on function etut_cuma_hatirlat(date) from public, anon, authenticated;
grant execute on function etut_cuma_hatirlat(date) to service_role;
-- Cuma 18.00 Türkiye = 15.00 UTC
select cron.schedule('etut-cuma-hatirlat', '0 15 * * 5', $$select public.etut_cuma_hatirlat()$$);
