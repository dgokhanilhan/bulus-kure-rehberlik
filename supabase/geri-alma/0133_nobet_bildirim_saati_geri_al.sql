-- 0133 geri alma: nöbet hatırlatması yeniden 07.00'de başlar.
select cron.schedule('ogretmen-nobet-hatirlatma', '*/15 4-14 * * 1-5', $$select public.teacher_duty_reminders()$$);
