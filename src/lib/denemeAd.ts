// Deneme kısa adı: yayınevinin uzun adından ("8.SINIF TG GELİŞİM VE DEĞERLENDİRME-1") tablo ve grafikte okunan öneri ("Hız TG-1").
// Yalnız addaki ve yayın alanındaki bilgi kullanılır; tanınmayan kalıpta tam ad aynen döner.
export const KISA_AD_EN_FAZLA = 24

const buyuk = (s: string) => s.toLocaleUpperCase('tr')
const kelimeler = (s: string): string[] => buyuk(s).match(/[0-9A-ZÇĞİÖŞÜÂÎÛ]+/g) ?? []
/** Denemeyi ayırt etmeyen sözcükler. */
const DOLGU = new Set(['GELİŞİM', 'VE', 'DEĞERLENDİRME', 'DEĞERLENDİRMESİ', 'DENEME', 'DENEMESİ', 'SINAV', 'SINAVI', 'YAYINLARI', 'YAYINEVİ', 'YAYIN'])
/** ATA, TYT, DES gibi kısaltmalar büyük kalır; diğerleri "Mobese" biçimine döner. */
const yaz = (w: string) => (w.length <= 3 || /\d/.test(w) ? w : w[0] + w.slice(1).toLocaleLowerCase('tr'))

export function kisaAdOner(e: { name: string; publisher?: string | null }): string {
  const ad = e.name.trim()
  let govde = buyuk(ad).replace(/\b\d{1,2}\s*\.?\s*SINIF(LAR)?(?![A-ZÇĞİÖŞÜ])/g, ' ')
  let tur = ''
  govde = govde.replace(/TÜRKİYE\s+GENELİ?/g, ' TG ')
  let ws = kelimeler(govde)
  for (const t of ['TG', 'HK'])
    if (ws.includes(t)) {
      tur = t
      ws = ws.filter((w) => w !== t)
      break
    }
  // Sıra: son bir-iki haneli sayı
  const i = ws.findLastIndex((w) => /^\d{1,2}$/.test(w))
  const sira = i >= 0 ? String(Number(ws[i])) : ''
  if (i >= 0) ws.splice(i, 1)
  const kalan = ws.filter((w) => !DOLGU.has(w))
  const sade = kelimeler(ad).length === kalan.length + (tur ? 1 : 0) + (sira ? 1 : 0)
  // Zaten kısa ve dolgu sözcüğü yoksa (TG-1, Kapalı Devre TG-1) ada dokunulmaz
  if (sade && ad.length <= KISA_AD_EN_FAZLA) return ad
  if (!sira || (!tur && !kalan.length && !e.publisher)) return ad

  // Yayınevinin yazımı korunur (Hız, ATA)
  const marka = (e.publisher ?? '').split(/\s+/).filter((w) => w && !DOLGU.has(buyuk(w)))
  const markaBuyuk = marka.map(buyuk)
  const ozgun = kalan.filter((w) => !markaBuyuk.includes(w)).map(yaz)
  const kur = (l: string[]) => [...l, tur ? `${tur}-${sira}` : sira].join(' ')
  const aday = [kur([...marka, ...ozgun]), kur(ozgun.length ? ozgun : marka)].find((x) => x.length <= KISA_AD_EN_FAZLA)
  return aday && aday.length < ad.length ? aday : ad
}

/** Ekranda gösterilecek kısa ad: okulun yazdığı, yoksa öneri. */
export const denemeKisaAd = (e: { name: string; publisher?: string | null; short_name?: string | null }) => e.short_name?.trim() || kisaAdOner(e)
