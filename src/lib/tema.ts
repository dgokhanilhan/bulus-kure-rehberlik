// Görünüm teması: kişinin kendi seçimi; yalnız renk, yazı tipi ve köşe görünümünü değiştirir (veri, yetki ve hesaplara dokunmaz).
// Varsayılan "Buluş Küre" temasında okulun vurgu ayarı ve cihazın açık/koyu tercihi geçerlidir; diğer temalar kendi renk setini getirir.
// Tasarım bütünlüğü için az tema tutulur (2 Aralık 2026 denetimi, D4; Sakura 4 Aralık'ta kullanıcı isteğiyle geri geldi). Kaldırılan temayı seçmiş kişi en yakın temaya geçer (ESKI_TEMA).
export const VARSAYILAN_TEMA = 'buluskure'

export interface Tema { id: string; ad: string; aciklama: string; vurgu: string; zemin: string }
export const TEMALAR: readonly Tema[] = [
  { id: 'buluskure', ad: 'Buluş Küre', aciklama: 'Cihazına göre açık ya da koyu', vurgu: '#1f5f5b', zemin: '#f6f3ec' },
  { id: 'defter', ad: 'Okul Defteri', aciklama: 'Açık, mavi', vurgu: '#2251c7', zemin: '#fbfaf6' },
  { id: 'gece', ad: 'Gece Mavisi', aciklama: 'Koyu, altın', vurgu: '#f2c46d', zemin: '#0b1226' },
  { id: 'uzay', ad: 'Uzay Üssü', aciklama: 'Koyu, yıldızlı', vurgu: '#7dd3fc', zemin: '#060818' },
  { id: 'sakura', ad: 'Sakura', aciklama: 'Açık, pembe', vurgu: '#b0275a', zemin: '#fdf6f7' },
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
const FONTLAR: Record<string, () => Promise<unknown>> = {
  gece: () => f(import('@fontsource/playfair-display/latin-600.css'), import('@fontsource/playfair-display/latin-ext-600.css'),
    import('@fontsource/inter/latin-400.css'), import('@fontsource/inter/latin-ext-400.css'), import('@fontsource/inter/latin-600.css'), import('@fontsource/inter/latin-ext-600.css')),
  defter: () => f(import('@fontsource/literata/latin-600.css'), import('@fontsource/literata/latin-ext-600.css'),
    import('@fontsource/source-sans-3/latin-400.css'), import('@fontsource/source-sans-3/latin-ext-400.css'), import('@fontsource/source-sans-3/latin-600.css'), import('@fontsource/source-sans-3/latin-ext-600.css')),
  uzay: () => f(import('@fontsource/exo-2/latin-400.css'), import('@fontsource/exo-2/latin-ext-400.css'), import('@fontsource/exo-2/latin-600.css'), import('@fontsource/exo-2/latin-ext-600.css'),
    import('@fontsource/exo-2/latin-800.css'), import('@fontsource/exo-2/latin-ext-800.css')),
  sakura: () => f(import('@fontsource/shippori-mincho/latin-800.css'), import('@fontsource/shippori-mincho/latin-ext-800.css'),
    import('@fontsource/m-plus-rounded-1c/latin-400.css'), import('@fontsource/m-plus-rounded-1c/latin-ext-400.css'), import('@fontsource/m-plus-rounded-1c/latin-700.css'), import('@fontsource/m-plus-rounded-1c/latin-ext-700.css')),
}

/** Temayı sayfaya uygular. Buluş Küre'de öznitelik kaldırılır; okulun açık/koyu ve vurgu ayarları devreye girer. */
export function temaUygula(id: string) {
  const t = temaGecerli(id), root = document.documentElement
  if (t === VARSAYILAN_TEMA) root.removeAttribute('data-skin')
  else {
    root.setAttribute('data-skin', t)
    void FONTLAR[t]?.().catch(() => {}) // yazı tipi gelmezse yedek yazı tipiyle devam edilir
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
