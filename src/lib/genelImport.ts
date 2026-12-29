// Genel deneme motoru çıktısı (public/engine/genel.mjs) → kontrol ekranı modeli → import_exam isteği.
// Bölüm etiketleri şablona eşlenir (belirsiz/eşlenemeyen etiket hata olur, tahmin edilmez); öğrenci eşleştirme mevcut
// kurallarla (okul no önce, sonra ad); seçmeli bölümler çözülür; kural doğrulaması burada önizlenir, sunucuda tekrarlanır.
import { matchStudent, type MatchResult, type RosterStudent } from './isim'
import { kitapcikAyir } from './kitapcik'
import { validPdfTopics, type PdfTopic } from './pdfTopics'
import { isScore, resolveOptional, secmeliElenen, totals, validateResult, type ExamTemplate, type ExamType, type SectionResults, type YksPart } from './denemeGenel'

export interface GenelSection {
  label: string
  n: number
  d: number
  y: number
  b: number
  net: number
}
export interface GenelItem {
  label: string
  section: string | null
  booklet: string | null
  q: number
  testQ: number
  key: string | null
  answer: string | null
  mark: string | null
  rawCode: string | null
  rawText: string | null
}
export interface GenelRecord {
  topics?: PdfTopic[]
  page: number
  pages: number[]
  student: { name: string | null; number: string | null; class: string | null; classGrade: number | null }
  exam: { title: string | null; date?: string | null }
  score: number | null
  scores?: Record<string, number | null>
  sections: GenelSection[]
  items: GenelItem[]
  warnings: string[]
}
export interface Signal<T> {
  value: T
  confidence: number
  evidence: string[]
}
export interface Detection {
  family: string
  format: string | null
  confidence: number
  evidence: string[]
  message?: string
  others?: { family: string; confidence: number }[]
  grade?: Signal<number | null>
  examType?: Signal<ExamType | null> & { yksPart: YksPart | null }
  publisher?: Signal<string>
  exam?: { title: string | null; code: string | null }
  wrongPerCorrect?: number
}
export interface GenelPack {
  engine: string
  sha256: string
  filename: string
  pageCount?: number
  detection: Detection
  records: GenelRecord[]
  failedPages: { page: number; error: string }[]
}

// ---------------------------------------------------------------- bölüm etiketi → şablon bölümü
const nl = (t: string) => t.toLocaleUpperCase('tr').replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '')
const letters = (t: string) => nl(t).replace(/\d+$/, '')
const digit = (t: string) => (nl(t).match(/(\d)$/) ?? [])[1] ?? ''

export function mapSections(tpl: ExamTemplate, labels: string[]) {
  const map: Record<string, string> = {},
    unmapped: string[] = [],
    ambiguous: string[] = []
  for (const lab of labels) {
    const base = letters(lab),
      num = digit(lab)
    const exact = tpl.sections.filter((s) => nl(s.label) === nl(lab) || nl(s.key) === nl(lab))
    const cands = exact.length
      ? exact
      : tpl.sections.filter((s) => {
          const sb = letters(s.label),
            sn = digit(s.label) || digit(s.key)
          const nameOk = sb.startsWith(base) || base.startsWith(sb) || (base.length >= 5 && sb.startsWith(base.slice(0, Math.max(5, base.length - 2))))
          return nameOk && (num === sn || (num === '1' && sn === ''))
        })
    // Aynı etikete birden çok bölüm uyuyorsa (ör. TYT "FELSEFE-1" ↔ Felsefe), rakamı tam uyan tercih edilir
    const pick = cands.length > 1 ? cands.filter((s) => (digit(s.label) || digit(s.key)) === num) : cands
    if (pick.length === 1) map[lab] = pick[0]!.key
    else if (!pick.length && !cands.length) unmapped.push(lab)
    else ambiguous.push(lab)
  }
  const used = Object.values(map)
  const dup = used.filter((k, i) => used.indexOf(k) !== i)
  return { map, unmapped, ambiguous: [...ambiguous, ...labels.filter((l) => dup.includes(map[l]!))] }
}

