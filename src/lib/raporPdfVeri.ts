// Veli raporu PDF verisi: rapor ekranı ("PDF indir") ve toplu rapor merkezi (PDF / WhatsApp) aynı fonksiyonu kullanır.
import { scoreText } from './examScores'
import { SUBJECTS, fmt, totalNet, type Exam } from './analiz'
import { raporOzet, raporYuzdelik, type ReportData, type VeliBody } from './rapor'
import { fold, trDY } from './format'
import type { Ayar } from './ayarlar'
import type { PdfVeli } from './pdf'
import { KURUM } from './kurum'
import { ilkYuzde, siraYaz } from './yuzdelik'

/** Bu denemede olan dersler (genel bağlamda şablonda olmayan bölüm satırı gösterilmez) ve önceki denemeye göre yön. */
export function dersSatirlari(R: ReportData) {
  return R.subjects
    .filter((d) => R.subjects === SUBJECTS || R.exams.some((e) => e.result.subjects[d.code]))
    .map((d) => {
      const q = R.cur.subjects[d.code]
      const p = R.prev?.subjects[d.code]
      const df = q && p ? q.net - p.net : 0
      return { d, q, p, trend: (q && p ? (df > 1 ? 'up' : df < -1 ? 'down' : null) : null) as 'up' | 'down' | null }
    })
}

/** Rapor bilgi kutuları: yüzdelik dilim ve sıra (belgede yoksa boş liste). */
export function yuzdelikBilgi(R: ReportData): [string, string][] {
  const y = raporYuzdelik(R)?.son.d
  if (!y) return []
  const out: [string, string][] = [
    ['Türkiye yüzdelik dilimi', ilkYuzde(y.tr)],
    [`${KURUM.il} yüzdelik dilimi`, ilkYuzde(y.il)],
  ]
  if (y.tr?.s != null || y.il?.s != null) out.push([`Türkiye / ${KURUM.il} sırası`, `${siraYaz(y.tr?.s)} / ${siraYaz(y.il?.s)}`])
  return out
}

export function veliPdfVerisi(a: {
  R: ReportData
  student: { full_name: string; class_name: string }
  exam: Pick<Exam, 'name' | 'exam_date'> & { publisher?: string | null }
  body: VeliBody
  ayar: Ayar
  mod: 'veli' | 'ogrenci'
  /** Ekranda tamamlanmış başlıklar (verilmezse R.lastWrong) */
  lastWrong?: ReportData['lastWrong']
}): PdfVeli {
  const { R, student: s, exam, body: vb, ayar } = a
  const rows = dersSatirlari(R)
  return {
    kind: 'veli',
    baslik: ayar.text('rapor.veli_baslik'),
    altBilgi: ayar.text('rapor.veli_alt_bilgi'),
    imza: ayar.text('rapor.imza'),
    logo: ayar.bool('rapor.logo'),
    student: s.full_name,
    className: s.class_name,
    exam: `${exam.name}${exam.publisher ? ` · ${exam.publisher}` : ''}`,
    date: trDY(exam.exam_date),
    score: scoreText(R.cur),
    totalNet: fmt(totalNet(R.cur), 2),
    yuzdelik: yuzdelikBilgi(R),
    reportDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
    subjects: rows.map((r) => ({
      ad: r.d.ad,
      d: String(r.q?.d ?? '—'),
      y: String(r.q?.y ?? '—'),
      b: String(r.q?.b ?? '—'),
      net: r.q ? fmt(r.q.net, 2) : '—',
      prev: r.p ? fmt(r.p.net, 2) : '—',
      trend: r.trend,
    })),
    weaknesses: (a.lastWrong ?? R.lastWrong).map((w) => ({
      eksik: !!w.eksik,
      konu: w.title,
      kod: w.code,
      ders: R.subjects.find((d) => d.code === w.subject)?.ad ?? w.subject,
      source: w.source ?? 'official',
      type: w.outcomeType ?? 'KAZANIM',
    })),
    genel: vb.genel,
    guclu: vb.guclu,
    gelisim: vb.gelisim,
    oneriler: vb.oneriler
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean),
    mentor: vb.mentor,
    rehber: vb.rehber ?? '',
    ozet: { ...raporOzet(R, vb), mod: a.mod },
  }
}

export const veliPdfDosyaAdi = (ad: string, deneme: string) =>
  `Veli-Raporu_${fold(ad).replace(/\s+/g, '-')}_${deneme.replace(/[^\p{L}\d-]+/gu, '-')}.pdf`

export { iosMu, whatsappPaylas } from './paylas'
