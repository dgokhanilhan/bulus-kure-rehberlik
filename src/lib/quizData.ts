// Quiz sonuçları (0131): veri erişimi. Bütün okuma ve yazma RPC ile (yetki veritabanında).
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { AileQuiz, QuizDetay, QuizOzet, SonucKaydi } from './quiz'

async function cagir<T>(ad: string, p?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(ad, p)
  if (error) throw new Error(error.message)
  return data as T
}

export interface QuizSecenek {
  class_id: string
  sinif: string
  course_id: string
  ders: string
}
export const useQuizSecenekler = () => useQuery({ queryKey: ['quiz', 'secenek'], queryFn: () => cagir<QuizSecenek[]>('quiz_secenekler') })
export const useQuizListe = () => useQuery({ queryKey: ['quiz', 'liste'], queryFn: () => cagir<QuizOzet[]>('quiz_liste') })
/** gcTime 0: giriş ekranı her açılışta sunucudaki son hâlden başlar. */
export const useQuizDetay = (id: string) =>
  useQuery({ queryKey: ['quiz', 'detay', id], queryFn: () => cagir<QuizDetay>('quiz_detay', { p_quiz: id }), gcTime: 0, staleTime: 0, refetchOnWindowFocus: false })
export const useQuizAile = (student: string | undefined) =>
  useQuery({ queryKey: ['quiz', 'aile', student], enabled: !!student, queryFn: () => cagir<AileQuiz[]>('quiz_aile', { p_student: student }) })

export function useQuizYenile() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['quiz'] })
}

export const quizKaydet = (p: { id: string | null; class_id: string; course_id: string; konu: string; soru: number; tarih: string; not: string | null }) =>
  cagir<string>('quiz_kaydet', { p_id: p.id, p_class: p.class_id, p_course: p.course_id, p_konu: p.konu, p_soru: p.soru, p_tarih: p.tarih, p_not: p.not })
export const quizSonucKaydet = (quiz: string, items: SonucKaydi[]) => cagir<number>('quiz_sonuc_kaydet', { p_quiz: quiz, p_items: items })
export const quizGonder = (quiz: string) => cagir<number>('quiz_gonder', { p_quiz: quiz })
export const quizSil = (quiz: string) => cagir<null>('quiz_sil', { p_quiz: quiz })