// ---------------------------------------------------------------- lise: TYT mi AYT mi (soru sayısından)
/** Karnelerin tamamındaki soru sayısı. Tek öğrenciye bakılmaz: yalnız bir oturuma giren öğrencinin karnesi eksik bölümlü olur. */
export function toplamSoru(records: Pick<GenelRecord, 'sections'>[]): number {
  const enCok = new Map<string, number>()
  for (const r of records) for (const s of r.sections) enCok.set(s.label, Math.max(enCok.get(s.label) ?? 0, s.d + s.y + s.b))
  return [...enCok.values()].reduce((a, n) => a + n, 0)
}
/** TYT 120, AYT 160 soru. Seçmeli Din ↔ Felsefe-2 birlikte basılınca 125 / 166 görünür. Başka sayıda tahmin yok (null). */
export const soruSayisiTuru = (n: number): YksPart | null => (n === 120 || n === 125 ? 'TYT' : n === 160 || n === 166 ? 'AYT' : null)

export interface LiseTuru {
  soru: number
  sayidan: YksPart | null
  /** Karnenin üstünde yazan tür ile soru sayısı birbirini tutmuyor: tür boş bırakılır, kullanıcı seçer. */
  celiski: boolean
  examType: ExamType | null
  yksPart: YksPart | null
}
/** 9–12. sınıf PDF'inde önerilecek tür: belgede yazan (güvenliyse) ya da soru sayısı; ikisi de yoksa boş. Sınıfa göre varsayılmaz. */
export function liseTuru(pack: GenelPack, grade: number | null, sure: number): LiseTuru | null {
  if (grade == null || grade < 9 || grade > 12) return null
  const soru = toplamSoru(pack.records),
    sayidan = soruSayisiTuru(soru)
  const d = pack.detection.examType
  const yazan = d && d.confidence >= sure ? (d.value === 'YKS' ? d.yksPart : d.value === 'TYT' || d.value === 'AYT' ? d.value : null) : null
  const celiski = !!yazan && !!sayidan && yazan !== sayidan
  const tur = celiski ? null : (yazan ?? sayidan)
  return { soru, sayidan, celiski, examType: tur && (grade === 12 ? 'YKS' : tur), yksPart: grade === 12 ? tur : null }
}
/** Karnedeki bölümler ve soru sayıları bu şablonla birebir uyuşuyor mu? Aynı türde birden çok şablon varsa uyan önerilir. */
export function sablonUyar(tpl: ExamTemplate, records: Pick<GenelRecord, 'sections'>[]): boolean {
  const enCok = new Map<string, number>()
  for (const r of records) for (const s of r.sections) enCok.set(s.label, Math.max(enCok.get(s.label) ?? 0, s.d + s.y + s.b))
  if (!enCok.size) return false
  const { map, unmapped, ambiguous } = mapSections(tpl, [...enCok.keys()])
  return !unmapped.length && !ambiguous.length && [...enCok].every(([l, n]) => tpl.sections.find((s) => s.key === map[l])?.question_count === n)
}

// ---------------------------------------------------------------- kontrol ekranı modeli
export type Choice = { kind: 'student'; id: string } | { kind: 'new'; class_id: string } | { kind: 'skip' }
export interface GenelRow {
  mergedSessions?: true
  key: string
  page: number
  read: GenelRecord['student']
  match: MatchResult
  choice: Choice | null
  sections: SectionResults
  errors: string[] // kural ihlali: düzeltilmeden ya da satır atlanmadan içe aktarılamaz
  notes: string[]
  /** Soru-kazanım verisi bu bölümlerde sonuçla tutarsız: o bölümlerin soru düzeyi gönderilmez (sonuç etkilenmez). */
  badItemSections: string[]
  gradeMismatch: boolean
  record: GenelRecord
}
export interface GenelReview {
  approvedSessionPairs?: string[]
  sha256: string
  filename: string
  detection: Detection
  template: ExamTemplate
  sectionMap: Record<string, string>
  mapErrors: string[]
  rows: GenelRow[]
  failedPages: { page: number; error: string; skip: boolean }[]
}

