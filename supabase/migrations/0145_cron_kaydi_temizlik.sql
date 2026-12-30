-- 0145: pg_cron her çalışmada cron.job_run_details'e bir satır yazar ve hiç silmez (Aralık 2026: ~97 bin satır, 16 MB).
-- Uygulama bu tabloyu okumaz; yalnız arıza ararken bakılır. Son 7 gün kalır. Zamanlanmış işlerin kendisi değişmez.
-- Süren çalışmaların (end_time boş) kaydına dokunulmaz.
delete from cron.job_run_details where end_time < now() - interval '7 days';

select cron.schedule('cron-kaydi-temizlik', '30 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
