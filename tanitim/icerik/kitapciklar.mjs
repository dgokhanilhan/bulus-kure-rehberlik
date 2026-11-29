// Dört tanıtım kitapçığının sayfaları. Ekran görüntüleri ve numaralı işaretler tanitim/icerik/ekranlar.mjs'den gelir.
// Sayfa türleri (scripts/tanitim/kitapcik.mjs): icindekiler, bolum, kartlar, ozellik, adimlar, ikili, telefonlar, sss,
// anaEkran, iletisim, kapanis. Metinlerde **kalın** kullanılabilir. Kitapçıklar herkese "siz" diye seslenir.
//
// ozellik: { baslik, alt, ekran, yalniz?: 'masaustu'|'telefon', kademe?: [..], ipucu?, not?, maddeler?: [..] }

const LGS = 'Ortaokul · 8. sınıf (LGS)'
const HEDEF = '8, 11 ve 12. sınıflar'
const PILOT = 'Pilot: akıllı tahtalı sınıflar'

// ---------------------------------------------------------------- ortak bölümler
function nedir(kartlar, alt) {
  return { tur: 'kartlar', baslik: 'Buluş Küre Mentörlük Sistemi nedir?', alt, kartlar, listeAd: 'Buluş Küre Mentörlük Sistemi nedir?' }
}

function ilkGirisPersonel(no) {
  return [
    { tur: 'bolum', no, baslik: 'İlk giriş', kisa: 'Davet, şifre, iki adımlı doğrulama, telefon', alt: 'Hesabınız okul tarafından açılır. İlk girişte birkaç dakikanızı alacak dört kısa adım var.' },
    {
      tur: 'adimlar',
      baslik: 'Hesabınızı dört adımda açın',
      alt: 'Okul idaresi sizi eklediğinde e-posta adresinize bir davet bağlantısı gelir.',
      adimlar: [
        { ikon: 'e-posta', yerine: '**Davet e-postası**\n\nE-postadaki bağlantıya dokunun.\n\nGelen kutusunda yoksa “Gereksiz” klasörüne bakın.', ad: 'Davet e-postası', metin: 'Bağlantı sizi doğrudan şifre ekranına getirir.' },
        { ekran: 'sifre-belirle', ad: 'Şifrenizi belirleyin', metin: 'En az 8 karakter.' },
        { ekran: 'kvkk-onay', ad: 'Aydınlatma ve açık rıza', metin: 'Bir kez okunur ve onaylanır.' },
        { ekran: 'iki-adim', ad: 'İki adımlı doğrulama', metin: 'Yöneticide zorunlu; öğretmende okul ayarına bağlı.' },
      ],
      not: 'Şifrenizi ve doğrulama kodlarınızı kimseyle paylaşmayın. Okul çalışanları da dahil hiç kimse şifrenizi sormaz.',
    },
    {
      tur: 'ozellik',
      baslik: 'Her gün giriş',
      alt: 'buluskurementor.com adresine e-posta ve şifrenizle girersiniz. Telefon, tablet ve bilgisayarda aynı hesap.',
      ekran: 'giris',
      ipucu: 'İki adımlı doğrulama açıksa şifreden sonra telefonunuzdaki Authenticator uygulamasında görünen 6 haneli kod sorulur.',
    },
    {
      tur: 'ozellik',
      baslik: 'İki adımlı doğrulama',
      alt: 'Şifreniz başkasının eline geçse bile hesabınıza girilemez. Google ya da Microsoft Authenticator ile çalışır.',
      ekran: 'iki-adim',
      kademe: ['Yöneticide zorunlu'],
      ipucu: 'Telefonunuzu değiştirmeden önce okul idaresine haber verin; doğrulama sıfırlanıp yeni telefona kurulur.',
    },
    { tur: 'anaEkran', baslik: 'Telefonunuza ekleyin', alt: 'Buluş Küre Mentörlük Sistemi bir uygulama gibi ana ekranınızdan açılır; mağazadan indirmeniz gerekmez.', not: 'iPhone ve Android uygulamaları hazırlanıyor. Yayınlandığında aynı hesapla girersiniz; ayrıca duyurulacak.' },
    {
      tur: 'ozellik',
      baslik: 'Bildirimler ve profil menüsü',
      alt: 'Sağ üstteki zil yeni olan her şeyi toplar. Yanındaki adınıza dokununca profil menüsü açılır.',
      ekran: 'bildirim-zili',
      ipucu: 'Birden çok rolünüz varsa (örneğin hem öğretmen hem rehber) profil menüsünden rol değiştirirsiniz.',
    },
    {
      tur: 'ozellik',
      baslik: 'Hesap ayarları',
      alt: 'Şifre ve e-posta değişikliği, iki adımlı doğrulama, görünüm ve (pilot sınıflarda) tahta yoklama PIN’iniz.',
      ekran: 'hesap-ayarlari',
    },
  ]
}

function ilkGirisVeli(no) {
  return [
    { tur: 'bolum', no, baslik: 'İlk giriş', kisa: 'Davet kodu, hesap, telefon', alt: 'Hesabınızı okulun verdiği davet kodu ya da QR kartla birkaç dakikada açarsınız.' },
    {
      tur: 'adimlar',
      baslik: 'Hesabınızı üç adımda açın',
      alt: 'Çocuğunuzla eve gelen QR kartı telefonunuzun kamerasıyla okutun ya da okulun gönderdiği bağlantıya dokunun.',
      adimlar: [
        { ekran: 'veli-davet', ad: 'Davet kodu', metin: 'Bilgilerinizi yazıp “Hesabımı aç”a dokunun.' },
        { ekran: 'kvkk-onay-veli', ad: 'Aydınlatma ve açık rıza', metin: 'Bir kez okunur ve onaylanır.' },
        { ekran: 'cocuk-sec', ad: 'Çocuğunuzu seçin', metin: 'Birden çok çocuğunuz varsa.' },
      ],
      not: 'Davet kodu kişiseldir ve süresi vardır. Kartınız kaybolduysa okul sekreterliğinden yenisini isteyin. Kardeşler için ayrı kod gerekmez; okul hepsini aynı hesaba bağlar.',
    },
    {
      tur: 'ozellik',
      baslik: 'Her gün giriş',
      alt: 'buluskurementor.com adresine e-posta ve şifrenizle girersiniz. Şifrenizi unutursanız “Şifremi unuttum” ile yenilersiniz.',
      ekran: 'giris',
    },
    { tur: 'anaEkran', baslik: 'Telefonunuza ekleyin', alt: 'Buluş Küre Mentörlük Sistemi bir uygulama gibi ana ekranınızdan açılır; mağazadan indirmeniz gerekmez.', not: 'iPhone ve Android uygulamaları hazırlanıyor. Yayınlandığında aynı hesapla girersiniz; ayrıca duyurulacak.' },
  ]
}

const SSS_ORTAK = [
  ['Şifremi unuttum, ne yapmalıyım?', 'Giriş ekranında **Şifremi unuttum**’a dokunun. E-postanıza gelen bağlantıyla yeni şifre belirlersiniz.'],
  ['Telefonda ve bilgisayarda ayrı hesap mı gerekir?', 'Hayır. Aynı e-posta ve şifreyle her cihazdan girersiniz; bilgiler her yerde aynıdır.'],
  ['Uygulamayı mağazadan indirmem gerekiyor mu?', 'Şimdilik hayır. Tarayıcıdan açıp **Ana ekrana ekle** demeniz yeterli. Mağaza uygulamaları yayınlandığında duyurulacak.'],
  ['Ekranda bir hata gördüm.', 'Hatalar sisteme kendiliğinden kaydedilir. Yine de ne yaparken olduğunu kısaca okul idaresine iletirseniz çok yardımcı olur.'],
]

