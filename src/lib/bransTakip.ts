// Branş Bazlı Takip: bir öğrencinin her dersteki netleri deneme deneme (D/Y/B/net yayınevinin belgesinden, yeniden
// hesaplanmaz), ilk ve son üç denemenin ortalaması ve tekrar eden konular. Öğrenci yalnız kendisiyle kıyaslanır
// (sınıf / okul ortalaması ve sıralama yok). Girilmeyen oturum sıfır değil boşluktur.
import { bransUyar } from './etutGrup'
import { denemeKisaAd, indexResults, repeats, studentExams, type Dataset, type KonuStatus, type Subject, type SubjectDef, type SubjectResult } from './analiz'
import { trDM } from './format'

/** Gelişim yorumu en az bu kadar denemeden sonra yazılır */
export const EN_AZ = 4
/** Fark, soru sayısının bu oranından küçükse "benzer düzeyde" */
const BENZER = 0.04

export type TakipDurumu = 'up' | 'down' | 'benzer' | 'az' | 'farkli'
export interface TakipSatiri {
  id: string
  ad: string
  gun: string
  tarih: string
  sonuc: SubjectResult | null
  /** O denemedeki soru sayısı (D + Y + B) */
  q: number | null
  /** Aynı soru sayılı bir önceki denemeye göre net farkı */
  degisim: number | null
}
export interface TakipDersi {
  code: Subject
  ad: string
  /** Son denemedeki soru sayısı */
  q: number
  satirlar: TakipSatiri[]
  /** Dersten girilen deneme sayısı */
  giren: number
  son: number
  enYuksek: number
  ortalama: number
  durum: TakipDurumu
  /** İlk / son üç denemenin ortalaması; yorum yazılmıyorsa null */
  ilk: number | null
  sonOrt: number | null
  fark: number | null
  cumle: string
  konular: { konu: string; kez: number; hist: KonuStatus[] }[]
}

export const netYaz = (n: number, d = 2) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('tr-TR', { maximumFractionDigits: d })
const ort = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

/** Branşın deneme bölümleri (bölümün temel ders kodu). Lisede TYT Türkçe edebiyat, 8. sınıfta İnkılap sosyal öğretmeninindir. */
const BRANS_KODLARI: Record<string, string[]> = {
  Türkçe: ['TUR', 'TDE'],
  'Türk Dili ve Edebiyatı': ['TUR', 'TDE'],
  Matematik: ['MAT', 'GEO'],
  'Fen Bilimleri': ['FEN'],
  'Sosyal Bilgiler': ['SOS', 'INK'],
  'T.C. İnkılap Tarihi': ['INK', 'SOS', 'TAR'],
  Tarih: ['TAR', 'INK'],
  Coğrafya: ['COG'],
  Felsefe: ['FEL'],
  'Din Kültürü': ['DIN'],
  İngilizce: ['ING'],
  Fizik: ['FIZ'],
  Kimya: ['KIM'],
  Biyoloji: ['BIY'],
}
/** Branş öğretmeninin göreceği dersler; denemede dersi yoksa boş liste. */
export function takipDersleri(subjects: SubjectDef[], brans: string | null | undefined): Subject[] {
  if (!brans) return []
  const kod = BRANS_KODLARI[brans]
  const temel = (s: SubjectDef) => (s.base ?? s.code).replace(/\d+$/, '')
  return subjects.filter((s) => (kod ? kod.includes(temel(s)) || kod.includes(s.code.replace(/\d+$/, '')) : bransUyar(s.ad, brans))).map((s) => s.code)
}
/** Branşın denemelerde karşılığı var mı (düğmeyi göstermek için; veri seti beklenmez) */
export const denemeBransiMi = (brans: string | null | undefined) => !!brans && brans in BRANS_KODLARI

