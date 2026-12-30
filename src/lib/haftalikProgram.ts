// Haftalık çalışma programı (0141): Excel okuma, hafta seçimi ve özet. Saf fonksiyonlar (birim testli).
// Okunamayan bilgi uydurulmaz: hücre metni kitap / konu / sayfa diye ayrılamıyorsa olduğu gibi konuya yazılır.
import { addDays, GUN, isoDow, todayISO, trD } from './format'
import { tarihOku } from './takvimExcel'

export const KITAP = 'Kitap okuma'
export const DERSLER = ['Matematik', 'Türkçe', 'Fen', 'İnkılap-Sosyal', 'İngilizce', 'Din', 'Paragraf', KITAP]

export type IsDurumu = 'yapti' | 'yarim' | 'yapamadi'
export interface YeniIs {
  gun: string
  ders: string
  konu: string
  kaynak: string | null
  aciklama: string | null
}
export interface ProgramIsi extends YeniIs {
  id: string
  program_id: string
  sira: number
  durum: IsDurumu | null
  soru: number | null
  zorluk: 'kolay' | 'orta' | 'zor' | null
  kitap: string | null
  sayfa: number | null
  isaret_at: string | null
  tasindi_at: string | null
}
export interface HaftalikProgram {
  id: string
  student_id: string
  baslangic: string
  gun_sayisi: number
  durum: 'taslak' | 'yayinda'
  aciklama: string | null
  isler: ProgramIsi[]
  /** Yalnız rehberlik ve yönetim okuyabilir (aileye boş gelir) */
  rehber_notu: { metin: string } | null
}

type Hafta = Pick<HaftalikProgram, 'baslangic' | 'gun_sayisi'>
export const bitis = (p: Hafta) => addDays(p.baslangic, p.gun_sayisi - 1)
export const gunleri = (p: Hafta) => Array.from({ length: p.gun_sayisi }, (_, i) => addDays(p.baslangic, i))
export const haftaAdi = (p: Hafta) => `${trD(p.baslangic)} – ${trD(bitis(p))}`

/** Açılışta gösterilecek hafta: bugünü içeren, yoksa ilk gelecek, o da yoksa son hafta. */
export function guncelProgram<T extends Hafta>(l: readonly T[], bugun = todayISO()): T | undefined {
  const s = [...l].sort((a, b) => a.baslangic.localeCompare(b.baslangic))
  return s.findLast((p) => p.baslangic <= bugun && bitis(p) >= bugun) ?? s.find((p) => p.baslangic > bugun) ?? s.at(-1)
}

/** Sonraki haftaya taşınabilir işler: yarım, yapılamayan ve günü geçtiği hâlde işaretlenmeyen (haftalik_kalani_tasi ile aynı kural). */
export const tasinacaklar = (l: readonly ProgramIsi[], bugun = todayISO()) =>
  l.filter((x) => !x.tasindi_at && x.ders !== KITAP && (x.durum === 'yarim' || x.durum === 'yapamadi' || (!x.durum && x.gun < bugun)))

export function ozetle(l: readonly ProgramIsi[]) {
  const say = (d: IsDurumu) => l.filter((x) => x.durum === d).length
  return { toplam: l.length, yapti: say('yapti'), yarim: say('yarim'), yapamadi: say('yapamadi'), soru: l.reduce((a, x) => a + (x.soru ?? 0), 0) }
}

/** Tablodaki ders satırları: bilinen dersler sabit sırada, ötekiler geliş sırasıyla. Yalnız işi olan dersler. */
export function dersSatirlari(l: readonly Pick<YeniIs, 'ders'>[]): string[] {
  const var_ = [...new Set(l.map((x) => x.ders))]
  const sira = (d: string) => (d === KITAP ? 999 : DERSLER.indexOf(d) < 0 ? 500 : DERSLER.indexOf(d))
  return var_.sort((a, b) => sira(a) - sira(b))
}

// ---------- Excel ----------
const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']
const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR')
const metin = (v: unknown) => (v == null || v instanceof Date ? '' : String(v)).replace(/\s+/g, ' ').trim()
const buyukBas = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)

