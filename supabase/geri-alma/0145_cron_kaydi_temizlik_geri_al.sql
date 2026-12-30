-- Gece temizliğini durdurur; silinmiş çalışma kayıtları geri gelmez.
select cron.unschedule('cron-kaydi-temizlik');
