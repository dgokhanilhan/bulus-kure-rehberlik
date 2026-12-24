-- 0131 geri alma: quiz sonuçları kalkar (quiz verisi silinir).
drop function if exists quiz_aile(uuid), quiz_sil(uuid), quiz_gonder(uuid), quiz_sonuc_kaydet(uuid, jsonb),
  quiz_kaydet(uuid, uuid, uuid, text, int, date, text), quiz_detay(uuid), quiz_liste(), quiz_secenekler(), quiz_bildir(uuid),
  quiz_imza(int, quiz_sonuclari), quiz_kilitle(uuid), quiz_yetki(quizler), quiz_girebilir(uuid, uuid), quiz_modul();
drop table if exists quiz_sonuclari, quizler;
update acilis_pencereleri set modul = null, durum = case when durum = 'yayinda' then 'arsiv' else durum end where modul = 'quiz';
alter table acilis_pencereleri drop constraint acilis_pencereleri_modul_check;
alter table acilis_pencereleri add constraint acilis_pencereleri_modul_check check (modul is null or modul in
  ('lgs','yoklama','ders_programi','yemek','duyuru','mesaj','odev','takvim','bursluluk','galeri','etut','oda'));
-- notification_type: 'quiz' satırı kalabilir (zararsız); ayar tanımı geri:
drop function setting_spec();
alter function setting_spec_before_0131() rename to setting_spec;
select ayar_varsayilan_yenile();