// Sürüm notları: her yeni sürümde en üste bir kart eklenir (tanitim/DEGISIKLIKLER.md ile aynı).
const SURUM_NOTLARI = {
  tur: 'kartlar',
  baslik: 'Sürüm notları',
  alt: 'Kitapçığın hangi sürümünü okuduğunuzu alt bilgideki sürüm numarasından anlarsınız.',
  listeAd: 'Sürüm notları',
  kartlar: [
    { ikon: '1.0', baslik: 'Sürüm 1.0 · 29 Kasım 2026', metin: 'İlk sürüm: açılış toplantısı için hazırlandı. Pilot süreçteki tüm bölümler, BK Akıllı Yoklama, veli daveti kampanyası, ders programı ve gözetmen çizelgesi indirme dahil.' },
  ],
  dip: 'Buluş Küre Mentörlük Sistemi sürekli gelişiyor; ekranlarda küçük farklar görebilirsiniz. Önemli yenilikler kitapçığın sonraki sürümüne eklenir.',
}

const KAPANIS = { tur: 'kapanis', baslik: 'Hayırlı ve verimli bir dönem dileriz.', alt: 'Sorularınız için okul idaresine ve rehberlik servisine her zaman ulaşabilirsiniz.' }

// ---------------------------------------------------------------- 1. öğretmen
const ogretmen = {
  id: 'ogretmen',
  dosya: 'Bulus-Kure-Mentorluk-Ogretmen-Kitapcigi',
  ad: 'Öğretmen Kitapçığı',
  kime: 'Branş öğretmenleri ve sınıf öğretmenleri için: ilkokul, ortaokul ve lise.',
  kapakEkrani: 'o-panel',
  sayfalar: [
    { tur: 'icindekiler', alt: 'Bölümler menü sırasıyla değil, gün içinde yaptığınız işlere göre dizildi.' },
    nedir(
      [
        { baslik: 'Günün tek ekranda', metin: 'Bugünkü dersleriniz, kontrol bekleyen ödevler, mesajlar ve nöbetiniz ana sayfanızda.' },
        { baslik: 'Yoklama bir dakikada', metin: 'Akıllı tahtada dokun-gönder; PIN ya da telefonla QR onayı. Veliye bildirim kendiliğinden gider.' },
        { baslik: 'Öğrenciyi tanıyın', metin: 'Derse girdiğiniz her öğrencinin gelişimi, notları, devamsızlığı ve günlük kontrolü tek dosyada.' },
        { baslik: 'Ödev ve etüt takibi', metin: 'Ödevi verin, kontrolü işaretleyin; veli ve öğrenci anında görür.' },
        { baslik: 'Veliyle güvenli iletişim', metin: 'Telefon numaranızı paylaşmadan mesajlaşın; toplantı dosyaları hazır gelir.' },
        { baslik: 'Öğretmenler Odası', metin: 'Kademe ve zümre sohbetleri, pano, ders/nöbet değişimi ve teneffüs oyunları.' },
      ],
      'Öğrenciyle ilgili her şey tek yerde: daha az kâğıt, daha az kayıp bilgi, öğrenciye daha çok zaman.',
    ),
    ...ilkGirisPersonel(1),

    { tur: 'bolum', no: 2, baslik: 'Güne başlarken', kisa: 'Ana sayfa, ders programı, nöbet', alt: 'Her sabah ana sayfanız size bugün ne olduğunu söyler.' },
    { tur: 'ozellik', baslik: 'Ana sayfanız', alt: 'Branş öğretmeninin ana sayfası: bugünkü dersler, kontrol bekleyen ödevler, okunmamış mesajlar.', ekran: 'o-panel', ipucu: 'Derslerin yanındaki **+ Ödev** ve **Not** düğmeleriyle o sınıfa hemen ödev verir ya da öğrenciye not yazarsınız.' },
    { tur: 'ozellik', baslik: 'Sınıf öğretmeninin ana sayfası', alt: 'Sınıf öğretmenleri kendi şubelerinin gününü, ödevlerini ve devamsızlık durumunu görür.', ekran: 'o-sinif-panel', kademe: ['İlkokul · sınıf öğretmeni'] },
    { tur: 'ozellik', baslik: 'Ders programınızı indirin', alt: 'Profil menüsünden haftalık programınızı görsel ya da PDF olarak indirin; telefonunuza kaydedin.', ekran: 'o-program-indir' },
    { tur: 'ozellik', baslik: 'Nöbetlerim', alt: 'Haftalık nöbetlerinizi kaydedin; nöbet gününüzde ana sayfanızda hatırlatılır.', ekran: 'o-nobet' },

    { tur: 'bolum', no: 3, baslik: 'Yoklama ve günlük kontrol', kisa: 'Akıllı tahta, PIN, QR onayı, günlük kontrol', alt: 'BK Akıllı Yoklama ile sabah yoklaması tahtadan alınır; velilere bildirim saat 10:00’da tek seferde gider.' },
    { tur: 'ozellik', baslik: 'Önce PIN’inizi alın', alt: 'Akıllı tahtada yoklama gönderirken kişisel 4 haneli PIN’iniz sorulur. Bir kez alırsınız.', ekran: 'o-pin', kademe: [PILOT] },
    { tur: 'ozellik', baslik: 'Tahtada yoklama: 1. adım', alt: 'Sabah 08:30–09:40 arasında program tahtada kendiliğinden tam ekran açılır. Sınıfın yoklamasını başlatın.', ekran: 'o-tahta-ana', yalniz: 'masaustu', kademe: [PILOT], not: 'İnternet yoksa yoklama tahtada bekler ve bağlantı gelince kendiliğinden gönderilir. Programı kapatmamanız yeterli.' },
    { tur: 'ozellik', baslik: 'Tahtada yoklama: 2. adım', alt: 'Herkes “Geldi” olarak gelir. Gelmeyene dokunun; ⋯ ile geç geldi, izinli, raporlu seçin. Sonra gönderin.', ekran: 'o-tahta-liste', yalniz: 'masaustu', kademe: [PILOT], ipucu: 'PIN tuşlarının yeri her seferinde değişir; öğrenciler PIN’inizi tahmin edemez. 15 dakika içindeki düzeltmede PIN tekrar sorulmaz.' },
    { tur: 'ozellik', baslik: 'PIN yerine telefonla onay', alt: 'Tahtadaki QR kodu telefonunuzun kamerasıyla okutun; açılan sayfada **Onayla ve gönder**’e dokunun.', ekran: 'o-tahta-onay', kademe: [PILOT] },
    { tur: 'ozellik', baslik: 'Günlük kontrol', alt: 'Kıyafet, kitap/defter, ajanda imzası, beden kıyafeti ve telefon teslimi. Eksik olan maddeye dokunmanız yeterli.', ekran: 'o-gunluk-kontrol', kademe: ['Okulun belirlediği sınıflar'] },
    { tur: 'ozellik', baslik: 'Öğrencinin günlük kontrol geçmişi', alt: 'Öğrenci dosyasında ay ay hangi maddenin eksik olduğu görünür. Sınır aşılınca veli bilgilendirilir.', ekran: 'o-ogrenci-gunluk' },

    { tur: 'bolum', no: 4, baslik: 'Öğrencilerim', kisa: 'Liste, öğrenci dosyası, notlar, sınıf analizi, veli toplantısı', alt: 'Derse girdiğiniz öğrencileri görürsünüz; diğer sınıfların bilgisi size açılmaz.' },
    { tur: 'ozellik', baslik: 'Öğrenci listesi', alt: 'Sınıf seçin; son deneme neti, değişimi ve durumu tek tabloda. Bir öğrenciye dokununca dosyası açılır.', ekran: 'o-ogrenciler' },
    { tur: 'ozellik', baslik: 'Öğrenci dosyası', alt: 'Gelişim, denemeler, konular, görevler, notlar, devamsızlık, günlük kontrol, hedef ve etüt sekmeleri.', ekran: 'o-ogrenci-dosyasi', ipucu: 'Grafiklerde yükseliş ↑ ve yeşil, düşüş ↓ ve turuncuyla gösterilir; renk tek başına anlam taşımaz.' },
    { tur: 'ozellik', baslik: 'Öğrenciye not yazın', alt: 'Gözleminizi kısa bir notla kaydedin ve kimlerin göreceğini seçin.', ekran: 'o-ogrenci-notlar', ipucu: 'Veliye açık notlarda etiketleyici sözcükler yerine somut gözlem yazın: “Ödevlerini zamanında getiriyor.”' },
    { tur: 'ozellik', baslik: 'Sınıf analizi', alt: 'Dersinizde sınıfın deneme gelişimi, en çok zorlanılan konular ve öğrenci tablosu.', ekran: 'o-sinif-analiz', kademe: [LGS] },
    { tur: 'ozellik', baslik: 'Branş veli toplantısına hazırlık', alt: 'Her öğrencinin dersinize ait ödevleri, deneme netleri ve gözlem formu hazır gelir.', ekran: 'o-brans-toplanti' },
    { tur: 'ozellik', baslik: 'Sınıf veli toplantısı', alt: 'Sınıf öğretmenleri için öğrenci öğrenci değerlendirme; tüm sınıfı tek PDF olarak yazdırın.', ekran: 'o-veli-toplanti', kademe: ['Sınıf öğretmenleri'] },

    { tur: 'bolum', no: 5, baslik: 'Ödev, etüt ve takvim', kisa: 'Ödev verme ve kontrol, etüt talebi, takvim', alt: 'Verdiğiniz her ödev veli ve öğrencinin ana sayfasına düşer.' },
    { tur: 'ozellik', baslik: 'Ödevler', alt: 'Verdiğiniz ödevler ve teslim durumları. Süresi geçenler kontrolünüzü bekler.', ekran: 'o-odevler' },
    { tur: 'ozellik', baslik: 'Ödev nasıl verilir?', alt: '**Ödev ver**’e dokunun; sınıfı, dersi, son günü yazın. İsterseniz sayfanın fotoğrafını ekleyin.', ekran: 'o-odev-yeni', ipucu: 'Kontrolde her öğrenci için Yaptı, Eksik, Yapmadı, Getirmedi ya da İzinli seçilir; veli sonucu görür.' },
    { tur: 'ozellik', baslik: 'Etüt talebi', alt: 'Cumartesi etüdü gereken konu ve öğrencileri bildirin; rehberlik servisi programa yerleştirir.', ekran: 'o-etut', kademe: ['Ortaokul ve lise'] },
    { tur: 'ozellik', baslik: 'Takvim', alt: 'Sınavlar, ödev son günleri, etütler, toplantılar ve tatiller bir arada.', ekran: 'o-takvim' },

    { tur: 'bolum', no: 6, baslik: 'İletişim ve raporlar', kisa: 'Veli mesajları, duyurular, raporlar, bildirimler', alt: 'Telefon numaranızı paylaşmadan, kayıt altında ve saygılı bir iletişim.' },
    { tur: 'ozellik', baslik: 'Veliyle mesajlaşma', alt: 'Her konuşma bir öğrenciye bağlıdır; okundu bilgisi görünür.', ekran: 'o-iletisim-sohbet', ipucu: 'Mesajlara mesai saatinde yanıt vermeniz yeterli; veliler bunu bilir.' },
    { tur: 'ozellik', baslik: 'Duyurular', alt: 'Okulun ve kademenizin duyuruları; izin verildiyse siz de sınıflarınıza duyuru yazarsınız.', ekran: 'o-duyurular' },
    { tur: 'ozellik', baslik: 'Size gelen raporlar', alt: 'Rehberlik servisinin derslerinize giren öğrenciler için hazırladığı raporları okuyun.', ekran: 'o-raporlar' },
    { tur: 'ozellik', baslik: 'Bildirimler', alt: 'Tüm bildirimleriniz tek listede; türüne göre süzün.', ekran: 'bildirimler' },

    { tur: 'bolum', no: 7, baslik: 'Öğretmenler Odası', kisa: 'Oda, sohbet, pano, öğrenci takip, oyunlar', alt: 'Yalnız öğretmenlerin girdiği dijital öğretmenler odası.' },
    { tur: 'ozellik', baslik: 'Oda', alt: 'Bugün okulda neler var: nöbetçiler, yemek, yaklaşan etkinlikler, doğum günleri.', ekran: 'o-oda' },
    { tur: 'ozellik', baslik: 'Sohbet kanalları', alt: 'Genel, kademe ve zümre kanalları. WhatsApp gruplarına gerek kalmadan.', ekran: 'o-oda-sohbet' },
    { tur: 'ozellik', baslik: 'Pano', alt: 'Notlar, etkinlikler, teşekkür kartları, ders/nöbet değişimi ve hızlı anketler.', ekran: 'o-oda-pano' },
    { tur: 'ozellik', baslik: 'Öğrenci takip', alt: 'Sınıflarınızda dikkat isteyen öğrencileri hızlı süzgeçlerle bulun.', ekran: 'o-oda-takip' },
    { tur: 'ozellik', baslik: 'Oyunlar', alt: 'Teneffüslük zekâ oyunları ve haftalık dostluk ligi.', ekran: 'o-oda-oyunlar' },

    { tur: 'bolum', no: 8, baslik: 'Galeri', kisa: 'Okul albümleri', alt: 'Etkinlik fotoğrafları yalnız okul ailesinin görebildiği albümlerde.' },
    { tur: 'ozellik', baslik: 'Galeri', alt: 'Son eklenen fotoğraflar ve tüm albümler.', ekran: 'o-galeri' },
    { tur: 'ozellik', baslik: 'Albüm ve slayt gösterisi', alt: 'Albümü açın; tahtada ya da veli toplantısında slayt gösterisi başlatın.', ekran: 'o-galeri-album' },

    { tur: 'bolum', no: 9, baslik: 'Sık sorulanlar', kisa: 'Sorular ve kime ulaşırım', alt: '' },
    {
      tur: 'sss',
      baslik: 'Sık sorulan sorular',
      sorular: [
        ['Neden bazı öğrencileri göremiyorum?', 'Yalnız derse girdiğiniz ya da sınıf öğretmeni olduğunuz öğrencileri görürsünüz. Eksik bir sınıf varsa ders ataması için idareye yazın.'],
        ['Tahta PIN’imi unuttum.', 'Hesap ayarları → **PIN al** ile yenisini alın; eskisi geçersiz olur. O sabah için QR ile telefondan da onaylayabilirsiniz.'],
        ['Tahta “kilitli” diyor.', 'Arka arkaya yanlış PIN girilmiştir. 10 dakika bekleyin; gün içinde tekrar ederse idare kilidi açar.'],
        ['Yoklamayı yanlış gönderdim.', '15 dakika içinde tahtadan düzeltebilirsiniz; PIN tekrar sorulmaz. Sonrası için idareye haber verin.'],
        ['Veliye yazdığım not nerede görünür?', '“Veli görsün” seçtiğiniz notlar velinin Okul sayfasında, sizin adınızla görünür.'],
        ['Mesajlara akşam yanıt vermem gerekir mi?', 'Hayır. Mesajlar kayıt altındadır; mesai saatinde yanıtlamanız yeterlidir.'],
        ...SSS_ORTAK,
      ],
    },
    {
      tur: 'iletisim',
      baslik: 'Kime ulaşırım?',
      kisiler: [
        { konu: 'Hesap ve şifre', kim: 'Okul idaresi', nasil: 'Davet e-postası gelmediyse, e-postanız değiştiyse ya da iki adımlı doğrulamayı sıfırlatmak için.' },
        { konu: 'Sınıf ve ders ataması', kim: 'Müdür yardımcısı', nasil: 'Görmeniz gereken bir sınıf eksikse ya da fazlaysa.' },
        { konu: 'Deneme, rapor, etüt', kim: 'Rehberlik servisi', nasil: 'Deneme sonuçları, öğrenci raporları ve Cumartesi etüt programı.' },
        { konu: 'Akıllı tahta', kim: 'Okul idaresi', nasil: 'Tahta bağlantısı, kilit ve kurulum.' },
        { konu: 'Öğretmenler Odası', kim: 'Okul idaresi', nasil: 'Kanal ve bölüm ayarları.' },
        { konu: 'Teknik sorun', kim: 'Okul idaresi', nasil: 'Hatalar sisteme kendiliğinden kaydedilir; ne yaparken olduğunu kısaca yazın.' },
      ],
    },
    SURUM_NOTLARI,
    KAPANIS,
  ],
}

