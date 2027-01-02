// Veli görüşme isteği verisi (0146). Yazma yalnız sunucu işlevleriyle; öğretmen istekleri okuyamaz (RLS).
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { addDays, localDate, localHM, todayISO } from './format'
import type { Istek, Mesguliyet } from './gorusmeIstegi'
import type { Saat } from './etut'

async function al<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as T[]
}

/** Veli: seçili çocuk için kendi istekleri. Rehberlik: okulda yanıt bekleyenler (en eski önce). */
export function useIstekler(sid: string | undefined, bekleyen = false, enabled = true) {
  return useQuery({
    queryKey: ['gorusme_istegi', sid ?? 'okul', bekleyen],
    enabled,
    queryFn: () => {
      let q = supabase.from('gorusme_istegi').select('id, student_id, parent_id, teacher_id, konu, gunler, saat, nasil, veli_notu, durum, yanit, created_at')
      if (sid) q = q.eq('student_id', sid)
      if (bekleyen) q = q.eq('durum', 'bekliyor')
      return al<Istek>(q.order('created_at', { ascending: bekleyen }).limit(100))
    },
  })
}

/** Sınıf düzeyi → rehber öğretmen. */
export function useRehberSinif(enabled = true) {
  return useQuery({
    queryKey: ['rehber_sinif'],
    enabled,
    queryFn: () => al<{ grade: number; profile_id: string }>(supabase.from('rehber_sinif').select('grade, profile_id').order('grade')),
  })
}

/** Öğretmenin haftalık dersleri, önümüzdeki etütleri ve planlanmış görüşmeleri. */
export function useMesguliyet(teacherId: string | null | undefined) {
  return useQuery({
    queryKey: ['gorusme_istegi', 'mesgul', teacherId ?? ''],
    enabled: !!teacherId,
    queryFn: async (): Promise<Mesguliyet> => {
      const bugun = todayISO()
      const [dersler, etut, gorusme] = await Promise.all([
        al<{ weekday: number; period: number }>(supabase.from('timetable').select('weekday, period').eq('teacher_id', teacherId!)),
        al<{ ders: number; etut_gunler: { tarih: string; saatler: Saat[] } | null }>(
          supabase.from('etut_hucreler').select('ders, etut_gunler!inner(tarih, saatler)').eq('teacher_id', teacherId!).gte('etut_gunler.tarih', bugun),
        ),
        al<{ starts_at: string }>(
          supabase.from('meetings').select('starts_at').eq('teacher_id', teacherId!).is('canceled_at', null).gte('starts_at', `${bugun}T00:00:00+03:00`).lte('starts_at', `${addDays(bugun, 60)}T00:00:00+03:00`),
        ),
      ])
      return {
        dersler,
        tarihli: [
          ...etut.flatMap((e) => {
            const s = e.etut_gunler?.saatler?.[e.ders - 1]
            return s ? [{ tarih: e.etut_gunler!.tarih, bas: s.bas, bit: s.bit, ne: 'etüt' as const }] : []
          }),
          ...gorusme.map((g) => {
            const bas = localHM(g.starts_at)
            const son = Math.min(Number(bas.slice(0, 2)) * 60 + Number(bas.slice(3, 5)) + 20, 1439)
            return { tarih: localDate(g.starts_at), bas, bit: `${String(Math.floor(son / 60)).padStart(2, '0')}:${String(son % 60).padStart(2, '0')}`, ne: 'görüşme' as const }
          }),
        ],
      }
    },
  })
}
