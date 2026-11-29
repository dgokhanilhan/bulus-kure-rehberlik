// "Ana ekrana ekle" videoları: iPhone (Safari) ve Android (Google Chrome).
// Herkes için (öğretmen, veli, öğrenci); hedef kitle adı geçmez. Sistemin adı: "Buluş Küre Mentörlük Sistemi".
// Her sahnenin sesi ElevenLabs'te ayrı üretilir: tanitim/video/ses/<id>.mp3. Sahne süresi sesin süresine göre ayarlanır.
// Seslendirmede adres "buluşküre mentör nokta com" diye yazılır ki doğru okunsun.
//
// ekran: telefonun o sahnede ne gösterdiği (scripts/tanitim/ana-ekran-video.mjs içindeki canlandırmalar).
// adim: sağdaki numaralı adım (yoksa kapak / kapanış).
//
// Adımlar: iPhone için Apple'ın iPhone Kullanma Kılavuzu (iOS 26, "Safari'de bir web sitesini uygulamaya dönüştürme"),
// Android için Chrome'un "Ana ekrana ekle" akışı. Uygulamada web manifest'i olmadığından Chrome bu akışı gösterir;
// manifest eklenirse menüde "Uygulamayı yükle" çıkar (seslendirmede ikisi de geçer).

export const VIDEOLAR = {
  iphone: {
    dosya: 'Bulus-Kure-Mentorluk-iPhone-Ana-Ekran',
    baslik: 'iPhone’da ana ekrana ekleyin',
    alt: 'Safari ile, birkaç dokunuşta',
    sahneler: [
      {
        id: 'i01-giris',
        ekran: 'giris',
        metin:
          "[warmly] Buluş Küre Mentörlük Sistemi'ni, iPhone'unuzun ana ekranına bir uygulama gibi ekleyebilirsiniz. Mağazadan indirmeniz gerekmez; birkaç dokunuş yeterli.",
      },
      {
        id: 'i02-safari',
        ekran: 'adres',
        adim: { no: 1, baslik: 'Safari’yi açın, adresi yazın', alt: 'buluskurementor.com' },
        metin: "Önce Safari'yi açın. Alttaki adres çubuğuna dokunun, buluşküre mentör nokta com yazın ve Git'e dokunun.",
      },
      {
        id: 'i03-paylas',
        ekran: 'paylas',
        adim: { no: 2, baslik: '••• düğmesine, sonra Paylaş’a dokunun', alt: 'Bazı iPhone’larda Paylaş simgesi doğrudan alttaki çubuktadır.' },
        metin:
          "Sayfa açılınca, adres çubuğunun yanındaki üç nokta düğmesine, ardından Paylaş'a dokunun. Bazı iPhone'larda Paylaş simgesi doğrudan alttaki çubuktadır.",
      },
      {
        id: 'i04-ekle',
        ekran: 'liste',
        adim: { no: 3, baslik: '“Ana Ekrana Ekle”ye dokunun', alt: 'Görünmüyorsa listeyi yukarı kaydırın.' },
        metin: "Açılan listeyi yukarı kaydırın ve Ana Ekrana Ekle'ye dokunun.",
      },
      {
        id: 'i05-ad',
        ekran: 'ad',
        adim: { no: 4, baslik: 'Adı kısaltın, “Ekle”ye dokunun', alt: '“Web Uygulaması Olarak Aç” açık kalsın.' },
        metin: "İsterseniz adı kısaltabilirsiniz. Web Uygulaması Olarak Aç seçeneği açık kalsın. Sonra sağ üstteki Ekle'ye dokunun.",
      },
      {
        id: 'i06-hazir',
        ekran: 'hazir',
        adim: { no: 5, baslik: 'Hazır! Simgeye dokunun', alt: 'İlk açılışta e-posta ve şifrenizle giriş yapın.' },
        metin:
          'İşte bu kadar! Simge artık ana ekranınızda. Dokunduğunuzda sistem, bir uygulama gibi tam ekran açılır. İlk açılışta e-posta ve şifrenizle giriş yapın.',
      },
      {
        id: 'i07-kapanis',
        ekran: 'kapanis',
        metin: '[warmly] Sorularınız için okulumuz her zaman yanınızda.',
      },
    ],
  },
  android: {
    dosya: 'Bulus-Kure-Mentorluk-Android-Ana-Ekran',
    baslik: 'Android’de ana ekrana ekleyin',
    alt: 'Google Chrome ile, birkaç dokunuşta',
    sahneler: [
      {
        id: 'a01-giris',
        ekran: 'giris',
        metin:
          "[warmly] Buluş Küre Mentörlük Sistemi'ni, Android telefonunuzun ana ekranına bir uygulama simgesi gibi ekleyebilirsiniz. Mağazadan indirmeniz gerekmez.",
      },
      {
        id: 'a02-chrome',
        ekran: 'adres',
        adim: { no: 1, baslik: 'Chrome’u açın, adresi yazın', alt: 'buluskurementor.com' },
        metin: "Önce Google Chrome'u açın. Üstteki adres çubuğuna dokunun, buluşküre mentör nokta com yazın ve Git'e dokunun.",
      },
      {
        id: 'a03-menu',
        ekran: 'menu',
        adim: { no: 2, baslik: 'Sağ üstteki ⋮ menüsüne dokunun', alt: 'Üç nokta, adres çubuğunun sağındadır.' },
        metin: 'Sayfa açılınca, sağ üst köşedeki üç nokta menüsüne dokunun.',
      },
      {
        id: 'a04-ekle',
        ekran: 'liste',
        adim: { no: 3, baslik: '“Ana ekrana ekle”ye dokunun', alt: 'Bazı telefonlarda “Uygulamayı yükle” yazar.' },
        metin: "Menüde Ana ekrana ekle'ye dokunun. Bazı telefonlarda bu seçenek, Uygulamayı yükle adıyla görünür.",
      },
      {
        id: 'a05-ad',
        ekran: 'ad',
        adim: { no: 4, baslik: 'Adı kısaltın, “Ekle”ye dokunun', alt: 'Telefon bir kez daha sorarsa yine “Ekle”.' },
        metin: "İsterseniz adı kısaltın ve Ekle'ye dokunun. Telefonunuz bir kez daha sorarsa, yine Ekle'ye dokunun.",
      },
      {
        id: 'a06-hazir',
        ekran: 'hazir',
        adim: { no: 5, baslik: 'Hazır! Simgeye dokunun', alt: 'İlk açılışta e-posta ve şifrenizle giriş yapın.' },
        metin:
          'İşte bu kadar! Simge artık ana ekranınızda. Dokunduğunuzda sistem tek dokunuşla açılır. İlk açılışta e-posta ve şifrenizle giriş yapın.',
      },
      {
        id: 'a07-kapanis',
        ekran: 'kapanis',
        metin: '[warmly] Sorularınız için okulumuz her zaman yanınızda.',
      },
    ],
  },
}
