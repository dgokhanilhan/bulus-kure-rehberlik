// Görünüm teması: kişinin kendi seçimi; yalnız renk, yazı tipi ve köşe görünümünü değiştirir (veri, yetki ve hesaplara dokunmaz).
// Varsayılan "Buluş Küre" temasında okulun vurgu ayarı ve cihazın açık/koyu tercihi geçerlidir; diğer temalar kendi renk setini getirir.
// 27 Aralık 2026: resimli dokuz tema eklendi. Resim, süs ve yazı tipi yalnız o tema seçilince iner; diğer kişilerin açılışını etkilemez.
// Kaldırılan temayı seçmiş kişi en yakın temaya geçer (ESKI_TEMA).
export const VARSAYILAN_TEMA = 'buluskure'

export interface Tema { id: string; ad: string; aciklama: string; vurgu: string; zemin: string }
export const TEMALAR: readonly Tema[] = [
  { id: 'buluskure', ad: 'Buluş Küre', aciklama: 'Cihazına göre açık ya da koyu', vurgu: '#1f5f5b', zemin: '#f6f3ec' },
  { id: 'defter', ad: 'Okul Defteri', aciklama: 'Açık, mavi', vurgu: '#2251c7', zemin: '#fbfaf6' },
  { id: 'gece', ad: 'Gece Mavisi', aciklama: 'Koyu, altın', vurgu: '#f2c46d', zemin: '#0b1226' },
  { id: 'uzay', ad: 'Uzay Üssü', aciklama: 'Koyu, yıldızlı', vurgu: '#7dd3fc', zemin: '#060818' },
  { id: 'sakura', ad: 'Sakura', aciklama: 'Açık, pembe', vurgu: '#b0275a', zemin: '#fdf6f7' },
  { id: 'bogaz', ad: 'İstanbul Boğazı', aciklama: 'Açık, gün batımı', vurgu: '#0f5f70', zemin: '#fdf1e7' },
  { id: 'cam', ad: 'Sıvı Cam', aciklama: 'Açık, saydam', vurgu: '#0a4fc4', zemin: 'linear-gradient(135deg, #8ec5ff, #b9a4ff 55%, #ffb3d9)' },
  { id: 'buyucu', ad: 'Büyücü Okulu', aciklama: 'Koyu, şatolu', vurgu: '#f0bd4d', zemin: '#0a1230' },
  { id: 'yuzuk', ad: 'Yüzük Yolculuğu', aciklama: 'Açık, destansı', vurgu: '#1f3d27', zemin: '#efe2c0' },
  { id: 'blok', ad: 'Blok Dünya', aciklama: 'Açık, bloklu', vurgu: '#2f6420', zemin: '#cfe6fb' },
  { id: 'sarikirmizi', ad: 'Sarı Kırmızı', aciklama: 'Galatasaray', vurgu: '#ffb81c', zemin: '#5c0a1c' },
  { id: 'sarilacivert', ad: 'Sarı Lacivert', aciklama: 'Fenerbahçe', vurgu: '#ffe71a', zemin: '#0a2050' },
  { id: 'siyahbeyaz', ad: 'Siyah Beyaz', aciklama: 'Beşiktaş', vurgu: '#f1f1f1', zemin: '#0b0b0d' },
  { id: 'bordomavi', ad: 'Bordo Mavi', aciklama: 'Trabzonspor', vurgu: '#7cc4f0', zemin: '#4d1029' },
]

/** Kaldırılan temalar → en yakın kalan tema (koyu → koyu, açık → açık). */
export const ESKI_TEMA: Readonly<Record<string, string>> = {
  neon: 'gece', zaman: 'gece', noir: 'gece', grafit: 'buluskure',
  gunbatimi: 'buluskure', lavanta: 'buluskure', akademi: 'buluskure', ag: 'buluskure',
  piksel: 'buluskure', kutup: 'buluskure',
}

export const temaGecerli = (id: string | null | undefined): string =>
  id && TEMALAR.some((t) => t.id === id) ? id : (id && ESKI_TEMA[id]) || VARSAYILAN_TEMA

