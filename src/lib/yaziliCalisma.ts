// Yazılı çalışması (Program → "Yazılı çalışmaları"): takvimdeki yazılılardan, o Cumartesi için sınıf sınıf hazır etütler.
// Saf mantık (birim testli). Yalnız taslağa öneri üretir; kaydetme ve yayın Program ekranının kendi düğmeleriyledir.
import { bransUyar } from './etutGrup'
import { DERSLER, type Hucre } from './etut'
import { addDays, trDW } from './format'

export interface YzSinif {
  id: string
  ad: string
  grade: number
  ogrenciler: string[]
}
export interface YzOgretmen {
  id: string
  name: string
  branch: string | null
}
export interface YzYazili {
  title: string
  starts_on: string
  /** Takvimde ders seçilmişse adı; yoksa başlıktan okunur */
  ders?: string | null
  /** Yazılının (açık kademedeki) sınıfları */
  class_ids: string[]
}
export interface YaziliCalisma {
  id: string
  sinif: YzSinif
  ders: string
  yazili: string
  tarih: string
  /** true: yazılı etütten sonraki 7 günde; false: ondan sonraki hafta */
  buHafta: boolean
}

const kucuk = (t: string | null | undefined) => (t ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()
const ayniAd = (a: string, b: string) => kucuk(a) === kucuk(b)

/** "Matematik 2. yazılı (ülke geneli)" → "Matematik". Ders okunamazsa null: uydurma ders adı yazılmaz. */
export function yaziliDersi(title: string): string | null {
  const m = /^(.*?)\s*[-–·:]?\s*(?:\d+\s*\.\s*(?:dönem\s*)?)*(?:ortak\s*)?yazılı/i.exec(title)
  const d = m?.[1]?.trim()
  return d ? d : null
}

/** Etüt bir yazılı çalışması mı ("yazılı notu düşük" gibi başka başlıklar değil). */
export const yaziliCalismasiMi = (konu: string | null | undefined) => /yazılı çalışma/.test(kucuk(konu).replace(/yazili calisma/g, 'yazılı çalışma'))
/** Ders adı yazılmamış başlık ("YAZILI ÇALIŞMASI"): veli hangi ders olduğunu göremez. */
export const dersiYazilmamis = (konu: string | null | undefined) => /^yazılı çalışma(sı|ları|lar)?$/.test(kucuk(konu).replace(/^yazili calisma/, 'yazılı çalışma').replace(/si$/, 'sı'))

/** Başlık: "7/A · Matematik yazılı çalışması". Sınıf adındaki " · " kalkar (rapor üçüncü parçayı ünite sanmasın). */
export const calismaKonusu = (c: Pick<YaziliCalisma, 'sinif' | 'ders'>) => `${c.sinif.ad.replace(/\s*·\s*/g, ' ')} · ${c.ders} yazılı çalışması`.slice(0, 120)
export const calismaNotu = (c: Pick<YaziliCalisma, 'yazili' | 'tarih'>) => `${c.yazili}: ${trDW(c.tarih)}`.slice(0, 200)

/** Cumartesiden sonraki iki haftanın yazılıları; tarihi yakın olan önce, sonra sınıf. */
export function yaziliCalismalari(yazililar: YzYazili[], siniflar: YzSinif[], cumartesi: string): YaziliCalisma[] {
  const son = addDays(cumartesi, 14)
  const out = new Map<string, YaziliCalisma>()
  const sinif = new Map(siniflar.map((s) => [s.id, s]))
  for (const y of [...yazililar].sort((a, b) => a.starts_on.localeCompare(b.starts_on))) {
    if (y.starts_on <= cumartesi || y.starts_on > son) continue
    const ders = y.ders?.trim() || yaziliDersi(y.title)
    if (!ders) continue
    for (const cid of y.class_ids) {
      const s = sinif.get(cid)
      if (!s?.ogrenciler.length) continue
      const id = `${cid}|${kucuk(ders)}`
      if (!out.has(id)) out.set(id, { id, sinif: s, ders, yazili: y.title.trim(), tarih: y.starts_on, buHafta: y.starts_on <= addDays(cumartesi, 7) })
    }
  }
  return [...out.values()].sort((a, b) => a.tarih.localeCompare(b.tarih) || a.sinif.ad.localeCompare(b.sinif.ad, 'tr', { numeric: true }) || a.ders.localeCompare(b.ders, 'tr'))
}

export interface OgretmenOnerisi {
  ogretmen: YzOgretmen
  /** sinif: sınıfın bu derse giren öğretmeni; brans: Cumartesi gelen aynı branştan öğretmen */
  neden: 'sinif' | 'brans'
  geliyor: boolean
}
/**
 * Öğretmen sırası: sınıfın kendi öğretmeni (Cumartesi gelen) → Cumartesi gelen aynı branştan → sınıfın gelmeyen öğretmeni.
 * `gelen` boşsa (daha önce program yok) kimin geldiği bilinmez; herkes geliyor sayılır.
 */
export function ogretmenOnerileri(c: Pick<YaziliCalisma, 'sinif' | 'ders'>, ogretmenler: YzOgretmen[], atamalar: { class_id: string; teacher_id: string; ders: string }[], gelen: ReadonlySet<string>): OgretmenOnerisi[] {
  // "Seçmeli Tarih" dersi "Seçmeli / Kulüp" ile eşleşmesin
  const ders = c.ders.replace(/^seçmeli\s+/i, '')
  const geliyor = (id: string) => !gelen.size || gelen.has(id)
  const benim = atamalar.filter((a) => a.class_id === c.sinif.id)
  const tam = benim.filter((a) => ayniAd(a.ders, c.ders) || ayniAd(a.ders, ders))
  const kendi = new Set((tam.length ? tam : benim.filter((a) => bransUyar(ders, a.ders))).map((a) => a.teacher_id))
  return ogretmenler
    .filter((t) => kendi.has(t.id) || (bransUyar(ders, t.branch) && geliyor(t.id)))
    .map((t) => ({ ogretmen: t, neden: kendi.has(t.id) ? ('sinif' as const) : ('brans' as const), geliyor: geliyor(t.id) }))
    .sort((a, b) => Number(b.geliyor) - Number(a.geliyor) || Number(a.neden === 'brans') - Number(b.neden === 'brans') || a.ogretmen.name.localeCompare(b.ogretmen.name, 'tr'))
}

export interface CalismaDurumu {
  /** Bu çalışmanın programdaki hücreleri */
  hucreler: Hucre[]
  /** Henüz bir yazılı çalışmasına yazılmamış öğrenciler */
  kalan: string[]
  durum: 'yok' | 'kismi' | 'ekli'
}
/** Çalışma programda var mı: başlıkta dersin adı, ya da ders yazılmamışsa o sınıfın bu dersine uyan öğretmen. */
export function calismaDurumu(c: YaziliCalisma, hucreler: Hucre[], uygunOgretmen: (teacherId: string | null) => boolean): CalismaDurumu {
  const ids = new Set(c.sinif.ogrenciler)
  const hs = hucreler.filter((h) => {
    if (h.tur !== 'etut' || !yaziliCalismasiMi(h.konu)) return false
    const n = h.ogrenciler.filter((s) => ids.has(s)).length
    if (!n) return false
    if (dersiYazilmamis(h.konu)) return uygunOgretmen(h.teacher_id)
    // "Tarih yazılı çalışması", "Seçmeli Tarih yazılı çalışması" ile karışmasın: dersin adı parçanın başında olmalı
    return kucuk(h.konu).split('·').some((p) => p.trim().startsWith(`${kucuk(c.ders)} yazılı`))
  })
  const ekli = new Set(hs.flatMap((h) => h.ogrenciler))
  const kalan = c.sinif.ogrenciler.filter((s) => !ekli.has(s))
  // Bir iki öğrenci bilerek çıkarılmış olabilir: sınıfın beşte dördü yazılıysa tamam
  return { hucreler: hs, kalan, durum: !hs.length ? 'yok' : kalan.length <= c.sinif.ogrenciler.length * 0.2 ? 'ekli' : 'kismi' }
}

export interface SaatDurumu {
  ders: number
  ogretmenBos: boolean
  /** Bu saatte boş olan (eklenebilecek) öğrenciler */
  bos: string[]
}
export function saatDurumlari(ogrenciler: string[], ogretmen: string, hucreler: Hucre[], mesgulOgr: ReadonlySet<string> = new Set(), ogretmenDolu: (ad: string, ders: number) => boolean = () => false): SaatDurumu[] {
  return DERSLER.map((d) => {
    const hs = hucreler.filter((h) => h.ders === d)
    const dolu = new Set(hs.filter((h) => h.tur === 'etut').flatMap((h) => h.ogrenciler))
    return { ders: d, ogretmenBos: !hs.some((h) => ayniAd(h.teacher_name, ogretmen)) && !ogretmenDolu(ogretmen, d), bos: ogrenciler.filter((s) => !dolu.has(s) && !mesgulOgr.has(`${d}|${s}`)) }
  })
}

export function calismaHucresi(c: YaziliCalisma, t: { id: string | null; name: string }, ders: number, ogrenciler: string[]): Hucre {
  return { ders, teacher_id: t.id, teacher_name: t.name, tur: 'etut', konu: calismaKonusu(c), salon: null, aciklama: calismaNotu(c), talep_id: null, ogrenciler }
}

/** Neden yerleşemediği: kullanıcıya kısa cümle. */
export function yerlesmemeNedeni(adaylar: { ad: string; saatler: SaatDurumu[] }[], n: number): string {
  if (!adaylar.length) return 'Bu dersten Cumartesi gelen öğretmen bulunamadı; öğretmeni listeden sen seç.'
  if (!adaylar[0]!.saatler.some((s) => s.bos.length === n)) return 'Sınıfın hepsinin boş olduğu saat kalmadı.'
  return `Sınıfın boş olduğu saatlerde ${adaylar.map((a) => a.ad).join(', ')} dolu.`
}

/**
 * Hepsini yerleştir: yazılısı yakın olan önce; aynı gün içinde yerleşebileceği seçeneği az olan önce. Yalnız sınıfın
 * tamamı ve öğretmeni boşsa yazar. Var olan hücrelere dokunmaz.
 */
export function hepsiniYerlestir(p: {
  calismalar: YaziliCalisma[]
  hucreler: Hucre[]
  kalan: (c: YaziliCalisma) => string[]
  adaylar: (c: YaziliCalisma) => YzOgretmen[]
  mesgulOgr?: ReadonlySet<string>
  ogretmenDolu?: (ad: string, ders: number) => boolean
}): { eklenen: Hucre[]; sigmayan: { calisma: YaziliCalisma; neden: string }[] } {
  const eklenen: Hucre[] = []
  const sigmayan: { calisma: YaziliCalisma; neden: string }[] = []
  const bekleyen = [...p.calismalar]
  const secenekler = (c: YaziliCalisma) => {
    const ogr = p.kalan(c)
    const durum = p.adaylar(c).map((t) => ({ t, ad: t.name, saatler: saatDurumlari(ogr, t.name, [...p.hucreler, ...eklenen], p.mesgulOgr, p.ogretmenDolu) }))
    return { ogr, durum, uygun: durum.flatMap((a) => a.saatler.filter((s) => s.ogretmenBos && s.bos.length === ogr.length).map((s) => ({ t: a.t, ders: s.ders }))) }
  }
  while (bekleyen.length) {
    const gun = bekleyen[0]!.tarih
    const [sec] = bekleyen
      .filter((c) => c.tarih === gun)
      .map((c) => ({ c, s: secenekler(c) }))
      .sort((a, b) => a.s.uygun.length - b.s.uygun.length)
    const { c, s } = sec!
    bekleyen.splice(bekleyen.indexOf(c), 1)
    const ilk = s.uygun[0]
    if (ilk && s.ogr.length) eklenen.push(calismaHucresi(c, ilk.t, ilk.ders, s.ogr))
    else if (s.ogr.length) sigmayan.push({ calisma: c, neden: yerlesmemeNedeni(s.durum, s.ogr.length) })
  }
  return { eklenen, sigmayan }
}
