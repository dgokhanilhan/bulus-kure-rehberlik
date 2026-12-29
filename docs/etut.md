# Cumartesi etütleri (modül: `etut`, migration 0051)

## Kim ne yapar
| Rol | Yapabildikleri |
| --- | --- |
| Rehber öğretmen, yönetici | Cumartesi + kademe (ortaokul/lise) seçip öğretmen × 5 ders planı hazırlar; hücre ya **etüt** (konu, salon, öğrenciler) ya **meşgul**dür (izinli, sınav gözetmeni, voleybol… serbest açıklama). Ders saatlerini düzenler, talepleri yerleştirir ya da gerekçeyle reddeder, kaydeder, yayınlar, siler, PDF alır, yoklama girer. |
| Öğretmen (branş) | Etüt talebi oluşturur (öğrenci, konu, isteğe bağlı açıklama / Cumartesi / ders), taleplerinin durumunu görür, bekleyen talebini iptal eder; kendi yayınlanmış etütlerinde etüt günü ya da sonrasında yoklama alır; yayınlanan programları salt okur. |
| Veli, öğrenci | Yalnız kendi (çocuğunun) **yayınlanmış** etütlerini görür: tarih, ders saati, öğretmen, konu, salon, yoklama. Başka öğrencinin adını görmez. Ana sayfadaki "Cumartesi etütleri" kutusu hem eski şube etütlerini hem yeni etütleri gösterir. |

## Kurallar (veritabanında da uygulanır)
- Etüt günü Cumartesi; 5 ders, saatler kademeye göre ayrı (ortaokul 09:00–13:00, lise 09:20–13:20; her ders 40 dk). Yeni program aynı kademenin son programının saatleriyle açılır.
- Aynı öğrenci aynı ders saatinde iki etüde yazılamaz; bir öğretmen bir derste tek hücre alır; etüdün konusu zorunlu; meşgul hücreye öğrenci eklenemez.
- Taslak program yalnız rehber/yöneticiye görünür. "Yayınla" ile etüdü olan öğrenci ve velilere bildirim gider. Yayındaki program değişirse **yalnız etüdü değişen** öğrenci/veliler bildirim alır (çıkarılana "iptal"). Program silinirse "iptal" bildirimi gider.
- Yeniden kaydetmek aynı öğretmen-ders-öğrencinin yoklamasını korur. Programdan çıkarılan talep yeniden "bekliyor"a döner.
- Yazma yalnız `etut_kaydet`, `etut_yayinla`, `etut_sil`, `etut_yoklama`, `etut_talep_ekle`, `etut_talep_iptal`, `etut_talep_reddet` fonksiyonlarıyla; tablolarda doğrudan yazma politikası yok.
- Modül (Yönetim → Modüller → Cumartesi etütleri) kapatılınca yönetici dışında kimse okuyamaz/yazamaz; bildirimler Yönetim → Bildirimler → Etüt ile kapatılabilir.
- Şube bazlı eski "Etüt planla" (Sınıflar, `study_sessions`) değişmedi.

## Dosyalar
`supabase/migrations/0051_etut.sql` · geri alma `supabase/geri-alma/0051_etut_geri_al.sql` · `src/lib/etut.ts` (+ test) · `src/lib/etutData.ts` · `src/lib/etutPdf.tsx` · `src/pages/EtutPage.tsx`, `Etut.css` · `tests/etut.test.ts` · `e2e/etut.spec.ts`

## Öğretmen satırları kademeye göre
Plan tablosunda, programda kaydı olan öğretmenlerin yanında o kademede (ders programına göre) derse giren bütün öğretmenler
satır olarak görünür; hem ortaokul hem lisede dersi olan öğretmen iki kademede de görünür. "Diğer kademedeki öğretmenleri de
göster" ile herkes açılır.

