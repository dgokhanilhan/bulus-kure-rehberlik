// Öğretmenin kendi haftalık ders programı: profil menüsünden ve ana sayfadaki "Bugünkü derslerim" kartından indirilir.
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import { useBellTimes, useClasses } from '@/lib/data'
import { useSchoolInfo } from '@/lib/files'
import { ogretmenGirdisi, programDosyaAdi, type ProgramSatiri } from '@/lib/dersProgramiVeri'
import { ProgramIndir, bugunUzun } from './ProgramIndir'
import { KURUM } from '@/lib/kurum'

export function useOgretmenProgrami(id?: string | null) {
  return useQuery({
    queryKey: ['timetable', 'ogretmen', id ?? ''],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('timetable').select('class_id, weekday, period, subject, teacher_id').eq('teacher_id', id!).order('weekday').order('period')
      if (error) throw new Error(error.message)
      return (data ?? []) as ProgramSatiri[]
    },
  })
}

/** Ders programı olmayan öğretmende hiçbir şey göstermez. */
export function ProgramimIndir({ kucuk, menu }: { kucuk?: boolean; menu?: boolean }) {
  const { profile } = useAuth()
  const q = useOgretmenProgrami(profile?.id)
  const classes = useClasses()
  const bells = useBellTimes()
  const okul = useSchoolInfo()
  if (!profile || !(q.data ?? []).length) return null
  const dugmeler = (
    <ProgramIndir
      kucuk={kucuk}
      etiket="Ders programımı indir"
      dosya={programDosyaAdi(profile.full_name)}
      girdi={() =>
        ogretmenGirdisi({
          okul: okul.data?.name ?? KURUM.ad,
          zil: (bells.data ?? []).filter((b) => b.active !== false),
          tarih: bugunUzun(),
          rozet: true,
          ad: profile.full_name,
          dersler: q.data ?? [],
          sinifAdi: (cid) => classes.data?.find((c) => c.id === cid)?.name,
        })
      }
    />
  )
  if (!menu) return dugmeler
  return (
    <div style={{ padding: '10px 16px', borderTop: '1px solid var(--line)' }} data-testid="programim-menu">
      <span className="label" style={{ display: 'block', marginBottom: 6 }}>
        Ders programım
      </span>
      {dugmeler}
    </div>
  )
}
