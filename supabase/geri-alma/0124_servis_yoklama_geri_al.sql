-- 0124 geri alma: servis yoklaması kalkar (servis verisi silinir). Okul yoklaması bildirimi eski metnine döner.
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
select pg_temp.patch_function('yoklama_bildir(uuid,date)',
  $x$case cur when 'devamsiz' then case when exists (select 1 from servis_yoklama sy where sy.student_id = p_student and sy.day = p_day
                                                             and sy.tur = 'sabah' and sy.durum = 'binmedi')
                                         then 'servise binmedi ve okula gelmedi.' else 'okula gelmedi.' end
                 else 'okula geç geldi.' end;$x$,
  $x$case cur when 'devamsiz' then 'okula gelmedi.' else 'okula geç geldi.' end;$x$);
drop function if exists servis_aktar(jsonb), servis_veli_bildirim_sil(uuid), servis_veli_bildir(uuid, date, text, text, text),
  servis_ogrenci_ara(text), servis_gonder(uuid, text, date), servis_isaretle(uuid, uuid, text, text, text, date), servis_bildir(bigint),
  servis_ogrencisi_benim(uuid), servis_rehberi_mi(uuid);
drop table if exists servis_veli_bildirim, servis_gonderim, servis_yoklama, servis_ogrencileri, servis_rehberleri, servisler;
-- notification_type: 'servis' satırı kalabilir (zararsız); ayar tanımı geri:
drop function setting_spec();
alter function setting_spec_before_0124() rename to setting_spec;
select ayar_varsayilan_yenile();
