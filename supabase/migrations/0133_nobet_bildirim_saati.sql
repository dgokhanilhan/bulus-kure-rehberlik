-- Nöbet hatırlatması sabah 07.00 yerine 09.00'da gider (Türkiye UTC+3; cron UTC). Gün içinde eklenen nöbet yine 15 dakikada
-- bir taranır (09.00–17.45). Aynı adla cron.schedule var olan işi günceller; işlev ve veri değişmez.
select cron.schedule('ogretmen-nobet-hatirlatma', '*/15 6-14 * * 1-5', $$select public.teacher_duty_reminders()$$);
