# Tanıtım kitapçıkları

Açılış toplantısında yansıtılacak dört PDF: **Öğretmen**, **Rehber öğretmen**, **Yönetici**, **Veli** (veli kitapçığında "Öğrenci ne görür" bölümü var). 16:9 yatay, uzaktan okunur yazı, seçilebilir metin.

## Tek komut

```
npm run tanitim
```

Bitince PDF'ler `tanitim/cikti/` klasöründe. İlk çalıştırma 5–8 dakika sürer (Docker'da ayrı bir Supabase yığını açılır).

- `npm run tanitim -- --ekran-yok` → ekranları yeniden çekmeden yalnız PDF'leri üretir (metin değiştirdiysen yeterli, ~1 dk).
- `npm run tanitim -- --durdur` → bitince tanıtım yığınını kapatır.

Gerekenler: Docker çalışıyor olmalı, `npx playwright install chromium` bir kez yapılmış olmalı.

## Veli tanıtım videosu

```
npm run tanitim:video
```

→ `tanitim/cikti/Bulus-Kure-Mentorluk-Veli-Tanitim.mp4` (1920×1080, yaklaşık 1 dk 45 sn) ve WhatsApp için 720p `-paylasim` sürümü. Kitapçık ekran görüntülerini (`tanitim/ekranlar/`) kullanır; önce `npm run tanitim` çalışmış olmalı. ffmpeg gerekir.

- Sahneler ve seslendirme metinleri: `tanitim/video/senaryo.mjs`.
- Seslendirme (ses: "Saadet", model eleven_v4) ve arka plan müziği (eleven_music_v2_5, 64 sn, döngüyle uzatılır) ElevenLabs'te üretildi; dosyalar `tanitim/video/ses/` ve `tanitim/video/muzik.mp3`'te. Kaynak kayıtlar `tanitim/video/eleven.json`'da.
- Video yeniden üretilirken kredi harcanmaz. Bir sahnenin metnini değiştirirsen yalnız o sahnenin sesini ElevenLabs'te yeniden üretip `ses/<sahne>.mp3` olarak koy; süreler kendiliğinden ayarlanır.
- Tek kare kontrolü: `node scripts/tanitim/video.mjs --kare=45`.
- Seslendirmede ve ekranda sistemin adı **Buluş Küre Mentörlük Sistemi**.

## Ana ekrana ekleme videoları (iPhone ve Android)

```
npm run tanitim:ana-ekran
```

→ `tanitim/cikti/Bulus-Kure-Mentorluk-iPhone-Ana-Ekran.mp4` (Safari) ve `Bulus-Kure-Mentorluk-Android-Ana-Ekran.mp4` (Google Chrome), her biri yaklaşık 1 dk, 720p `-paylasim` sürümleriyle. Herkes için (öğretmen, veli, öğrenci); adım adım, seslendirmeli.

- Senaryo, adım yazıları ve seslendirme metinleri: `tanitim/video/ana-ekran.mjs`. Sesler `tanitim/video/ses/i0*.mp3` ve `a0*.mp3`, müzik veli videosuyla aynı.
- Telefon ekranları HTML ile çizilen sade bir iOS Safari / Android Chrome canlandırmasıdır; sayfa içeriği gerçek giriş ekranının görüntüsü (`tanitim/ekranlar/giris-telefon.jpg`).
- Dokunma anları ve vurgular `scripts/tanitim/ana-ekran-video.mjs` içindeki `olaylar()`'da, konuşmanın başına göre saniye olarak. Bir sesi değiştirirsen bu saniyeleri sesin duraklarına göre gözden geçir.
- Yalnız biri: `--cihaz=iphone` ya da `--cihaz=android`. Tek kare: `--cihaz=android --kare=16,48`.
- Adımlar Apple'ın iPhone Kullanma Kılavuzu (iOS 26) ve Chrome'un "Ana ekrana ekle" akışına göre. Uygulamada web manifest'i olmadığı için Chrome'da "Ana ekrana ekle" çıkar; manifest eklenirse "Uygulamayı yükle" görünür (seslendirmede ikisi de geçiyor).

## Ortak veritabanına dokunmaz

Çekimler **ayrı bir yerel Supabase yığınında** yapılır: proje adı `bk-tanitim`, portlar 55421–55429, çalışma klasörü `tanitim/.yerel/` (git'e girmez). Her çalıştırmada bu yığın sıfırlanır ve kurgusal demo verisiyle doldurulur. `supabase start` ile açılan ortak yerel veritabanı, staging ve production etkilenmez.

Demo verisindeki tüm öğrenci, veli ve öğretmen adları uydurmadır. Yapay zekâ çağrılmaz.

## Dosyalar

| Yer | Ne |
| --- | --- |
| `tanitim/icerik/kitapciklar.mjs` | Dört kitapçığın sayfaları ve **bütün metinler**. Metni buradan değiştir. |
| `tanitim/icerik/ekranlar.mjs` | Çekilecek ekranlar: hangi hesap, hangi adres, hangi düğmeye basılacak, numaralı işaretler ve açıklamaları. |
| `tanitim/surum.json` | Kitapçık sürümü ve tarihi (kapak ve alt bilgide görünür). |
| `tanitim/DEGISIKLIKLER.md` | Sürüm notları. |
| `scripts/tanitim/demo-veri.mjs` | Kurgusal demo verisi (sınıflar, öğrenciler, denemeler, ödevler, mesajlar, tahta yoklaması…). |
| `scripts/tanitim/ortam.mjs` | Ayrı Supabase yığını: `node scripts/tanitim/ortam.mjs baslat | durdur | durum`. |
| `scripts/tanitim/gorseller.mjs` | Galeri ve "Çözemedim" için üretilen görseller. |
| `scripts/tanitim/cek.mjs` | Ekran görüntüleri (bilgisayar 1440×900, telefon 390×844, 2x). `--yalniz=o-panel,y-*` ile yalnız seçilenler. |
| `scripts/tanitim/kitapcik.mjs` | HTML şablonları ve PDF. `--yalniz=veli` ile tek kitapçık. |
| `scripts/tanitim/hepsi.mjs` | Hepsini sırayla çalıştıran `npm run tanitim`. |
| `scripts/tanitim/video.mjs`, `ana-ekran-video.mjs` | Tanıtım videoları; ortak parçalar (ses karışımı, kare kaydı) `video-ortak.mjs`'te. |

Çıktılar (`tanitim/cikti/`, `tanitim/ekranlar/`, `tanitim/.yerel/`) git'e girmez.

## Yeni bir özellik eklemek

1. `ekranlar.mjs`'e ekranı ekle (`id`, `hesap`, `yol`, gerekirse `eylem`, `isaretler`).
2. `node scripts/tanitim/cek.mjs --derleme-yok --yalniz=<id>` ile çek; işaret bulunamazsa konsolda yazar.
3. `kitapciklar.mjs`'te ilgili kitapçığa `{ tur: 'ozellik', baslik, alt, ekran: '<id>' }` sayfası ekle.
4. `surum.json` ve `DEGISIKLIKLER.md`'yi güncelle, `npm run tanitim -- --ekran-yok`.

Sayfa türleri: `ozellik` (bilgisayar + telefon, numaralı açıklama), `adimlar`, `kartlar`, `telefonlar`, `sss`, `iletisim`, `anaEkran`, `bolum`, `kapanis`. Ayrıntı `kitapciklar.mjs`'in başında.

Uygulamada bir ekran değişince yalnız `npm run tanitim` yeter; görüntüler yeniden çekilir.
