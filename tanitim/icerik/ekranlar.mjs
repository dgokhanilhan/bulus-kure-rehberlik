// Kitapçıklarda kullanılan ekranlar. Her ekran bilgisayar (1440×900) ve telefon (390×844) boyutunda çekilir.
//
// Alanlar:
//   hesap     demo.json → hesaplar anahtarı (admin, rehber, brans, sinif, veli, ogrenci, yeniOgretmen, yeniVeli, mudyar); yoksa oturumsuz
//   yol       adres ya da (demo) => adres
//   cocuk     veli için seçili çocuk (öğrenci kimliği ya da demo => kimlik)
//   ss        oturum deposuna yazılacaklar: (oturum, demo) => ({ anahtar: değer })
//   ls        yerel depoya ek: (demo, oturum) => ({ anahtar: değer })
//   tahta     true: akıllı tahta programı (tanıtım tahtasının anahtarıyla açılır)
//   eylem     sayfa açıldıktan sonra: async (page, { boyut, demo }) => {} ; eylem_masaustu / eylem_telefon yalnız o boyutta
//   bekle     görünmesi beklenen seçici; sonra: eylemden sonra beklenen seçici
//   kaydir    görüntüden önce başa kaydırılacak öğe (seçici ya da { masaustu, telefon })
//   saat      demo günündeki saat ('08:35'); yoksa demo.json → saat. gercekSaat: tarayıcı saati değiştirilmez
//   boyutlar  ['masaustu'] ya da ['telefon'] (varsayılan ikisi)
//   isaretler [{ sec, ad, metin }] numaralı açıklamalar. sec: Playwright seçicisi ya da { masaustu, telefon };
//             yalnız görünen öğe ölçülür. ad + metin kitapçıktaki açıklama listesine yazılır.
const tikla = (sec) => async (page) => {
  await page.locator(sec).locator('visible=true').first().click()
}
const profilMenu = tikla('button[aria-label^="Profil"]')
const ELIF = (d) => d.elif
const CAN = '00000000-0000-4000-8001-000000001404'
const SOHBET_ELIF_MAT = '00000000-0000-4000-8016-000000000001'
const ALBUM = '00000000-0000-4000-8019-000000000001'
const sekme = (ad) => `button:text-is("${ad}")`
const zil = { sec: 'button[aria-label^="Bildirimler"]', ad: 'Bildirim zili', metin: 'Yeni mesaj, ödev, rapor ve duyurular burada.' }
const OGRENCI_SEKMELERI = [
  { sec: sekme('Gelişim'), ad: 'Sekmeler', metin: 'Gelişim, denemeler, konular, görevler, notlar, devamsızlık… hepsi tek dosyada.' },
]