export function buildGenelReview(pack: GenelPack, tpl: ExamTemplate, roster: RosterStudent[]): GenelReview {
  const labels = [...new Set(pack.records.flatMap((r) => r.sections.map((s) => s.label)))]
  const { map, unmapped, ambiguous } = mapSections(tpl, labels)
  const mapErrors = [...unmapped.map((l) => `"${l}" bölümü şablonda yok`), ...ambiguous.map((l) => `"${l}" bölümü şablonda birden çok bölüme uyuyor`)]
  const rows: GenelRow[] = pack.records.map((r, i) => {
    let sections: SectionResults = {}
    for (const s of r.sections) if (map[s.label]) sections[map[s.label]!] = { d: s.d, y: s.y, b: s.b, net: s.net }
    const okunan = sections
    sections = resolveOptional(tpl, sections)
    const errors = validateResult(tpl, sections)
    const missing = tpl.sections.filter((s) => !s.optional_group && sections[s.key] === undefined).map((s) => s.label)
    const notes: string[] = []
    for (const x of secmeliElenen(tpl, okunan, sections))
      notes.push(`${x.sayilan} ve ${x.sayilmayan.join(', ')} ikisi de işaretlenmiş; ${x.sayilan} sayıldı, ${x.sayilmayan.join(', ')} puanlamaya katılmadı (ÖSYM kuralı, yayının karnesiyle aynı).`)
    if (missing.length) notes.push(`${missing.join(', ')}: sonuç yok; okunamadı olarak kalır (puanlamaya katılmaz).`)
    const badItemSections = [...new Set(r.warnings.filter((w) => /^ITEM_(COVERAGE|COUNTS):/.test(w)).map((w) => map[w.split(':')[1]!] ?? w.split(':')[1]!))]
    if (badItemSections.length) notes.push(`${badItemSections.join(', ')}: soru-kazanım bilgisi sonuçla tutarsız; bu bölümlerin kazanım analizi yapılmaz.`)
    const match = matchStudent({ name: r.student.name ?? '', number: r.student.number, class: r.student.class }, roster)
    const gradeMismatch = r.student.classGrade !== null && r.student.classGrade !== tpl.grade
    return {
      key: `${pack.sha256.slice(0, 12)}-${i}`,
      page: r.page,
      read: r.student,
      match,
      choice: match.kind === 'unknown' ? null : { kind: 'student', id: match.id },
      sections,
      errors,
      notes,
      badItemSections,
      gradeMismatch,
      record: r,
    }
  })
  // Aynı öğrenciye iki satır eşleşirse ikisi de karar ister
  const seen = new Map<string, GenelRow[]>()
  for (const row of rows) if (row.choice?.kind === 'student') seen.set(row.choice.id, [...(seen.get(row.choice.id) ?? []), row])
  for (const list of seen.values())
    if (list.length > 1)
      for (const row of list) {
        row.choice = null
        row.match = { kind: 'unknown', candidates: [] }
        row.notes.push('Aynı öğrenciye birden fazla sayfa eşleşti; seçim yap.')
      }
  return {
    sha256: pack.sha256,
    filename: pack.filename,
    detection: pack.detection,
    template: tpl,
    sectionMap: map,
    mapErrors,
    rows,
    failedPages: pack.failedPages.map((f) => ({ ...f, skip: false })),
  }
}

const sessions = [['TUR', 'INK', 'DIN', 'ING'], ['MAT', 'FEN']]

