// Etüt sınıfı (0120): Cumartesi programında boş saati olan öğrenciler seçilen sınıfa (ör. 11-A) yazılır, o saatte boş olan
// havuz öğretmenlerinden yükü en az olana gözetim verilir. Saf mantık; Program ekranı her kaydedişte bunu çalıştırır.
// Etüt sınıfı hücreleri sıradan etüt hücresidir (veli/öğrenci programı, öğretmen yoklaması, PDF olduğu gibi çalışır);
// açıklamadaki işaretle tanınır. Sunucudaki yerleştirmeler (Akıllı Etüt aktarımı, gruba etüt, sabit dersler) bu hücreleri
// engel saymaz; o saatin öğrencisini ve öğretmenini etüt sınıfından alır (0120).
import { DERSLER, type Hucre, type Saat } from './etut'

/** Otomatik atanan öğretmen */
export const ES_OTOMATIK = 'Etüt sınıfı (otomatik)'
/** Öğretmeni elle seçilen saat: öğrenci sayısı düşse de öğretmen korunur */
export const ES_ELLE = 'Etüt sınıfı (öğretmen elle)'
export const ES_KONU = 'Etüt sınıfı · Ders çalışma saati'

export const esMi = (h: { tur: string; aciklama?: string | null }) => h.tur === 'etut' && (h.aciklama ?? '').startsWith('Etüt sınıfı (')

export interface EsAyar {
  aktif: boolean
  salon: string
  /** Kalabalıkta ikinci öğretmen bu sınıfa (boşsa aynı sınıf) */
  salon2: string | null
  /** Havuz: her hafta gelen öğretmenler (profil kimliği), sırası eşitlikte kullanılır */
  ogretmenler: string[]
  once: boolean
  ara: boolean
  sonra: boolean
  kapasite: number
}
export const ES_VARSAYILAN: EsAyar = { aktif: false, salon: '', salon2: null, ogretmenler: [], once: true, ara: true, sonra: false, kapasite: 30 }
export const esAcik = (a: EsAyar | null | undefined): a is EsAyar => !!a && a.aktif && !!a.salon.trim() && a.ogretmenler.length > 0

/** Diğer kademenin aynı günkü hücresi (öğretmen orada meşgul mü? saat örtüşmesiyle) */
export interface DigerHucre {
  saat: Saat
  teacher_id: string | null
  teacher_name: string
  tur: 'etut' | 'mesgul'
  konu: string | null
  aciklama: string | null
  ogrenciSayisi: number
}

export type EsNeden = 'once' | 'ara' | 'sonra'
export const ES_NEDEN_TR = (n: EsNeden, ilk: number) => (n === 'once' ? `ilk etüdü ${ilk}. saatte` : n === 'ara' ? 'iki etüdü arasında' : 'etütleri bitti')

export interface EsSaat {
  ders: number
  ogrenciler: { id: string; neden: EsNeden; ilk: number }[]
  ogretmenler: string[]
  /** Gereken ama boş öğretmen bulunamayan sayı */
  eksik: number
  /** Öğretmen elle seçildi mi */
  elle: boolean
}
export interface EsPlan {
  hucreler: Hucre[]
  saatler: EsSaat[]
  /** öğretmen adı → { etüt: etüt ders sayısı (iki kademe), es: etüt sınıfı saati } */
  yuk: Map<string, { etut: number; es: number }>
  /** öğretmen adı → dolu olduğu saatler ve nedeni */
  dolu: Map<string, Map<number, string>>
}

const ad = (s: string) => s.trim().toLocaleLowerCase('tr')
const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const ortusur = (a: Saat, b: Saat) => toMin(a.bas) < toMin(b.bit) && toMin(b.bas) < toMin(a.bit)
/** Diğer kademede "OKUL" gibi öğrencisiz yer tutucu: öğretmen bu kademededir, engel değil */
const yerTutucu = (h: DigerHucre) => h.tur === 'etut' && h.ogrenciSayisi === 0 && /^\s*(orta\s*)?okul\s*$/i.test(h.konu ?? '')

export interface EsGirdi {
  hucreler: Hucre[]
  saatler: Saat[]
  diger: DigerHucre[]
  ayar: EsAyar
  /** Havuz öğretmenleri ayar sırasıyla (bulunamayan kimlik atlanır) */
  havuz: { id: string; name: string }[]
  /** "ders|student_id": bu saatte etüt sınıfına yazılmasın */
  haric: Set<string>
  /** Öğrencileri bölerken sıra anahtarı (sınıf + ad) */
  sira: (studentId: string) => string
  /** Elle seçimler dahil bütün öğretmenleri yeniden dağıt */
  yeniden?: boolean
  /** "ders|student_id": bu saatte başka işte (deneme); dolu sayılır, etüt sınıfına yazılmaz */
  mesgulOgr?: Set<string>
}

