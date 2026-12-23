/** PDF'de bildirilen alan puanları; hesaplama ya da en yüksek puanı seçme yok. */
export type ExamScores = Partial<Record<'TYT' | 'SAY' | 'EA' | 'SOZ' | 'DIL', number>>
/** exam verilirse: TYT karnesindeki tek puan "Sayısal" kutusunda yazsa da TYT puanıdır (alan puanı değil) ve öyle adlandırılır. */
export function examScores(source: unknown, exam?: { exam_type?: string | null; yks_part?: string | null } | null): ExamScores {
  const raw = source && typeof source === 'object' ? (source as { scores?: unknown }).scores : null
  if (!raw || typeof raw !== 'object') return {}
  const aliases: Record<string, keyof ExamScores> = {
    SAY: 'SAY',
    SAYISAL: 'SAY',
    EA: 'EA',
    'EŞİT AĞIRLIK': 'EA',
    SOZ: 'SOZ',
    SÖZEL: 'SOZ',
    DIL: 'DIL',
    DİL: 'DIL',
  }
  const out: ExamScores = {}
  for (const [k, v] of Object.entries(raw)) if (aliases[k] && typeof v === 'number' && Number.isFinite(v) && v >= 0) out[aliases[k]!] = v
  const v = Object.values(out)
  if (v.length === 1 && exam && (exam.exam_type === 'TYT' || (exam.exam_type === 'YKS' && exam.yks_part === 'TYT'))) return { TYT: v[0]! }
  return out
}
export function scoreText(r: { score: number | null; scores?: ExamScores }) {
  const values = (['TYT','SAY','EA','SOZ','DIL'] as const).flatMap(key=>{const value=r.scores?.[key];return value===undefined?[]:[[key,value] as const]})
  if (values.length)
    return values.map(([k, v]) => `${k === 'SOZ' ? 'SÖZ' : k === 'DIL' ? 'DİL' : k}: ${v.toLocaleString('tr-TR', { maximumFractionDigits: 3 })}`).join(' · ')
  return r.score !== null ? r.score.toLocaleString('tr-TR', { maximumFractionDigits: 3 }) : '—'
}
