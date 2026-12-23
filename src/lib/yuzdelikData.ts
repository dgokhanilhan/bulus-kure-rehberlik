// Yüzdelik dilimin PDF'ten okunması (Web Worker) ve denemeye kaydedilmesi (deneme_yuzdelik_kaydet, 0126).
import { supabase } from './supabase'
import { pages } from './sayfali'
import { denemeBul, dereceEslestir, kaydaCevir, type DereceDosyasi, type DereceEslesme, type SonucKaydi } from './yuzdelik'

let worker: Worker | null = null
let seq = 0

export async function dereceOku(file: File): Promise<DereceDosyasi> {
  if (file.size > 30 * 1024 * 1024) throw new Error('Dosya en fazla 30 MB olabilir.')
  worker ??= new Worker('/engine/derece-worker.mjs?v=derece-2', { type: 'module' })
  const w = worker
  const id = ++seq
  const bytes = new Uint8Array(await file.arrayBuffer())
  return new Promise((resolve, reject) => {
    const bitir = () => {
      w.removeEventListener('message', onMsg)
      w.removeEventListener('error', onErr)
    }
    const onMsg = ({ data }: MessageEvent) => {
      if (data.id !== id) return
      bitir()
      if (data.error) reject(new Error(data.error))
      else resolve(data.result as DereceDosyasi)
    }
    const onErr = () => {
      bitir()
      worker = null
      reject(new Error('PDF okuma motoru başlatılamadı.'))
    }
    w.addEventListener('message', onMsg)
    w.addEventListener('error', onErr)
    w.postMessage({ id, bytes }, [bytes.buffer])
  })
}

/** Denemelerin sonuçları (eşleştirme için ad, puan, sayfa). examId verilmezse okulun bütün denemeleri. */
export async function sonucKayitlari(examId?: string): Promise<SonucKaydi[]> {
  type R = { exam_id: string; student_id: string; score: number | null; page: number | null; students: { full_name: string } | null }
  const rows = await pages<R>((a, b) => {
    let q = supabase.from('exam_results').select('exam_id, student_id, score, page:source->page, students(full_name)')
    if (examId) q = q.eq('exam_id', examId)
    return q.order('exam_id').order('student_id').range(a, b)
  })
  return rows.map((r) => ({
    exam_id: r.exam_id,
    student_id: r.student_id,
    ad: r.students?.full_name ?? '',
    score: r.score === null ? null : Number(r.score),
    page: typeof r.page === 'number' ? r.page : null,
  }))
}

export async function dereceKaydet(examId: string, l: DereceEslesme[]): Promise<number> {
  const p_rows = kaydaCevir(l)
  if (!p_rows.length) return 0
  const { data, error } = await supabase.rpc('deneme_yuzdelik_kaydet', { p_exam: examId, p_rows })
  if (error) throw new Error(error.message)
  return data as number
}

/** Yeni yüklenen denemenin yüzdeliklerini aynı PDF'ten ekler. Hata fırlatmaz: yüzdelik eklenemese de deneme geçerlidir. */
export async function yuklemeyeDereceEkle(file: File | null | undefined, examId: string): Promise<{ eklenen: number; hata: boolean }> {
  if (!file || !/\.pdf$/i.test(file.name)) return { eklenen: 0, hata: false }
  try {
    const d = await dereceOku(file)
    if (!d.kayitlar.some((k) => k.tr || k.il)) return { eklenen: 0, hata: false }
    return { eklenen: await dereceKaydet(examId, dereceEslestir(d.kayitlar, await sonucKayitlari(examId), true)), hata: false }
  } catch {
    return { eklenen: 0, hata: true }
  }
}

export interface DosyaOnizleme {
  dosya: string
  exam_id: string | null
  satirlar: DereceEslesme[]
  hata: string | null
}
export async function dosyaOnizle(f: File, denemeler: { id: string; sha: string | null }[], sonuclar: SonucKaydi[]): Promise<DosyaOnizleme> {
  try {
    const d = await dereceOku(f)
    if (!d.kayitlar.length) return { dosya: f.name, exam_id: null, satirlar: [], hata: 'Bu dosyada yüzdelik dilim bulunamadı.' }
    const e = denemeBul(d, denemeler, sonuclar)
    if (!e) return { dosya: f.name, exam_id: null, satirlar: [], hata: 'Bu dosyanın hangi denemeye ait olduğu bulunamadı.' }
    return { dosya: f.name, exam_id: e.exam_id, satirlar: dereceEslestir(d.kayitlar, sonuclar.filter((r) => r.exam_id === e.exam_id), e.ayniDosya), hata: null }
  } catch (x) {
    return { dosya: f.name, exam_id: null, satirlar: [], hata: (x as Error).message }
  }
}
