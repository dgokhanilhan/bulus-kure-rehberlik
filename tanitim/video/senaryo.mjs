// Veli tanıtım videosu: sahneler, seslendirme metinleri ve görüntüler.
// Her sahnenin seslendirmesi ElevenLabs'te ayrı üretilir (tanitim/video/ses/<id>.mp3); sahne süresi sesin süresine göre ayarlanır.
// "BK" seslendirmede "Be Ke" diye yazılır ki doğru okunsun; ekrandaki yazılar normal yazımla.
//
// gorsel türleri:
//   kapak                     logo + başlık
//   kartlar { kartlar }       büyük kartlar sırayla belirir
//   cihaz { ekran, isaret? }  bilgisayar + telefon (tanitim/ekranlar/<ekran>-*.jpg), yavaş yakınlaşma
//   telefonlar { ekranlar }   yan yana telefonlar sırayla belirir
//   anaEkran                  "Ana ekrana ekle" adımları + QR
//   kapanis                   logo + adres + QR

export const SES = { ses: 'Saadet - Warm & Sophisticated', voice_id: 'EaGhLW8G52a4yYz9ESds', model: 'eleven_v4' }

export const SAHNELER = [
  {
    id: '01-giris',
    gorsel: { tur: 'kapak', baslik: 'BK Mentör', alt: 'Veliler için kısa tanıtım' },
    metin: "[warmly] Değerli velilerimiz, Buluş Küre Koleji'nin yeni dijital rehberlik platformu, Be Ke Mentör'e hoş geldiniz.",
  },
  {
    id: '02-nedir',
    gorsel: {
      tur: 'kartlar',
      baslik: 'Tek yerden izleyin',
      kartlar: [
        { ikon: '📅', baslik: 'Okul günü', metin: 'Dersler, program, yemek, devamsızlık' },
        { ikon: '📝', baslik: 'Ödevler', metin: 'Bekleyen ve tamamlanan ödevler' },
        { ikon: '📈', baslik: 'Gelişim', metin: 'Denemeler ve raporlar' },
        { ikon: '💬', baslik: 'İletişim', metin: 'Öğretmenlerle güvenli mesajlaşma' },
      ],
    },
    metin: 'Be Ke Mentör ile çocuğunuzun okul gününü, ödevlerini, gelişimini ve öğretmenleriyle iletişimi tek bir yerden izleyebilirsiniz.',
  },
  {
    id: '03-hesap',
    gorsel: {
      tur: 'telefonlar',
      baslik: 'Hesabınızı açın',
      ekranlar: [
        { ekran: 'veli-davet', ad: '1. QR kartı okutun' },
        { ekran: 'kvkk-onay-veli', ad: '2. Onaylayın' },
        { ekran: 'cocuk-sec', ad: '3. Çocuğunuzu seçin' },
      ],
    },
    metin:
      'Hesabınızı açmak çok kolay. Çocuğunuzla eve gelen QR kartı telefonunuzun kamerasıyla okutun, bilgilerinizi yazın ve aydınlatma metnini onaylayın. Birden çok çocuğunuz varsa, hepsini aynı hesaptan izlersiniz.',
  },
  {
    id: '04-telefon',
    gorsel: { tur: 'anaEkran', baslik: 'Telefonunuza ekleyin' },
    metin: "Be Ke Mentör'ü mağazadan indirmeniz gerekmez. Tarayıcıdan açıp ana ekranınıza eklediğinizde, bir uygulama gibi tek dokunuşla açılır.",
  },
  {
    id: '05-anasayfa',
    gorsel: { tur: 'cihaz', baslik: 'Ana sayfa', ekran: 'v-panel' },
    metin: 'Ana sayfada bu haftanın özeti sizi karşılar: ödevler, görevler, son deneme ve sizden beklenenler.',
  },
  {
    id: '06-gelisim',
    gorsel: { tur: 'cihaz', baslik: 'Gelişim', ekran: 'v-ozet', not: 'Sınıf sıralaması yok: çocuğunuz kendisiyle kıyaslanır.' },
    metin:
      'Gelişim sayfasında deneme sonuçlarını ve gelişim grafiğini görürsünüz. [softly] Çocuğunuz yalnızca kendi önceki sonuçlarıyla kıyaslanır; sınıf sıralaması gösterilmez.',
  },
  {
    id: '07-rapor',
    gorsel: { tur: 'cihaz', baslik: 'Raporlar', ekran: 'v-rapor-ac' },
    metin: 'Her denemeden sonra, öğretmenimizin hazırlayıp onayladığı gelişim raporu size ulaşır.',
  },
  {
    id: '08-okul',
    gorsel: { tur: 'cihaz', baslik: 'Okul günü ve ödevler', ekran: 'v-okul', ikinci: 'v-odevler' },
    metin:
      'Okul sayfasında günün derslerini, haftalık programı, yemek listesini ve devamsızlığı; ödevler sayfasında ise bekleyen ve tamamlanan ödevleri bulursunuz.',
  },
  {
    id: '09-iletisim',
    gorsel: { tur: 'cihaz', baslik: 'Öğretmenlerle iletişim', ekran: 'v-iletisim-sohbet', ikinci: 'v-gorusmeler' },
    metin:
      'Öğretmenlerimize telefon numaranızı paylaşmadan, güvenle mesaj yazabilir; rehberlik görüşmelerine tek dokunuşla yanıt verebilirsiniz.',
  },
  {
    id: '10-gizlilik',
    gorsel: {
      tur: 'kartlar',
      baslik: 'Verileriniz güvende',
      kartlar: [
        { ikon: '🔒', baslik: 'Yalnız yetkili öğretmenler', metin: 'Çocuğunuzun bilgisini yalnız derslerine girenler görür' },
        { ikon: '🛡️', baslik: 'Kişisel veri gönderilmez', metin: 'Yapay zekâya ad, okul ya da not gitmez' },
        { ikon: '✓', baslik: 'Öğretmen onayı', metin: 'Size gelen her rapor öğretmen onaylıdır' },
      ],
    },
    metin: 'Çocuğunuzun bilgilerini yalnızca yetkili öğretmenleri görür. Yapay zekâya hiçbir kişisel veri gönderilmez.',
  },
  {
    id: '11-kapanis',
    gorsel: { tur: 'kapanis', baslik: 'buluskurementor.com', alt: 'Birlikte güzel bir yıl dileriz.' },
    metin:
      '[warmly] Hemen, buluşküre mentör nokta com adresinden başlayın. Sorularınız için okulumuz her zaman yanınızda. Birlikte, güzel bir yıl dileriz.',
  },
]