const YAZIM: [RegExp, string][] = [
  [/sayıalr/gi, 'sayılar'],
  [/(?<=^|[\s+])ayfa(?=\s*\d)/gi, 'sayfa'],
  [/(?<=^|[\s+])ataçalışma/gi, 'ata çalışma'],
  [/kitabi(?=[\s+]|$)/gi, 'kitabı'],
  [/[iİ]nkilap/g, 'İnkılap'],
]
/** Bilinen yazım hatalarını düzeltir; her düzeltmeyi "eski → yeni" olarak bildirir. */
export function yazimDuzelt(s: string): { metin: string; degisen: [string, string][] } {
  const degisen: [string, string][] = []
  let m = s
  for (const [r, y] of YAZIM) m = m.replace(r, (e) => (degisen.push([e, y]), y))
  return { metin: m, degisen }
}

const KITAPLAR = [
  'fenomen kök', 'fenomen b', 'fenomen', 'ata yayın çalışma kitabı', 'ata çalışma kitabı', 'ata yayın soru bankası', 'ata soru bankası', 'ata yayın',
  'ata', 'mozaik', 'işleyen zeka', 'edebiyat sokağı yayınları',
]
const kitapYaz = (s: string) => s.split(' ').map(buyukBas).join(' ')
const yerYaz = (s: string) =>
  s
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\s+arası(?=\s|$)/gi, '')
    .replace(/sayfa\s*(?=\d)/gi, 's. ')
    .replace(/test\s*(?=\d)/gi, 'Test ')
    .replace(/(s\. [\d-]+) (?=Test)/g, '$1 · ')
    .replace(/\s+/g, ' ')
    .trim()

/** "fenomen kök mutlak değer sayfa 15 test 6" → konu "Mutlak değer", kaynak "Fenomen Kök · s. 15 · Test 6". Kalıba uymayan metin aynen konudur. */
export function isMetni(ham: string): { konu: string; kaynak: string | null } {
  const s = ham.replace(/\s+/g, ' ').trim()
  const k = kucuk(s)
  // Yalnız harf sayısı değişmeyen metinde küçük harfli konumlar aslıyla aynıdır
  const kitap = k.length === s.length ? KITAPLAR.find((x) => k === x || k.startsWith(`${x} `)) : undefined
  const govde = kitap ? s.slice(kitap.length).trim() : s
  const kk = kucuk(govde)
  const calisma = kk.indexOf('konu çalışması')
  const yer = kk.search(/(^|[\s+])(sayfa|test)\s*\d/)
  const kes = calisma >= 0 && (yer < 0 || calisma < yer) ? calisma : yer
  if (kes < 0 && !kitap) return { konu: buyukBas(s), kaynak: null }
  const konu = (kes < 0 ? govde : govde.slice(0, kes)).replace(/\s+(ile)?\s*$/i, '').trim()
  const yerler = kes < 0 ? '' : yerYaz(govde.slice(kes))
  const kalan = kes === calisma ? buyukBas(yerler) : yerler
  const kaynak = konu ? [kitap && kitapYaz(kitap), kalan].filter(Boolean).join(' · ') : kalan
  return { konu: konu ? buyukBas(konu) : kitap ? kitapYaz(kitap) : buyukBas(s), kaynak: konu || kitap ? kaynak || null : null }
}

export interface OkunanIs extends YeniIs {
  key: string
  ham: string
}
export interface OkunanHafta {
  ad: string
  baslangic: string
  gun_sayisi: number
  aciklama: string | null
  isler: OkunanIs[]
  duzeltmeler: [string, string][]
  uyarilar: string[]
}

/** "30 aralık Çarşamba" (yıl yazmaz): gün adı tutan, bugüne en yakın yıl. Gün adı hiçbir yılda tutmuyorsa en yakın yıl ve uyarı. */
function gunBasligi(v: unknown, yakin: string): { iso: string; uyari?: string } | null {
  const tam = tarihOku(v)
  if (tam) return { iso: tam }
  const m = kucuk(metin(v)).match(/^(\d{1,2})\s*([a-zçğıöşü]+)\s*([a-zçğıöşü]+)?$/)
  const ay = m ? AYLAR.indexOf(m[2]!) + 1 : 0
  if (!m || !ay) return null
  const y0 = Number(yakin.slice(0, 4))
  const uzak = (iso: string) => Math.abs(Date.parse(iso) - Date.parse(yakin))
  const adaylar = [y0 - 1, y0, y0 + 1].map((y) => tarihOku(`${m[1]}.${ay}.${y}`)).filter((x): x is string => !!x).sort((a, b) => uzak(a) - uzak(b))
  if (!adaylar.length) return null
  const gun = GUN.findIndex((g) => g && kucuk(g) === m[3])
  const uyan = gun > 0 ? adaylar.find((a) => isoDow(a) === gun && uzak(a) < 400 * 86400_000) : adaylar[0]
  return uyan ? { iso: uyan } : { iso: adaylar[0]!, uyari: `"${metin(v)}" başlığında gün adı tarihle uyuşmuyor; tarih esas alındı.` }
}

