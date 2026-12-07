-- 0116 geri alma. Önce 0115'teki akilli_etut_aktar gövdesini yeniden çalıştır (sabit ders çağrısı ve 16 sınırı kalkar).
select cron.unschedule('etut-sabit-haftalik');
drop function if exists etut_sabit_haftalik();
drop function if exists etut_sabit_yerlestir(date, text, jsonb);
drop function if exists etut_sabit_ic(uuid, date, text, jsonb, boolean);
drop function if exists etut_kademe_saatleri(uuid, text);
alter table etut_hucreler drop column if exists sabit_id;
drop table if exists etut_sabit_yerlesim;
drop table if exists etut_sabit_dersler;
