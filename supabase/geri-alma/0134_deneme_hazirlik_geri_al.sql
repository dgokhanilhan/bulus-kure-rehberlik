-- 0134 geri alma: deneme eksik uyarıları ve gözetmenin liste açması kalkar; açılmış listeler ve yoklamalar programda kalır.
select cron.unschedule('etut-deneme-eksik-cuma');
select cron.unschedule('etut-deneme-eksik-cumartesi');
select cron.unschedule('etut-deneme-yoklama-bekleyen');
drop function if exists etut_deneme_yoklama_bekleyen(timestamptz);
drop function if exists etut_deneme_hatirlat(date);
drop function if exists etut_rehberlere_bildir(uuid, text);
drop function if exists etut_gozetmen_liste_ac(uuid, uuid[]);
drop function if exists etut_gozetmen_liste_yaz(uuid, uuid[]);
drop function if exists etut_deneme_eksiklerim();
drop function if exists etut_deneme_eksikleri(uuid, date);
drop function if exists etut_elle_gozetmen_mi(text, text, text);
drop function if exists etut_deneme_listesi_mi(text, text, text);
drop table if exists etut_hatirlatma;
