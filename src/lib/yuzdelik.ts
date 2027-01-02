// Yüzdelik dilim: yayınevinin öğrenci karnesindeki Türkiye ve il sırası / katılımı (exam_results.derece, 0126).
// Saf fonksiyonlar (birim testli). Kurallar:
//  - Değer yalnız belgeden gelir, hesapla tahmin edilmez; okunamayan boş kalır. Puan ve netleri hiçbir zaman değiştirmez.
//  - Sınıf / okul sırası okunmaz ve gösterilmez; denemeye ilden yalnız okulumuz katıldıysa il yüzdeliği boş kalır ("tek").
import { fmt } from './analiz'
import { denemeKisaAd } from './denemeAd'
import { matchStudent, nameDistance, normName, type RosterStudent } from './isim'

export interface Dilim {
  /** Sıra ve katılım; belgede yalnız yüzde yazıyorsa null */
  s: number | null
  k: number | null
  y: number
}
export interface Derece {
  tr: Dilim | null
  il: Dilim | null
  /** Denemeye ilden yalnız okulumuz katılmış */
  tek?: boolean
  /** Sıra tek bir alan puanına göreyse (AYT karnesi) o alan; yoksa bütün katılanlar tek puanla sıralanmıştır */
  pt?: 'SAY' | 'EA' | 'SOZ' | 'DIL'
}
const PT_TR = { SAY: 'sayısal', EA: 'eşit ağırlık', SOZ: 'sözel', DIL: 'dil' } as const

/** "21,4"; %1'in altında iki basamak ("0,07"). */
export const yuzdeYaz = (y: number) => fmt(y, y < 1 ? 2 : 1)
export const ilkYuzde = (d: Dilim | null | undefined) => (d ? `İlk %${yuzdeYaz(d.y)}` : '—')
const binlik = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
export const siraYaz = (n: number | null | undefined) => (n == null ? '—' : binlik(n))
/** "23.148 öğrencide 4.965." */
export const siraMetni = (d: Dilim | null | undefined) => (d && d.s != null && d.k != null ? `${binlik(d.k)} öğrencide ${binlik(d.s)}.` : '')

export const dereceVar = (d: Derece | null | undefined): d is Derece => !!d && (!!d.tr || !!d.il)

export function yuzdelikNotu(l: (Derece | null | undefined)[], lgs: boolean) {
  const eksik = l.filter((d) => dereceVar(d) && !d.il) as Derece[]
  const pt = [...new Set(l.map((d) => (dereceVar(d) ? d.pt : undefined)).filter((x) => !!x))] as (keyof typeof PT_TR)[]
  return (
    `Yalnız o denemeye giren öğrencilere göredir${lgs ? '; LGS yüzdeliği değildir' : ''}.` +
    (eksik.length ? (eksik.every((d) => d.tek) ? ' — : denemeye ilden yalnız okulumuz katılmış.' : ' — : belgede il yüzdeliği yok.') : '') +
    (pt.length ? ` AYT denemesinde sıralama ${pt.map((x) => PT_TR[x]).join(' / ')} puanına göredir.` : '')
  )
}

export interface YuzdelikSatir {
  ad: string
  tarih: string
  d: Derece
}
interface Girdi {
  exam: { name: string; short_name?: string | null; publisher?: string | null; exam_date: string }
  derece: Derece | null | undefined
}
/** Yüzdeliği olan son n deneme, eskiden yeniye. */
export const yuzdelikListesi = (l: Girdi[], n = 4): YuzdelikSatir[] =>
  l
    .filter((x) => dereceVar(x.derece))
    .slice(-n)
    .map((x) => ({ ad: denemeKisaAd(x.exam), tarih: x.exam.exam_date, d: x.derece! }))

/** Son (en çok 3) denemenin ortalaması; tr ve il ayrı ayrı, yalnız değeri olan denemelerden. */
export function ortYuzdelik(l: YuzdelikSatir[], alan: 'tr' | 'il', son = 3) {
  const v = l.filter((x) => x.d[alan]).slice(-son)
  return {
    y: v.length ? v.reduce((a, x) => a + x.d[alan]!.y, 0) / v.length : null,
    liste: v.map((x) => ({ ad: x.ad, tarih: x.tarih, y: x.d[alan]!.y })),
  }
}