/** @param codes yalnız bu dersler (branş öğretmeni); null = hepsi */
export function bransTakip(ds: Dataset, sid: string, codes: readonly Subject[] | null = null, konularGorunur = true): TakipDersi[] {
  const idx = indexResults(ds.results)
  const ex = studentExams(ds, sid, idx)
  const izinli = ds.subjects.filter((s) => !codes || codes.includes(s.code))
  const tekrar = konularGorunur && izinli.length ? repeats(ds, sid, undefined, idx) : []
  return izinli.flatMap((s): TakipDersi[] => {
    const satirlar: TakipSatiri[] = []
    let once: TakipSatiri | null = null
    for (const { exam, result } of ex) {
      const r = result.subjects[s.code]
      const sonuc = r && typeof r.net === 'number' ? r : null
      const q = sonuc ? sonuc.d + sonuc.y + sonuc.b || null : null
      const satir: TakipSatiri = { id: exam.id, ad: denemeKisaAd(exam), gun: trDM(exam.exam_date), tarih: exam.exam_date, sonuc, q, degisim: sonuc && once?.sonuc && once.q === q ? sonuc.net - once.sonuc.net : null }
      satirlar.push(satir)
      if (sonuc) once = satir
    }
    const v = satirlar.filter((x) => x.sonuc)
    if (!v.length) return []
    const nets = v.map((x) => x.sonuc!.net)
    const q = v.at(-1)!.q ?? s.q
    const uclar = [...v.slice(0, 3), ...v.slice(-3)]
    const yeter = v.length >= EN_AZ
    const esit = uclar.every((x) => x.q === uclar[0]!.q)
    const ilk = yeter && esit ? ort(nets.slice(0, 3)) : null
    const sonOrt = yeter && esit ? ort(nets.slice(-3)) : null
    const fark = ilk != null && sonOrt != null ? sonOrt - ilk : null
    const durum: TakipDurumu = !yeter ? 'az' : fark == null ? 'farkli' : Math.abs(fark) < q * BENZER ? 'benzer' : fark > 0 ? 'up' : 'down'
    const cumle =
      durum === 'az'
        ? `Bu derste ${v.length} deneme var. Gelişim yorumu en az ${EN_AZ} denemeden sonra yazılır; şimdilik yalnız netler görünür.`
        : durum === 'farkli'
          ? 'Denemelerdeki soru sayısı farklı olduğu için ortalamalar karşılaştırılmadı; netler tabloda soru sayısıyla birlikte duruyor.'
          : `İlk 3 denemede ortalama ${netYaz(ilk!, 1)} net, son 3 denemede ${netYaz(sonOrt!, 1)} net: ${durum === 'benzer' ? '≈ benzer düzeyde.' : `${durum === 'up' ? '↑' : '↓'} ${netYaz(Math.abs(fark!), 1)} net ${durum === 'up' ? 'yükseldi' : 'düştü'}.`}`
    return [
      {
        code: s.code,
        ad: s.ad,
        q,
        satirlar,
        giren: v.length,
        son: nets.at(-1)!,
        enYuksek: Math.max(...nets),
        ortalama: ort(nets),
        durum,
        ilk,
        sonOrt,
        fark,
        cumle,
        konular: tekrar.filter((t) => t.outcome.subject === s.code).map((t) => ({ konu: t.outcome.fullTitle ?? t.outcome.title, kez: t.count, hist: t.hist })),
      },
    ]
  })
}

export const durumMetni = (d: Pick<TakipDersi, 'durum' | 'fark' | 'giren'>) =>
  d.durum === 'up' ? `↑ ${netYaz(d.fark!, 1)} net` : d.durum === 'down' ? `↓ ${netYaz(-d.fark!, 1)} net` : d.durum === 'benzer' ? '≈ Benzer düzeyde' : `${d.giren} deneme`

/** Ders rengi: beyaz yazıyla okunur koyulukta; anlam taşımaz (ders adı hep yazılıdır). */
const RENK: Record<string, string> = {
  TUR: '#b04a25', TDE: '#b04a25', MAT: '#3158b5', GEO: '#1f7391', FEN: '#3a742d', INK: '#7a42ad', SOS: '#8a6408', DIN: '#7a5c39', ING: '#b83a6d',
  FIZ: '#524dbd', KIM: '#1f7391', BIY: '#3a742d', TAR: '#7a42ad', COG: '#1b6f66', FEL: '#a1560c',
}
export const takipRengi = (code: Subject) => RENK[code.replace(/\d+$/, '')] ?? '#4d5f66'

/** 0, 5, 10… çizgileri; eksi net varsa altta pay bırakılır */
export function eksen(d: Pick<TakipDersi, 'q' | 'satirlar'>): { alt: number; ust: number; cizgiler: number[] } {
  const nets = d.satirlar.flatMap((x) => (x.sonuc ? [x.sonuc.net] : []))
  const ust = Math.max(d.q, ...d.satirlar.map((x) => x.q ?? 0), 1)
  const alt = Math.min(0, Math.floor(Math.min(...nets, 0)))
  const adim = ust > 24 ? 10 : ust > 10 ? 5 : ust > 5 ? 2 : 1
  const cizgiler: number[] = []
  for (let g = 0; g <= ust; g += adim) cizgiler.push(g)
  return { alt, ust, cizgiler }
}
/** Çizgi parçaları: girilmeyen denemede çizgi kopar */
export function parcalar(l: (number | null)[], x: (i: number) => number, y: (n: number) => number): string {
  let p = ''
  let acik = false
  l.forEach((n, i) => {
    if (n == null) return void (acik = false)
    p += `${acik ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`
    acik = true
  })
  return p
}
