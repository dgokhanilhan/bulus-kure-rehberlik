# Ürün ve roller

Amaç: Deneme → veri → analiz → öğrenciyi tanıma → müdahale (görev, görüşme, etüt) → takip → gelişim. Her deneme öğrenciyi biraz daha iyi tanımak için bir veri noktasıdır.

## Roller

| Rol | Nasıl belirlenir | Görür | Yapabilir |
| --- | --- | --- | --- |
| Yönetici (admin) | Seed ile oluşturulur; kayıtla olunamaz | Her şey | Her şey + kayıt onayı/red, kullanıcı listesi. Giriş: e-posta + şifre + **TOTP zorunlu** |
| Rehber öğretmen | Öğretmen, branş = "Rehberlik" | Her şey (onay hariç) | Tam yetki: görev, görüşme, etüt, deneme yükleme, veli/öğretmen raporu. TOTP önerilir |
| Branş öğretmeni | Öğretmen, branş ≠ Rehberlik | Yalnız **Öğrenciler** sekmesi (liste + öğrenci dosyası), kendisine gönderilen öğretmen raporları | Not ekleyebilir (görünürlük: öğretmenler). Görev ata / veli raporu / öğretmen raporu / görüşme düğmelerini **görmez** |
| Veli | Kayıtta çocuğunun adı + şubesi; admin onayda öğrenciyle eşleştirir | Yalnız bağlı çocuğunun: özet, gelişim grafiği, deneme detayı, `veli=true` görevler, kendisine gönderilen raporlar, veli/ikisi görüşmeleri, etütler, "veli görsün" notları | Görüşmeye "Katılacağım / Başka zaman" yanıtı |
| Öğrenci | Kayıtta şube + okul no; admin onayda öğrenci kaydıyla eşleştirir | Yalnız kendi: özet, görevler, kendisine gönderilen raporlar, öğrenci/ikisi görüşmeleri, etütler | Görevde ilerleme (+5 soru, tamamladım), görüşme yanıtı |

Onaylanmamış veya reddedilmiş hesap: yalnız "Kaydın onay bekliyor / onaylanmadı" ekranı.

## Kayıt

Alanlar: ad soyad, e-posta, şifre, şifre tekrar (≥ 8 karakter, eşleşmeli), rol (öğrenci / veli / öğretmen).
- Öğretmen → branş (Türkçe, Matematik, Fen Bilimleri, T.C. İnkılap Tarihi, Din Kültürü, İngilizce, Rehberlik)
- Veli → öğrencinin adı soyadı, şubesi (8/A…), yakınlık
- Öğrenci → şube, okul no
Kayıt → `status='pending'`, adminlere bildirim. Admin onayda veli/öğrenci için öğrenci kaydını seçer (isim eşleşmesi önceden seçili gelir) veya yeni öğrenci kaydı oluşturur.

## Ekranlar (prototiple birebir)

**Yönetici / Rehber menüsü:** Bugün · Öğrenciler · Denemeler · Sınıflar · (admin) Onaylar. Üstte bildirim zili.

**Branş öğretmeni · Sınıflar:** yalnız derse girdiği şubeler ve kendi dersi (ör. Matematik). Sınıf analizi o dersin netleriyle yapılır; puan gösterilmez. Analiz kapsamı her rolde seçilir: tüm denemeler, son deneme ya da tek tek seçilen denemeler; deneme netleri her zaman görünür.

