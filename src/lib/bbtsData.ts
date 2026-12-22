// BBTS veri katmanı (0110). Denemeler, sonuçlar ve şablonlar okunur; bbts_deneme'ye yalnız yönetici yazar (RLS).
import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAssignments, useClasses, useCourses, usePeople } from '@/lib/data'
import {
  dersOgretmenKalibi, dersOrtalamalari, LGS_SORU, seriTahmin, takipte,
  type BbtsSecim, type BolumSonuc, type DersOrt, type Karne, type Seri,
} from '@/lib/bbts'

export interface BbtsDeneme {
  id: string
  name: string
  short_name?: string | null
  exam_date: string
  grade: number | null
  exam_type: string | null
  publisher: string | null
  exam_template_id: string | null
}
export interface BbtsSatir extends BbtsDeneme {
  secim: BbtsSecim | null
  takipte: boolean
  seri: Seri
  soru: Record<string, number>
  /** öğrenci sayısı (sonucu olan) */
  n: number
  /** okul puan ortalaması (sonuçlardaki puan) */
  puan: number | null
  dersler: DersOrt[]
}

async function hepsi<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as T[]
}

/** Yayındaki bütün denemeler + BBTS seçimleri + takipteki denemelerin ders ortalamaları. */
export function useBbts() {
  return useQuery({
    queryKey: ['bbts'],
    queryFn: async (): Promise<BbtsSatir[]> => {
      const [denemeler, secimler] = await Promise.all([
        hepsi<BbtsDeneme>(
          supabase
            .from('exams')
            .select('id, name, short_name, exam_date, grade, exam_type, publisher, exam_template_id')
            .eq('status', 'yayinda')
            .is('archived_at', null)
            .order('exam_date'),
        ),
        hepsi<BbtsSecim>(supabase.from('bbts_deneme').select('exam_id, dahil, seri, karne, karne_dosya, karne_at')),
      ])
      const secimOf = new Map(secimler.map((s) => [s.exam_id, s]))
      const sablonlar = [...new Set(denemeler.map((d) => d.exam_template_id).filter((x): x is string => !!x))]
      const bolumler = sablonlar.length
        ? await hepsi<{ template_id: string; key: string; question_count: number }>(
            supabase.from('exam_template_sections').select('template_id, key, question_count').in('template_id', sablonlar),
          )
        : []
      const soruOf = (d: BbtsDeneme): Record<string, number> =>
        d.exam_template_id ? Object.fromEntries(bolumler.filter((b) => b.template_id === d.exam_template_id).map((b) => [b.key, b.question_count])) : d.exam_type === 'LGS' ? LGS_SORU : {}
      const takip = denemeler.filter((d) => takipte(d, secimOf.get(d.id)))
      const sonuclar = takip.length
        ? await hepsi<{ exam_id: string; score: number | string | null; subjects: Record<string, BolumSonuc> | null }>(
            supabase.from('exam_results').select('exam_id, score, subjects').in('exam_id', takip.map((d) => d.id)).range(0, 9999),
          )
        : []
      return denemeler.map((d) => {
        const secim = secimOf.get(d.id) ?? null
        const rs = sonuclar.filter((r) => r.exam_id === d.id)
        const puanlar = rs.map((r) => Number(r.score)).filter((x) => Number.isFinite(x) && x > 0)
        const soru = soruOf(d)
        return {
          ...d,
          secim,
          takipte: takipte(d, secim),
          seri: secim?.seri ?? seriTahmin(d.name),
          soru,
          n: rs.length,
          puan: puanlar.length ? Math.round((puanlar.reduce((a, b) => a + b, 0) / puanlar.length) * 1000) / 1000 : null,
          dersler: dersOrtalamalari(rs, soru),
        }
      })
    },
  })
}

/** Kademe → ders anahtarı → o kademede dersi okutan öğretmenler (Yönetim → Ders atamaları). */
export function useBbtsOgretmenler() {
  const atama = useAssignments()
  const dersler = useCourses()
  const siniflar = useClasses()
  const kisiler = usePeople()
  return useMemo(() => {
    const out = new Map<string, string[]>()
    if (!atama.data || !dersler.data || !siniflar.data || !kisiler.data) return (_s: number | null, _k: string): string[] => []
    const ders = new Map(dersler.data.map((c) => [c.id, c.name]))
    const sinif = new Map(siniflar.data.map((c) => [c.id, c.grade]))
    const ad = new Map(kisiler.data.map((p) => [p.id, p.full_name]))
    return (s: number | null, k: string): string[] => {
      const anahtar = `${s}|${k}`
      if (!out.has(anahtar)) {
        const adlar = new Set<string>()
        for (const a of atama.data) {
          if (sinif.get(a.class_id) !== s) continue
          const dn = ders.get(a.course_id)
          const kisi = ad.get(a.teacher_id)
          if (dn && kisi && dersOgretmenKalibi(k, dn)) adlar.add(kisi)
        }
        out.set(anahtar, [...adlar].sort((x, y) => x.localeCompare(y, 'tr')))
      }
      return out.get(anahtar)!
    }
  }, [atama.data, dersler.data, siniflar.data, kisiler.data])
}

/** Deneme seçimi ya da karne kaydı (yalnız verilen alanlar değişir). */
export function useBbtsKaydet() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { exam_id: string; dahil?: boolean; seri?: Seri | null; karne?: Karne | null; karne_dosya?: string | null; karne_sha256?: string | null }) => {
      const { data: var_ } = await supabase.from('bbts_deneme').select('exam_id').eq('exam_id', p.exam_id).maybeSingle()
      const { error } = var_
        ? await supabase.from('bbts_deneme').update(p).eq('exam_id', p.exam_id)
        : await supabase.from('bbts_deneme').insert({ dahil: true, ...p })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bbts'] }),
  })
}

let worker: Worker | null = null
/** Karne PDF'inin sayfa sayfa düz metni (tarayıcıda, MuPDF ile; dosya hiçbir yere gönderilmez). */
export async function karneMetni(file: File): Promise<string[]> {
  if (file.size > 15 * 1024 * 1024) throw new Error('Dosya çok büyük (en çok 15 MB).')
  worker ??= new Worker('/engine/karne-worker.mjs', { type: 'module' })
  const id = Math.random().toString(36).slice(2)
  const bytes = new Uint8Array(await file.arrayBuffer())
  return new Promise<string[]>((resolve, reject) => {
    const w = worker!
    const on = (e: MessageEvent) => {
      if (e.data?.id !== id) return
      w.removeEventListener('message', on)
      if (e.data.error) reject(new Error(e.data.error))
      else resolve(e.data.sayfalar as string[])
    }
    w.addEventListener('message', on)
    w.postMessage({ id, bytes }, [bytes.buffer])
  })
}

export async function sha256(file: File): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
