// Akıllı Etüt veri katmanı (0113): planlar, okulun ünite eşlemesi, katalog bilgisi, aktarım ve ders öğretmenine bilgi.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { pages } from './sayfali'
import type { AkilliAyar, DoluKayit, PlanGrup, ProgramHucresi, SabitDers } from './akilliEtut'
import type { KazanimGirdi } from './etutUnite'
import type { Kademe, Saat } from './etut'

export interface EtutPlani {
  id: string
  school_id: string
  grade: number
  kademe: Kademe
  tarih: string
  exam_ids: string[]
  ayarlar: Partial<AkilliAyar> & { fam?: string }
  gruplar: PlanGrup[]
  durum: 'taslak' | 'aktarildi' | 'arsiv'
  aktarildi_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export function useEtutPlanlari(enabled = true) {
  return useQuery({
    queryKey: ['akilli-etut', 'planlar'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_planlari').select('*').neq('durum', 'arsiv').order('created_at', { ascending: false }).limit(60)
      if (error) throw new Error(error.message)
      return (data ?? []) as EtutPlani[]
    },
  })
}

/** Bir sınıf düzeyinin kataloğu (ünite önerisi ve benzerlik için); yalnız etkin kazanımlar. */
export function useKatalog(grade: number | null, enabled = true) {
  return useQuery({
    queryKey: ['akilli-etut', 'katalog', grade],
    enabled: enabled && grade != null,
    staleTime: 30 * 60_000,
    queryFn: async () =>
      (
        await pages<{ id: string; subject_code: string; grade: number; unit: string | null; theme: string | null; code: string | null; title: string }>((a, b) =>
          supabase.from('learning_outcomes').select('id, subject_code, grade, unit, theme, code, title').eq('grade', grade!).eq('active', true).order('id').range(a, b),
        )
      ).map((r): KazanimGirdi => ({ id: r.id, subject: r.subject_code, grade: r.grade, unit: r.unit, theme: r.theme, code: r.code, title: r.title })),
  })
}

export function useUniteEsleme(enabled = true) {
  return useQuery({
    queryKey: ['akilli-etut', 'esleme'],
    enabled,
    queryFn: async () => {
      const rows = await pages<{ learning_outcome_id: string; unite: string }>((a, b) =>
        supabase.from('unite_esleme').select('learning_outcome_id, unite').order('learning_outcome_id').range(a, b),
      )
      return new Map(rows.map((r) => [r.learning_outcome_id, r.unite]))
    },
  })
}

export function useAkilliYenile() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['akilli-etut'] })
}

export async function planKaydet(p: { id?: string | null; school_id: string; grade: number; kademe: Kademe; tarih: string; exam_ids: string[]; ayarlar: EtutPlani['ayarlar']; gruplar: PlanGrup[] }) {
  const row = { school_id: p.school_id, grade: p.grade, kademe: p.kademe, tarih: p.tarih, exam_ids: p.exam_ids, ayarlar: p.ayarlar, gruplar: p.gruplar }
  const r = p.id ? await supabase.from('etut_planlari').update(row).eq('id', p.id).select('id').single() : await supabase.from('etut_planlari').insert(row).select('id').single()
  if (r.error) throw new Error(r.error.message)
  return (r.data as { id: string }).id
}

export async function planArsivle(id: string) {
  const { error } = await supabase.from('etut_planlari').update({ durum: 'arsiv' }).eq('id', id)
  if (error) throw new Error(error.message)
}

export interface AktarSonuc {
  gun_id: string | null
  durum: 'taslak' | 'yayinda' | null
  aktarilan: number
  bekleyen: number
  ogrenci: number
  odev: number
  cakisan: { grup: string; adlar: string[] }[]
}
export async function planAktar(planId: string, saatler: Saat[]): Promise<AktarSonuc> {
  const { data, error } = await supabase.rpc('akilli_etut_aktar', { p_plan: planId, p_saatler: saatler })
  if (error) throw new Error(error.message)
  return data as AktarSonuc
}

