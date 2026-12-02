-- Küre Özel Öğretim Kursu: aynı veritabanında ikinci kurum (slug kure-kurs, adres kurs.buluskurementor.com).
-- Şema değişikliği yok (migration değil); bir kez çalıştırılan kurulum betiği. Tekrar çalıştırılabilir: var olanı bozmaz.
-- Çalıştırma (onaydan sonra, ana klasörden): npx supabase db query --remote -f supabase/kurulum/kure-kurs.sql --yes
--
-- Kurum eklenince tetikleyiciler eğitim yılını, ders kataloğunu, galeri kategorilerini ve günlük kontrol maddelerini kendisi açar
-- (school_defaults, gallery_school_defaults, gunluk_kontrol_okul_yeni). Kolej kurumuna (bulus-kure) hiçbir satır yazılmaz.
--
-- Kademeler: 5–12 ve mezun. Şube adı tek harf olmak zorunda (classes.section), bu yüzden mezunlar 12. sınıf düzeyinde "12/M"
-- şubesidir: YKS'ye girdikleri için deneme analizi 12. sınıfla aynıdır. Yönetici yeni şubeyi Yönetim → Sınıflar'dan açar.

begin;

insert into schools (name, slug) values ('Küre Özel Öğretim Kursu', 'kure-kurs')
on conflict (slug) do nothing;

do $$
declare sid uuid := (select id from schools where slug = 'kure-kurs');
begin
  if sid is null then raise exception 'kure-kurs kurumu açılamadı'; end if;

  -- Modüller: deneme analizi (LGS/genel/TYT/AYT/YKS ve Sınıflar sayfası), yoklama, ödev, takvim, etüt, duyuru, iletişim açık;
  -- bursluluk, galeri, yemek listesi, öğretmenler odası ve ders programı kapalı.
  insert into school_settings (school_id, key, value)
  select sid, k, v::jsonb from (values
    ('modul.lgs', 'true'), ('modul.yoklama', 'true'), ('modul.odev', 'true'), ('modul.takvim', 'true'),
    ('modul.etut', 'true'), ('modul.duyuru', 'true'), ('modul.mesaj', 'true'),
    ('modul.bursluluk', 'false'), ('modul.galeri', 'false'), ('modul.yemek', 'false'), ('modul.oda', 'false'),
    ('modul.ders_programi', 'false'),
    ('genel.okul_adi', '"Küre Özel Öğretim Kursu"'),
    ('genel.alt_baslik', '"Veli - Öğrenci - Öğretmen İletişim Platformu"'),
    ('okul.karsilama', '"Küre Özel Öğretim Kursu ailesine hoş geldiniz!"')
  ) s(k, v)
  on conflict (school_id, key) do nothing;

  -- Şubeler: her kademede A şubesi + mezun (12/M). Eğitim yılı tetikleyiciyle bağlanır.
  insert into classes (school_id, grade, section)
  select sid, g, s from (values (5, 'A'), (6, 'A'), (7, 'A'), (8, 'A'), (9, 'A'), (10, 'A'), (11, 'A'), (12, 'A'), (12, 'M')) c(g, s)
  on conflict (school_id, grade, section) do nothing;
end $$;

-- Özet (çalıştırınca görünür)
select s.name, s.slug,
  (select count(*) from school_settings where school_id = s.id) as ayar,
  (select string_agg(c.name, ' ' order by c.grade, c.section) from classes c where c.school_id = s.id) as subeler,
  (select name from academic_years where school_id = s.id and is_active) as egitim_yili,
  (select count(*) from courses where school_id = s.id) as ders
from schools s where s.slug = 'kure-kurs';

commit;