// ---------------------------------------------------------------- 2. rehber öğretmen
const rehber = {
  id: 'rehber',
  dosya: 'Bulus-Kure-Mentorluk-Rehber-Ogretmen-Kitapcigi',
  ad: 'Rehber Öğretmen Kitapçığı',
  kime: 'Rehberlik servisi için. Öğretmen kitapçığındaki her şeye ek olarak deneme, rapor, görev, görüşme ve etüt planlama.',
  kapakEkrani: 'r-bugun',
  sayfalar: [
    { tur: 'icindekiler', alt: 'Öğretmen kitapçığındaki ekranların hepsini siz de kullanırsınız; burada rehberliğe özel işler anlatılıyor.' },
    nedir(
      [
        { baslik: 'Bugün kime bakmalıyım?', metin: 'Düşüşte olan, aynı hatayı tekrarlayan, görevi geciken öğrenciler her sabah önünüzde.' },
        { baslik: 'Deneme sonucu dakikalar içinde', metin: 'Yayınevi PDF’i okunur, kontrol edilir, yayınlanır; veliye bildirim gider.' },
        { baslik: 'Kazanım bazlı takip', metin: 'Hangi konuda kaç kez yanlış yapıldığı; güvenilir eşleşmeyen veri analize girmez.' },
        { baslik: 'Görev ve görüşme', metin: 'Ölçülebilir görevler, görüşme hazırlığı ve kararların takibi.' },
        { baslik: 'Raporlar', metin: 'Toplu veli raporu, yapay zekâ ile taslak; siz onaylamadan hiçbir şey veliye gitmez.' },
        { baslik: 'Etüt planlama', metin: 'Cumartesi etütlerini öğretmen taleplerinden programa dönüştürün, tek tuşla yayınlayın.' },
      ],
      'Öğrenci yalnız kendisiyle kıyaslanır: veli ve öğrenci ekranlarında sınıf sıralaması yoktur.',
    ),
    ...ilkGirisPersonel(1),

    { tur: 'bolum', no: 2, baslik: 'Güne başlarken', kisa: 'Bugün ekranı', alt: 'Ana sayfanız “Bugün”: öğrenci gündeminiz ve günün akışı.' },
    { tur: 'ozellik', baslik: 'Bugün', alt: 'Günün görüşmeleri, bakmanız gereken öğrenciler, devamsızlık sınırına yaklaşanlar ve haftanın okul takvimi.', ekran: 'r-bugun', ipucu: 'Hangi düşüşün “dikkat” sayılacağını okul ayarlarındaki Bugün kuralları belirler.' },

    { tur: 'bolum', no: 3, baslik: 'Deneme sonuçları', kisa: 'PDF, Excel ya da elle; yayınlama', alt: 'Deneme sonucunu yüklemek dört adımdır: Yükle → Oku → Kontrol → Yayınla.' },
    { tur: 'ozellik', baslik: 'Deneme sonucu nasıl girilir?', alt: 'Yayınevinin sonuç PDF’ini sürükleyip bırakın. Okunan sonuçları kontrol edip yayınlayın.', ekran: 'r-denemeler', kademe: ['Bilgisayardan'], not: 'PDF okuma yalnız bilgisayarda çalışır. Okunamayan alan boş bırakılır, uydurulmaz: okunamayan soru boş soru sayılmaz.' },
    { tur: 'ozellik', baslik: 'Öğrencinin denemeleri', alt: 'Her denemenin ders ders doğru, yanlış, boş ve net bilgisi; önceki denemeye göre değişim.', ekran: 'r-ogrenci-denemeler' },

    { tur: 'bolum', no: 4, baslik: 'Öğrenci dosyası', kisa: 'Konular, görevler, görüşmeler, hedef', alt: 'Rehber olarak öğrenci dosyasında tüm yetkilere sahipsiniz.' },
    { tur: 'ozellik', baslik: 'Dosyanın üst bölümü', alt: 'Görüşme planla, veli raporu ve görev ata düğmeleri her sekmede elinizin altında.', ekran: 'r-ogrenci-gelisim' },
    { tur: 'ozellik', baslik: 'Konular', alt: 'Hangi kazanımda kaç kez yanlış yapıldığı ve tekrar eden hatalar.', ekran: 'r-ogrenci-konular', kademe: [LGS], maddeler: ['Yalnız güvenilir eşleşen sorular analize girer.', 'Deneme sonuçları (D/Y/B/net) konu okumasından bağımsızdır.'] },
    { tur: 'ozellik', baslik: 'Görev atama', alt: 'Konu, soru sayısı ve son gün belirleyin; isterseniz haftalık tekrarlansın. Öğrenci ilerlemesini kendisi işaretler.', ekran: 'r-ogrenci-gorevler', ipucu: 'Veli de görevleri ve ilerlemeyi kendi ekranında görür.' },
    { tur: 'ozellik', baslik: 'Görüşmeler', alt: 'Görüşme planlayın; veli “Katılacağım / Başka zaman” diye yanıtlar. Hazırlık ve kararlar aynı yerde.', ekran: 'r-ogrenci-gorusmeler' },
    { tur: 'ozellik', baslik: 'Devamsızlık', alt: 'Kayıtlar, devamsızlık raporu ve dönem sınırları.', ekran: 'r-ogrenci-devamsizlik' },
    { tur: 'ozellik', baslik: 'Hedef simülatörü', alt: 'Hedef okullar ve “şu derste şu kadar net artarsa” hesabı.', ekran: 'r-ogrenci-hedef', kademe: [HEDEF] },

    { tur: 'bolum', no: 5, baslik: 'Raporlar', kisa: 'Rapor merkezi, yapay zekâ ile yaz', alt: 'Veli raporu öğretmen onayı olmadan veliye gitmez.' },
    { tur: 'ozellik', baslik: 'Rapor merkezi', alt: 'Denemeye göre, tüm raporlar ve gelişim dosyası. Toplu PDF, WhatsApp ya da tek tuşla gönderim.', ekran: 'r-raporlar' },
    { tur: 'ozellik', baslik: 'Veli raporu yazın', alt: 'Taslağı kendiniz yazın ya da yapay zekâdan isteyin; her bölümü düzenleyip onaylayın.', ekran: 'r-rapor-yaz', not: 'Yapay zekâya ad, soyad, okul, öğretmen adı ya da rehberlik notu gönderilmez; öğrenci “Öğrenci” olarak anonimleşir.' },
    { tur: 'ozellik', baslik: 'Öğrencinin raporları', alt: 'Gönderilen ve taslak raporlar; veli ve öğrencinin açıp açmadığı.', ekran: 'r-ogrenci-raporlar' },

    { tur: 'bolum', no: 6, baslik: 'Sınıflar ve etüt', kisa: 'Sınıf analizi, etüt programı', alt: '' },
    { tur: 'ozellik', baslik: 'Sınıf analizi', alt: 'Sınıfın deneme gelişimi, bulgular ve zorlanılan konular; PDF olarak indirin.', ekran: 'r-siniflar', kademe: [LGS] },
    { tur: 'ozellik', baslik: 'Etüt programı', alt: 'Öğretmen taleplerinden Cumartesi programını kurun, grupları düzenleyin, yayınlayın.', ekran: 'r-etut', kademe: ['Ortaokul ve lise'], ipucu: 'Programı Excel’den de içe aktarabilirsiniz.' },

    { tur: 'bolum', no: 7, baslik: 'Duyuru, takvim ve iletişim', kisa: 'Duyuru yazma, takvim, mesajlar', alt: '' },
    { tur: 'ozellik', baslik: 'Duyuru yazın', alt: 'Okula, kademeye ya da sınıfa duyuru; ek dosya ve görselle.', ekran: 'r-duyurular' },
    { tur: 'ozellik', baslik: 'Takvim', alt: 'Etkinlik ekleyin, yıllık takvimi Excel’den yükleyin, aylık afiş indirin.', ekran: 'r-takvim' },
    { tur: 'ozellik', baslik: 'Veliyle mesajlaşma', alt: 'Velilerle ve öğrencilerle kayıt altında iletişim.', ekran: 'o-iletisim-sohbet' },

    { tur: 'bolum', no: 8, baslik: 'Sık sorulanlar', kisa: 'Sorular ve kime ulaşırım', alt: '' },
    {
      tur: 'sss',
      baslik: 'Sık sorulan sorular',
      sorular: [
        ['PDF okunmadı ya da bazı alanlar boş.', 'Okunamayan alan bilerek boş bırakılır. Kontrol adımında elle tamamlayın ya da Excel/CSV ile yükleyin.'],
        ['Konu analizi neden bazı soruları göstermiyor?', 'Kazanım eşleşmesi güvenilir olmayan sorular analize ve öneriye alınmaz. Sonuç ve net hesabı bundan etkilenmez.'],
        ['Yapay zekâ raporu doğrudan veliye gider mi?', 'Hayır. Taslak size gelir; siz düzenleyip onaylamadan veli görmez.'],
        ['Veli raporu kimlere gider?', 'Öğrenciye bağlı tüm velilere ve (açıksa) öğrencinin kendisine.'],
        ['Görüşmeyi veli göremedi.', 'Velinin hesabı onaylı ve öğrenciye bağlı olmalıdır. Onaylar bölümünü idareyle kontrol edin.'],
        ...SSS_ORTAK,
      ],
    },
    {
      tur: 'iletisim',
      baslik: 'Kime ulaşırım?',
      kisiler: [
        { konu: 'Hesap ve yetki', kim: 'Okul idaresi', nasil: 'Rol, iki adımlı doğrulama, e-posta değişikliği.' },
        { konu: 'Deneme tanımları', kim: 'Okul idaresi', nasil: 'Yayınevi şablonları ve Tanıma Merkezi ayarları.' },
        { konu: 'Veli kayıtları', kim: 'Okul idaresi', nasil: 'Onay bekleyen veliler ve öğrenci eşleştirmesi.' },
        { konu: 'Etüt öğretmenleri', kim: 'Müdür yardımcısı', nasil: 'Cumartesi görevlendirmeleri.' },
        { konu: 'Yapay zekâ kullanımı', kim: 'Okul idaresi', nasil: 'Aylık kullanım sınırı okul ayarlarından yönetilir.' },
        { konu: 'Teknik sorun', kim: 'Okul idaresi', nasil: 'Hatalar sisteme kendiliğinden kaydedilir.' },
      ],
    },
    SURUM_NOTLARI,
    KAPANIS,
  ],
}