/** Rapor metnine giren cümle; yüzdelik yoksa boş. */
export function yuzdelikCumlesi(cur: Derece | null | undefined, onceki: Derece | null | undefined, il: string): string {
  if (!dereceVar(cur)) return ''
  const p = [cur.tr && `Türkiye genelinde ilk %${yuzdeYaz(cur.tr.y)}`, cur.il && `${il} genelinde ilk %${yuzdeYaz(cur.il.y)}`].filter(Boolean)
  const o =
    cur.tr && cur.il && onceki?.tr && onceki.il
      ? `; önceki denemede bu oranlar %${yuzdeYaz(onceki.tr.y)} ve %${yuzdeYaz(onceki.il.y)} idi`
      : cur.tr && !cur.il && onceki?.tr
        ? `; önceki denemede Türkiye genelindeki oran %${yuzdeYaz(onceki.tr.y)} idi`
        : ''
  return `Bu denemede ${p.join(', ')} içinde yer aldı${cur.pt ? ` (${PT_TR[cur.pt]} puanına göre)` : ''}${o}.`
}

// ---------------------------------------------------------------- PDF'ten okunan kayıtların denemedeki öğrencilerle eşleşmesi
export interface OkunanDerece {
  sayfa: number
  ad: string
  no: string | null
  sinif: string | null
  puan: number | null
  tr: Dilim | null
  il: Dilim | null
  tek?: boolean
  pt?: Derece['pt']
}
export interface DereceDosyasi {
  sha256: string
  kayitlar: OkunanDerece[]
}
export interface SonucKaydi {
  exam_id: string
  student_id: string
  ad: string
  score: number | null
  page: number | null
}
export type EslesmeDurumu = 'tamam' | 'puan_farkli' | 'bulunamadi' | 'yuzdelik_yok'
export interface DereceEslesme {
  kayit: OkunanDerece
  sonuc: SonucKaydi | null
  durum: EslesmeDurumu
}
const ayniPuan = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) <= 0.0101

/** Bir denemenin sonuçlarıyla eşleştirir. Ad tutmalı (ya da aynı dosyanın aynı sayfası olmalı) ve puan aynı olmalı;
 *  puanı farklı olan kayıt kaydedilmez, ayrıca gösterilir. */
export function dereceEslestir(kayitlar: OkunanDerece[], sonuclar: SonucKaydi[], ayniDosya: boolean): DereceEslesme[] {
  const roster: RosterStudent[] = sonuclar.map((r) => ({ id: r.student_id, full_name: r.ad, class_name: '', school_no: null }))
  const out = kayitlar.map((kayit): DereceEslesme => {
    let sonuc: SonucKaydi | null = null
    if (ayniDosya) {
      const s = sonuclar.filter((r) => r.page === kayit.sayfa)
      if (s.length === 1) sonuc = s[0]!
    }
    if (!sonuc) {
      const m = matchStudent({ name: kayit.ad }, roster)
      if (m.kind !== 'unknown') sonuc = sonuclar.find((r) => r.student_id === m.id)!
    }
    // Yazımı farklı ad (eksik ikinci ad, kısaltma): puan bu denemede tek bir öğrencide ve adın bir sözcüğü ortaksa
    if (!sonuc && kayit.puan !== null) {
      const p = sonuclar.filter((r) => ayniPuan(r.score, kayit.puan))
      const w = new Set(normName(kayit.ad).split(' '))
      if (p.length === 1 && kayitlar.filter((k) => ayniPuan(k.puan, kayit.puan)).length === 1 && (normName(p[0]!.ad).split(' ').some((x) => x.length > 2 && w.has(x)) || nameDistance(p[0]!.ad, kayit.ad) <= 3))
        sonuc = p[0]!
    }
    if (!sonuc) return { kayit, sonuc: null, durum: 'bulunamadi' }
    if (kayit.puan !== null && sonuc.score !== null && !ayniPuan(kayit.puan, sonuc.score)) return { kayit, sonuc, durum: 'puan_farkli' }
    return { kayit, sonuc, durum: kayit.tr || kayit.il ? 'tamam' : 'yuzdelik_yok' }
  })
  // Aynı öğrenciye iki kayıt düştüyse hangisinin doğru olduğu bilinemez
  const say = new Map<string, number>()
  for (const x of out) if (x.sonuc) say.set(x.sonuc.student_id, (say.get(x.sonuc.student_id) ?? 0) + 1)
  return out.map((x) => (x.sonuc && say.get(x.sonuc.student_id)! > 1 ? { ...x, sonuc: null, durum: 'bulunamadi' as const } : x))
}