/** Bir Excel sayfasını okur; gün başlıkları bulunamazsa null (o sayfa program değildir). */
export function haftaOku(ad: string, satirlar: readonly (readonly unknown[])[], duzelt: boolean, bugun = todayISO()): OkunanHafta | null {
  const baslik = satirlar.findIndex((r) => r.filter((c) => gunBasligi(c, bugun)).length >= 2)
  if (baslik < 0) return null
  const uyarilar: string[] = []
  const gunler: { c: number; iso: string }[] = []
  let yakin = bugun
  satirlar[baslik]!.forEach((v, c) => {
    const g = gunBasligi(v, yakin)
    if (!g) return
    if (g.uyari) uyarilar.push(g.uyari)
    gunler.push({ c, iso: g.iso })
    yakin = g.iso
  })
  const sirali = gunler.map((g) => g.iso).sort()
  const ilk = sirali[0]!
  const gun_sayisi = Math.round((Date.parse(sirali.at(-1)!) - Date.parse(ilk)) / 86400_000) + 1
  if (gun_sayisi > 14 || new Set(sirali).size !== sirali.length) return null
  const dersC = gunler[0]!.c - 1
  const sonC = gunler.at(-1)!.c
  const duzeltmeler = new Map<string, [string, string]>()
  const yaz = (v: unknown) => {
    const d = yazimDuzelt(metin(v))
    for (const x of d.degisen) duzeltmeler.set(x.join('→'), x)
    return duzelt ? d.metin : metin(v)
  }
  const isler: OkunanIs[] = []
  let aciklama: string | null = null
  satirlar.slice(baslik + 1).forEach((r, i) => {
    const hamDers = metin(r[dersC])
    if (/^toplam/.test(kucuk(hamDers))) return
    const dolu = gunler.some((g) => metin(r[g.c]))
    if (!hamDers) {
      if (dolu) uyarilar.push(`${baslik + i + 2}. satırda ders adı yok; o satır alınmadı.`)
      return
    }
    const okunan = yaz(hamDers)
    const ders = [...DERSLER].find((d) => kucuk(d) === kucuk(okunan)) ?? okunan
    for (const g of gunler) {
      const ham = metin(r[g.c])
      if (ham) isler.push({ key: `${i}-${g.c}`, gun: g.iso, ders, ...isMetni(yaz(ham)), aciklama: null, ham })
    }
    // Son sütundaki yazı (Toplam soru sayısı): kitap satırında haftanın kitap notudur, başka satırda alınmaz ve söylenir
    const ek = r.slice(sonC + 1).map(metin).filter((x) => x && !/^\d+$/.test(x)).join(' ')
    if (ek && ders === KITAP) aciklama = buyukBas(ek)
    else if (ek) uyarilar.push(`${ders} satırının sonundaki "${ek}" yazısı alınmadı.`)
  })
  return { ad: ad.trim(), baslangic: ilk, gun_sayisi, aciklama, isler, duzeltmeler: [...duzeltmeler.values()], uyarilar }
}

/** Kayda uygun mu: uzunluk sınırları (0141) */
export const isHatasi = (x: YeniIs): string | null =>
  !x.ders.trim() ? 'Ders seç.' : !x.konu.trim() ? 'Konuyu yaz.' : x.ders.trim().length > 60 ? 'Ders adı çok uzun.' : x.konu.trim().length > 300 ? 'Konu en çok 300 karakter olabilir.' : (x.kaynak ?? '').length > 300 || (x.aciklama ?? '').length > 300 ? 'Kaynak ve not en çok 300 karakter olabilir.' : null

/** Program dersinin renk anahtarı (dersRengi): okulun ders renkleriyle aynı, birbirinden ayrılan tonlar. */
export const renkDersi = (ders: string) =>
  ({ 'İnkılap-Sosyal': 'T.C. İnkılap Tarihi', Din: 'Din Kültürü', Paragraf: 'Müzik', [KITAP]: 'Beden Eğitimi' })[ders] ?? ders

/** "s. 53-60", "Test 5-6-7" satır sonunda bölünmesin (ekran ve PDF). */
export const bolunmez = (s: string) => s.replace(/ · /g, '\u00a0· ').replace(/(s\.|Test) (?=\d)/g, '$1\u00a0').replace(/(\d)-(?=\d)/g, '$1\u2060-\u2060')