/** Yalnız iki tamamlayıcı LGS oturumu; isim benzerliği birleştirme kararı değildir. */
export function sessionGroups(rv: GenelReview) {
  const groups = new Map<string, GenelRow[]>()
  for (const r of rv.rows) if (r.choice?.kind === 'student')
    groups.set(r.choice.id, [...(groups.get(r.choice.id) ?? []), r])
  return [...groups].filter(([, rows]) => rows.length > 1).map(([id, rows]) => {
    const eligible = rv.detection.family === 'AKBIM' && rv.template.grade === 8 && rv.template.exam_types.includes('LGS')
      && rv.template.sections.length === 6 && sessions.flat().every(k => rv.template.sections.some(s => s.key === k))
    const side = (r: GenelRow) => {
      if (r.errors.length || r.gradeMismatch) return -1
      return sessions.findIndex((keys, i) =>
        keys.every(k => isScore(r.sections[k] ?? null)) &&
        keys.some(k => { const v = r.sections[k]; return v && isScore(v) && v.d + v.y > 0 }) &&
        sessions[1 - i]!.every(k => {
          const v = r.sections[k]
          return (v == null || (isScore(v) && v.d === 0 && v.y === 0 && v.net === 0)) &&
            !r.record.items.some(q => q.section && rv.sectionMap[q.section] === k && (q.answer || q.mark === '+' || q.mark === '-'))
        }))
    }
    const kinds = eligible ? rows.map(side) : []
    // Tek dosyada farklı sınavlar veya aynı sayfanın tekrarı varsa birleştirme önerme.
    const titles = new Set(rows.map(r => r.record.exam.title?.trim()).filter(Boolean))
    const dates = new Set(rows.map(r => r.record.exam.date).filter(Boolean))
    const pages = rows.flatMap(r => r.record.pages)
    const compatible = rows.length === 2 && kinds.includes(0) && kinds.includes(1)
      && titles.size <= 1 && dates.size <= 1 && new Set(pages).size === pages.length
    const key = JSON.stringify([id, ...rows.map(r => r.key)])
    const merged = compatible ? (() => {
      const first = rows[0]!
      const sections: SectionResults = {}
      const items: GenelItem[] = []
      const badItemSections: string[] = []
      const topics: PdfTopic[] = []
      rows.forEach((r, index) => {
        const keys = sessions[kinds[index]!]!
        for (const k of keys) sections[k] = r.sections[k]!
        items.push(...r.record.items.filter(q => q.section && keys.includes(rv.sectionMap[q.section]!)))
        badItemSections.push(...r.badItemSections.filter(k => keys.includes(k)))
        topics.push(...(r.record.topics ?? []).filter(t => keys.includes(rv.sectionMap[t.section]!)))
      })
      return { ...first, sections, badItemSections, mergedSessions: true as const,
        record: { ...first.record, pages: [...new Set(rows.flatMap(r => r.record.pages))], items, topics, score: null, scores: undefined } }
    })() : undefined
    return { key, id, rows, merged, approved: !!merged && !!rv.approvedSessionPairs?.includes(key) }
  })
}

export function resolvedSessionRows(rv: GenelReview) {
  const plans = sessionGroups(rv)
  const approved = plans.filter(p => p.approved)
  const replaceRows = new Map(approved.map(p => [p.rows[0]!, p.merged!]))
  const removed = new Set(approved.flatMap(p => p.rows.slice(1)))
  return rv.rows.filter(r => !removed.has(r)).map(r => replaceRows.get(r) ?? r)
}

/** Karar bekleyen konu sayısı (0 olunca içe aktarma açılır). */
export function genelPending(rv: GenelReview) {
  let n = sessionGroups(rv).filter(p => !p.approved).length + rv.mapErrors.length + rv.failedPages.filter((f) => !f.skip).length
  for (const r of rv.rows) {
    if (!r.choice) n++
    else if (r.choice.kind !== 'skip' && r.errors.length) n++
  }
  return n
}

export interface ImportMeta {
  name: string
  exam_date: string
  grade: number
  exam_type: ExamType
  yks_part: YksPart | null
  exam_code: string | null
  publisher_id: string | null
  template_id: string
  target_class_ids: string[]
  status: 'taslak' | 'yayinda'
  notify: boolean
  allow_grade_mismatch: boolean
}

/** Soru düzeyi: aynı deneme için ilk tutarlı kaydın anahtarı + kod/metin (soru ↔ kazanım denemenin özelliğidir). */
export function recordBooklets(r: GenelRecord, map: Record<string, string>) {
  const explicit = [...new Set(r.items.map((q) => q.booklet).filter(Boolean))]
  const fallback = explicit.length === 1 ? explicit[0]! : 'A'
  return Object.fromEntries(Object.entries(map).map(([lab, key]) => [key, r.items.find((q) => q.section === lab && q.booklet)?.booklet ?? fallback]))
}
/**
 * Satır başına bölüm kitapçıkları. Okunan kitapçık kullanılır; kitapçığı yazmayan karnede öğrencinin anahtarından
 * bulunur (kitapcik.ts). Karar verilemezse eski davranış (tek okunan kitapçık ya da A) sürer; analizde anahtar
 * uyuşmazlığı koruması (genelVeriSeti) o bölümün konu analizini kapatır.
 */
