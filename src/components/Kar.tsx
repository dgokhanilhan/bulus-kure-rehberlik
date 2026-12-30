// Yılbaşı kar süsü (src/lib/kar.ts): ana sayfa ve giriş ekranında kısa yağış, kartlarda birikme, çamlık ve profil menüsündeki aç/kapa.
import { useEffect, useRef } from 'react'
import { useAuth } from '@/auth/AuthProvider'
import { Icon } from '@/components/Icon'
import { KAR_YAGAR, karSec, useKar } from '@/lib/kar'
import { karSahnesi, manzaraKur } from '@/lib/karCizim'
import { sayfaOturunca } from '@/lib/sayfaOturunca'
import '@/styles/kar.css'

/** Süsü sayfaya uygular (kar.css :root[data-kar]). */
export function Kar() {
  const acik = useKar() === 'acik'
  useEffect(() => {
    document.documentElement.toggleAttribute('data-kar', acik)
  }, [acik])
  return null
}

/** Site açıkken kişi başına bir kez yağar; ana sayfaya dönünce örtü birikmiş hâliyle durur. */
const yagdi = new Set<string>()

export function KarSahne() {
  const acik = useKar() === 'acik'
  const { profile } = useAuth()
  const kim = profile?.id ?? 'giris'
  useEffect(() => {
    if (!acik) return
    if (!KAR_YAGAR || yagdi.has(kim)) return karSahnesi(false, () => {})
    // İlk açılışta önce sayfa: kar, içerik yerleşip telefon boşa çıkınca başlar
    let kaldir: (() => void) | undefined
    const vazgec = sayfaOturunca(() => (kaldir = karSahnesi(true, () => yagdi.add(kim))))
    return () => {
      vazgec()
      kaldir?.()
    }
  }, [acik, kim])
  return acik ? <span hidden className="kar-sahne" /> : null
}

/** Karlı çamlık: yan menünün boş kalan altı ve giriş ekranı. */
export function KarManzara() {
  const acik = useKar() === 'acik'
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!acik) return
    let kaldir: (() => void) | undefined
    const vazgec = sayfaOturunca(() => {
      if (ref.current) kaldir = manzaraKur(ref.current)
    })
    return () => {
      vazgec()
      kaldir?.()
    }
  }, [acik])
  return acik ? <span ref={ref} className="kar-manzara" aria-hidden="true" /> : null
}

/** Ana sayfada adın yanında; veliye "siz", öğretmen ve öğrenciye "sen". */
export function KarKutlama() {
  const { role } = useAuth()
  if (useKar() !== 'acik') return null
  return (
    <p className="kar-kutlama">
      {role === 'veli' ? 'Yeni yılınız' : 'Yeni yılın'} kutlu olsun <span aria-hidden="true">❄</span>
      <KarSahne />
    </p>
  )
}

/** Profil menüsü: süre dolunca satır da kaybolur. */
export function KarSecici() {
  const durum = useKar()
  if (durum === 'yok') return null
  const acik = durum === 'acik'
  return (
    <button type="button" className="pitem tema-ac" role="menuitemcheckbox" aria-checked={acik} onClick={() => karSec(!acik)}>
      <Icon name="kar" size={18} />
      <span style={{ flex: 1 }}>
        Kar süsü <small className="m">· {acik ? 'açık' : 'kapalı'}</small>
      </span>
    </button>
  )
}
