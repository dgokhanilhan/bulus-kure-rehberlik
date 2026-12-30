-- 0141 geri alma: haftalık programlar, işler, öğrenci işaretleri ve rehberlik notları SİLİNİR. Önce veriyi yedekle.
-- Site kodu da geri alınmalı (Haftalık program sayfaları bu tabloları okur).
drop function haftalik_isaretle(uuid, text, int, text, text, int);
drop function haftalik_kalani_tasi(uuid);
drop function haftalik_program_kaydet(uuid, date, int, text, jsonb, boolean);
drop function haftalik_yayinla(uuid, boolean);
drop table haftalik_is;
drop table haftalik_program_not;
drop table haftalik_program;
drop function haftalik_is_denetle();
drop function haftalik_program_damga();
