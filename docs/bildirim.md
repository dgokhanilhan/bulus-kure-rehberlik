# Telefona / bilgisayara bildirim (web bildirimi)

Uygulama içi zile düşen her bildirim (`notifications` tablosu), o kişinin bildirimi açtığı her cihaza da gönderilir:
Android telefon / tablet (Chrome, Samsung İnternet), bilgisayar (Chrome, Edge, Firefox, Safari), ana ekrana eklenmiş
iPhone / iPad (iOS / iPadOS 16.4+). Uygulama mağazası gerekmez. Mobil uygulama paketinde (Capacitor) web bildirimi yoktur;
orada ileride APNs / FCM kullanılır ([`mobil.md`](mobil.md)).

## Kullanıcı tarafı

- Girişten 1,5 sn sonra bir kez **"Bildirimleri açalım mı?"** penceresi çıkar (başka pencere açıksa bekler).
  iPhone / iPad'de site Safari'de açıksa pencere "önce ana ekrana ekle" adımlarını gösterir.
- "Şimdi değil" diyen kişi için üst çubukta zilin solunda **"Bildirim almak istiyorum"** düğmesi durur
  (telefonda yalnız simge, 44 px). Bildirim açılınca ya da Hesap ayarlarından bilerek kapatılınca düğme kaybolur.
- Hesap ayarları → **Bildirimler** kartı: durum, "Bu telefonda kapat" / "Bildirimleri aç", izin kapalıysa "Nasıl açılır?".
- Tercih cihaz + kişi başınadır (`localStorage: bk.bildirim.durum.<uid>`). Çıkışta bu tarayıcının aboneliği silinir
  (ortak bilgisayar); aynı kişi yeniden girince izin duruyorsa sessizce yeniden abone olunur.
- Bildirime dokununca uygulama `/?bildirim=<id>` ile açılır; mevcut zil mantığı ilgili sayfaya götürür ve okundu yapar.
- Veli kılavuzu (PDF): `node scripts/tanitim/bildirim-ekranlar.mjs` (gerçek ekranlar, yerel sunucu) →
  `node scripts/tanitim/bildirim-kilavuzu.mjs` → `tanitim/cikti/Bulus-Kure-Bildirim-Kilavuzu.pdf`.

## Akış

```
notifications INSERT ──(deyim tetikleyicisi)──▶ push_kuyruk (yalnız aboneliği olanlar)
                       └─ pg_net: POST /functions/v1/bildirim-gonder (yalnız "uyandırır")
bildirim-gonder ──▶ push_kuyruk_al() (service_role) ──▶ VAPID imzalı, aes128gcm şifreli push ──▶ FCM / Apple / Mozilla / WNS
pg_cron (2 dk) ──▶ aynı uyandırma (yedek: pg_net isteği kaybolursa)
```

- `0108_web_bildirim.sql`: `push_abonelikler` (RLS: kişi yalnız kendi cihazlarını görür / siler; ekleme yalnız
  `push_abone_ol` RPC ile, en çok 10 cihaz), `push_kuyruk` (politika yok, yalnız service_role), `bildirim_ayar`
  (gönderici adresi), tetikleyici, `bildirim-push-yedek` cron işi.
- Fonksiyon `verify_jwt = false`: uyandırmak yetki vermez; yalnız kuyruğu boşaltır. Kuyruktaki satır yalnız onaylı
  (`status = 'approved'`) kişinin aboneliğine ve 1 günden yeni bildirime gönderilir.
- SSRF: abonelik adresi yalnız bilinen push servislerine (https, 443) izinlidir; aksi abonelik silinir.
  404 / 410 dönen (süresi dolmuş) abonelik de silinir.
- KVKK: bildirim metni uçtan uca şifreli gider (RFC 8291); push servisi (Google / Apple / Mozilla / Microsoft) içeriği
  göremez, yalnız teslim eder. Metin uygulama içi bildirimle aynıdır (yapay zekâ metni yoktur).

## Canlıya alma (bir kez)

1. VAPID anahtarı üret (gizli anahtar yalnız Supabase secrets'ta durur, repoya girmez):
   ```
   npx web-push generate-vapid-keys
   ```
2. Secrets:
   ```
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://buluskurementor.com
   ```
   **`PUSH_YEREL_ADRESLER` canlıda tanımlanmaz** (yalnız yerel test sahte push sunucusu içindir).
3. `supabase db push` (0108) ve `supabase functions deploy bildirim-gonder`.
4. Fonksiyona bir kez GET at (uygulama da ilk açılışta atar): fonksiyon kendi adresini `bildirim_ayar`'a yazar,
   tetikleyici ve cron o andan sonra çalışır.
   ```
   curl https://<proje>.supabase.co/functions/v1/bildirim-gonder
   ```
5. Denetim: `select * from cron.job where jobname = 'bildirim-push-yedek';` ve
   `select count(*) from push_abonelikler;`. Gönderim günlüğü: Supabase → Edge Functions → bildirim-gonder → Logs.

VAPID anahtarı değişirse tarayıcılar ilk açılışta eski aboneliği bırakıp yenisiyle abone olur (tercihi `acik` olanlar).

## Yerel geliştirme ve test

- `supabase/functions/.env` (gitignore) ← `.env.example`'daki yerel test anahtarları; `npm run functions`.
- `tests/web-bildirim.test.ts`: kurallar, RLS ve uçtan uca gönderim (`tests/sahte-push.ts` sahte push sunucusu,
  şifreli içeriği çözerek doğrular).
- `e2e/web-bildirim.spec.ts`: pencere, düğme, ayar kartı, telefon yerleşimi, izin reddi, iPhone ana ekran akışı.
  Otomatik tarayıcıda pencere ve düğme kapalıdır (`navigator.webdriver`); bu testler `bk.bildirim.test` bayrağıyla açar.
