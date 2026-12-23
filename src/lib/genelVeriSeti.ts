// Genel denemeler → profil veri modeli (saf; arayüzden bağımsız, birim testli). Kancalar: sinavBaglami.ts.
import { examFamily, examStage, isScore, type ExamType, type Profile, type SectionResults, type TemplateSection, type YksPart } from './denemeGenel'
import type { Dataset, MatchLevel, Outcome, Question, Result, SubjectDef } from './analiz'
import { examScores } from './examScores'
import { outcomeTitle } from './outcomeTitle'
import { validPdfTopics, pdfTopicKey, kalanKonular } from './pdfTopics'

/** Profilin deneme bağlamı: 8 → LGS (mevcut), 5–7 → okul denemeleri, 9–12 → YKS (TYT / AYT ayrı seri). */
// Yapısal tipler (denemeData'nın satırlarıyla uyumlu; Supabase istemcisine bağımlılık yok)
export interface GenelExam {
  id: string
  name: string
  short_name?: string | null
  exam_date: string
  exam_type: ExamType | null
  yks_part: YksPart | null
  publisher: string | null
  exam_template_id: string | null
}
export interface GenelResult {
  source?: unknown
  exam_id: string
  student_id: string
  score: number | null
  derece?: import('./yuzdelik').Derece | null
  subjects: SectionResults
  answers: Record<string, string> | null
}
export interface TemplateRow {
  id: string
  sections: TemplateSection[]
}

export type ExamCtxKind = 'LGS' | 'OKUL' | 'YKS'
export type YksFamily = 'TYT' | 'AYT'
export const ctxKind = (grade: number | null | undefined): ExamCtxKind => (grade == null || grade === 8 ? 'LGS' : grade >= 9 ? 'YKS' : 'OKUL')
export const ctxTitle = (k: ExamCtxKind) => (k === 'LGS' ? 'LGS Özeti' : k === 'YKS' ? 'YKS Özeti' : 'Deneme Özeti')

/** Bir deneme bu bağlama ait mi? YKS'de aile exam_type / yks_part alanından (sınav adından tahmin yok). */
export function inContext(e: Pick<GenelExam, 'exam_type' | 'yks_part'>, kind: ExamCtxKind, fam: YksFamily) {
  if (kind === 'YKS') return examFamily(e) === fam
  if (kind === 'OKUL') return examStage(e) === 'SCHOOL'
  return false
}

/** Oturum seçilmemişken açılacak sekme: TYT; yalnız AYT denemesi varsa (ör. 11. sınıf) AYT. */
export const varsayilanOturum = (exams: Parameters<typeof examFamily>[0][]): YksFamily =>
  !exams.some((e) => examFamily(e) === 'TYT') && exams.some((e) => examFamily(e) === 'AYT') ? 'AYT' : 'TYT'

export interface ItemRow {
  booklet?: string
  exam_id: string
  section_key: string
  q_no: number
  correct_answer: string | null
  learning_outcome_id: string | null
  match_method: string
  learning_outcomes: {
    code: string | null
    title: string
    outcome_type?: 'KAZANIM' | 'OGRENME_CIKTISI'
    curriculum_versions?: { curriculum_type: string } | null
  } | null
}

const RESOLVED = new Set(['CODE_EXACT', 'CODE_NORMALIZED', 'CONTEXT_EXACT', 'TEXT_EXACT', 'TEXT_MATCH', 'ALIAS', 'MANUAL'])

/**
 * LGS'nin eski katalog/gruplu sonuçlarını korur; yeni katalog hedeflerini (Eşleşmeyen hedefler'den eşlenen/eklenen) UUID
 * anahtarıyla ayrıca bağlar. Hedefler KİTAPÇIK başınadır: öğrenci yalnız kendi kitapçığının (source.booklets; yoksa A)
 * sorularıyla değerlendirilir. Sonucun outcomes_ok değeri değiştirilmez: yayında "konu analizi yapılmaz" denen sonuç
 * (ör. anahtarı kitapçığıyla uyuşmayan) sonradan açılmaz.
 */
