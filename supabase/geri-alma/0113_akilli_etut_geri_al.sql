-- 0113 geri alma (aktarılmış etüt hücreleri, öğrenciler ve ısınma görevleri programda kalır)
drop trigger if exists akilli_etut_hatirlat on exams;
drop function if exists akilli_etut_hatirlat();
drop function if exists akilli_etut_bilgi(uuid, text);
drop function if exists akilli_etut_aktar(uuid, jsonb);
drop table if exists unite_esleme;
drop table if exists etut_planlari;
drop function if exists etut_plan_koru();