/**
 * Etüt sınıfı planı. Önceki etüt sınıfı hücreleri (girdideki) öğretmen sürekliliği için okunur: öğretmen hâlâ boşsa yerinde
 * kalır (elle seçilen her durumda, otomatik olan gerektiği kadar). Kalan ihtiyaç, o saatte boş havuz öğretmenlerinden
 * toplam yükü (etüt + etüt sınıfı) en az olana, eşitse etüt sınıfı saati az olana, o da eşitse havuz sırasına verilir.
 */
export function etutSinifiPlani(g: EsGirdi): EsPlan {
  const asil = g.hucreler.filter((h) => !esMi(h))
  const onceki = g.yeniden ? [] : g.hucreler.filter(esMi)

  // Öğretmen doluluğu ve yükü
  const dolu = new Map<string, Map<number, string>>()
  const yuk = new Map<string, { etut: number; es: number }>()
  const y = (n: string) => {
    const k = ad(n)
    if (!yuk.has(k)) yuk.set(k, { etut: 0, es: 0 })
    return yuk.get(k)!
  }
  const isaretle = (n: string, d: number, neden: string) => {
    const k = ad(n)
    if (!dolu.has(k)) dolu.set(k, new Map())
    if (!dolu.get(k)!.has(d)) dolu.get(k)!.set(d, neden)
  }
  for (const h of asil) {
    isaretle(h.teacher_name, h.ders, h.tur === 'mesgul' ? h.aciklama || 'meşgul' : 'bu saatte etüdü var')
    if (h.tur === 'etut' && h.ogrenciler.length) y(h.teacher_name).etut++
  }
  for (const h of g.diger) {
    // Diğer kademenin etüt sınıfı da öğretmeni o saatte doldurur (yükte etüt sınıfı sayılır)
    if (esMi(h)) y(h.teacher_name).es++
    else if (h.tur === 'etut' && h.ogrenciSayisi > 0) y(h.teacher_name).etut++
    if (yerTutucu(h)) continue
    for (const d of DERSLER) {
      const s = g.saatler[d - 1]
      if (s && ortusur(s, h.saat))
        isaretle(h.teacher_name, d, h.tur === 'mesgul' ? h.aciklama || 'meşgul (diğer kademe)' : esMi(h) ? 'diğer kademenin etüt sınıfında' : 'diğer kademede etüdü var')
    }
  }
  const bos = (n: string, d: number) => !dolu.get(ad(n))?.has(d)

  // Öğrencilerin boş saatleri
  const dersleri = new Map<string, Set<number>>()
  for (const h of asil)
    if (h.tur === 'etut')
      for (const s of h.ogrenciler) {
        if (!dersleri.has(s)) dersleri.set(s, new Set())
        dersleri.get(s)!.add(h.ders)
      }
  for (const k of g.mesgulOgr ?? []) {
    const [d, s] = k.split('|')
    if (!s) continue
    if (!dersleri.has(s)) dersleri.set(s, new Set())
    dersleri.get(s)!.add(Number(d))
  }
  const saatler: EsSaat[] = DERSLER.map((d) => ({ ders: d, ogrenciler: [], ogretmenler: [], eksik: 0, elle: false }))
  for (const [sid, ds] of dersleri) {
    const ilk = Math.min(...ds)
    const son = Math.max(...ds)
    for (const d of DERSLER) {
      if (ds.has(d) || g.haric.has(`${d}|${sid}`)) continue
      const neden: EsNeden = d < ilk ? 'once' : d > son ? 'sonra' : 'ara'
      if (!g.ayar[neden]) continue
      saatler[d - 1]!.ogrenciler.push({ id: sid, neden, ilk })
    }
  }
  for (const s of saatler) s.ogrenciler.sort((a, b) => g.sira(a.id).localeCompare(g.sira(b.id), 'tr', { numeric: true }))

  // Öğretmen ataması
  const kap = Math.max(1, Math.floor(g.ayar.kapasite) || 30)
  const gereken = (s: EsSaat) => (s.ogrenciler.length ? Math.ceil(s.ogrenciler.length / kap) : 0)
  const havuzSira = new Map(g.havuz.map((t, i) => [ad(t.name), i]))
  const tidOf = new Map<string, string | null>()
  for (const t of g.havuz) tidOf.set(ad(t.name), t.id)
  const adOf = new Map<string, string>()
  for (const t of g.havuz) adOf.set(ad(t.name), t.name)
  // 1) Süreklilik: önceki hücreler
  for (const s of saatler) {
    if (!s.ogrenciler.length) continue
    const eskiler = onceki.filter((h) => h.ders === s.ders)
    const elle = eskiler.filter((h) => h.aciklama === ES_ELLE)
    const oto = eskiler.filter((h) => h.aciklama !== ES_ELLE)
    for (const h of elle)
      if (bos(h.teacher_name, s.ders) && !s.ogretmenler.some((x) => ad(x) === ad(h.teacher_name))) {
        s.ogretmenler.push(h.teacher_name)
        s.elle = true
        if (!tidOf.has(ad(h.teacher_name))) tidOf.set(ad(h.teacher_name), h.teacher_id)
      }
    for (const h of oto) {
      if (s.ogretmenler.length >= gereken(s)) break
      if (!havuzSira.has(ad(h.teacher_name)) || !bos(h.teacher_name, s.ders) || s.ogretmenler.some((x) => ad(x) === ad(h.teacher_name))) continue
      s.ogretmenler.push(h.teacher_name)
    }
    for (const n of s.ogretmenler) y(n).es++
  }
  // 2) Eksik kalanlar: yükü az olan
  for (const s of saatler) {
    while (s.ogretmenler.length < gereken(s)) {
      const aday = g.havuz
        .filter((t) => bos(t.name, s.ders) && !s.ogretmenler.some((x) => ad(x) === ad(t.name)))
        .sort((a, b) => {
          const ya = y(a.name)
          const yb = y(b.name)
          return ya.etut + ya.es - (yb.etut + yb.es) || ya.es - yb.es || havuzSira.get(ad(a.name))! - havuzSira.get(ad(b.name))!
        })[0]
      if (!aday) break
      s.ogretmenler.push(aday.name)
      y(aday.name).es++
    }
    s.eksik = s.ogrenciler.length ? Math.max(0, Math.max(1, gereken(s)) - s.ogretmenler.length) : 0
  }

  // Hücreler: öğrenciler öğretmenlere sırayla bölünür (sınıf sırası korunur)
  const es: Hucre[] = []
  for (const s of saatler) {
    const n = s.ogretmenler.length
    if (!n) continue
    const parca = Math.ceil(s.ogrenciler.length / n)
    s.ogretmenler.forEach((t, i) => {
      const ogr = s.ogrenciler.slice(i * parca, (i + 1) * parca).map((o) => o.id)
      if (!ogr.length) return
      es.push({
        ders: s.ders,
        teacher_id: tidOf.get(ad(t)) ?? null,
        teacher_name: adOf.get(ad(t)) ?? t,
        tur: 'etut',
        konu: ES_KONU,
        salon: i > 0 && g.ayar.salon2?.trim() ? g.ayar.salon2.trim() : g.ayar.salon.trim(),
        aciklama: s.elle && onceki.some((h) => h.ders === s.ders && h.aciklama === ES_ELLE && ad(h.teacher_name) === ad(t)) ? ES_ELLE : ES_OTOMATIK,
        talep_id: null,
        ogrenciler: ogr,
      })
    })
  }
  return { hucreler: [...asil, ...es], saatler, yuk, dolu }
}

/** Etüt sınıfı hücrelerinin karşılaştırma imzası (kaydedilmemiş değişiklik var mı?) */
export function esImza(hucreler: Hucre[]): string {
  return hucreler
    .filter(esMi)
    .map((h) => `${h.ders}|${ad(h.teacher_name)}|${h.salon ?? ''}|${h.aciklama}|${[...h.ogrenciler].sort().join(',')}`)
    .sort()
    .join(';')
}

/** Program ekranı: bir saatin öğretmenlerini elle seç (boş liste = otomatik) */
export function esOgretmenSec(hucreler: Hucre[], ders: number, secilen: { id: string | null; name: string }[], salon: string): Hucre[] {
  const kalan = hucreler.filter((h) => !(esMi(h) && h.ders === ders))
  if (!secilen.length) return kalan
  return [
    ...kalan,
    ...secilen.map((t) => ({ ders, teacher_id: t.id, teacher_name: t.name, tur: 'etut' as const, konu: ES_KONU, salon, aciklama: ES_ELLE, talep_id: null, ogrenciler: [] })),
  ]
}