export function bookletPlan(rv: GenelReview): Map<GenelRow, Record<string, string>> {
  const rows = rv.rows.filter((r) => r.choice?.kind !== 'skip')
  const plan = new Map(rows.map((r) => [r, recordBooklets(r.record, rv.sectionMap)]))
  for (const [lab, key] of Object.entries(rv.sectionMap)) {
    const n = Math.max(0, ...rows.flatMap((r) => r.record.items.filter((q) => q.section === lab).map((q) => q.q)))
    if (!n) continue
    const inferred = kitapcikAyir(
      rows.map((r) => {
        const qs = r.record.items.filter((q) => q.section === lab)
        const one = [...new Set(r.record.items.map((q) => q.booklet).filter(Boolean))]
        return {
          known: qs.find((q) => q.booklet)?.booklet ?? (one.length === 1 ? one[0]! : null),
          key: Array.from({ length: n }, (_, i) => qs.find((q) => q.q === i + 1)?.key?.toUpperCase().match(/^[A-E]$/)?.[0] ?? '?').join(''),
        }
      }),
    )
    rows.forEach((r, i) => {
      if (inferred[i]) plan.get(r)![key] = inferred[i]!
    })
  }
  return plan
}

export function examItems(rv: GenelReview) {
  const plan = bookletPlan(rv)
  const out = new Map<
    string,
    { section_key: string; q_no: number; booklet: string; correct_answer: string | null; raw_code: string | null; raw_text: string | null }
  >()
  for (const row of rv.rows) {
    if (row.choice?.kind === 'skip') continue
    for (const q of row.record.items) {
      const key = q.section ? rv.sectionMap[q.section] : undefined
      if (!key || row.badItemSections.includes(key)) continue
      const booklet = plan.get(row)?.[key] ?? recordBooklets(row.record, rv.sectionMap)[key] ?? 'A'
      const id = `${key}|${booklet}|${q.q}`
      if (!out.has(id) && (q.rawCode || q.rawText || q.key))
        out.set(id, { section_key: key, q_no: q.q, booklet, correct_answer: q.key, raw_code: q.rawCode, raw_text: q.rawText })
    }
  }
  return [...out.values()]
}

const sourceKind = (rv: GenelReview) =>
  rv.detection.family === 'MANUEL'
    ? ('manuel' as const)
    : rv.detection.family === 'TABLO'
      ? /\.csv$|\.txt$/i.test(rv.filename)
        ? ('csv' as const)
        : ('excel' as const)
      : ('pdf' as const)

export function toImportPayload(rv: GenelReview, meta: ImportMeta) {
  if (sessionGroups(rv).some(p => !p.approved)) throw new Error('Aynı öğrenciye seçilen PDF satırlarını kontrol et.')
  const resolved = resolvedSessionRows(rv)
  if (resolved.some(r => r.mergedSessions)) rv = { ...rv, rows: resolved }
  const rows = rv.rows.filter((r) => r.choice && r.choice.kind !== 'skip' && !r.errors.length)
  const plan = bookletPlan(rv)
  return {
    ...meta,
    sha256: rv.sha256 || null, // elle girişte dosya yok: çift içe aktarma koruması uygulanmaz
    filename: rv.filename,
    source_kind: sourceKind(rv),
    format_code: rv.detection.format,
    detection: {
      family: rv.detection.family,
      confidence: rv.detection.confidence,
      grade: rv.detection.grade,
      examType: rv.detection.examType,
      publisher: rv.detection.publisher,
      evidence: rv.detection.evidence,
    },
    items: examItems(rv),
    results: rows.map((r) => ({
      ...(r.choice!.kind === 'student'
        ? { student_id: r.choice!.id }
        : { new_student: { full_name: r.read.name ?? '', class_id: (r.choice as { class_id: string }).class_id, school_no: r.read.number } }),
      score: r.record.score,
      sections: r.sections,
      answers: Object.fromEntries(
        Object.entries(rv.sectionMap).map(([lab, key]) => [
          key,
          r.record.items
            .filter((q) => q.section === lab)
            .sort((a, b) => a.q - b.q)
            .map((q) => (q.mark === '+' ? (q.key ?? '?') : q.answer ? q.answer.toLowerCase() : '_'))
            .join(''),
        ]),
      ),
      source: {
        booklets: plan.get(r) ?? recordBooklets(r.record, rv.sectionMap),
        page: r.page,
        pages: r.record.pages,
        format: rv.detection.format,
        scores: r.record.scores ?? null,
        ...(r.record.topics?.length ? { topics: validPdfTopics(r.record.topics.map(t=>({...t,section:rv.sectionMap[t.section]})), r.sections) } : {}),
        ...(r.mergedSessions ? { merged_sessions: true } : {}),
      },
    })),
  }
}

export const previewTotals = (tpl: ExamTemplate, r: GenelRow) => totals(tpl, r.sections)