export const EKRANLAR = [
  // ------------------------------------------------------------ ilk giriş (ortak)
  {
    id: 'giris',
    yol: '/',
    isaretler: [
      { sec: 'input[type="email"]', ad: 'E-posta', metin: 'Okula bildirdiğiniz e-posta adresi.' },
      { sec: 'input[type="password"]', ad: 'Şifre', metin: 'Davet e-postasıyla belirlediğiniz şifre.' },
      { sec: 'text=Şifremi unuttum', ad: 'Şifremi unuttum', metin: 'Yeni şifre bağlantısı e-postanıza gelir.' },
    ],
  },
  {
    id: 'sifre-belirle',
    hesap: 'yeniOgretmen',
    yol: '/',
    ss: (s) => ({ 'bk.setpw': s.user.id }),
    isaretler: [
      { sec: 'text=Yeni şifre (en az 8 karakter)', ad: 'Yeni şifre', metin: 'En az 8 karakter; tahmin edilmesi zor bir şifre seçin.' },
      { sec: 'button:has-text("Şifreyi kaydet")', ad: 'Şifreyi kaydet', metin: 'Bundan sonra e-posta ve bu şifreyle girersiniz.' },
    ],
  },
  {
    id: 'kvkk-onay',
    hesap: 'yeniOgretmen',
    yol: '/',
    isaretler: [
      { sec: 'text=Aydınlatma metnini oku', ad: 'Aydınlatma metni', metin: 'Verilerin nasıl işlendiğini okuyun.' },
      { sec: 'text=Açık rıza metnini oku', ad: 'Açık rıza', metin: 'Onay kutularını işaretleyip devam edin.' },
    ],
  },
  {
    id: 'kvkk-onay-veli',
    hesap: 'yeniVeli',
    yol: '/',
    isaretler: [
      { sec: 'text=Aydınlatma metnini oku', ad: 'Aydınlatma metni', metin: 'Çocuğunuzun verilerinin nasıl korunduğu.' },
      { sec: 'text=Açık rıza metnini oku', ad: 'Açık rıza', metin: 'Bir kez onaylanır; sonra doğrudan girersiniz.' },
    ],
  },
  {
    id: 'iki-adim',
    hesap: 'mudyar',
    yol: '/',
    isaretler: [
      { sec: 'svg, canvas, img[alt*="QR"]', ad: 'QR kodu', metin: 'Authenticator uygulamasıyla okutun.' },
      { sec: 'input', ad: '6 haneli kod', metin: 'Uygulamada görünen kodu yazın.' },
      { sec: 'button:has-text("Doğrula ve gir")', ad: 'Doğrula ve gir', metin: 'Sonraki girişlerde yalnız 6 haneli kod sorulur.' },
    ],
  },
  {
    id: 'veli-davet',
    yol: (d) => `/v/${d.davetKodu}`,
    isaretler: [
      { sec: 'text=Davet kodu geçerli', ad: 'Davet kodu', metin: 'QR kart ya da WhatsApp bağlantısıyla gelir.' },
      { sec: 'h2:has-text("veli hesabı"), h1:has-text("veli hesabı")', ad: 'Çocuğunuz', metin: 'Kodun bağlı olduğu öğrenci baş harfiyle görünür.' },
      { sec: 'select', ad: 'Yakınlık ve bilgiler', metin: 'Ad soyad, e-posta ve şifrenizi yazın.' },
    ],
  },
  {
    id: 'cocuk-sec',
    hesap: 'veli',
    yol: '/',
    isaretler: [
      { sec: 'text=Can Yıldız', ad: 'Çocuk seçimi', metin: 'Birden çok çocuğunuz varsa önce hangisi için devam edeceğinizi seçersiniz.' },
      { sec: 'text=Elif Yıldız', ad: 'İstediğiniz zaman değiştirin', metin: 'Ana sayfadaki çocuk düğmeleri ya da profil menüsüyle.' },
    ],
  },
  { id: 'bildirim-zili', hesap: 'brans', yol: '/panel', eylem: tikla('button[aria-label^="Bildirimler"]'), isaretler: [zil] },
  {
    id: 'hesap-ayarlari',
    hesap: 'brans',
    yol: '/hesap-ayarlari',
    isaretler: [
      { sec: 'h2:has-text("Görünüm")', ad: 'Görünüm', metin: 'Tema ve yazı boyutu (yalnız bu cihazda).' },
      { sec: 'h2:has-text("İki faktörlü doğrulama")', ad: 'İki adımlı doğrulama', metin: 'Telefonunuzdaki Authenticator ile hesabınızı korur.' },
      { sec: 'button:has-text("Authenticator ile etkinleştir")', ad: 'Etkinleştir', metin: 'QR kodu okutup 6 haneli kodu yazmanız yeterli.' },
    ],
  },
  {
    id: 'bildirimler',
    hesap: 'brans',
    yol: '/bildirimler',
    isaretler: [
      { sec: 'button:has-text("Tümünü okundu")', ad: 'Tümünü okundu işaretle', metin: '' },
      { sec: sekme('Okunmamış (2)'), ad: 'Okunmamışlar', metin: 'Yalnız yeni gelenleri gösterir.' },
      { sec: 'select', ad: 'Tür süzgeci', metin: 'Mesaj, ödev, rapor, duyuru…' },
    ],
  },

  // ------------------------------------------------------------ öğretmen (branş: Murat Kaya, Matematik · sınıf öğretmeni: Gülay Tunç, 1/A)
  {
    id: 'o-panel',
    hesap: 'brans',
    yol: '/panel',
    isaretler: [
      { sec: 'h2:text-is("Bugünkü derslerim")', ad: 'Bugünkü derslerim', metin: 'Ders programınızdan gelir; her dersten tek dokunuşla ödev ya da not.' },
      { sec: 'h2:text-is("Kontrol bekleyen ödevler")', ad: 'Kontrol bekleyen ödevler', metin: 'Süresi dolan ödevleri “Kontrol et” ile işaretleyin.' },
      { sec: 'text=BUGÜN', ad: 'Bugün özeti', metin: 'Ders, öğrenci, ödev ve okunmamış mesaj sayıları.' },
      zil,
    ],
  },
  {
    id: 'o-sinif-panel',
    hesap: 'sinif',
    yol: '/panel',
    isaretler: [
      { sec: 'h2:text-is("Bugünkü derslerim")', ad: 'Sınıfınızın günü', metin: 'Bugünkü dersler; ödev ve not ekleme.' },
      { sec: 'button:has-text("Görsel indir")', ad: 'Ders programı', metin: 'Görsel ya da PDF olarak indirin, velilerle paylaşın.' },
      { sec: 'h2:has-text("Devamsızlık sınırına")', ad: 'Devamsızlık takibi', metin: 'Sınıra yaklaşan öğrenciler önceden görünür.' },
    ],
  },
  {
    id: 'o-pin',
    hesap: 'brans',
    yol: '/hesap-ayarlari',
    kaydir: 'h2:has-text("İki faktörlü doğrulama")',
    isaretler: [
      { sec: 'h2:has-text("Tahta yoklama PIN")', ad: 'Tahta yoklama PIN’iniz', metin: 'Akıllı tahtada yoklamayı gönderirken sorulur.' },
      { sec: 'button:text-is("PIN al")', ad: 'PIN al', metin: '4 haneli PIN’i sistem verir ve bir kez gösterir. Unutursanız yenisini alırsınız.' },
    ],
  },
  {
    id: 'o-tahta-ana',
    tahta: true,
    yol: '/__tahta/index.html',
    saat: '08:35',
    boyutlar: ['masaustu'],
    isaretler: [{ sec: 'button.bag', ad: 'Yoklamayı başlat', metin: 'Sabah 08:30’da program kendiliğinden tam ekran açılır.' }],
  },
  {
    id: 'o-tahta-liste',
    tahta: true,
    yol: '/__tahta/index.html',
    saat: '08:35',
    boyutlar: ['masaustu'],
    eylem: async (p) => { await tikla('button.bag')(p); await tikla('button:has-text("8/C")')(p); await p.waitForTimeout(600) },
    isaretler: [
      { sec: 'button:has-text("Gönder"), button:has-text("gönder")', ad: 'Yoklamayı gönder', metin: 'PIN’inizi yazın ya da QR’ı telefonla okutun.' },
    ],
  },
  {
    id: 'o-tahta-onay',
    hesap: 'brans',
    yol: (d) => `/t/${d.tahtaQr}`,
    gercekSaat: true,
    isaretler: [
      { sec: 'h1:has-text("onaylıyor musun"), h2:has-text("onaylıyor musun")', ad: 'Hangi sınıf', metin: 'QR’ı telefonun kamerasıyla okuttuğunuzda açılır.' },
      { sec: 'text=Gelmedi', ad: 'Gelmeyen ve geç gelenler', metin: 'Göndermeden önce son kez bakın.' },
      { sec: 'button:has-text("Onayla ve gönder")', ad: 'Onayla ve gönder', metin: 'PIN gerekmez; onay sizin adınıza kaydedilir.' },
    ],
  },
  {
    id: 'o-gunluk-kontrol',
    hesap: 'brans',
    yol: '/ogrenciler?sinif=8/A&gorunum=gunluk-kontrol',
    isaretler: [
      { sec: 'label:has-text("Tarih")', ad: 'Gün', metin: 'Bugün açılır; geçmiş günler de düzeltilebilir.' },
      { sec: 'button.gk-m.on', ad: 'Eksik maddeye dokunun', metin: 'Kıyafet, kitap/defter, ajanda, beden kıyafeti, telefon.' },
      { sec: 'text=detay (isteğe bağlı)', ad: 'Ayrıntı', metin: 'İsterseniz kısa bir not ekleyin.' },
      { sec: sekme('Kayıtlar'), ad: 'Kayıtlar', metin: 'Sınıfın geçmiş kayıtları; sınır aşılınca veli bilgilendirilir.' },
    ],
  },
  {
    id: 'o-ogrenciler',
    hesap: 'brans',
    yol: '/ogrenciler?sinif=8/A',
    isaretler: [
      { sec: 'select', ad: 'Sınıf seçimi', metin: 'Yalnız derse girdiğiniz sınıflar listelenir.' },
      { sec: 'th:has-text("Değişim")', ad: 'Son net ve değişim', metin: 'Öğrencinin kendi önceki denemesine göre ↑ ↓.' },
      { sec: 'th:has-text("Durum")', ad: 'Durum', metin: 'Tekrar eden hata, düşüş, gelişim.' },
      { sec: 'button:has-text("Branş veli toplantısı")', ad: 'Veli toplantısı hazırlığı', metin: 'Tüm sınıf için hazır dosya ve PDF.' },
    ],
  },
  {
    id: 'o-ogrenci-dosyasi',
    hesap: 'brans',
    yol: (d) => `/ogrenciler/${d.elif}`,
    isaretler: [
      { sec: 'h1:text-is("Elif Yıldız")', ad: 'Öğrenci kartı', metin: 'Puan, toplam net, tekrar eden hata, açık görev.' },
      ...OGRENCI_SEKMELERI,
      { sec: 'h2:text-is("Toplam net")', ad: 'Gelişim grafiği', metin: 'Öğrenci yalnız kendisiyle kıyaslanır.' },
      { sec: 'h2:has-text("Dersler · son deneme")', ad: 'Ders ders son deneme', metin: 'Bir önceki denemeye göre ↑ ↓ farkı.' },
    ],
  },
  {
    id: 'o-ogrenci-notlar',
    hesap: 'brans',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=notlar`,
    kaydir: { telefon: sekme('Notlar') },
    isaretler: [
      { sec: 'textarea', ad: 'Not yazın', metin: 'Kısa, gözleme dayalı, etiketlemeyen bir dil.' },
      { sec: 'select', ad: 'Kim görsün?', metin: 'Öğretmenler, rehber servisi ya da veli.' },
      { sec: 'button:text-is("Kaydet")', ad: 'Kaydet', metin: 'Not yazarın adı ve tarihiyle saklanır.' },
    ],
  },
  {
    id: 'o-ogrenci-gunluk',
    hesap: 'brans',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=gunluk-kontrol`,
    kaydir: { telefon: sekme('Günlük kontrol') },
    isaretler: [{ sec: 'text=Kasım 2026', ad: 'Aylık özet', metin: 'Hangi gün hangi madde eksikti, kim işaretledi.' }],
  },
  {
    id: 'o-brans-toplanti',
    hesap: 'brans',
    yol: '/ogrenciler?sinif=8/A&gorunum=brans-toplantisi',
    isaretler: [
      { sec: 'text=Can Koç', ad: 'Öğrenci listesi', metin: 'Sırayla her öğrencinin özeti.' },
      { sec: 'text=Denemelerde Matematik', ad: 'Dersinize ait sonuçlar', metin: 'Ödevler ve deneme netleri tek bakışta.' },
      { sec: 'h2:has-text("Gözlem formu")', ad: 'Gözlem formu', metin: 'Toplantıda veliyle birlikte doldurulur.' },
      { sec: 'button:has-text("Tüm sınıf PDF")', ad: 'PDF', metin: 'Tüm sınıfın dosyasını yazdırın.' },
    ],
  },
  {
    id: 'o-veli-toplanti',
    hesap: 'sinif',
    yol: '/ogrenciler?sinif=1/A&gorunum=veli-toplantisi',
    isaretler: [
      { sec: 'text=Alp Uysal', ad: 'Öğrenci seçin', metin: 'Sınıf listesinden sırayla.' },
      { sec: 'text=Değerlendirme', ad: 'Hazır değerlendirme', metin: 'Ödev, devamsızlık, günlük kontrol özetten gelir.' },
      { sec: 'button:has-text("Tüm sınıf PDF")', ad: 'Yazdırın', metin: 'Toplantıya çıktıyla girin.' },
    ],
  },
  {
    id: 'o-odevler',
    hesap: 'brans',
    yol: '/odevler',
    isaretler: [
      { sec: 'button:has-text("Ödev ver")', ad: 'Ödev ver', metin: 'Sınıf, ders, son gün ve isterseniz görsel.' },
      { sec: sekme('Verdiğim ödevler'), ad: 'Verdiğim ödevler', metin: 'Teslim durumu çubukla görünür.' },
      { sec: sekme('Süresi geçen'), ad: 'Süresi geçen', metin: 'Kontrol bekleyenler burada.' },
    ],
  },
  {
    id: 'o-odev-yeni',
    hesap: 'brans',
    yol: '/odevler',
    eylem: tikla('button:has-text("Ödev ver")'),
    isaretler: [
      { sec: 'select', ad: 'Sınıf ve ders', metin: 'Derse girdiğiniz sınıflar listelenir.' },
      { sec: 'input[type="date"]', ad: 'Son gün', metin: 'Veli ve öğrenci ana sayfasında görünür.' },
    ],
  },
  {
    id: 'o-sinif-analiz',
    hesap: 'brans',
    yol: '/siniflar?gorunum=analiz',
    isaretler: [
      { sec: 'h1:has-text("Sınıf analizi")', ad: 'Sınıf analizi', metin: 'Dersinize göre sınıfın deneme gelişimi.' },
      { sec: sekme('Tüm denemeler (8)'), ad: 'Deneme seçimi', metin: 'Tüm denemeler, son deneme ya da tek deneme.' },
      { sec: 'text=Bulgular', ad: 'Bulgular', metin: 'Sınıf ortalaması, zorlanılan konular kısa cümlelerle.' },
      { sec: 'button:has-text("PDF indir")', ad: 'PDF indir', metin: 'Zümre toplantısına hazır çıktı.' },
    ],
  },
  {
    id: 'o-raporlar',
    hesap: 'brans',
    yol: '/raporlar',
    isaretler: [
      { sec: 'h1:text-is("Raporlar")', ad: 'Size gelen raporlar', metin: 'Rehber servisinin size gönderdiği öğrenci raporları.' },
      { sec: sekme('Öğretmen'), ad: 'Süzgeçler', metin: 'Veli raporu / öğretmen raporu, sınıf, deneme.' },
      { sec: 'button:text-is("Aç")', ad: 'Aç · PDF', metin: 'Okuyun ya da PDF olarak indirin.' },
    ],
  },
  {
    id: 'o-etut',
    hesap: 'brans',
    yol: '/etut',
    isaretler: [
      { sec: 'h2:has-text("Etüt talebi oluştur")', ad: 'Etüt talebi', metin: 'Konu ve öğrencileri seçin; rehber servisi programa yerleştirir.' },
      { sec: 'button:has-text("Talebi gönder")', ad: 'Talebi gönder', metin: '' },
      { sec: 'h2:has-text("Taleplerim")', ad: 'Taleplerim ve etütlerim', metin: 'Size atanan Cumartesi etütleri ve yoklaması.' },
    ],
  },
  {
    id: 'o-takvim',
    hesap: 'brans',
    yol: '/takvim',
    isaretler: [
      { sec: 'button:has-text("Etkinlik ekle")', ad: 'Etkinlik ekle', metin: 'Sınıfınız, öğrenciniz ya da kendiniz için.' },
      { sec: sekme('Liste'), ad: 'Takvim / liste', metin: '' },
      { sec: 'text=Yaklaşanlar', ad: 'Yaklaşanlar', metin: 'Sınav, ödev, etüt ve toplantılar.' },
    ],
  },
  {
    id: 'o-nobet',
    hesap: 'brans',
    yol: '/nobet-takip',
    isaretler: [
      { sec: 'h2:has-text("Nöbet ekle")', ad: 'Nöbet ekle', metin: 'Gün, saat ve yer.' },
      { sec: 'h2:has-text("Haftalık nöbetlerim")', ad: 'Haftalık nöbetlerim', metin: 'Nöbet gününde ana sayfanızda hatırlatılır.' },
    ],
  },
  {
    id: 'o-program-indir',
    hesap: 'brans',
    yol: '/panel',
    eylem: profilMenu,
    isaretler: [
      { sec: 'a.pitem:has-text("Hesap ayarları")', ad: 'Hesap ayarları', metin: 'Şifre, e-posta, iki adımlı doğrulama, tahta PIN’i.' },
      { sec: 'button.pitem:has-text("Temalar")', ad: 'Tema ve avatar', metin: 'Size uygun renk ve görünüm.' },
      { sec: 'button:text-is("Görsel indir")', ad: 'Ders programım', metin: 'Haftalık programınız görsel ya da PDF.' },
    ],
  },
  {
    id: 'o-oda',
    hesap: 'brans',
    yol: '/ogretmenler-odasi',
    isaretler: [
      { sec: 'h1:has-text("Öğretmenler Odası")', ad: 'Kademenizin odası', metin: 'Yalnız öğretmenler görür; veli ve öğrenci giremez.' },
      { sec: sekme('Öğrenci Takip'), ad: 'Sekmeler', metin: 'Öğrenci takip, sohbet, pano, oyunlar.' },
      { sec: 'text=Bugün okulda', ad: 'Bugün okulda', metin: 'Nöbetçiler, yemek, yaklaşan etkinlikler, doğum günleri.' },
    ],
  },
  {
    id: 'o-oda-takip',
    hesap: 'brans',
    yol: '/ogretmenler-odasi?sekme=takip',
    isaretler: [
      { sec: 'text=Sınıflar', ad: 'Sınıf seçin', metin: '' },
      { sec: sekme('Dikkat'), ad: 'Hızlı süzgeçler', metin: 'Dikkat, düşüşte, ödevi eksik, devamsızlık.' },
    ],
  },
  {
    id: 'o-oda-sohbet',
    hesap: 'brans',
    yol: '/ogretmenler-odasi?sekme=sohbet',
    isaretler: [
      { sec: 'text=Kanallar', ad: 'Kanallar', metin: 'Genel, kademe ve zümre kanalları.' },
      { sec: 'textarea, input[placeholder*="esaj"]', ad: 'Mesaj yazın', metin: 'Eski mesajlar okul ayarına göre silinir.' },
    ],
  },
  {
    id: 'o-oda-pano',
    hesap: 'brans',
    yol: '/ogretmenler-odasi?sekme=pano',
    isaretler: [
      { sec: 'text=📌 Pano', ad: 'Pano', metin: 'Kısa duyuru notları.' },
      { sec: 'text=🔁 Ders / nöbet değişimi', ad: 'Ders / nöbet değişimi', metin: 'Değişim isteği açın, gönüllü üstlensin.' },
      { sec: 'text=📊 Hızlı anket', ad: 'Hızlı anket', metin: '' },
      { sec: 'text=💐 Teşekkür kartları', ad: 'Teşekkür kartı', metin: 'Bir meslektaşınıza teşekkür edin.' },
    ],
  },
  {
    id: 'o-oda-oyunlar',
    hesap: 'brans',
    yol: '/ogretmenler-odasi?sekme=oyunlar',
    isaretler: [
      { sec: 'text=🏆 Haftalık lig', ad: 'Haftalık lig', metin: 'Teneffüste kısa zekâ oyunları, dostça bir lig.' },
      { sec: 'text=Rozetlerim', ad: 'Rozetler', metin: '' },
    ],
  },
  {
    id: 'o-duyurular',
    hesap: 'brans',
    yol: '/duyurular',
    isaretler: [{ sec: 'button:has-text("Duyuru yaz")', ad: 'Duyuru yaz', metin: 'Derse girdiğiniz sınıflara (okul ayarına bağlı).' }],
  },
  {
    id: 'o-iletisim-sohbet',
    hesap: 'brans',
    yol: `/iletisim?c=${SOHBET_ELIF_MAT}`,
    isaretler: [
      { sec: 'button.srow', ad: 'Konuşmalar', metin: 'Her veli için ayrı; okunmamışlar işaretli.' },
      { sec: 'textarea', ad: 'Yanıt yazın', metin: 'Veli, telefonundan bildirim alır.' },
      { sec: 'button:text-is("Gönder")', ad: 'Gönder', metin: 'Okundu bilgisi mesajın altında görünür.' },
    ],
  },
  {
    id: 'o-galeri',
    hesap: 'brans',
    yol: '/galeri',
    isaretler: [
      { sec: 'text=Son eklenenler', ad: 'Son eklenenler', metin: '' },
      { sec: 'text=Tüm albümler', ad: 'Albümler', metin: 'Etkinlik fotoğrafları; yalnız okul ailesi görür.' },
    ],
  },
  {
    id: 'o-galeri-album',
    hesap: 'brans',
    yol: `/galeri?album=${ALBUM}`,
    isaretler: [
      { sec: 'h1:has-text("Bilim Şenliği")', ad: 'Albüm', metin: 'Tarih, kategori ve açıklama.' },
      { sec: 'button:has-text("Slayt gösterisi")', ad: 'Slayt gösterisi', metin: 'Tahtada ya da toplantıda tam ekran.' },
    ],
  },

  // ------------------------------------------------------------ rehber (Selin Aksoy)
  {
    id: 'r-bugun',
    hesap: 'rehber',
    yol: '/bugun',
    isaretler: [
      { sec: 'text=Günün akışı', ad: 'Günün akışı', metin: 'Bugünkü görüşmeleriniz saat sırasıyla.' },
      { sec: 'h2:has-text("Bugün bakman gereken öğrenciler")', ad: 'Bakmanız gereken öğrenciler', metin: 'Düşüş, tekrar eden hata, gecikmiş görev.' },
      { sec: 'text=Bu hafta okulda', ad: 'Bu hafta okulda', metin: '' },
      { sec: 'a:has-text("Deneme yükle"), button:has-text("Deneme yükle")', ad: 'Deneme yükle', metin: 'Yeni deneme sonucunu girmenin kısa yolu.' },
    ],
  },
  {
    id: 'r-denemeler',
    hesap: 'rehber',
    yol: '/denemeler',
    isaretler: [
      { sec: 'text=Yükle', ad: 'Dört adım', metin: 'Yükle → Oku → Kontrol → Yayınla.' },
      { sec: 'text=PDF\'ini seç', ad: 'PDF’i bırakın', metin: 'Yayınevinin sonuç PDF’i bilgisayarda okunur.' },
      { sec: 'text=Excel / CSV', ad: 'Excel ya da elle', metin: 'PDF yoksa Excel/CSV ya da elle giriş.' },
      { sec: 'text=Yaklaşan denemeler', ad: 'Yaklaşan denemeler', metin: 'Velinin takviminde de görünür.' },
    ],
  },
  {
    id: 'r-ogrenci-gelisim',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}`,
    isaretler: [
      { sec: 'button:has-text("Görüşme planla")', ad: 'Görüşme planla', metin: 'Veli, öğrenci ya da ikisiyle.' },
      { sec: 'button:has-text("Veli raporu")', ad: 'Veli raporu', metin: 'Deneme sonrası veliye giden rapor.' },
      { sec: 'button:has-text("Görev ata")', ad: 'Görev ata', metin: 'Konuya özel, ölçülebilir görev.' },
      ...OGRENCI_SEKMELERI,
    ],
  },
  { id: 'r-ogrenci-konular', hesap: 'rehber', yol: (d) => `/ogrenciler/${d.elif}?sekme=konular`, kaydir: { telefon: sekme('Konular') }, isaretler: [] },
  { id: 'r-ogrenci-denemeler', hesap: 'rehber', yol: (d) => `/ogrenciler/${d.elif}?sekme=denemeler`, kaydir: { telefon: sekme('Denemeler') }, isaretler: [] },
  {
    id: 'r-ogrenci-gorevler',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=gorevler`,
    kaydir: { telefon: sekme('Görevler') },
    isaretler: [
      { sec: sekme('Kartlar'), ad: 'Kartlar / takip tablosu', metin: 'Her görev bir kart; tablo görünümü de var.' },
      { sec: 'text=Gecikti', ad: 'Durum', metin: 'Gecikti, devam ediyor, tamamlandı; veli de görür.' },
    ],
  },
  {
    id: 'r-ogrenci-gorusmeler',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=gorusmeler`,
    kaydir: { telefon: sekme('Görüşmeler') },
    isaretler: [
      { sec: 'text=Görüşme hazırlığı', ad: 'Görüşme hazırlığı', metin: 'Son denemeler, açık görevler ve önceki kararlar hazır.' },
      { sec: 'text=Önceki kararlar', ad: 'Kararlar', metin: 'Yapıldı / yapılmadı olarak izlenir.' },
    ],
  },
  { id: 'r-ogrenci-raporlar', hesap: 'rehber', yol: (d) => `/ogrenciler/${d.elif}?sekme=raporlar`, kaydir: { telefon: sekme('Raporlar') }, isaretler: [] },
  {
    id: 'r-rapor-yaz',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}`,
    eylem: tikla('button:has-text("Veli raporu")'),
    isaretler: [
      { sec: 'button:has-text("Yapay zekâ")', ad: 'Yapay zekâ ile yaz', metin: 'Yalnız sayılar gider; ad, okul, not gönderilmez.' },
      { sec: 'button:has-text("Velinin gördüğü")', ad: 'Önizleme', metin: 'Velinin ve öğrencinin göreceği ilk sayfa.' },
      { sec: 'button:has-text("Gönder")', ad: 'Onaylayıp gönderin', metin: 'Siz göndermeden veli görmez.' },
    ],
  },
  {
    id: 'r-ogrenci-devamsizlik',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=devamsizlik`,
    kaydir: { telefon: sekme('Devamsızlık') },
    isaretler: [{ sec: 'text=Sınırlar · 2026-2027', ad: 'Sınırlar', metin: 'Özürlü / özürsüz gün sayısı ve kalan hak.' }],
  },
  {
    id: 'r-ogrenci-hedef',
    hesap: 'rehber',
    yol: (d) => `/ogrenciler/${d.elif}?sekme=hedef`,
    kaydir: { telefon: sekme('Hedef') },
    isaretler: [{ sec: 'text=Hedef simülatörü', ad: 'Hedef simülatörü', metin: '“Matematikte 3 net artarsa puan ne olur?” sorusunu yanıtlar.' }],
  },
  {
    id: 'r-raporlar',
    hesap: 'rehber',
    yol: '/raporlar',
    isaretler: [
      { sec: sekme('Denemeye göre'), ad: 'Denemeye göre', metin: 'Bir denemenin tüm raporları bir arada.' },
      { sec: 'button:has-text("Raporları hazırla")', ad: 'Hazırla ve gönder', metin: 'Toplu PDF, WhatsApp ya da tek tuşla gönderim.' },
      { sec: sekme('Gelişim dosyası'), ad: 'Gelişim dosyası', metin: 'Dönem boyunca öğrencinin tüm yolculuğu.' },
    ],
  },
  {
    id: 'r-siniflar',
    hesap: 'rehber',
    yol: '/siniflar?gorunum=analiz',
    isaretler: [
      { sec: 'text=Bulgular', ad: 'Bulgular', metin: '' },
      { sec: 'button:has-text("PDF indir")', ad: 'PDF', metin: '' },
    ],
  },
  {
    id: 'r-etut',
    hesap: 'rehber',
    yol: '/etut',
    isaretler: [
      { sec: sekme('Lise'), ad: 'Kademe ve gün', metin: 'Ortaokul / lise; hangi Cumartesi.' },
      { sec: 'button:has-text("Değişiklikleri yayınla")', ad: 'Yayınla', metin: 'Öğretmen, öğrenci ve veliye bildirim gider.' },
      { sec: 'button:has-text("PDF indir")', ad: 'PDF / yazdır', metin: 'Panoya asılacak program.' },
    ],
  },
  {
    id: 'r-duyurular',
    hesap: 'rehber',
    yol: '/duyurular',
    isaretler: [
      { sec: 'button:has-text("Duyuru yaz")', ad: 'Duyuru yaz', metin: 'Okul, kademe ya da sınıf seçin; ek ve görsel ekleyin.' },
      { sec: 'text=Veli toplantısı daveti', ad: 'Yayındaki duyurular', metin: '' },
    ],
  },
  {
    id: 'r-takvim',
    hesap: 'rehber',
    yol: '/takvim',
    isaretler: [
      { sec: 'button:has-text("Excel")', ad: 'Excel’den yükle', metin: 'Yıllık sınav takvimini tek seferde.' },
      { sec: 'button:has-text("Afiş indir")', ad: 'Afiş indir', metin: 'Aylık takvim afişi (PDF).' },
    ],
  },
  { id: 'r-odevler', hesap: 'rehber', yol: '/odevler', isaretler: [] },

  // ------------------------------------------------------------ yönetici (Nazan Erdem)
  {
    id: 'y-bugun',
    hesap: 'admin',
    yol: '/bugun',
    isaretler: [
      { sec: 'text=Yapılacaklar', ad: 'Yapılacaklar', metin: 'Onay bekleyen kayıtlar, KVKK başvuruları, veri sağlığı.' },
      { sec: 'h2:has-text("Bugün bakman gereken öğrenciler")', ad: 'Okulun öğrenci gündemi', metin: '' },
    ],
  },
  {
    id: 'y-onaylar',
    hesap: 'admin',
    yol: '/onaylar',
    isaretler: [
      { sec: 'h1:has-text("Kayıt onayları")', ad: 'Bekleyen kayıtlar', metin: 'Kendi kaydolan veli ve öğretmenler onay bekler.' },
      { sec: 'button:text-is("Onayla")', ad: 'Onayla', metin: 'Onaylanmayan hesap hiçbir öğrenci verisi göremez.' },
    ],
  },
  ...[
    ['kurulum', [{ sec: 'h2:has-text("Kurulum sihirbazı")', ad: 'Kurulum sihirbazı', metin: 'Okulu adım adım kurar: yıl, sınıf, ders, kişiler.' }]],
    ['tum_ayarlar', []],
    ['genel', [{ sec: 'text=Görünüm ve karşılama', ad: 'Logo ve tema', metin: 'Okul adı, iletişim, logo, karşılama metni.' }]],
    ['moduller', []],
    ['yillar', [{ sec: 'button:has-text("Eğitim yılı ekle")', ad: 'Yeni döneme geçiş', metin: 'Sınıf atlatma ve geçmiş dönem arşivi.' }]],
    ['anasayfa', [{ sec: sekme('Veli'), ad: 'Rol rol ana sayfa', metin: 'Hangi kart görünsün, hangi sırada.' }]],
    ['guvenlik', [{ sec: 'text=Hesap rolleri ve yönetici atama', ad: 'Roller', metin: 'Müdür yardımcısı, rehber, özel roller.' }]],
    ['kullanim', [{ sec: 'text=Bölüm kullanımı', ad: 'Kullanım panosu', metin: 'Hangi bölüm ne kadar kullanılıyor.' }]],
    ['kvkk', [{ sec: sekme('Bekleyenler'), ad: 'KVKK başvuruları', metin: 'Velilerin bilgi / silme talepleri, süre takibi.' }]],
    ['ayar_gecmisi', []],
    ['siniflar', [{ sec: 'button:has-text("Sınıf ekle")', ad: 'Sınıflar', metin: 'Kademe kademe şubeler ve sınıf öğretmenleri.' }]],
    ['dersler', []],
    ['saatler', [{ sec: 'button:has-text("Ders saati ekle")', ad: 'Ders saatleri', metin: 'Zil saatleri; program ve tahta buna göre çalışır.' }]],
    ['atamalar', []],
    ['program', [
      { sec: 'button:has-text("Görselden yükle")', ad: 'Görselden yükle', metin: 'Ders programı fotoğrafından okunur, hücre hücre kontrol edilir.' },
      { sec: 'button:has-text("Tüm sınıflar: PDF indir")', ad: 'Toplu indir', metin: 'Her sınıf ve öğretmen için görsel / PDF.' },
    ]],
    ['yoklama', [{ sec: 'button:text-is("Gelmedi")', ad: 'Siteden yoklama', metin: 'Geldi, gelmedi, geç, izinli, raporlu.' }]],
    ['yoklama_ayar', [{ sec: 'text=Akıllı tahtalar · BK Akıllı Yoklama (pilot)', ad: 'Akıllı tahtalar', metin: 'Tahta ekle, eşleştirme kodu al, kilidi aç.' }]],
    ['gunluk_kontrol', [{ sec: 'text=Kontrol maddeleri', ad: 'Kontrol maddeleri', metin: 'Madde ekleyin; veliye bildirim eşiğini belirleyin.' }]],
    ['yemek', [{ sec: 'button:has-text("Görselden yükle")', ad: 'Yemek listesi', metin: 'Aylık listeyi görselden okutun.' }]],
    ['odev', []],
    ['denemeler', []],
    ['hedefler', []],
    ['mesaj', []],
    ['duyurular', []],
    ['oda', [{ sec: 'text=Bölümler', ad: 'Öğretmenler Odası ayarları', metin: 'Bölümleri aç/kapat, mesaj saklama süresi.' }]],
    ['listeler', [
      { sec: 'text=1. Kişiler ve şablon', ad: 'Liste Oluştur', metin: 'Sınıf, veli, gezi, imza listeleri; PDF ya da Excel.' },
      { sec: 'text=Standart sınıf listesi', ad: 'Hazır şablonlar', metin: '' },
    ]],
    ['ogrenciler', []],
    ['ogretmenler', [{ sec: 'button:has-text("Öğretmen ekle")', ad: 'Öğretmen ekle', metin: 'Davet e-postası otomatik gider.' }]],
    ['veliler', []],
    ['veli_davet', [
      { sec: 'h3:has-text("Kart bas")', ad: 'QR davet kartı', metin: 'Her öğrenciye kişisel kod; çantayla eve gider.' },
      { sec: 'button:has-text("Kartları indir")', ad: 'Toplu PDF', metin: 'Sınıf sınıf yazdırın ya da WhatsApp’tan gönderin.' },
    ]],
    ['kapali', []],
    ['aktarim', [{ sec: 'button:has-text("Şablonu indir")', ad: 'Toplu aktarım', metin: 'Excel/CSV şablonuyla öğrenci ve öğretmen listesi.' }]],
    ['veri_sagligi', [{ sec: 'text=Tekrar olabilecek öğrenciler', ad: 'Veri sağlığı', metin: 'Tekrar eden kayıt, eksik okul no, velisiz öğrenci.' }]],
    ['bursluluk', [{ sec: 'text=Seanslar ve kontenjan', ad: 'Bursluluk', metin: 'Sınav, seans ve kontenjan; başvurular burada.' }]],
    ['galeri', [{ sec: 'text=Kategoriler', ad: 'Galeri ayarları', metin: 'Kategoriler, onay, indirme izni.' }]],
  ].map(([s, isaretler]) => ({ id: `y-yonetim-${s}`, hesap: 'admin', yol: `/yonetim?sekme=${s}`, isaretler, kaydir: { telefon: isaretler[0] && typeof isaretler[0].sec === "string" ? isaretler[0].sec : null } })),
  {
    id: 'y-gozetmen',
    hesap: 'admin',
    yol: '/gozetmen',
    isaretler: [
      { sec: 'button:has-text("Ortaokul denemesi")', ad: 'Sınav türü', metin: 'Deneme, TYT, AYT, diğer.' },
      { sec: 'button:has-text("ATAMAYI YAP")', ad: 'Atamayı yap', metin: 'Boş dersi olan öğretmenler adil dağıtılır.' },
      { sec: 'button:has-text("Görsel indir")', ad: 'Çizelge', metin: 'Gözetmen çizelgesi görsel ya da PDF.' },
    ],
  },
  {
    id: 'y-etkinlik',
    hesap: 'admin',
    yol: '/etkinlik',
    isaretler: [
      { sec: sekme('Girenler'), ad: 'Girenler', metin: 'Kim, ne zaman, hangi cihazdan girdi.' },
      { sec: sekme('Girmeyenler'), ad: 'Girmeyenler', metin: 'Hiç girmemiş öğretmen ve veliler: hatırlatma için.' },
    ],
  },
  {
    id: 'y-ayarlar',
    hesap: 'admin',
    yol: '/ayarlar',
    isaretler: [
      { sec: 'text=Bugün kuralları', ad: 'Bugün kuralları', metin: 'Hangi düşüş “dikkat” sayılsın.' },
      { sec: 'text=Yapay zekâ', ad: 'Yapay zekâ', metin: 'Aç/kapat ve aylık kullanım sınırı.' },
    ],
  },
  {
    id: 'y-galeri',
    hesap: 'admin',
    yol: '/galeri',
    isaretler: [
      { sec: 'button:has-text("Albüm oluştur")', ad: 'Albüm oluştur', metin: 'Fotoğraf ve video; kademe ya da sınıfa özel.' },
      { sec: 'text=Tüm albümler', ad: 'Albümler', metin: '' },
    ],
  },
  {
    id: 'y-profil-menu',
    hesap: 'admin',
    yol: '/bugun',
    eylem: profilMenu,
    isaretler: [
      { sec: 'a.pitem:has-text("Okul ayarları")', ad: 'Okul ayarları', metin: '' },
      { sec: 'a.pitem:has-text("Etkinlik günlüğü")', ad: 'Etkinlik günlüğü', metin: '' },
    ],
  },
  {
    id: 'y-bursluluk-form',
    yol: '/bursluluk',
    isaretler: [
      { sec: 'text=2027 Bursluluk Sınavı', ad: 'Herkese açık başvuru', metin: 'buluskurementor.com/bursluluk adresi okul sitesine konur.' },
      { sec: sekme('Başvurumu görüntüle'), ad: 'Başvuru takibi', metin: 'Aday takip koduyla bakar.' },
    ],
  },

  // ------------------------------------------------------------ veli (Ayşe Yıldız; çocukları Elif 8/A ve Can 4/A)
  {
    id: 'v-panel',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/panel',
    isaretler: [
      { sec: 'button:text-is("Can")', ad: 'Çocuk değiştir', metin: 'Birden çok çocuğunuz varsa tek dokunuşla geçin.' },
      { sec: 'text=Bu hafta Elif', ad: 'Bu hafta', metin: 'Ödev, görev, deneme ve devamsızlık özeti.' },
      { sec: 'text=Sizden beklenen', ad: 'Sizden beklenen', metin: 'Okunmamış mesaj, görüşme yanıtı, yeni rapor.' },
      zil,
    ],
  },
  {
    id: 'v-ozet',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/ozet',
    isaretler: [
      { sec: 'text=Son deneme', ad: 'Son deneme', metin: 'Toplam net ve önceki denemeye göre değişim.' },
      { sec: 'text=Puan', ad: 'Puan ve hedef', metin: '' },
      { sec: 'h2:text-is("Gelişim")', ad: 'Gelişim grafiği', metin: 'Çocuğunuz yalnız kendisiyle kıyaslanır; sınıf sıralaması yoktur.' },
    ],
  },
  {
    id: 'v-ozet-can',
    hesap: 'veli',
    cocuk: CAN,
    yol: '/ozet',
    isaretler: [
      { sec: 'text=Görüşmeler', ad: 'Özet', metin: 'Deneme olmayan sınıflarda görev, rapor, görüşme ve öğretmen notları.' },
      { sec: 'text=🙋 Çözemedim', ad: 'Çözemedim', metin: 'Çözemediği sorunun fotoğrafını öğretmenine gönderir.' },
    ],
  },
  {
    id: 'v-okul',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/okul',
    isaretler: [
      { sec: 'text=Bugünün dersleri', ad: 'Bugünün dersleri', metin: 'Ders, öğretmen ve saat.' },
      { sec: 'text=Haftalık ders programı', ad: 'Haftalık program', metin: '' },
      { sec: 'button:text-is("Görsel indir")', ad: 'Programı indir', metin: 'Görsel ya da PDF; buzdolabına asın.' },
    ],
  },
  {
    id: 'v-odevler',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/odevler',
    isaretler: [
      { sec: sekme('Bekleyen (4)'), ad: 'Bekleyen', metin: 'Son günü yaklaşan ödevler.' },
      { sec: sekme('Geciken / eksik (3)'), ad: 'Geciken / eksik', metin: 'Öğretmenin kontrol sonucu.' },
    ],
  },
  {
    id: 'v-gorevler',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/gorevler',
    isaretler: [
      { sec: 'text=Olasılık', ad: 'Rehberlik görevi', metin: 'Konu, soru sayısı ve son gün.' },
      { sec: 'text=Gecikti', ad: 'Durum', metin: 'İlerleme çubuğuyla; öğrenci işaretledikçe güncellenir.' },
    ],
  },
  {
    id: 'v-etut',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/etut',
    isaretler: [
      { sec: 'text=Yaklaşan etütler', ad: 'Yaklaşan etütler', metin: 'Cumartesi; saat, ders ve öğretmen.' },
      { sec: 'text=Geçmiş etütler', ad: 'Katılım', metin: 'Katıldı / katılmadı.' },
    ],
  },
  {
    id: 'v-takvim',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/takvim',
    isaretler: [{ sec: sekme('Liste'), ad: 'Takvim / liste', metin: 'Sınavlar, toplantılar, tatiller, etütler.' }],
  },
  {
    id: 'v-raporlar',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/raporlar',
    isaretler: [{ sec: 'text=LGS Türkiye Geneli 8', ad: 'Gelişim raporu', metin: 'Her denemeden sonra öğretmenin onayladığı rapor; PDF.' }],
  },
  { id: 'v-rapor-ac', hesap: 'veli', cocuk: ELIF, yol: '/raporlar', eylem: tikla('text=LGS Türkiye Geneli 8'), isaretler: [] },
  {
    id: 'v-gorusmeler',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/gorusmeler',
    isaretler: [
      { sec: 'text=Elif Yıldız · Veli görüşmesi', ad: 'Planlanan görüşme', metin: 'Tarih, saat ve konu.' },
      { sec: 'button:has-text("Katılacağım")', ad: 'Katılacağım', metin: '' },
      { sec: 'button:has-text("Başka zaman")', ad: 'Başka zaman', metin: 'Uygun değilseniz yeni zaman isteyin.' },
    ],
  },
  {
    id: 'v-hedefim',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/hedefim',
    isaretler: [
      { sec: 'text=Hedef okul', ad: 'Tahmini puan', metin: 'Son denemeye göre; kesin sonuç değildir.' },
      { sec: 'text=Hedef okullar', ad: 'Hedef okullar', metin: 'Taban puana ne kadar kaldığı.' },
    ],
  },
  {
    id: 'v-duyurular',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/duyurular',
    isaretler: [{ sec: 'text=Veli toplantısı daveti', ad: 'Duyurular', metin: 'Okulun, kademenin ve sınıfın duyuruları.' }],
  },
  {
    id: 'v-iletisim-sohbet',
    hesap: 'veli',
    cocuk: ELIF,
    yol: `/iletisim?c=${SOHBET_ELIF_MAT}`,
    isaretler: [
      { sec: 'button:has-text("Yeni mesaj")', ad: 'Yeni mesaj', metin: 'Çocuğunuzun öğretmenleri, rehber servisi, idare.' },
      { sec: 'textarea', ad: 'Mesaj', metin: 'Öğretmen okuyunca “okundu” görünür.' },
    ],
  },
  {
    id: 'v-galeri',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/galeri',
    isaretler: [{ sec: 'text=Tüm albümler', ad: 'Okul albümleri', metin: 'Yalnız okul ailesi görür; izin varsa indirebilirsiniz.' }],
  },
  { id: 'v-galeri-album', hesap: 'veli', cocuk: ELIF, yol: `/galeri?album=${ALBUM}`, isaretler: [] },
  {
    id: 'v-bildirimler',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/bildirimler',
    isaretler: [{ sec: 'button:has-text("Tümünü okundu")', ad: 'Bildirimler', metin: 'Yeni ödev, rapor, mesaj ve duyurular.' }],
  },
  {
    id: 'v-profil-menu',
    hesap: 'veli',
    cocuk: ELIF,
    yol: '/panel',
    eylem: profilMenu,
    isaretler: [{ sec: 'a.pitem:has-text("Hesap ayarları")', ad: 'Hesap ayarları', metin: 'Şifre, e-posta, görünüm.' }],
  },

  // ------------------------------------------------------------ öğrenci (Elif Yıldız)
  {
    id: 's-panel',
    hesap: 'ogrenci',
    yol: '/panel',
    isaretler: [
      { sec: 'text=Haftalık hedefin', ad: 'Haftalık hedef', metin: '' },
      { sec: 'text=Bugünün 3 konusu', ad: 'Bugünün 3 konusu', metin: 'Denemelerdeki yanlışlarından seçilir.' },
    ],
  },
  {
    id: 's-ozet',
    hesap: 'ogrenci',
    yol: '/ozet',
    kaydir: 'text=📒 Yanlış defteri',
    isaretler: [
      { sec: 'text=📒 Yanlış defteri', ad: 'Yanlış defteri', metin: '' },
      { sec: 'text=🙋 Çözemedim', ad: 'Çözemedim', metin: 'Soru fotoğrafı öğretmene gider.' },
    ],
  },
  {
    id: 's-gorevler',
    hesap: 'ogrenci',
    yol: '/gorevler',
    isaretler: [
      { sec: 'button:has-text("+5 soru")', ad: 'İlerlemeyi işaretle', metin: 'Çözdükçe ekler; öğretmeni görür.' },
      { sec: 'button:has-text("Tamamladım")', ad: 'Tamamladım', metin: '' },
    ],
  },
  { id: 's-okul', hesap: 'ogrenci', yol: '/okul', isaretler: [] },
  { id: 's-etut', hesap: 'ogrenci', yol: '/etut', isaretler: [] },
  { id: 's-hedefim', hesap: 'ogrenci', yol: '/hedefim', isaretler: [] },
  { id: 's-odevler', hesap: 'ogrenci', yol: '/odevler', isaretler: [] },
]