export function withCatalogItems(ds: Omit<Dataset, 'results'> & { results: (Result & { source?: unknown })[] }, items: ItemRow[]): Dataset {
  const ids = new Set(ds.exams.map((e) => e.id)),
    outcomes = new Map(ds.outcomes.map((o) => [o.code, o])),
    extra = new Map<string, Question[]>() // sınav|kitapçık → çözümlenmiş yeni katalog soruları
  for (const item of items) {
    if (!ids.has(item.exam_id) || !item.learning_outcomes || !item.learning_outcome_id || !RESOLVED.has(item.match_method)) continue
    const key = `${item.section_key}:${item.learning_outcome_id}`,
      meta = item.learning_outcomes,
      slot = `${item.exam_id}|${item.booklet === 'B' ? 'B' : 'A'}`
    // Aynı soru eski katalogda güvenilir biçimde eşleşmişse iki kez sayılmaz (eski tablo A kitapçığıdır).
    if (
      item.booklet !== 'B' &&
      (ds.questionsByExam.get(item.exam_id) ?? []).some((q) => q.subject === item.section_key && q.q_no === item.q_no && q.outcome_code && q.match !== 'none' && q.match !== 'semantic')
    )
      continue
    extra.set(slot, [
      ...(extra.get(slot) ?? []),
      { exam_id: item.exam_id, subject: item.section_key, q_no: item.q_no, correct_answer: item.correct_answer, outcome_code: key, match: 'code_exact' },
    ])
    outcomes.set(key, {
      code: key,
      subject: item.section_key,
      rawTitle: meta.title,
      title: outcomeTitle(meta.title, meta.curriculum_versions?.curriculum_type === 'PDF' ? 'pdf' : 'official'),
      display: meta.code,
      outcomeId: item.learning_outcome_id,
      source: meta.curriculum_versions?.curriculum_type === 'PDF' ? 'pdf' : 'official',
      outcomeType: meta.outcome_type,
    })
  }
  // Bütün sorular (eşleşmeyenler dahil): kısmen bağlanan dersin konu satırlarından düşülecek kısım için
  const tumu = items.map((i) => ({
    exam_id: i.exam_id,
    booklet: i.booklet === 'B' ? 'B' : 'A',
    subject: i.section_key,
    outcome_code: i.learning_outcome_id && RESOLVED.has(i.match_method) ? i.learning_outcome_id : null,
  }))
  const questionsByResult = new Map<string, Question[]>()
  const results: Result[] = ds.results.map(({ source, ...r }) => {
    const kitap = (source as { booklets?: Record<string, string> } | undefined)?.booklets ?? {}
    const kendi = tumu.filter((q) => q.exam_id === r.exam_id && q.booklet === (kitap[q.subject] === 'B' ? 'B' : 'A'))
    const topics = kalanKonular(validPdfTopics((source as { topics?: unknown } | undefined)?.topics, r.subjects), kendi)
    for (const t of topics) outcomes.set(pdfTopicKey(t), {code:pdfTopicKey(t),subject:t.section,title:t.title,source:'pdf',isTopic:true})
    if (topics.length) r = {...r,topics}
    if (extra.size) {
      const booklets = (source as { booklets?: Record<string, string> } | undefined)?.booklets ?? {}
      const own = [...(extra.get(`${r.exam_id}|A`) ?? []), ...(extra.get(`${r.exam_id}|B`) ?? [])].filter(
        (q) => extra.get(`${r.exam_id}|${booklets[q.subject] === 'B' ? 'B' : 'A'}`)?.includes(q),
      )
      if (own.length) questionsByResult.set(`${r.exam_id}|${r.student_id}`, [...(ds.questionsByExam.get(r.exam_id) ?? []), ...own])
    }
    return (source as { merged_sessions?: boolean } | undefined)?.merged_sessions === true ? { ...r, mergedSessions: true } : r
  })
  return { ...ds, outcomes: [...outcomes.values()], results, ...(questionsByResult.size ? { questionsByResult } : {}) }
}

/**
 * Genel denemeler → Dataset. Ders = şablon bölümü (sıra profilden; ad profildeki alt test adı). Kazanım anahtarı bölüm + katalog
 * kimliği (resmî kod tek başına tekil değildir: eski lise "10.1.1" dersler arasında tekrar eder). "Uygulanmadı" bölüm sonuçta yoktur.
 */
