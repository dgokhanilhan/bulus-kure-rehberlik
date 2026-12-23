import type { PdfTopic } from '../../supabase/functions/_shared/pdf-topics'
export { validPdfTopics, pdfTopicKey, type PdfTopic } from '../../supabase/functions/_shared/pdf-topics'

/**
 * Kazanımları kısmen soru düzeyinde bağlanan derste (`soru` alanı) yalnız hangi soruya ait olduğu belirsiz kalan kısım konu
 * satırı olur; bağlanan sorular zaten soru yolundan sayılır. Dersin bütün soruları sonradan eşlendiyse satırlar tümden düşer.
 */
export function kalanKonular(topics: PdfTopic[], sorular: { subject: string; outcome_code: string | null }[]): PdfTopic[] {
  return topics.flatMap((t) => {
    if (!t.soru) return [t]
    const ders = sorular.filter((q) => q.subject === t.section)
    if (ders.length && ders.every((q) => q.outcome_code)) return []
    const { soru, ...x } = t
    const k = { ...x, n: t.n - soru.n, d: t.d - soru.d, y: t.y - soru.y, b: t.b - soru.b }
    return k.n > 0 && k.d >= 0 && k.y >= 0 && k.b >= 0 && k.n === k.d + k.y + k.b ? [k] : []
  })
}

/** Deneme "konuları gizle" ile işaretliyse (0081) satırın PDF konu bilgisi okunmaz; puan/net/D/Y/B aynen kalır. */
export function gizliKonuSil<T extends { source?: unknown }>(r: T, exam: unknown): T {
  if (!(exam as { topics_hidden?: boolean } | null)?.topics_hidden || !r.source || typeof r.source !== 'object') return r
  return { ...r, source: { ...(r.source as Record<string, unknown>), topics: [] } }
}