/** Dosyanın hangi denemeye ait olduğunu bulur: önce aynı dosya (sha256), sonra adı ve puanı tutan öğrencilerin çoğunluğu. */
export function denemeBul(d: DereceDosyasi, denemeler: { id: string; sha: string | null }[], sonuclar: SonucKaydi[]): { exam_id: string; ayniDosya: boolean } | null {
  const ayni = denemeler.find((e) => e.sha && e.sha === d.sha256)
  if (ayni) return { exam_id: ayni.id, ayniDosya: true }
  const puanli = d.kayitlar.filter((k) => k.puan !== null)
  if (puanli.length < 3) return null
  const grup = new Map<string, SonucKaydi[]>()
  for (const r of sonuclar) {
    const l = grup.get(r.exam_id)
    if (l) l.push(r)
    else grup.set(r.exam_id, [r])
  }
  const aday = [...grup]
    .map(([id, rs]) => [id, dereceEslestir(puanli, rs, false).filter((x) => x.sonuc && ayniPuan(x.sonuc.score, x.kayit.puan)).length] as const)
    .sort((a, b) => b[1] - a[1])
  const ilk = aday[0]
  if (!ilk || ilk[1] < Math.max(3, puanli.length * 0.6) || aday[1]?.[1] === ilk[1]) return null
  return { exam_id: ilk[0], ayniDosya: false }
}

export const kaydaCevir = (l: DereceEslesme[]) =>
  l
    .filter((x) => x.durum === 'tamam')
    .map((x) => ({ student_id: x.sonuc!.student_id, puan: x.kayit.puan, tr: x.kayit.tr, il: x.kayit.il, tek: !!x.kayit.tek, ...(x.kayit.pt ? { pt: x.kayit.pt } : {}) }))

// ---------------------------------------------------------------- lise yüzdelikleri (Yönetim → Hedef listeleri)
/** Dosyadaki okul satırlarını yüklü listeyle eşler: aynı il + okul adı + taban puan (±0,01). Birden çok aday varsa eşlenmez. */
export function liseYuzdelikEsle(
  dosya: { kurum: string; il: string | null; taban_puan: number | null; yuzdelik: number | null }[],
  liste: { id: string; kurum: string; il: string | null; taban_puan: number | null }[],
) {
  const key = (x: { kurum: string; il: string | null }) => `${normName(x.il ?? '')}|${normName(x.kurum)}`
  const g = new Map<string, typeof dosya>()
  for (const d of dosya) if (d.yuzdelik !== null && d.taban_puan !== null) g.set(key(d), [...(g.get(key(d)) ?? []), d])
  const satirlar: { id: string; yuzdelik: number }[] = []
  const eslesmeyen: typeof liste = []
  for (const p of liste) {
    const a = (g.get(key(p)) ?? []).filter((d) => p.taban_puan !== null && Math.abs(d.taban_puan! - p.taban_puan) <= 0.0101)
    const v = new Set(a.map((d) => d.yuzdelik))
    if (v.size === 1) satirlar.push({ id: p.id, yuzdelik: a[0]!.yuzdelik! })
    else eslesmeyen.push(p)
  }
  return { satirlar, eslesmeyen }
}