export function genelDataset(input: {
  exams: GenelExam[]
  results: GenelResult[]
  items: ItemRow[]
  templates: TemplateRow[]
  profile: Profile | null
}): Dataset {
  const exams = [...input.exams].sort((a, b) => a.exam_date.localeCompare(b.exam_date))
  const ids = new Set(exams.map((e) => e.id))
  const tplOf = new Map(exams.map((e) => [e.id, input.templates.find((t) => t.id === e.exam_template_id)]))
  // Dersler: denemelerin şablon bölümleri; profil sırası ve adıyla (profil dışı bölüm sonda)
  const defs = new Map<string, SubjectDef & { order: number }>()
  for (const e of exams)
    for (const s of tplOf.get(e.id)?.sections ?? []) {
      // Profil alt testi denemenin aşamasında aranır (11–12'de TYT ve AYT aynı ders kodunu taşır: MAT → "TYT Temel Matematik" / "AYT Matematik")
      const pool = input.profile?.subtests.filter((x) => x.exam_stage === examStage(e))
      const subs = pool?.length ? pool : (input.profile?.subtests ?? [])
      const sub = subs.find((x) => x.canonical_subject === s.key) ?? subs.find((x) => x.section_subjects.includes(s.subject_code) && !/\d$/.test(s.key))
      const cur = defs.get(s.key)
      const name = sub?.display_name ?? s.label
      if (!cur)
        defs.set(s.key, {
          code: s.key,
          ad: name,
          short: name.replace(/^(TYT|AYT) /, ''),
          q: s.question_count,
          base: s.subject_code,
          order: sub ? sub.sort : 100 + s.sort,
        })
      else cur.q = Math.max(cur.q, s.question_count)
    }
  const subjects = [...defs.values()].sort((a, b) => a.order - b.order).map(({ order: _o, ...d }) => d)

  const questionsByExam = new Map<string, Question[]>()
  const variants = new Map<string, (Question & { booklet: string })[]>()
  const questionsByResult = new Map<string, Question[]>()
  const outcomes = new Map<string, Outcome>()
  for (const it of input.items) {
    if (!ids.has(it.exam_id)) continue
    const ok = !!it.learning_outcome_id && !!it.learning_outcomes && RESOLVED.has(it.match_method)
    const key = ok ? `${it.section_key}:${it.learning_outcome_id}` : null
    const q: Question = {
      exam_id: it.exam_id,
      subject: it.section_key,
      q_no: it.q_no,
      correct_answer: it.correct_answer,
      outcome_code: key,
      match: (ok ? 'code_exact' : 'none') as MatchLevel,
    }
    variants.set(it.exam_id, [...(variants.get(it.exam_id) ?? []), { ...q, booklet: it.booklet ?? 'A' }])
    if (!it.booklet || it.booklet === 'A') questionsByExam.set(it.exam_id, [...(questionsByExam.get(it.exam_id) ?? []), q])
    if (key && !outcomes.has(key))
      outcomes.set(key, {
        code: key,
        subject: it.section_key,
        rawTitle: it.learning_outcomes!.title,
        title: outcomeTitle(it.learning_outcomes!.title, it.learning_outcomes!.curriculum_versions?.curriculum_type === 'PDF' ? 'pdf' : 'official'),
        display: it.learning_outcomes!.code,
        outcomeId: it.learning_outcome_id!,
        source: it.learning_outcomes!.curriculum_versions?.curriculum_type === 'PDF' ? 'pdf' : 'official',
        outcomeType: it.learning_outcomes!.outcome_type,
      })
  }

  const sinavlar = new Map(exams.map((e) => [e.id, e]))
  const results: Result[] = input.results
    .filter((r) => ids.has(r.exam_id))
    .map((r) => {
      const subjects: Result['subjects'] = {}
      for (const [k, v] of Object.entries(r.subjects as SectionResults)) if (isScore(v)) subjects[k] = { d: v.d, y: v.y, b: v.b, net: v.net }
      const booklets = (r.source as { booklets?: Record<string, string> } | undefined)?.booklets ?? {}
      // Anahtar uyuşmazlığı koruması: öğrencinin doğru işaretlediği şık (büyük harf) kendi kitapçığının anahtarıyla
      // uyuşmuyorsa kitapçığı yanlış belirlenmiştir; o bölümün konu analizi yapılmaz (başka kitapçığın konusu gösterilmez).
      const ans = (r.answers ?? {}) as Record<string, string>
      const own = (variants.get(r.exam_id) ?? []).filter((q) => q.booklet === (booklets[q.subject] ?? 'A'))
      const bad = new Set(
        own
          .filter((q) => {
            const a = ans[q.subject]?.[q.q_no - 1]
            return !!a && /^[A-E]$/.test(a) && !!q.correct_answer && /^[A-E]$/i.test(q.correct_answer) && a !== q.correct_answer.toUpperCase()
          })
          .map((q) => q.subject),
      )
      const qs = own.filter((q) => !bad.has(q.subject))
      const topics = kalanKonular(validPdfTopics((r.source as { topics?: unknown } | undefined)?.topics, subjects), own)
      for (const t of topics) outcomes.set(pdfTopicKey(t), {code:pdfTopicKey(t),subject:t.section,title:t.title,source:'pdf',isTopic:true})
      questionsByResult.set(r.exam_id + '|' + r.student_id, qs)
      return {
        exam_id: r.exam_id,
        student_id: r.student_id,
        score: r.score,
        derece: r.derece ?? null,
        scores: examScores(r.source, sinavlar.get(r.exam_id)),
        subjects,
        answers: r.answers ?? null,
        answer_format: 'status',
        topics,
        outcomes_ok: qs.some((q) => q.outcome_code),
        kazanim: null,
      }
    })
  return {
    subjects,
    exams: exams.map((e) => ({ id: e.id, name: e.name, short_name: e.short_name, publisher: e.publisher, exam_date: e.exam_date })),
    questionsByExam,
    questionsByResult,
    outcomes: [...outcomes.values()],
    results,
  }
}