// ---------------------------------------------------------------- 3. yönetici
const yonetici = {
  id: 'yonetici',
  dosya: 'Bulus-Kure-Mentorluk-Yonetici-Kitapcigi',
  ad: 'Yönetici Kitapçığı',
  kime: 'Okul müdürü ve müdür yardımcıları için. Rehber ve öğretmen ekranlarına ek olarak okul kurulumu, kişiler, ayarlar ve güvenlik.',
  kapakEkrani: 'y-bugun',
  sayfalar: [
    { tur: 'icindekiler', alt: 'Rehber ve öğretmen kitapçıklarındaki tüm ekranları siz de kullanırsınız.' },
    nedir(
      [
        { baslik: 'Okulun nabzı', metin: 'Bugün ekranı, onay bekleyenler, etkinlik günlüğü ve kullanım panosu.' },
        { baslik: 'Tek yerden kurulum', metin: 'Kurulum sihirbazı: eğitim yılı, sınıflar, dersler, zil saatleri, ders programı.' },
        { baslik: 'Kişiler', metin: 'Öğretmen daveti, QR kartlı veli daveti kampanyası, toplu aktarım ve veri sağlığı.' },
        { baslik: 'Güvenlik', metin: 'Yetki veritabanında; iki adımlı doğrulama zorunlu; onaysız hesap veri göremez.' },
        { baslik: 'Okul hayatı', metin: 'Duyurular, galeri, gözetmen çizelgesi, yemek listesi, bursluluk başvuruları.' },
        { baslik: 'KVKK', metin: 'Aydınlatma ve açık rıza kayıtları, başvuru takibi; yapay zekâya kişisel veri gitmez.' },
      ],
      'Pilot süreçte değişiklikler küçük adımlarla gelir; her yenilik kitapçığın sonraki sürümüne eklenir.',
    ),
    ...ilkGirisPersonel(1),

    { tur: 'bolum', no: 2, baslik: 'Okulun gündemi', kisa: 'Bugün, onaylar, etkinlik günlüğü, kullanım', alt: '' },
    { tur: 'ozellik', baslik: 'Bugün', alt: 'Yapılacaklarınız ve okulun öğrenci gündemi.', ekran: 'y-bugun' },
    { tur: 'ozellik', baslik: 'Kayıt onayları', alt: 'Kendi kaydolan veli ve öğretmenleri onaylayın, öğrenciyle eşleştirin.', ekran: 'y-onaylar', not: 'Onaylanmamış hiçbir hesap öğrenci verisi göremez. Bu kural veritabanında uygulanır.' },
    { tur: 'ozellik', baslik: 'Etkinlik günlüğü', alt: 'Kim, ne zaman girdi; hiç girmeyenler. Hatırlatma yapmak için.', ekran: 'y-etkinlik' },
    { tur: 'ozellik', baslik: 'Kullanım panosu', alt: 'Hangi bölüm ne kadar kullanılıyor.', ekran: 'y-yonetim-kullanim' },
    { tur: 'ozellik', baslik: 'Profil menüsü', alt: 'Okul ayarları ve etkinlik günlüğüne profil menünüzden de ulaşırsınız.', ekran: 'y-profil-menu' },

    { tur: 'bolum', no: 3, baslik: 'Kurulum ve ayarlar', kisa: 'Sihirbaz, genel ayarlar, modüller, güvenlik', alt: 'Yönetim Merkezi bütün okul ayarlarını gruplar halinde toplar; üstteki aramayla her ayara ulaşırsınız.' },
    { tur: 'ozellik', baslik: 'Kurulum sihirbazı', alt: 'Okulu adım adım kurar; eksik kalan adımı gösterir.', ekran: 'y-yonetim-kurulum' },
    { tur: 'ozellik', baslik: 'Genel ayarlar', alt: 'Okul adı, iletişim bilgileri, logo, tema ve karşılama.', ekran: 'y-yonetim-genel' },
    { tur: 'ozellik', baslik: 'Modüller', alt: 'Galeri, bursluluk, Öğretmenler Odası gibi bölümleri açın ya da kapatın.', ekran: 'y-yonetim-moduller' },
    { tur: 'ozellik', baslik: 'Güvenlik ve erişim', alt: 'Hesap rolleri, yönetici atama, özel roller ve işlem geçmişi.', ekran: 'y-yonetim-guvenlik' },
    { tur: 'ozellik', baslik: 'Okul ayarları', alt: 'Bugün kuralları, yapay zekâ kullanımı ve aylık sınır.', ekran: 'y-ayarlar' },
    { tur: 'ozellik', baslik: 'Ana sayfa düzeni', alt: 'Veli, öğrenci ve öğretmen ana sayfasında hangi kartların hangi sırayla görüneceği.', ekran: 'y-yonetim-anasayfa' },
    { tur: 'ozellik', baslik: 'Eğitim yılları ve döneme geçiş', alt: 'Yeni eğitim yılını açın, sınıfları atlatın; geçmiş dönem arşivde kalır.', ekran: 'y-yonetim-yillar' },

    { tur: 'bolum', no: 4, baslik: 'Akademik düzen', kisa: 'Sınıflar, zil, ders programı, yoklama, yemek', alt: '' },
    { tur: 'ozellik', baslik: 'Sınıflar', alt: 'Kademe kademe şubeler ve sınıf öğretmenleri.', ekran: 'y-yonetim-siniflar' },
    { tur: 'ozellik', baslik: 'Ders saatleri', alt: 'Zil saatleri; ana sayfalar, ders programı ve akıllı tahta buna göre çalışır.', ekran: 'y-yonetim-saatler' },
    { tur: 'ozellik', baslik: 'Ders programı', alt: 'Programı fotoğrafından okutun, hücre hücre kontrol edin. Her sınıf ve öğretmen için görsel/PDF toplu indirin.', ekran: 'y-yonetim-program', ipucu: 'Program güncellenince “görselden güncelleme” yalnız değişen hücreleri gösterir; öğretmen atamaları korunur.' },
    { tur: 'ozellik', baslik: 'Yoklama', alt: 'Siteden yoklama ve düzeltme: geldi, gelmedi, geç, izinli, raporlu.', ekran: 'y-yonetim-yoklama' },
    { tur: 'ozellik', baslik: 'Akıllı tahtalar', alt: 'Tahta ekleyin, eşleştirme kodu alın, kilit açın; veli bildirim saatini belirleyin.', ekran: 'y-yonetim-yoklama_ayar', kademe: [PILOT] },
    { tur: 'ozellik', baslik: 'Günlük kontrol maddeleri', alt: 'Kontrol maddelerini ve veliye bildirim eşiğini belirleyin.', ekran: 'y-yonetim-gunluk_kontrol' },
    { tur: 'ozellik', baslik: 'Yemek listesi', alt: 'Aylık listeyi görselden okutun; veli ve öğrenci Okul sayfasında görür.', ekran: 'y-yonetim-yemek' },

    { tur: 'bolum', no: 5, baslik: 'Kişiler', kisa: 'Öğretmenler, veli daveti, aktarım, listeler', alt: '' },
    { tur: 'ozellik', baslik: 'Öğretmenler', alt: 'Öğretmen ekleyin; davet e-postası kendiliğinden gider. Rol ve branş atayın.', ekran: 'y-yonetim-ogretmenler' },
    { tur: 'ozellik', baslik: 'Veli daveti kampanyası', alt: 'Her öğrenciye kişisel QR kartı; sınıf sınıf PDF basın ya da WhatsApp’tan gönderin. Kimin kaydolduğunu izleyin.', ekran: 'y-yonetim-veli_davet' },
    { tur: 'ozellik', baslik: 'Toplu aktarım', alt: 'Öğrenci ve öğretmen listelerini Excel/CSV şablonuyla yükleyin.', ekran: 'y-yonetim-aktarim' },
    { tur: 'ozellik', baslik: 'Veri sağlığı', alt: 'Tekrar olabilecek kayıtlar, eksik okul numarası, velisi bağlı olmayan öğrenciler.', ekran: 'y-yonetim-veri_sagligi' },
    { tur: 'ozellik', baslik: 'Liste oluştur', alt: 'Sınıf, veli, gezi, yoklama ve imza listeleri; PDF ya da Excel.', ekran: 'y-yonetim-listeler' },

    { tur: 'bolum', no: 6, baslik: 'İletişim ve okul hayatı', kisa: 'Duyurular, Öğretmenler Odası, galeri, gözetmen', alt: '' },
    { tur: 'ozellik', baslik: 'Duyurular', alt: 'Okula, kademeye ya da sınıfa duyuru; ek ve görsel.', ekran: 'r-duyurular' },
    { tur: 'ozellik', baslik: 'Öğretmenler Odası ayarları', alt: 'Bölümleri açın/kapatın, kanalları ve mesaj saklama süresini belirleyin.', ekran: 'y-yonetim-oda' },
    { tur: 'ozellik', baslik: 'Galeri', alt: 'Albüm oluşturun; kademeye ya da sınıfa özel yayınlayın.', ekran: 'y-galeri', kademe: ['Modül açıksa'] },
    { tur: 'ozellik', baslik: 'Gözetmen Bul', alt: 'Sınav gözetmenlerini boş derslere göre adil atayın; çizelgeyi görsel/PDF indirin.', ekran: 'y-gozetmen' },

    { tur: 'bolum', no: 7, baslik: 'Kayıt ve KVKK', kisa: 'Bursluluk, KVKK başvuruları', alt: '' },
    { tur: 'ozellik', baslik: 'Bursluluk sınavı', alt: 'Sınav, seans ve kontenjanları tanımlayın; başvuruları izleyin.', ekran: 'y-yonetim-bursluluk', kademe: ['Modül açıksa'] },
    { tur: 'ozellik', baslik: 'Herkese açık başvuru formu', alt: 'Adaylar buluskurementor.com/bursluluk adresinden hesap açmadan başvurur.', ekran: 'y-bursluluk-form', kademe: ['Modül açıksa'] },
    { tur: 'ozellik', baslik: 'KVKK başvuruları', alt: 'Velilerin bilgi ve silme talepleri; yasal süre takibi ve gerekçeli yanıt.', ekran: 'y-yonetim-kvkk' },

    { tur: 'bolum', no: 8, baslik: 'Sık sorulanlar', kisa: 'Sorular ve destek', alt: '' },
    {
      tur: 'sss',
      baslik: 'Sık sorulan sorular',
      sorular: [
        ['Yönetici neden iki adımlı doğrulama kullanmak zorunda?', 'Yönetici hesabı tüm okul verisine erişir. Şifre ele geçse bile hesaba girilemesin diye zorunludur.'],
        ['Öğretmen telefonunu kaybetti.', 'Güvenlik ve erişim bölümünden iki adımlı doğrulamasını sıfırlayın; yeni telefona yeniden kurar.'],
        ['Veli davet kodunu kaybetti.', 'Veli daveti bölümünden o öğrenci için yeni kart basın; eski kod geçersiz olur.'],
        ['Yeni döneme nasıl geçilir?', 'Eğitim yılları → yeni yıl. Sınıf atlatma sihirbazı öğrencileri taşır; geçmiş dönem arşivde okunabilir kalır.'],
        ['Yapay zekâ maliyeti nasıl kontrol edilir?', 'Okul ayarlarında aç/kapat ve aylık kullanım sınırı vardır. Kişisel veri gönderilmez.'],
        ['Bir veriyi kim değiştirdi?', 'Ayar geçmişi ve işlem geçmişi kim, ne zaman, neyi değiştirdi gösterir.'],
        ...SSS_ORTAK,
      ],
    },
    {
      tur: 'iletisim',
      baslik: 'Destek ve sorumluluklar',
      kisiler: [
        { konu: 'Teknik destek', kim: 'Sistemin geliştirici ekibi', nasil: 'Hata kayıtları kendiliğinden toplanır; acil durumda okul yönetimi doğrudan ulaşır.' },
        { konu: 'Hesap ve yetkiler', kim: 'Okul yönetimi', nasil: 'Rol atama, iki adımlı doğrulama sıfırlama, kapalı hesaplar.' },
        { konu: 'Veli kayıtları', kim: 'Sekreterlik', nasil: 'Davet kartı, onaylar ve eşleştirme.' },
        { konu: 'Deneme ve rapor', kim: 'Rehberlik servisi', nasil: 'Deneme yükleme, raporlar, etüt programı.' },
        { konu: 'KVKK', kim: 'Okul yönetimi (veri sorumlusu)', nasil: 'Başvurular KVKK bölümünde süreyle izlenir.' },
        { konu: 'Akıllı tahta', kim: 'Okul yönetimi', nasil: 'Kurulum, eşleştirme, kilit açma.' },
      ],
    },
    SURUM_NOTLARI,
    KAPANIS,
  ],
}

