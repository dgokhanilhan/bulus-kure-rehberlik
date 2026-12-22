// Denemeler → kısa ad: tablo ve grafiklerde görünen ad. Boş bırakılırsa öneri kullanılır; tam ad değişmez.
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRefresh } from '@/lib/data'
import { KISA_AD_EN_FAZLA, kisaAdOner } from '@/lib/denemeAd'
import { Modal } from './Modal'
import { useToast } from './Toast'

export function KisaAdPenceresi({ exam, onClose }: { exam: { id: string; name: string; publisher: string | null; short_name: string | null }; onClose: () => void }) {
  const oneri = kisaAdOner(exam)
  const [v, setV] = useState(exam.short_name ?? '')
  const [bekle, setBekle] = useState(false)
  const [hata, setHata] = useState<string | null>(null)
  const toast = useToast()
  const refresh = useRefresh()
  async function kaydet(e: React.FormEvent) {
    e.preventDefault()
    setBekle(true)
    setHata(null)
    const yeni = v.trim()
    const { data, error } = await supabase
      .from('exams')
      .update({ short_name: yeni && yeni !== oneri ? yeni : null })
      .eq('id', exam.id)
      .select('id')
    setBekle(false)
    if (error || !data?.length) return setHata('Kısa ad kaydedilemedi. Bu işlem için rehberlik veya yönetici yetkisi gerekir.')
    toast('Kısa ad kaydedildi')
    refresh('exams-list', 'dataset', 'genel-dataset', 'bbts')
    onClose()
  }
  return (
    <Modal
      title="Kısa ad"
      sub={exam.name}
      width={460}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn pri" type="submit" form="kisa-ad-form" disabled={bekle}>
            Kaydet
          </button>
        </>
      }
    >
      <form id="kisa-ad-form" className="stack" style={{ gap: 12 }} onSubmit={kaydet}>
        <label className="field">
          Tablolarda görünecek ad
          <input value={v} onChange={(e) => setV(e.target.value)} maxLength={KISA_AD_EN_FAZLA} placeholder={oneri.slice(0, 60)} />
        </label>
        <p className="m" style={{ fontSize: 13, margin: 0 }}>
          Boş bırakırsan öneri kullanılır: <b>{oneri}</b>. Raporlarda ve deneme ayrıntısında tam ad görünür.
        </p>
        {hata && (
          <p className="err" role="alert">
            {hata}
          </p>
        )}
      </form>
    </Modal>
  )
}