**BK Akıllı Yoklama · pilot (0080):** Yönetim → Yoklama ayarları → Akıllı tahtalar. Tahtası bağlı sınıf pilottadır (şu an 8/A, 8/B). İdare tahtayı eklerken tek kullanımlık, 10 dakika geçerli eşleştirme kodu alır; tahta bu kodla okula bağlanır. Öğretmen Hesap ayarları → Tahta yoklama PIN'i'nden sistemin verdiği, okul içinde benzersiz 4 haneli PIN'i alır (seçemez; PIN bir kez gösterilir, yenisi alınabilir). Tahtadan gönderilen yoklama öğretmenin adıyla, `kaynak = tahta` olarak kaydedilir; idarenin siteden girdiği izinli/raporlu tahtada kilitlidir. 10 dakikada 5 yanlış PIN → tahta 10 dk kilit ve idareye bildirim; günde 10 yanlış → idare açana kadar kilit. Pilot sınıfta “gelmedi / geç geldi” bildirimi `yoklama.bildirim_saati`'ne (varsayılan 10:00) kadar bekler ve o anki son duruma göre gider; saat geçtikten sonraki değişiklik veliye “Düzeltme: …” olarak hemen gider. Pilot dışı sınıflarda bildirim beklemeden gider. **Düzeltme bildirimi (0109, tüm sınıflar):** ilk kayıtta yalnız “gelmedi / geç geldi” bildirilir; veliye bildirim gittikten sonra durum değişirse (geldi olarak işaretlenip kayıt silinmesi dahil) yeni durum “Düzeltme: … okuldaydı / okula geç geldi / izinli sayıldı / raporlu sayıldı.” olarak hemen gider. Veliye hiç bildirilmemiş bir kayıt değişirse düzeltme gitmez.

**Günlük kontrol (0067):** Öğrenciler → sınıf → Günlük kontrol. Yoklamadan bağımsızdır; her öğretmen gerektiğinde girip yalnız eksik olanı işaretler (kıyafet, kitap / defter, ajanda imzası, beden kıyafeti, telefon teslim) ve isterse detay yazar (detay veliye görünür). Aynı maddenin aynı ay içindeki 3., 6., 9. eksikliğinde velilere uygulama içi uyarı bildirimi gider. Veli ve öğrenci Okul sayfasındaki kartta görür; o günün eksiği kırmızı kutudadır. Öğretmen kendi kaydını düzeltir / kaldırır; rehberlik ve yönetici bütün kayıtları görür ve kaldırabilir; düzeltme ve kaldırmanın eski hâli geçmişte saklanır.

- **Bugün:** ilgilenilmesi gereken öğrenciler (kurallar aşağıda) + filtre (Tümü/Risk/Takip/Gelişim); son deneme özeti; Görüşmeler kartı (açılır, her satırda "Değiştir"); Görevler kartı (gecikmişler listesi).
- **Öğrenciler:** şube filtresi, arama (isim/no), tablo (son net, değişim, durum). Satır → öğrenci dosyası.
- **Öğrenci dosyası:** başlıkta (yalnız tam yetkili) Görüşme planla · Veli raporu · Görev ata. 4 özet kartı. Sekmeler:
  Gelişim (toplam net grafiği; **deneme adları tıklanır → deneme detayı**) · Denemeler (her deneme için Veli raporu + Öğretmen raporu) · Konular (tekrar eden hatalar, deneme bazında kutucuk) · Görevler · Görüşmeler · Notlar · Raporlar.
