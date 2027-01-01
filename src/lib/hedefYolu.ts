// 7. sınıf "Bu yıl LGS'ye girseydin" provası: hedef okullar yolun durakları, öğrenci son 3 deneme ortalamasıyla yolda durur.
// Derslere net eklenince puanın yaklaşık karşılığı eklenir (hedefSim ile aynı ağırlık). Resmî puan değildir; deneme sonuçlarını ve
// puan hesabını değiştirmez (CLAUDE.md §2). Yüzdelik yalnız belgeden gelir, netle tahmin edilmez (§3).
import { NET_PUAN } from './hedefSim'

/** Hedef okul / bölüm seçimi olan sınıflar. 7. sınıf LGS okullarıyla prova yapar. */
export const HEDEF_SINIFLARI: readonly number[] = [7, 8, 11, 12]
export const hedefSinifi = (grade: number | null | undefined) => HEDEF_SINIFLARI.includes(grade ?? 0)
export const hedefSinavi = (grade: number | null | undefined): 'LGS' | 'YKS' => (grade === 7 || grade === 8 ? 'LGS' : 'YKS')

/** Hedefle karşılaştırılan denemeler: 7. sınıfta bu sınıfın denemeleri; diğerlerinde yalnız LGS denemeleri (8'e geçince 7'nin denemeleri girmez). */
export const hedefDenemesi = (grade: number | null | undefined) => (r: { exams: { exam_type: string | null; grade?: number | null } }) =>
  grade === 7 ? r.exams.grade === 7 : r.exams.exam_type === 'LGS' || r.exams.exam_type === null

export type YolDers = 'TUR' | 'MAT' | 'FEN' | 'SOS' | 'DIN' | 'ING'
export const YOL_DERSLER: { kod: YolDers; ad: string; soru: number; katsayi: number }[] = [
  { kod: 'TUR', ad: 'Türkçe', soru: 20, katsayi: 4 },
  { kod: 'MAT', ad: 'Matematik', soru: 20, katsayi: 4 },
  { kod: 'FEN', ad: 'Fen Bilimleri', soru: 20, katsayi: 4 },
  { kod: 'SOS', ad: 'Sosyal Bilgiler', soru: 10, katsayi: 1 },
  { kod: 'DIN', ad: 'Din Kültürü', soru: 10, katsayi: 1 },
  { kod: 'ING', ad: 'İngilizce', soru: 10, katsayi: 1 },
]
export type YolNet = Partial<Record<YolDers, number>>

const ort = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
function denemeNetleri(subjects: unknown): YolNet {
  const out: YolNet = {}
  if (!subjects || typeof subjects !== 'object') return out
  for (const d of YOL_DERSLER) {
    const v = (subjects as Record<string, { net?: unknown } | undefined>)[d.kod]?.net
    if (typeof v === 'number' && Number.isFinite(v)) out[d.kod] = Math.max(0, Math.min(d.soru, v))
  }
  return out
}
/** Ders netleri: son 3 denemenin (netleri okunmuş olanlar) ders ortalaması. Okunamayan ders listeye girmez. */
export function yolNetleri(rs: { subjects: unknown }[]): YolNet {
  const son = rs.map((r) => denemeNetleri(r.subjects)).filter((n) => Object.keys(n).length).slice(-3)
  const out: YolNet = {}
  for (const d of YOL_DERSLER) {
    const v = son.map((n) => n[d.kod]).filter((x): x is number => x !== undefined)
    if (v.length) out[d.kod] = Math.round(ort(v) * 100) / 100
  }
  return out
}

/** Derse en çok kaç net daha eklenebilir (tam sayı). */
export const yolPayi = (n: YolNet, kod: YolDers) => (n[kod] === undefined ? 0 : Math.max(0, Math.floor(YOL_DERSLER.find((d) => d.kod === kod)!.soru - n[kod]! + 1e-9)))
/** Eklenen netlerle tahmini puan; 500'ü geçmez. */
export const provaPuani = (puan: number, ek: YolNet) => Math.min(500, puan + YOL_DERSLER.reduce((t, d) => t + (ek[d.kod] ?? 0) * d.katsayi * NET_PUAN, 0))

