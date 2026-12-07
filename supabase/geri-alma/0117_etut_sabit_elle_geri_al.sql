-- 0117 geri alma: 0116'daki etut_sabit_ic, etut_sabit_yerlestir, etut_sabit_haftalik (ve cron) ile akilli_etut_aktar
-- gövdelerini yeniden çalıştır; önce yenileri kaldır.
drop function if exists etut_sabit_yerlestir(date, text, jsonb, int, int);
drop function if exists etut_sabit_ic(uuid, date, text, jsonb, int, int);
