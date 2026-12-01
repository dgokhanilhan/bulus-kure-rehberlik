-- Yoklama düzeltmesi tüm sınıflarda veliye bildirilir.
-- Önce: pilot dışı sınıflarda yalnız "gelmedi / geç geldi" anında gidiyordu; sonra "geldi"ye (kayıt silinir), izinliye ya da
-- raporluya çevrilince veli hiç haber almıyordu (veli talebi, 2026-12-01).
-- Şimdi: veliye en son ne bildirildiyse (yoklama_bildirim.gonderilen) o tutulur, her sınıf için 0080'deki kural geçerli:
--   * İlk kayıt: yalnız gelmedi / geç geldi bildirilir ("geldi", izinli, raporlu için ilk bildirim yok).
--   * Veliye bildirim gittikten sonra durum değişirse yeni durum "Düzeltme: …" olarak hemen gider (geldi = "okuldaydı").
-- Pilot sınıflarda (tahtası olan) bildirim saatine kadar bekletme aynen sürer; pilot dışı sınıflarda beklemeden gider.
-- Geri alma: supabase/geri-alma/0109_yoklama_duzeltme_bildirimi_geri_al.sql

create or replace function attendance_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status and old.day = new.day and old.student_id = new.student_id then return null; end if;
  -- yoklama_degisti: pilot sınıfta saat gelmediyse kuyruğa, aksi hâlde (pilot dışı dahil) hemen yoklama_bildir
  if tg_op in ('UPDATE', 'DELETE') then
    perform yoklama_degisti(old.student_id, old.day);
  end if;
  if tg_op = 'DELETE' then return null; end if;
  if tg_op = 'INSERT' or old.day <> new.day or old.student_id <> new.student_id then
    perform yoklama_degisti(new.student_id, new.day);
  end if;
  return null;
end $$;

-- Bugüne kadar pilot dışı sınıflarda gönderilmiş "gelmedi / geç geldi" bildirimleri kayda geçer; böylece bu kayıtlar
-- sonradan düzeltilirse veliye "Düzeltme" gider. (Eski tetikleyici her gelmedi / geç geldi kaydında bildirim gönderiyordu.)
insert into yoklama_bildirim (student_id, day, school_id, gonderilen, islendi)
select a.student_id, a.day, a.school_id, a.status, true
from attendance a
where a.status in ('devamsiz', 'gec') and not yoklama_pilot(a.student_id)
on conflict (student_id, day) do nothing;
