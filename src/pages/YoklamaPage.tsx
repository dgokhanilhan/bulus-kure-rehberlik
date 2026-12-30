// Yoklama (0142): Yönetim → Yoklama ile aynı ekran; seçilen yöneticinin sol menüsünden doğrudan açılır.
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useClasses } from '@/lib/data'
import { YoklamaAdmin } from './OkulGunluguAdmin'

export default function YoklamaPage() {
  const classes = useClasses()
  const students = useQuery({
    queryKey: ['yonetim', 'yoklama-ogrencileri'],
    queryFn: async () => {
      const { data, error } = await supabase.from('students').select('id, full_name, class_id, class_name, school_no').is('archived_at', null).order('class_name').order('full_name')
      if (error) throw error
      return data as { id: string; full_name: string; class_id: string | null; class_name: string; school_no: string | null }[]
    },
  })
  return (
    <>
      <div className="head a">
        <h1 className="hd">Yoklama</h1>
      </div>
      {classes.isError || students.isError ? (
        <div className="empty">Yoklama yüklenemedi. Sayfayı yenile.</div>
      ) : classes.data && students.data ? (
        <YoklamaAdmin classes={classes.data} students={students.data} />
      ) : (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      )}
    </>
  )
}