// ---------------------------------------------------------------- 4. veli
const veli = {
  id: 'veli',
  dosya: 'Bulus-Kure-Mentorluk-Veli-Kitapcigi',
  ad: 'Veli Kitapçığı',
  kime: 'Velilerimiz için: çocuğunuzun okul gününü, ödevlerini, gelişimini ve öğretmenleriyle iletişimi tek yerden izleyin.',
  kapakEkrani: 'v-panel',
  sayfalar: [
    { tur: 'icindekiler', alt: 'Her bölüm bir soruyu yanıtlar: “Çocuğumun gelişimini nereden görürüm?”, “Öğretmenine nasıl yazarım?”' },
    nedir(
      [
        { baslik: 'Okul gününü görün', metin: 'Bugünün dersleri, haftalık program, yemek listesi ve devamsızlık.' },
        { baslik: 'Ödev ve görevler', metin: 'Bekleyen ve geciken ödevler, rehberlik görevleri ve ilerlemesi.' },
        { baslik: 'Gelişimi izleyin', metin: 'Deneme sonuçları, gelişim grafiği ve öğretmenin onayladığı raporlar.' },
        { baslik: 'Öğretmene yazın', metin: 'Telefon numarası paylaşmadan, kayıt altında mesajlaşma.' },
        { baslik: 'Görüşme ve takvim', metin: 'Rehberlik görüşmelerine tek dokunuşla yanıt; sınav ve etkinlik takvimi.' },
        { baslik: 'Güvende', metin: 'Çocuğunuz yalnız kendisiyle kıyaslanır; verileri yalnız yetkili öğretmenleri görür.' },
      ],
      'Birden çok çocuğunuz okulumuzdaysa hepsini aynı hesaptan izlersiniz.',
    ),
    ...ilkGirisVeli(1),

    { tur: 'bolum', no: 2, baslik: 'Ana sayfa', kisa: 'Bu hafta, sizden beklenenler, bildirimler', alt: 'Uygulamayı açtığınızda bu haftanın özeti karşınızda.' },
    { tur: 'ozellik', baslik: 'Ana sayfanız', alt: 'Bu hafta ödev, görev, deneme ve devamsızlık özeti; sizden beklenenler.', ekran: 'v-panel', ipucu: 'Çocuklarınız arasında üstteki isim düğmeleriyle geçersiniz.' },
    { tur: 'ozellik', baslik: 'Bildirimler', alt: 'Yeni ödev, rapor, mesaj, görüşme ve duyurular.', ekran: 'v-bildirimler' },
    { tur: 'ozellik', baslik: 'Profil menüsü', alt: 'Hesap ayarları, görünüm ve çıkış.', ekran: 'v-profil-menu' },

    { tur: 'bolum', no: 3, baslik: 'Çocuğumun gelişimi', kisa: 'Özet, raporlar, hedefler', alt: 'Çocuğunuz yalnız kendi önceki sonuçlarıyla kıyaslanır. Sınıf sıralaması gösterilmez.' },
    { tur: 'ozellik', baslik: 'Çocuğumun gelişimini nereden görürüm?', alt: '**LGS özeti** sayfasında son deneme, toplam net, puan ve gelişim grafiği.', ekran: 'v-ozet', kademe: [LGS], ipucu: 'Yükseliş ↑ ile, düşüş ↓ ile gösterilir. Tek bir deneme değil, çizginin yönü önemlidir.' },
    { tur: 'ozellik', baslik: 'Diğer sınıflarda özet', alt: 'Deneme olmayan sınıflarda görevler, raporlar, görüşmeler ve öğretmen notları.', ekran: 'v-ozet-can', kademe: ['İlkokul ve diğer sınıflar'] },
    { tur: 'ozellik', baslik: 'Raporlar', alt: 'Her denemeden sonra öğretmenin hazırlayıp onayladığı gelişim raporu. PDF olarak indirebilirsiniz.', ekran: 'v-raporlar' },
    { tur: 'ozellik', baslik: 'Raporda neler var?', alt: 'Genel durum, güçlü yönler, gelişim alanları, öneriler ve öğretmenin notu.', ekran: 'v-rapor-ac', maddeler: ['Rapor öğretmen onaylamadan size ulaşmaz.', 'Teknik terim ve sıralama içermez.'] },
    { tur: 'ozellik', baslik: 'Hedefler', alt: 'Hedef okullar ve son denemeye göre tahmini puan. Kesin sonuç değil, yol göstericidir.', ekran: 'v-hedefim', kademe: [HEDEF] },

    { tur: 'bolum', no: 4, baslik: 'Okul günü', kisa: 'Dersler, ödevler, görevler, etüt, takvim', alt: '' },
    { tur: 'ozellik', baslik: 'Okul sayfası', alt: 'Bugünün dersleri, haftalık ders programı, yemek, devamsızlık, günlük kontrol ve öğretmen notları.', ekran: 'v-okul', ipucu: 'Haftalık programı **Görsel indir** ile telefonunuza kaydedin.' },
    { tur: 'ozellik', baslik: 'Ödevler', alt: 'Bekleyen, geciken/eksik ve tamamlanan ödevler; öğretmenin kontrol sonucu.', ekran: 'v-odevler' },
    { tur: 'ozellik', baslik: 'Görevler', alt: 'Rehberlik görevleri ve çocuğunuzun işaretlediği ilerleme.', ekran: 'v-gorevler' },
    { tur: 'ozellik', baslik: 'Etüt', alt: 'Cumartesi etütleri: gün, saat, ders, öğretmen ve katılım.', ekran: 'v-etut', kademe: ['Ortaokul ve lise'] },
    { tur: 'ozellik', baslik: 'Takvim', alt: 'Sınavlar, veli toplantıları, tatiller ve etütler.', ekran: 'v-takvim' },

    { tur: 'bolum', no: 5, baslik: 'İletişim', kisa: 'Mesajlar, görüşmeler, duyurular, galeri', alt: '' },
    { tur: 'ozellik', baslik: 'Öğretmene nasıl yazarım?', alt: '**İletişim** → **Yeni mesaj**: çocuğunuzun öğretmenlerine, rehberlik servisine ya da idareye yazın.', ekran: 'v-iletisim-sohbet', ipucu: 'Öğretmenler mesajlara mesai saatinde yanıt verir. Acil durumlarda okulu arayın.' },
    { tur: 'ozellik', baslik: 'Görüşmeler', alt: 'Rehberlik servisi görüşme planladığında bildirim alırsınız; **Katılacağım** ya da **Başka zaman** diye yanıtlayın.', ekran: 'v-gorusmeler' },
    { tur: 'ozellik', baslik: 'Duyurular', alt: 'Okulun, kademenin ve sınıfın duyuruları.', ekran: 'v-duyurular' },
    { tur: 'ozellik', baslik: 'Galeri', alt: 'Etkinlik fotoğrafları; yalnız okul ailesi görür.', ekran: 'v-galeri' },

    { tur: 'bolum', no: 6, baslik: 'Gizlilik ve güven', kisa: 'Verileriniz nasıl korunuyor', alt: 'Çocuğunuzun bilgileri bize emanettir.' },
    {
      tur: 'kartlar',
      baslik: 'Verileriniz nasıl korunuyor?',
      alt: 'Buluş Küre Mentörlük Sistemi, Kişisel Verilerin Korunması Kanunu’na (KVKK) uygun tasarlandı.',
      kartlar: [
        { ikon: '↗', baslik: 'Yalnız kendisiyle kıyaslanır', metin: 'Veli ve öğrenci ekranlarında sınıf sıralaması yoktur. Gelişim, çocuğunuzun kendi önceki sonuçlarına göre gösterilir.' },
        { ikon: '🔒', baslik: 'Yalnız yetkili kişiler görür', metin: 'Çocuğunuzun bilgisini yalnız derslerine giren öğretmenleri, rehberlik servisi ve idare görür. Bu kural veritabanında uygulanır.' },
        { ikon: '✓', baslik: 'Onaysız hesap göremez', metin: 'Okulun onaylamadığı hiçbir hesap öğrenci bilgisine erişemez.' },
        { ikon: 'AI', baslik: 'Yapay zekâya kişisel veri gitmez', metin: 'Rapor taslağı için yalnız sayılar gönderilir; ad, okul, öğretmen adı ve notlar gönderilmez.' },
        { ikon: '👤', baslik: 'Öğretmen onayı', metin: 'Size gelen her rapor öğretmeninin okuyup onayladığı metindir.' },
        { ikon: '§', baslik: 'Haklarınız', metin: 'Verilerinizle ilgili bilgi ve silme başvurularınızı okula iletebilirsiniz; yasal süresi içinde yanıtlanır.' },
      ],
    },

    { tur: 'bolum', no: 7, baslik: 'Öğrenci ne görür?', kisa: 'Çocuğunuzun ekranları', alt: 'Çocuğunuz kendi hesabıyla benzer ekranları görür; dil ona “sen” diye seslenir.' },
    {
      tur: 'telefonlar',
      baslik: 'Çocuğunuzun ekranları',
      alt: 'Öğrenci hesabı velinin ekranlarına benzer; birkaç önemli farkla.',
      ekranlar: [
        { ekran: 's-panel', ad: 'Ana sayfa', metin: 'Haftalık hedef ve “Bugünün 3 konusu”.' },
        { ekran: 's-gorevler', ad: 'Görevlerim', metin: 'Çözdükçe ilerlemesini kendisi işaretler.' },
        { ekran: 's-ozet', ad: 'Yanlış defteri ve Çözemedim', metin: 'Çözemediği sorunun fotoğrafını öğretmenine gönderir.' },
        { ekran: 's-okul', ad: 'Okul günü', metin: 'Dersler, program ve yemek.' },
      ],
    },
    {
      tur: 'kartlar',
      baslik: 'Veli ve öğrenci ekranı arasındaki farklar',
      kartlar: [
        { baslik: 'Mesajlaşma velide', metin: 'Öğretmenlerle yazışma veli hesabından yapılır; öğrenci hesabında mesajlaşma yoktur.' },
        { baslik: 'İlerlemeyi öğrenci işaretler', metin: 'Görevlerde çözdüğü soruları çocuğunuz işaretler; siz ve öğretmeni görürsünüz.' },
        { baslik: 'Çözemedim', metin: 'Takıldığı sorunun fotoğrafını çeker, öğretmeni yanıtlar.' },
        { baslik: 'Aynı güvenlik', metin: 'Öğrenci de yalnız kendi bilgisini görür; sıralama ve karşılaştırma yoktur.' },
      ],
    },

    { tur: 'bolum', no: 8, baslik: 'Sık sorulanlar', kisa: 'Sorular ve kime ulaşırım', alt: '' },
    {
      tur: 'sss',
      baslik: 'Sık sorulan sorular',
      sorular: [
        ['İki çocuğum var, iki hesap mı açmalıyım?', 'Hayır. Okul iki çocuğunuzu da aynı hesaba bağlar; ana sayfadaki isim düğmeleriyle geçersiniz.'],
        ['Eşim de hesap açabilir mi?', 'Evet. Her veli kendi e-postasıyla ayrı hesap açar. Aynı davet koduyla ya da okuldan yeni bir kodla.'],
        ['Neden sınıf sıralamasını göremiyorum?', 'Bilinçli bir tercih: çocuğunuz yalnız kendisiyle kıyaslanır. Gelişim grafiği yönü gösterir.'],
        ['Rapor ne zaman gelir?', 'Denemeden birkaç gün sonra, rehberlik servisi raporu hazırlayıp onayladığında bildirim alırsınız.'],
        ['Öğretmen mesajıma yanıt vermedi.', 'Öğretmenler mesai saatinde yanıt verir. Acil durumlarda okulu telefonla arayın.'],
        ['Devamsızlık bildirimi ne zaman gelir?', 'Akıllı tahta kullanılan sınıflarda “gelmedi / geç geldi” bildirimi saat 10:00’da o anki son duruma göre gönderilir.'],
        ...SSS_ORTAK.slice(0, 3),
      ],
    },
    {
      tur: 'iletisim',
      baslik: 'Kime ulaşırım?',
      kisiler: [
        { konu: 'Hesap ve davet kodu', kim: 'Okul sekreterliği', nasil: 'Kod kaybı, e-posta değişikliği, çocuk eşleştirmesi.' },
        { konu: 'Derslerle ilgili', kim: 'İlgili öğretmen', nasil: 'İletişim → Yeni mesaj.' },
        { konu: 'Gelişim ve rapor', kim: 'Rehberlik servisi', nasil: 'İletişim’den yazın ya da görüşme isteyin.' },
        { konu: 'Devamsızlık ve izin', kim: 'Sınıf öğretmeni / idare', nasil: 'Önceden bildirmek için mesaj yazın.' },
        { konu: 'Kişisel verileriniz', kim: 'Okul yönetimi', nasil: 'Bilgi ve silme başvurularınız için.' },
        { konu: 'Teknik sorun', kim: 'Okul sekreterliği', nasil: 'Ne yaparken olduğunu kısaca anlatın.' },
      ],
    },
    SURUM_NOTLARI,
    KAPANIS,
  ],
}

export const KITAPCIKLAR = [ogretmen, rehber, yonetici, veli]
