// YKS hedef karşılaştırmasında öğrencinin referansı: seçilen puan türüne göre deneme puanı ve Türkiye / il yüzdeliği.
// AYT denemesi o alanın puanını verir; henüz AYT denemesi yoksa TYT puanı kullanılır ve ekranda öyle yazılır (tahmini).
// TYT (iki yıllık) programlarda yalnız TYT denemeleri kullanılır. Saf fonksiyonlar (birim testli).
import { denemeKisaAd } from './denemeAd'
import { examScores } from './examScores'
import { referansPuan, type PuanTuru } from './hedef'
import { ortYuzdelik, yuzdelikListesi, type Derece } from './yuzdelik'

export interface YksDeneme {
  score: number | null
  derece: Derece | null
  source: unknown
  exams: { name: string; short_name: string | null; publisher: string | null; exam_date: string; exam_type: string | null; yks_part?: string | null }
}
export interface YksReferans {
  /** Puanın geldiği deneme türü; puan yoksa null */
  kaynak: 'TYT' | 'AYT' | null
  puan: number | null
  /** Bu türdeki bütün puanlar, eskiden yeniye */
  seri: { v: number; ad: string; t: string }[]
  tr: ReturnType<typeof ortYuzdelik>
  il: ReturnType<typeof ortYuzdelik>
}
const tyt = (e: YksDeneme['exams']) => e.exam_type === 'TYT' || (e.exam_type === 'YKS' && e.yks_part === 'TYT')
const ayt = (e: YksDeneme['exams']) => e.exam_type === 'AYT' || (e.exam_type === 'YKS' && e.yks_part === 'AYT')

export function yksReferans(rs: YksDeneme[], tur: PuanTuru): YksReferans {
  const nokta = (r: YksDeneme, v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? [{ v, ad: denemeKisaAd(r.exams), t: r.exams.exam_date }] : [])
  const tytSeri = rs.filter((r) => tyt(r.exams)).flatMap((r) => nokta(r, examScores(r.source, r.exams).TYT ?? r.score))
  const aytSeri = tur === 'TYT' ? [] : rs.filter((r) => ayt(r.exams)).flatMap((r) => nokta(r, examScores(r.source)[tur]))
  const seri = aytSeri.length ? aytSeri : tytSeri
  // Yüzdelik: AYT'de yalnız sırası bu alanın puanına göre verilen denemeler; yoksa TYT denemeleri
  const dilimler = (l: YksDeneme[]) => yuzdelikListesi(l.map((r) => ({ exam: r.exams, derece: r.derece })), 50)
  const aytD = tur === 'TYT' ? [] : dilimler(rs.filter((r) => ayt(r.exams) && r.derece?.pt === tur))
  const d = aytD.length ? aytD : dilimler(rs.filter((r) => tyt(r.exams)))
  return {
    kaynak: aytSeri.length ? 'AYT' : tytSeri.length ? 'TYT' : null,
    puan: referansPuan(seri.map((x) => x.v)),
    seri,
    tr: ortYuzdelik(d, 'tr'),
    il: ortYuzdelik(d, 'il'),
  }
}

/** Sınıfın alanından ("12/A · SAY") varsayılan puan türü; alan yazmıyorsa sayısal. */
export const alanTuru = (sinif: string | null | undefined): PuanTuru => {
  const m = (sinif ?? '').toLocaleUpperCase('tr').match(/\b(SAY|EA|SÖZ|SOZ|DİL|DIL)\b/)?.[1]
  return m === 'EA' ? 'EA' : m === 'SÖZ' || m === 'SOZ' ? 'SOZ' : m === 'DİL' || m === 'DIL' ? 'DIL' : 'SAY'
}