- **Denemeler:** 4 adım: Yükle → Oku → Kontrol → Yayınla. Yapay zekâ isim yazım hatalarını otomatik düzeltir ("Zegnep Kaya → Zeynep Kaya"); kontrol ekranına yalnızca gerçekten karar isteyen satırlar gelir (listede olmayan isim, D+Y+B tutarsızlığı). Yayınla → sonuçlar profillere yazılır, isteğe bağlı veli/öğrenci bildirimi, veli raporu taslakları hazırlanır.
- **Sınıflar:** şube (8/A, 8/B, 8/C…) × 6 ders; konu × deneme ısı haritası (doğru oranı); "En çok zorlanılan 3 konu" — tıklanınca o konuda yanlış yapan öğrenci listesi; Etüt planla.
- **BBTS · Branş Başarı Takip Sistemi (admin, 0110; menüde Denemeler'in altında):** Hız Yayınları denemeleri (kurumsal ve Türkiye geneli) kademe kademe (5–12), ders ders izlenir. Her ders kartında denemeler eskiden yeniye: okul ortalaması (net, başarı yüzdesi) ve bir önceki denemeye göre değişim (↑ yükselme / ↓ düşüş); iki denemede soru sayısı farklıysa netler karşılaştırılmaz, başarı yüzdesi farkı gösterilir. Kartta o kademede dersi okutan öğretmenler (ders atamalarından) yazar. Netler deneme sonuçlarından hesaplanır, ayrıca saklanmaz. Yayını Hız Yayınları olan deneme kendiliğinden takiptedir; "Takip edilen denemeler" listesinden deneme eklenir / çıkarılır ve seri (kurumsal / Türkiye geneli) seçilir. **Karne yükle:** yayının kurum / okul karnesi PDF'i tarayıcıda okunur (PDF saklanmaz), aynı adlı denemeyle eşleşir; kurum puanı, ilçe / il / Türkiye sırası ve ortalaması ile (ortaokulda) ders ders Türkiye sırası eklenir. Karnede yalnız grafik olarak bulunan bilgi alınmaz. Rehber, öğretmen, veli ve öğrenci sayfayı ve verisini göremez (RLS).
- **Onaylar (admin):** bekleyen kayıtlar (onayla/reddet, eşleştirme seçimi), onaylı kullanıcı listesi.

**Veli / Öğrenci menüsü:** Özet · Görevler · Raporlar · Görüşmeler.

**Raporlar (öğretmen tarafı, menüde Denemeler'in altında):** yönetici ve rehber için rapor merkezi — son denemenin rapor durumu (gönderildi / taslak / hazırlanmadı), denemeye göre kartlar (toplu rapor merkezi: PDF, WhatsApp, seçilenleri toplu gönder), bütün raporlar listesi (arama, tür, durum, şube, deneme; aç, PDF) ve gelişim dosyası. Branş öğretmeni aynı sayfada derse girdiği öğrencilere **gönderilmiş** veli raporlarını ve kendisine gönderilen öğretmen raporlarını yalnız okur ve PDF indirir; düzenleme ve gönderme yoktur (veritabanında 0106). Denemeler → Raporlar ve öğrenci dosyası → Raporlar yolları aynen durur.

## İş kuralları

- **Net** = D − Y/3. **Puan** okunan PDF'teki resmî puan kullanılır; yoksa gösterilmez (prototipteki formül yalnız örnek içindir).
- **Tekrar eden hata:** aynı kazanım, güvenilir eşleşmeyle (`exact`/`inferred`/`text`), ≥ 2 denemede yanlış. ≥ 3 ise "kalıcı" sayılır ve Bugün listesine girer.
- **Bugün kuralları:** son iki deneme arası toplam net ≤ −3 (en çok düşen dersin son 3 neti gösterilir) · son denemede ≥ 3 kez tekrar eden hata · son iki denemeye girmemiş · gecikmiş görev · toplam net ≥ +5 (olumlu). Kurallar okul ayarlarından değiştirilebilir olmalı.
- **Görev:** ders, konu (listeden ya da serbest metin; tekrar eden hata etiketli), soru sayısı, son gün (takvim + Yarın/Cuma/Pazartesi/1 hafta kısayolları), "Her hafta tekrarla", "Veli de görsün", not. Bir öğrenciye birden fazla görev. Görev atanınca öğrenciye (ve seçiliyse veliye) bildirim.
  - **Gecikme:** son gün geçti ve tamamlanmadı → adminlere **otomatik bildirim** (günlük zamanlanmış iş, bir kez).
  - **Haftalık tekrar:** görev bitince ya da süresi dolunca 7 gün sonrası için yeni kopya açılır, öğrenciye bildirim.
  - Öğrenci tamamlayınca görevi veren öğretmene (ve veli görüyorsa veliye) bildirim.
- **Görüşme:** kiminle (veli/öğrenci/ikisi), gün (geçmiş olamaz), saat, konu/ayrıntı. Oluşturma, değiştirme, iptal → ilgili veli ve öğrenci hesaplarına bildirim. Veli/öğrenci yanıtı → oluşturana bildirim.
- **Görüşme isteği:** veli Görüşmeler sayfasında öğretmeni, konuyu, uygun gün ve saat aralığını seçer. İstek öğrencinin sınıfına bakan rehber öğretmene gider (Yönetim → Sınıflar; seçilmemişse bütün rehberliğe). Rehber öğretmenin boş saatini seçip planlar; bildirim o zaman öğretmene ve veliye gider. Velinin notunu yalnız rehberlik görür; öğretmen isteği değil, yalnız planlanan görüşmeyi görür.
- **Etüt:** yalnız **Cumartesi**, 09.00–13.00 arası **1 saatlik** dilimler (09–10, 10–11, 11–12, 12–13). Aynı şube + gün + saat çakışamaz. Konular: en zor konulardan seçilir, "+ Konu ekle" ile serbest konu. Planlanınca şubedeki öğrencilere ve velilerine bildirim.
- **Notlar:** görünürlük `ogretmen` (tüm öğretmenler), `rehber` (yalnız rehberlik + yönetim), `veli` (veli de görür, bildirim gider). Branş öğretmeni yalnız `ogretmen` seçebilir.
- **Veli raporu:** `docs/veli-raporu-kurallari.md`. Mentör ve rehber yorumu elle düzenlenir, PDF'e aynen gider. Gönder → veli ve/veya öğrenci; alıcının Raporlar sayfasında ve bildiriminde görünür. PDF indirilebilir.
- **Öğretmen raporu:** tüm denemelerdeki ders netleri, son deneme D/Y/B, tekrar eden hatalar (kazanım koduyla), görevler, öğretmen notları (rehber-gizli hariç), "Toplantı gündemi" alanı. Seçilen öğretmenlere (veya tümüne) gönderilir; PDF olarak toplantıda kullanılır. Veliye gitmez.
- **Bildirimler:** zil + okunmamış sayısı; tıklanınca ilgili sayfa/rapor açılır. (Aşama 3'te e-posta da.)

## Branş Bazlı Takip

Öğrencinin her dersteki netleri deneme deneme: ders kartları, seçili dersin grafiği, deneme tablosu, tekrar eden konular ve tek sayfa PDF.

| Kim | Nereden açar | Ne görür |
| --- | --- | --- |
| Yönetici, rehber | Öğrenci sayfası → Branş Bazlı Takip | Bütün dersler |
| Branş öğretmeni | Öğrenci sayfası → Branş Bazlı Takip | Yalnız dersine girdiği sınıfların öğrencileri (RLS) ve yalnız kendi branşı |
| Veli, öğrenci | Ana sayfa ve Özet → Branş Bazlı Takip | Yalnız kendi (çocuğunun) gelişimi |

Sınıf / okul ortalaması ve sıralama yoktur. Girilmeyen deneme sıfır değil boşluktur. Gelişim yorumu en az 4 denemeden sonra, ilk 3 ve son 3 denemenin ortalamasıyla yazılır; fark soru sayısının %4'ünden küçükse "benzer düzeyde". TYT ve AYT ayrı gösterilir. Tekrar eden konular veli ve öğrencide `aile.yanlis_defteri` ayarına bağlıdır.

## Yoklama menüsü

Yönetim → Yoklama ayarları → "Yoklama kimin menüsünde görünsün?" ile seçilen yönetici Yoklama'yı sol menüsünden açar (0142). Yalnız menü görünümüdür; yetki değişmez, diğer yöneticiler Yönetim → Yoklama'dan girer.

## Haftalık program

Rehber öğretmen bir öğrenciye günlere ve derslere bölünmüş haftalık çalışma programı hazırlar (0141).

| Kim | Nereden açar | Ne yapar |
| --- | --- | --- |
| Rehber, yönetici | Öğrenci dosyası → Takip → Haftalık program; bütün öğrenciler için Öğrenciler → Haftalık programlar | Excel'den aktarır ya da sitede oluşturur, düzenler, kopyalar, yayınlar, kalan işleri sonraki haftaya taşır |
| Öğrenci | Ana sayfadaki kart; Ödevler → Haftalık program | Yayındaki programı görür; karttan tek dokunuşla Yaptım, sayfada Yaptım / Yarım / Yapamadım, soru sayısı, zorluk ve kitap yazar |
| Veli | Ana sayfadaki kart; Ödevler → Haftalık program | Yalnız izler ve PDF indirir; işaretleyemez |
| Branş öğretmeni | — | Hiçbir programı göremez (RLS) |

- Yayınlanana kadar aile programı görmez. Bildirim yalnız ilk yayında gider.
- Rehber notu ayrı tabloda durur; aileye hiçbir ekranda ve PDF'te görünmez.
- Excel'de okunamayan ya da ayrılamayan metin olduğu gibi konuya yazılır; yazım düzeltmesi öneridir, rehber geri alabilir.
- Öğrencinin işaretini rehber ve veli değiştiremez.