// Yazı tipleri uygulamayla birlikte sunulur ve yalnız seçilen tema için yüklenir (açılış hızı değişmez).
const f = (...p: Promise<unknown>[]) => Promise.all(p)
const inter = () => [import('@fontsource/inter/latin-400.css'), import('@fontsource/inter/latin-ext-400.css'), import('@fontsource/inter/latin-600.css'), import('@fontsource/inter/latin-ext-600.css')]
const takim = () => [import('@fontsource/saira/latin-700.css'), import('@fontsource/saira/latin-ext-700.css'), ...inter()]
const FONTLAR: Record<string, () => Promise<unknown>> = {
  gece: () => f(import('@fontsource/playfair-display/latin-600.css'), import('@fontsource/playfair-display/latin-ext-600.css'),
    import('@fontsource/inter/latin-400.css'), import('@fontsource/inter/latin-ext-400.css'), import('@fontsource/inter/latin-600.css'), import('@fontsource/inter/latin-ext-600.css')),
  defter: () => f(import('@fontsource/literata/latin-600.css'), import('@fontsource/literata/latin-ext-600.css'),
    import('@fontsource/source-sans-3/latin-400.css'), import('@fontsource/source-sans-3/latin-ext-400.css'), import('@fontsource/source-sans-3/latin-600.css'), import('@fontsource/source-sans-3/latin-ext-600.css')),
  uzay: () => f(import('@fontsource/exo-2/latin-400.css'), import('@fontsource/exo-2/latin-ext-400.css'), import('@fontsource/exo-2/latin-600.css'), import('@fontsource/exo-2/latin-ext-600.css'),
    import('@fontsource/exo-2/latin-800.css'), import('@fontsource/exo-2/latin-ext-800.css')),
  sakura: () => f(import('@fontsource/shippori-mincho/latin-800.css'), import('@fontsource/shippori-mincho/latin-ext-800.css'),
    import('@fontsource/m-plus-rounded-1c/latin-400.css'), import('@fontsource/m-plus-rounded-1c/latin-ext-400.css'), import('@fontsource/m-plus-rounded-1c/latin-700.css'), import('@fontsource/m-plus-rounded-1c/latin-ext-700.css')),
  bogaz: () => f(import('@fontsource/playfair-display/latin-700.css'), import('@fontsource/playfair-display/latin-ext-700.css'),
    import('@fontsource/dm-sans/latin-400.css'), import('@fontsource/dm-sans/latin-ext-400.css'), import('@fontsource/dm-sans/latin-600.css'), import('@fontsource/dm-sans/latin-ext-600.css')),
  cam: () => f(...inter(), import('@fontsource/inter/latin-700.css'), import('@fontsource/inter/latin-ext-700.css')),
  buyucu: () => f(import('@fontsource/cinzel/latin-700.css'), import('@fontsource/cinzel/latin-ext-700.css'),
    import('@fontsource/lora/latin-400.css'), import('@fontsource/lora/latin-ext-400.css'), import('@fontsource/lora/latin-600.css'), import('@fontsource/lora/latin-ext-600.css')),
  yuzuk: () => f(import('@fontsource/almendra/latin-700.css'), import('@fontsource/almendra/latin-ext-700.css'),
    import('@fontsource/alegreya-sans/latin-400.css'), import('@fontsource/alegreya-sans/latin-ext-400.css'), import('@fontsource/alegreya-sans/latin-700.css'), import('@fontsource/alegreya-sans/latin-ext-700.css')),
  blok: () => f(import('@fontsource/pixelify-sans/latin-600.css'), import('@fontsource/pixelify-sans/latin-ext-600.css'), ...inter()),
  sarikirmizi: () => f(...takim()), sarilacivert: () => f(...takim()), siyahbeyaz: () => f(...takim()), bordomavi: () => f(...takim()),
}

// Süsler (sahne resmi, kart ve düğme biçimi) ayrı dosyalarda; renkler açılışta sıçrama olmasın diye temalar.css'te.
const SUSLER: Record<string, () => Promise<unknown>> = {
  bogaz: () => import('../styles/tema/bogaz.css'),
  cam: () => import('../styles/tema/cam.css'),
  buyucu: () => import('../styles/tema/buyucu.css'),
  yuzuk: () => import('../styles/tema/yuzuk.css'),
  blok: () => import('../styles/tema/blok.css'),
  sarikirmizi: () => import('../styles/tema/sarikirmizi.css'),
  sarilacivert: () => import('../styles/tema/sarilacivert.css'),
  siyahbeyaz: () => import('../styles/tema/siyahbeyaz.css'),
  bordomavi: () => import('../styles/tema/bordomavi.css'),
}

/** Temayı sayfaya uygular. Buluş Küre'de öznitelik kaldırılır; okulun açık/koyu ve vurgu ayarları devreye girer. */
export function temaUygula(id: string) {
  const t = temaGecerli(id), root = document.documentElement
  if (t === VARSAYILAN_TEMA) root.removeAttribute('data-skin')
  else {
    root.setAttribute('data-skin', t)
    void FONTLAR[t]?.().catch(() => {}) // yazı tipi gelmezse yedek yazı tipiyle devam edilir
    void SUSLER[t]?.().catch(() => {}) // süs gelmezse temanın renkleriyle devam edilir
  }
}

// Cihazda son kullanılan tema: oturum açılmadan önce (giriş ekranı) ve profil yüklenene kadar anında uygulanır.
const ANAHTAR = 'bk-tema'
export function cihazTemasi(): string {
  try { return temaGecerli(localStorage.getItem(ANAHTAR)) } catch { return VARSAYILAN_TEMA }
}
export function cihazTemasiYaz(id: string) {
  try { localStorage.setItem(ANAHTAR, temaGecerli(id)) } catch { /* özel pencere: yalnız bu oturum */ }
}