export async function dersOgretmenineBilgi(teacherId: string, metin: string) {
  const { error } = await supabase.rpc('akilli_etut_bilgi', { p_teacher: teacherId, p_metin: metin })
  if (error) throw new Error(error.message)
}

export async function uniteEslemeKaydet(schoolId: string, learningOutcomeId: string, unite: string | null) {
  const r = unite?.trim()
    ? await supabase.from('unite_esleme').upsert({ school_id: schoolId, learning_outcome_id: learningOutcomeId, unite: unite.trim() })
    : await supabase.from('unite_esleme').delete().eq('learning_outcome_id', learningOutcomeId)
  if (r.error) throw new Error(r.error.message)
}

/**
 * Seçilen Cumartesi etüt programındaki bütün etütler ve meşguliyetler (ortaokul + lise), kendi saatleriyle.
 * Öneri ve uyarılar bunları bu kademenin ders saatlerine zaman örtüşmesiyle çevirir (dolulukHesapla).
 */
export function useGunDoluluk(tarih: string | null) {
  return useQuery({
    queryKey: ['akilli-etut', 'doluluk', tarih],
    enabled: !!tarih,
    queryFn: async (): Promise<DoluKayit[]> => {
      const { data, error } = await supabase
        .from('etut_hucreler')
        .select('ders, teacher_id, aciklama, etut_gunler!inner(tarih, kademe, saatler), etut_ogrenciler(student_id)')
        .eq('etut_gunler.tarih', tarih!)
      if (error) throw new Error(error.message)
      const out: DoluKayit[] = []
      for (const r of (data ?? []) as unknown as {
        ders: number
        teacher_id: string | null
        aciklama: string | null
        etut_gunler: { kademe: Kademe; saatler: Saat[] } | { kademe: Kademe; saatler: Saat[] }[]
        etut_ogrenciler: { student_id: string }[] | null
      }[]) {
        // Etüt sınıfı (0120) engel değil: aktarımda öğretmen ve öğrenciler o saatte etüt sınıfından alınır
        if ((r.aciklama ?? '').startsWith('Etüt sınıfı (')) continue
        const g = Array.isArray(r.etut_gunler) ? r.etut_gunler[0] : r.etut_gunler
        const saat = g?.saatler?.[r.ders - 1]
        if (!g || !saat) continue
        out.push({ saat, teacher_id: r.teacher_id, ogrenciler: (r.etut_ogrenciler ?? []).map((o) => o.student_id), nerede: `${g.kademe === 'lise' ? 'lise' : 'ortaokul'} etüt programında` })
      }
      return out
    },
  })
}

/** Ders × sınıf için etüt öğretmeni sırası (0115): "grade|ders" → [1. ana öğretmen, yedekler…]. */
export function useAnaOgretmenler(enabled = true) {
  return useQuery({
    queryKey: ['akilli-etut', 'ana-ogretmen'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_ana_ogretmen').select('grade, ders, ogretmenler')
      if (error) throw new Error(error.message)
      return new Map((data ?? []).map((r) => [`${r.grade}|${r.ders}`, (r.ogretmenler ?? []) as string[]]))
    },
  })
}

export async function anaOgretmenKaydet(schoolId: string, grade: number, ders: string, ogretmenler: string[]) {
  const temiz = [...new Set(ogretmenler.filter(Boolean))].slice(0, 5)
  const r = temiz.length
    ? await supabase.from('etut_ana_ogretmen').upsert({ school_id: schoolId, grade, ders, ogretmenler: temiz, updated_at: new Date().toISOString() })
    : await supabase.from('etut_ana_ogretmen').delete().eq('grade', grade).eq('ders', ders)
  if (r.error) throw new Error(r.error.message)
}

// ── Sabit dersler (0116) ────────────────────────────────────────────────────

export function useSabitDersler(enabled = true) {
  return useQuery({
    queryKey: ['akilli-etut', 'sabit'],
    enabled,
    queryFn: async (): Promise<SabitDers[]> => {
      const { data, error } = await supabase
        .from('etut_sabit_dersler')
        .select('id, kademe, grade, ad, hedef, grup_ids, teacher_ids, ders_saati, baslangic, aktif')
        .order('grade')
        .order('ders_saati')
      if (error) throw new Error(error.message)
      return (data ?? []) as SabitDers[]
    },
  })
}

