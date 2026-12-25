# Deneme ortamı (staging)
- Adres: **https://demo.buluskurementor.com** (Pages projesi `bulus-kure-demo`; `*.pages.dev` Türkiye'de erişilemiyor) · Supabase projesi `bulus-kure-staging` (Frankfurt, "Buluş Küre Koleji" kuruluşu, Free).
- Yalnız uydurma örnek veri; giriş ekranında demo hesaplar (yönetici hariç) görünür. **Gerçek öğrenci verisi girilmez.**
- Yeniden yayınlama: `.env.staging` (git dışı; `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEMO=1`) ile `npm run deploy:staging`.
- Veritabanını sıfırdan kurmak (migration + seed): `supabase link --project-ref usmcddqjujjhqmaukkqh` ardından `supabase db reset --linked`. Windows'ta önce migration ve seed dosyalarını LF satır sonuna çevir (CRLF ile `patch_function` eşleşmez).
- Seed'den sonra `supabase db query --remote -f supabase/demo/ek-kademeler.sql` (5, 6 ve 7. sınıf demo veli/öğrenci hesapları; yalnız deneme ortamı).
- Ardından `supabase db query --remote -f supabase/demo/lise.sql` (11–12. sınıf hesapları ve bütün demo hesapların güncel örnek verisi; tarihler çalıştırıldığı güne göredir, tekrar çalıştırılabilir). Üretim: `node scripts/gen-demo-lise.mjs > supabase/demo/lise.sql`.
- Şema değişince: `supabase db push` (bağlı proje), fonksiyonlar: `supabase functions deploy`.
