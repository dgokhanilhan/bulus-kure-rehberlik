// "Ders programını indir": görsel (PNG) ya da PDF. Kişisel indirmede (öğretmen, öğrenci, veli) kullanılır.
import { useState } from 'react'
import type { ProgramGirdisi } from '@/lib/dersProgramiCizim'
import { useSchoolInfo } from '@/lib/files'
import { Icon } from './Icon'
import { useToast } from './Toast'

export const bugunUzun = () => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

export function ProgramIndir({ girdi, dosya, etiket = 'Ders programını indir', kucuk }: { girdi: () => ProgramGirdisi | null; dosya: string; etiket?: string; kucuk?: boolean }) {
  const info = useSchoolInfo()
  const toast = useToast()
  const [mesgul, setMesgul] = useState<'png' | 'pdf' | null>(null)
  async function indir(tur: 'png' | 'pdf') {
    const g = girdi()
    if (!g) return
    setMesgul(tur)
    try {
      const m = await import('@/lib/dersProgramiCikti')
      const blob = tur === 'png' ? await m.programPng(g, info.data?.logo) : await m.programPdf([g], info.data?.logo)
      m.blobKaydet(blob, `${dosya}.${tur}`)
    } catch {
      toast(tur === 'pdf' ? 'PDF oluşturulamadı.' : 'Görsel oluşturulamadı.', 'warn')
    } finally {
      setMesgul(null)
    }
  }
  const cls = `btn${kucuk ? ' sm' : ''}`
  return (
    <div className="btns" role="group" aria-label={etiket} style={{ gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className={cls} disabled={!!mesgul} onClick={() => indir('png')}>
        {mesgul === 'png' ? <span className="spinner" aria-hidden="true" /> : <Icon name="image" size={16} />} Görsel indir
      </button>
      <button type="button" className={cls} disabled={!!mesgul} onClick={() => indir('pdf')}>
        {mesgul === 'pdf' ? <span className="spinner" aria-hidden="true" /> : <Icon name="doc" size={16} />} PDF indir
      </button>
    </div>
  )
}