/** O Cumartesiye yerleşmiş sabit dersler (bir kez yerleşir; elle silinen kendiliğinden geri gelmez). */
export function useSabitYerlesim(tarih: string | null) {
  return useQuery({
    queryKey: ['akilli-etut', 'sabit-yerlesim', tarih],
    enabled: !!tarih,
    queryFn: async (): Promise<Set<string>> => {
      // Programda gerçekten duran sabit ders hücreleri (program ya da hücre silindiyse yeniden eklenebilir)
      const { data, error } = await supabase.from('etut_hucreler').select('sabit_id, etut_gunler!inner(tarih)').eq('etut_gunler.tarih', tarih!).not('sabit_id', 'is', null)
      if (error) throw new Error(error.message)
      return new Set((data ?? []).map((r) => r.sabit_id as string))
    },
  })
}

export async function sabitKaydet(r: Omit<SabitDers, 'id'> & { id?: string }) {
  const row = {
    kademe: r.kademe,
    grade: r.grade,
    ad: r.ad.trim(),
    hedef: r.hedef,
    grup_ids: r.hedef === 'sinif' ? [] : r.grup_ids.filter(Boolean),
    teacher_ids: [...new Set(r.teacher_ids.filter(Boolean))],
    ders_saati: r.ders_saati,
    baslangic: r.baslangic,
    aktif: r.aktif,
    updated_at: new Date().toISOString(),
  }
  const q = r.id ? supabase.from('etut_sabit_dersler').update(row).eq('id', r.id) : supabase.from('etut_sabit_dersler').insert(row)
  const { error } = await q
  if (error) throw new Error(error.message)
}

export async function sabitSil(id: string) {
  const { error } = await supabase.from('etut_sabit_dersler').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function sabitYerlestir(tarih: string, kademe: Kademe, saatler: Saat[], grade: number, kaydir: number) {
  const { data, error } = await supabase.rpc('etut_sabit_yerlestir', { p_tarih: tarih, p_kademe: kademe, p_saatler: saatler, p_grade: grade, p_kaydir: kaydir })
  if (error) throw new Error(error.message)
  return data as { eklenen: number; atlanan: { ad: string; neden: string }[]; yerlesen: { ad: string; saat: number }[] }
}

/** Plan gruplarının hücreleri hâlâ programda mı (program silindiyse konu işlenmemiş sayılır). */
/** Aktarılan planların günlerindeki etütler (öğrencileriyle): işlenen konular programdan bulunur (islenenler). */
/** Kapanış için geçmiş Cumartesilerin programı (son hali): [bas, son) aralığındaki etütler ve yazılı öğrencileri. */
export function useProgramHucreleri(bas: string | null, son: string) {
  return useQuery({
    queryKey: ['akilli-etut', 'program-hucre', bas ?? '', son],
    enabled: !!bas && bas < son,
    queryFn: async (): Promise<ProgramHucresi[]> => {
      const { data, error } = await supabase
        .from('etut_hucreler')
        .select('id, ders, teacher_id, konu, etut_gunler!inner(tarih), etut_ogrenciler(student_id)')
        .eq('tur', 'etut')
        .gte('etut_gunler.tarih', bas!)
        .lt('etut_gunler.tarih', son)
        .limit(5000)
      if (error) throw new Error(error.message)
      return ((data ?? []) as unknown as {
        id: string
        ders: number
        teacher_id: string | null
        konu: string | null
        etut_gunler: { tarih: string } | { tarih: string }[]
        etut_ogrenciler: { student_id: string }[] | null
      }[]).map((r) => {
        const g = Array.isArray(r.etut_gunler) ? r.etut_gunler[0] : r.etut_gunler
        return { id: r.id, tarih: g?.tarih ?? '', ders: r.ders, teacher_id: r.teacher_id, konu: r.konu, ogrenciler: (r.etut_ogrenciler ?? []).map((o) => o.student_id) }
      })
    },
  })
}
