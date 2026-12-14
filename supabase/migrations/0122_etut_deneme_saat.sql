-- 0122: deneme oturumları ders numarasıyla değil gerçek saatle: başlangıç "SS:DD" + süre (dakika). Bitiş başlangıç + süre;
-- okulun düzeni Gözetmen Bul'dan (LGS: Sözel 75 dk, 30 dk ara, Sayısal 80 dk; TYT 165; AYT 180). Programın hangi dersleri
-- meşgul sayılacağı istemcide örtüşen ders saatlerinden hesaplanır (src/lib/denemeYoklama.ts).
-- Yalnız doğrulama fonksiyonu değişir; tablo 0121 ile yeni (canlıda kayıt yok). Geri alma: supabase/geri-alma/0122_etut_deneme_saat_geri_al.sql

create or replace function etut_deneme_oturumlar_gecerli(o jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(o) = 'array' and jsonb_array_length(o) between 1 and 4
     and not exists (
       select 1 from jsonb_array_elements(o) x
        where jsonb_typeof(x) <> 'object'
           or length(btrim(coalesce(x->>'ad', ''))) not between 1 and 30
           or coalesce(x->>'bas', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
           or coalesce(x->>'sure', '') !~ '^[0-9]{1,3}$'
           or (x->>'sure')::int not between 10 and 300
           or jsonb_typeof(coalesce(x->'gozetmen', '{}'::jsonb)) <> 'object')
$$;
