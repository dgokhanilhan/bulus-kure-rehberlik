// Aylık / dönem gelişim dosyası (Ö8): son N denemeyi birlikte anlatır. Tek deneme bazen yanıltır; birkaç deneme
// hangi dersin yükseldiğini, hangi konunun düzeldiğini, hangisinin hâlâ tekrar ettiğini daha doğru gösterir.
// Kurallar: öğrenci yalnız kendisiyle kıyaslanır (sıralama yok); konu durumu yalnız güvenilir okunan denemelerden
// (okunamayan / sorulmayan sayılmaz); "düzelen" = bu dönemde yanlış çıkmış ve son sorulduğu denemede doğru çözülmüş.
import { fmt, indexResults, konuStatus, questionsFor, studentExams, totalNet, type Dataset, type KonuStatus } from './analiz'
import type { Derece } from './yuzdelik'

export interface GelisimDosyasi {
  denemeler: { ad: string; tarih: string; net: number; derece?: Derece | null }[]
  ilkNet: number
  sonNet: number
  fark: number
  enYuksek: number
  sonEnYuksek: boolean
  dersler: { ad: string; nets: (number | null)[]; fark: number | null; yon: 'up' | 'down' | null }[]
  duzelen: { ders: string; konu: string; kez: number }[]
  suren: { ders: string; konu: string; kez: number }[]
  /** Listeye sığmayan düzelen / süren konu sayısı */
  duzelenKalan: number
  surenKalan: number
  /** Kural tabanlı kısa değerlendirme (veliye "öğrencimiz" diliyle) */
  metin: string[]
}

const egim = (v: number[]) => {
  const n = v.length
  const mx = (n - 1) / 2
  const my = v.reduce((a, b) => a + b, 0) / n
  const num = v.reduce((a, y, i) => a + (i - mx) * (y - my), 0)
  const den = v.reduce((a, _, i) => a + (i - mx) ** 2, 0)
  return den ? num / den : 0
}
const lj = (a: string[]) => (a.length < 2 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} ve ${a.at(-1)}`)

/** En az 2 denemesi olan öğrenci için; yoksa null. n: son kaç deneme (0 = hepsi). */
export function gelisimDosyasi(ds: Dataset, sid: string, n = 5): GelisimDosyasi | null {
  const idx = indexResults(ds.results)
  const tum = studentExams(ds, sid, idx)
  const ex = n > 0 ? tum.slice(-n) : tum
  if (ex.length < 2) return null
  const nets = ex.map((x) => totalNet(x.result))
  const ilkNet = nets[0]!
  const sonNet = nets.at(-1)!
  const enYuksek = Math.max(...nets)

  const dersler = ds.subjects
    .map((s) => {
      const v = ex.map((x) => x.result.subjects[s.code]?.net ?? null)
      const var_ = v.filter((x): x is number => x != null)
      if (!var_.length) return null
      const f = var_.length >= 2 ? var_.at(-1)! - var_[0]! : null
      const e = var_.length >= 3 ? egim(var_) : 0
      const yon: 'up' | 'down' | null = f != null && var_.length >= 3 ? (f >= 2 && e > 0 ? 'up' : f <= -2 && e < 0 ? 'down' : null) : null
      return { ad: s.ad, nets: v, fark: f, yon }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)

  const duzelen: GelisimDosyasi['duzelen'] = []
  const suren: GelisimDosyasi['suren'] = []
  const sd = (code: string) => ds.subjects.find((s) => s.code === code)?.ad ?? code
  for (const o of ds.outcomes) {
    const hist: KonuStatus[] = ex.map((x) => konuStatus(x.result, questionsFor(ds, x.result), o.subject, o.code))
    const kez = hist.filter((h) => h === 'y').length
    if (!kez) continue
    const sorulan = hist.filter((h) => h === 'y' || h === 'd' || h === 'b')
    const son = sorulan.at(-1)
    const konu = o.fullTitle ?? o.title
    if (son === 'd') duzelen.push({ ders: sd(o.subject), konu, kez })
    else if (son === 'y' && kez >= 2) suren.push({ ders: sd(o.subject), konu, kez })
  }
  const sira = (a: { kez: number }, b: { kez: number }) => b.kez - a.kez
  duzelen.sort(sira)
  suren.sort(sira)

  const fark = sonNet - ilkNet
  const sonEnYuksek = nets.slice(0, -1).every((v) => sonNet > v + 1e-9)
  const metin: string[] = []
  metin.push(
    `Son ${ex.length} denemede öğrencimizin toplam neti ${fmt(ilkNet, 2)} → ${fmt(sonNet, 2)}${
      Math.abs(fark) < 0.5 ? '; genel seviye korunuyor.' : fark > 0 ? `; dönem başına göre ${fmt(fark, 2)} net artış var.` : '.'
    }${sonEnYuksek ? ' Son deneme bu dönemin en yüksek sonucu.' : ''}`,
  )
  const up = dersler.filter((d) => d.yon === 'up').map((d) => d.ad)
  const down = dersler.filter((d) => d.yon === 'down').map((d) => d.ad)
  if (up.length) metin.push(`${lj(up.slice(0, 3))} netlerinde dönem boyunca yükselen bir çizgi var.`)
  if (down.length) metin.push(`${lj(down.slice(0, 2))} netlerinde aşağı yönlü bir eğilim var; önümüzdeki dönemin ana odağı bu olacak.`)
  if (duzelen.length)
    metin.push(`Bu dönemde daha önce yanlış çıkan ${duzelen.length} konu, son sorulduğu denemede doğru çözüldü; emeğin karşılığı alınıyor.`)
  if (suren.length) metin.push(`${suren.length} konu ise birden çok denemede yanlış çıkmaya devam ediyor; çalışma planında öncelik bunlarda.`)
  if (!up.length && !down.length && !duzelen.length && !suren.length)
    metin.push('Dersler arasında belirgin bir yükseliş ya da düşüş görünmüyor; mevcut düzenle istikrarlı ilerleniyor.')

  return {
    denemeler: ex.map((x, i) => ({ ad: x.exam.name, tarih: x.exam.exam_date, net: nets[i]!, derece: x.result.derece ?? null })),
    ilkNet,
    sonNet,
    fark,
    enYuksek,
    sonEnYuksek,
    dersler,
    duzelen: duzelen.slice(0, 6),
    suren: suren.slice(0, 6),
    duzelenKalan: Math.max(0, duzelen.length - 6),
    surenKalan: Math.max(0, suren.length - 6),
    metin,
  }
}
