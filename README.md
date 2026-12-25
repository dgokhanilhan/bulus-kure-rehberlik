# Buluş Küre Koleji · Rehberlik & Mentörlük

Okulun günlük işleyişini ve öğrenci gelişimini tek yerde toplayan web uygulaması. Yönetici, rehber öğretmen, öğretmen,
veli ve öğrenci aynı siteyi kullanır; herkes yalnız kendisini ilgilendireni görür.

**Site:** https://buluskurementor.com · **Deneme ortamı (uydurma veri):** https://demo.buluskurementor.com

## Neler var?

- **Denemeler:** LGS ve YKS sonuçları, konu analizi, hedefler, veli raporları
- **Dersler:** ödev, quiz, ders programı, Cumartesi etütleri
- **Okul günü:** yoklama, servis, nöbet, yemek listesi, takvim
- **İletişim:** duyuru, mesaj, bildirim, görüşme, galeri

## Teknoloji

React + TypeScript (Vite), Supabase ve Cloudflare Pages. Deneme PDF'leri tarayıcıda MuPDF ile okunur.

## Yerelde çalıştırma

Node.js 22, Docker Desktop ve Supabase CLI gerekir.

```bash
npm ci
supabase start                 # yerel veritabanı
supabase db reset              # tablolar + uydurma örnek veri
cp .env.example .env.local     # `supabase status -o env` değerlerini yaz
npm run dev                    # http://localhost:5173
```

Testler: `npm run typecheck`, `npm run test`, `npm run e2e`.

Belgeler: [proje kuralları](CLAUDE.md) · [roller ve ekranlar](docs/urun-ve-roller.md) ·
[mimari ve güvenlik](docs/mimari-ve-guvenlik.md) · [mobil](docs/mobil.md) · [deneme ortamı](docs/deneme-ortami.md)

## Güvenlik

Bu depoda gerçek öğrenci verisi, parola ya da gizli anahtar tutulmaz. Güvenlik açığı fark edersen herkese açık kayıt açma,
kurebulus74@gmail.com adresine yaz.

## Lisans

**AGPL-3.0-or-later** ([`LICENSE`](LICENSE)). PDF motoru MuPDF (AGPL) içerir.
