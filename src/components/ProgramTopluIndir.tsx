// Yönetim → Ders programı: bütün sınıfların ya da bütün öğretmenlerin programını tek seferde indir.
// PDF: her program bir sayfa, tek dosya. Görsel: her program ayrı PNG, tek ZIP. Toplu çıktıda rozet yok.
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { pages } from '@/lib/sayfali'
import { useBellTimes } from '@/lib/data'
import { useSchoolInfo } from '@/lib/files'
import type { ClassRow, Profile } from '@/lib/types'
import { ogretmenGirdisi, programDosyaAdi, sinifGirdisi, type ProgramSatiri } from '@/lib/dersProgramiVeri'
import type { ProgramGirdisi } from '@/lib/dersProgramiCizim'
import { bugunUzun } from './ProgramIndir'
import { Icon } from './Icon'
import { useToast } from './Toast'
import { KURUM } from '@/lib/kurum'

type Kim = 'sinif' | 'ogretmen'
type Tur = 'png' | 'pdf'

export function ProgramTopluIndir({ classes, profiles }: { classes: ClassRow[]; profiles: Profile[] }) {
  const bells = useBellTimes()
  const info = useSchoolInfo()
  const toast = useToast()
  const [mesgul, setMesgul] = useState<`${Kim}-${Tur}` | null>(null)

  async function indir(kim: Kim, tur: Tur) {
    setMesgul(`${kim}-${tur}`)
    try {
      const satirlar = await pages<ProgramSatiri>((a, b) =>
        supabase.from('timetable').select('class_id, weekday, period, subject, teacher_id').order('class_id').order('weekday').order('period').range(a, b),
      )
      const ortak = {
        okul: info.data?.name ?? KURUM.ad,
        zil: (bells.data ?? []).filter((z) => z.active !== false),
        tarih: bugunUzun(),
        rozet: false,
      }
      const ad = (id: string) => profiles.find((p) => p.id === id)?.full_name
      const sinifAdi = (id: string) => classes.find((c) => c.id === id)?.name
      let liste: { ad: string; g: ProgramGirdisi }[]
      if (kim === 'sinif') {
        liste = classes
          .filter((c) => c.active !== false && satirlar.some((s) => s.class_id === c.id))
          .map((c) => ({
            ad: `${programDosyaAdi(c.name)}.png`,
            g: sinifGirdisi({ ...ortak, sinif: { name: c.name, label: c.label }, dersler: satirlar.filter((s) => s.class_id === c.id), ogretmenAdi: ad }),
          }))
      } else {
        const ogretmenler = [...new Set(satirlar.map((s) => s.teacher_id).filter((x): x is string => !!x && !!ad(x)))].sort((a, b) => ad(a)!.localeCompare(ad(b)!, 'tr-TR'))
        liste = ogretmenler.map((id) => ({
          ad: `${programDosyaAdi(ad(id)!)}.png`,
          g: ogretmenGirdisi({ ...ortak, ad: ad(id)!, dersler: satirlar.filter((s) => s.teacher_id === id), sinifAdi }),
        }))
      }
      if (!liste.length) {
        toast('İndirilecek ders programı yok.', 'warn')
        return
      }
      const m = await import('@/lib/dersProgramiCikti')
      const dosya = kim === 'sinif' ? 'Ders-Programlari_Siniflar' : 'Ders-Programlari_Ogretmenler'
      const blob = tur === 'pdf' ? await m.programPdf(liste.map((x) => x.g), info.data?.logo) : await m.programZip(liste, info.data?.logo)
      m.blobKaydet(blob, `${dosya}.${tur === 'pdf' ? 'pdf' : 'zip'}`)
      toast(`${liste.length} ${kim === 'sinif' ? 'sınıfın' : 'öğretmenin'} programı indirildi`)
    } catch {
      toast(tur === 'pdf' ? 'PDF oluşturulamadı.' : 'Görseller oluşturulamadı.', 'warn')
    } finally {
      setMesgul(null)
    }
  }

  const satir = (kim: Kim, baslik: string) => (
    <div className="kv" style={{ flexWrap: 'wrap', gap: 8 }}>
      <b>{baslik}</b>
      <div className="btns" style={{ gap: 8 }}>
        {(['png', 'pdf'] as const).map((tur) => (
          // Erişilebilir ad gizli metinle verilir (aria-label değil): sayfadaki "Sınıf" seçicisiyle etiket çakışmasın.
          <button key={tur} type="button" className="btn sm" disabled={!!mesgul} onClick={() => indir(kim, tur)}>
            {mesgul === `${kim}-${tur}` ? <span className="spinner" aria-hidden="true" /> : <Icon name={tur === 'png' ? 'image' : 'doc'} size={16} />}
            <span className="sr-only">{baslik}: </span>
            {tur === 'png' ? (
              <>
                {' '}
                <span className="sr-only">görselleri indir </span>
                <span aria-hidden="true">Görseller </span>(ZIP)
              </>
            ) : (
              <>
                {' '}PDF<span className="sr-only"> indir</span>
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Ders programlarını toplu indir">
      <h2 style={{ fontSize: 16 }}>Toplu indir</h2>
      <span className="m" style={{ fontSize: 13 }}>
        PDF'te her program bir sayfadır. Görseller tek bir ZIP dosyasında, her program ayrı resim olarak iner.
      </span>
      {satir('sinif', 'Tüm sınıflar')}
      {satir('ogretmen', 'Tüm öğretmenler')}
    </section>
  )
}