## İçe aktarma (Excel, CSV, görsel, PDF)
Plan ekranında **İçe aktar**: okul çizelgesi (öğretmen × 5 ders) dosyadan okunur, önizlemede kontrol edilip taslağa aktarılır;
rehber öğretmen kontrol edip kaydeder.
- **Okuma bu cihazda yapılır**; dosya ve öğrenci adları hiçbir sunucuya ya da yapay zekâya gitmez (KVKK).
  Excel/CSV doğrudan okunur; görsel tarayıcıda yerel OCR ile (önce tablo iskeleti, sonra her hücre ayrıca); PDF MuPDF ile
  (yazısız/taranmış PDF görsele çevrilip OCR'a verilir; mobil uygulamada PDF yoktur).
- Sütunlar başlıktaki saatlerden ya da "1. Ders…"ten bulunur (okunan saatler istenirse programa uygulanır); satırlar ilk
  sütundaki "… Hoca / … Öğretmen" ya da bilinen öğretmen adlarından. Öğretmen ilk adla (kademede) eşleşir; belirsizse seçilir.
- Hücre: sınıf ipucu ("10-A", "6A"), öğrenci adları (virgül/tire ile), parantez içi ve kalan metin konu, "ETÜT-4" salon;
  "D", "izinli", "voleybol", "… SINAV GÖZETMENİ" meşgul. Öğrenci, sınıftaki adıyla (gerekirse soyadı/baş harfle) eşleşir;
  birden çok aday ya da tek harf farklı (OCR hatası) ad **kendiliğinden seçilmez**, önizlemede sorulur. Okulda bu adla öğrenci
  yoksa sözcük konuya eklenir. Konu boşsa "Etüt" yazılır; sonra düzenlenebilir.
- Sınırlar: Excel ve ekran görüntüsü iyi okunur. Basılı çizelgenin üzerine elle tik/salon yazılmış **fotoğraflarda** yerel OCR
  güvenilir değildir (2026-10-17 örneğinde öğretmenlerin yarısı ve hücrelerin çoğu okunamadı); bu durumda Excel dosyasını yükle
  ya da önizlemede düzelt.

## Yazılı çalışmaları

Program ekranı, takvimdeki `yazili` etkinliklerinden sınıf sınıf hazır etüt çıkarır ("7/A · Matematik yazılı çalışması"). Mantık `src/lib/yaziliCalisma.ts`, ekran `src/pages/YaziliCalismalari.tsx`.

- **Kapsam:** Cumartesiden sonraki 7 günün yazılıları önde; ondan sonraki hafta ayrı ve kapalı bölümde. Ders adı takvimdeki dersten, seçilmemişse etkinlik başlığından okunur; okunamazsa kart çıkmaz.
- **Öğretmen:** sınıfın o derse giren öğretmeni; Cumartesi gelmiyorsa aynı branştan gelen öğretmen. Kimin geldiği etüt sınıfı havuzundan ve son dört haftanın programlarından anlaşılır.
- **Ekleme taslağadır:** "Kaydet"e kadar yazılmaz, yayın ve bildirim ayrıdır. "Kalan N çalışmayı yerleştir" yazılısı yakın olandan başlar, çakışma üretmez, sığmayanı nedeniyle listeler.
- **Haftalık kendi grubu olan düzeyler** (sabit dersler, ör. 8. sınıf) ayrı bölümde durur, topluca yerleştirilmez.
- **Akıllı Etüt'ten bağımsız:** yazılı çalışması öğrencinin deneme eksiğini kapatmaz.

### Bu haftanın yazılıları (tek dokunuşla yerleştirme)

Program ekranındaki kutu, Cumartesiden sonraki 7 günün yazılılarını ders ders gösterir. "Boş saatlere otomatik yerleştir" işaretli derslerin çalışmalarını taslağa yazar:

- Dolu hücrelere dokunmaz; sınıfın tamamı ve öğretmeni boş olan saati seçer. Çok sayıda sıra dener, en çok çalışmayı sığdırır; yazılısı yakın olan ve sınıfın kendi öğretmeni önceliklidir (`hepsiniYerlestir`).
- Eklenen hücrelerde "YENİ" yazar. "Geri al" ile silinir; "Kaydet"e basılmadan program değişmez, bildirim gitmez.
- Sığmayanlar nedeniyle listelenir. Mümkünse aynı düzeyden sınıfla birleştirme ya da sınıfın başka yazılı çalışmasını taşıma önerilir; yalnız düğmesine basılınca uygulanır (`cozumOner`).