export interface Yol {
  ad: string
  ek: YolNet
}
/** Bir durağa ulaştıran hazır yollar: tek dersle (payı en çok olan) ve netleri derslere dağıtarak. Yetmeyen yol önerilmez. */
export function hazirYollar(netler: YolNet, puan: number, taban: number): Yol[] {
  const gereken = taban - puan
  if (gereken <= 0) return []
  const out: Yol[] = []
  const agir = YOL_DERSLER.filter((d) => d.katsayi === 4 && yolPayi(netler, d.kod) > 0).sort((a, b) => yolPayi(netler, b.kod) - yolPayi(netler, a.kod))
  const n = Math.ceil(gereken / (4 * NET_PUAN) - 1e-9)
  if (agir[0] && n <= yolPayi(netler, agir[0].kod)) out.push({ ad: `${agir[0].ad} yolu`, ek: { [agir[0].kod]: n } })
  // Dengeli: her turda payı kalan derslere birer net (önce katsayısı büyük olanlar)
  const ek: YolNet = {}
  let kalan = gereken
  const tur = (ds: typeof YOL_DERSLER) => {
    for (let degisti = true; kalan > 1e-9 && degisti; ) {
      degisti = false
      for (const d of ds) {
        if (kalan <= 1e-9 || (ek[d.kod] ?? 0) >= yolPayi(netler, d.kod)) continue
        ek[d.kod] = (ek[d.kod] ?? 0) + 1
        kalan -= d.katsayi * NET_PUAN
        degisti = true
      }
    }
  }
  tur(agir)
  tur(YOL_DERSLER.filter((d) => d.katsayi === 1))
  if (kalan <= 1e-9 && Object.keys(ek).length > 1) out.push({ ad: 'Dengeli yol', ek })
  return out
}
export const yolMetni = (ek: YolNet) =>
  YOL_DERSLER.filter((d) => ek[d.kod])
    .map((d) => `${d.ad} ${ek[d.kod]}`)
    .join(' + ') + ' net daha'

/**
 * Yoldaki yer, durak sırası cinsinden (0 = ilk durak). Duraklar eşit aralıklıdır; öğrenci iki durağın arasında oranla durur.
 * Ulaşılmayan durağın üstüne binmez (en çok 0,74). Değerler artan sırada (yüzdelikte eksi işaretli).
 */
export function yolKonumu(duraklar: number[], v: number): number {
  const i = duraklar.findIndex((d) => d > v)
  if (i < 0) return duraklar.length - 1 + 0.25
  const a = i ? duraklar[i - 1]! : duraklar[0]! - 60
  return i - 1 + Math.max(0, Math.min(0.74, (v - a) / (duraklar[i]! - a)))
}

/** Hedef seçilmemişse örnek duraklar: puanın altındaki en yakın okul ve üstündeki en yakın dört okul (her okul bir kez). */
export function ornekDuraklar<T extends { kurum: string; taban_puan: number | null }>(okullar: T[], puan: number): T[] {
  const tek = new Map<string, T>()
  for (const o of okullar) if (o.taban_puan !== null && !(tek.get(o.kurum)?.taban_puan! >= o.taban_puan)) tek.set(o.kurum, o)
  const s = [...tek.values()].sort((a, b) => a.taban_puan! - b.taban_puan!)
  const i = s.findIndex((o) => o.taban_puan! > puan)
  return i < 0 ? s.slice(-3) : s.slice(Math.max(0, i - 1), i + 4)
}

/** Yolda yalnız okul adı yazar; aynı okulun birden çok alanı hedefse ayırt etmek için alan adı da eklenir. */
export const durakAdlari = <T extends { kurum: string; program: string | null }>(l: T[]): string[] =>
  l.map((o) => (o.program && l.filter((x) => x.kurum === o.kurum).length > 1 ? `${o.kurum} · ${o.program}` : o.kurum))

export interface Rekorlar {
  puan: number | null
  mat: number | null
  /** Son 3 deneme ortalaması, daha önceki (en çok 3) denemeye göre en çok yükselen ders; en az 4 deneme gerekir */
  yukselen: { ad: string; fark: number } | null
}
export function rekorlar(rs: { score: number | null; subjects: unknown }[]): Rekorlar {
  const p = rs.map((r) => r.score).filter((x): x is number => typeof x === 'number')
  const n = rs.map((r) => denemeNetleri(r.subjects)).filter((x) => Object.keys(x).length)
  const mat = n.map((x) => x.MAT).filter((x): x is number => x !== undefined)
  let yukselen: Rekorlar['yukselen'] = null
  if (n.length >= 4)
    for (const d of YOL_DERSLER) {
      const al = (l: YolNet[]) => l.map((x) => x[d.kod]).filter((x): x is number => x !== undefined)
      const son = al(n.slice(-3))
      const once = al(n.slice(0, -3).slice(-3))
      if (!son.length || !once.length) continue
      const fark = ort(son) - ort(once)
      if (fark >= 0.05 && fark > (yukselen?.fark ?? 0)) yukselen = { ad: d.ad, fark }
    }
  return { puan: p.length ? Math.max(...p) : null, mat: mat.length ? Math.max(...mat) : null, yukselen }
}

/** 7. sınıfın gireceği LGS: bu öğretim yılından sonraki yılın haziranı. */
export function lgsYili(bugun: string): number {
  const [y, a] = bugun.split('-').map(Number) as [number, number]
  return a >= 8 ? y + 2 : y + 1
}
