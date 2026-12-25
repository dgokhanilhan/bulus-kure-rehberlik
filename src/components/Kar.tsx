// Yılbaşı kar süsü (src/lib/kar.ts): kısa kar yağışı, ana sayfa kutlaması ve profil menüsündeki aç/kapa.
import { useEffect, useRef } from 'react'
import { useAuth } from '@/auth/AuthProvider'
import { Icon } from '@/components/Icon'
import { karSec, useKar } from '@/lib/kar'
import '@/styles/kar.css'

const YAGIS_MS = 15_000

/** Süsü sayfaya uygular; site açılınca ve giriş yapınca kısa süre kar yağar, sonra durur (okumayı ve pili yormaz). */
export function Kar() {
  const acik = useKar() === 'acik'
  const { profile } = useAuth()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    document.documentElement.toggleAttribute('data-kar', acik)
  }, [acik])
  useEffect(() => {
    const c = ref.current
    if (!acik || !c || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return yagdir(c)
  }, [acik, profile?.id])
  return acik ? <canvas ref={ref} className="kar-yagis" aria-hidden="true" data-testid="kar-yagis" /> : null
}

function yagdir(cv: HTMLCanvasElement) {
  const c = cv.getContext('2d')
  if (!c) return
  const oran = Math.min(devicePixelRatio || 1, 2)
  let w = 0
  let h = 0
  const boyut = () => {
    w = innerWidth
    h = innerHeight
    cv.width = w * oran
    cv.height = h * oran
    c.setTransform(oran, 0, 0, oran, 0, 0)
  }
  boyut()
  const taneler = Array.from({ length: w > 860 ? 90 : 40 }, (_, i) => ({
    x: Math.random() * w, y: Math.random() * h, r: 1.2 + Math.random() * 2.4, v: 24 + Math.random() * 46, f: Math.random() * 7, kristal: i % 7 === 0,
  }))
  cv.style.opacity = '1'
  let no = 0
  let ilk = 0
  let once = 0
  const ciz = (z: number) => {
    ilk ||= z
    const dt = Math.min((z - (once || z)) / 1000, 0.1)
    once = z
    c.clearRect(0, 0, w, h)
    // Okul "Animasyonlar"ı kapattıysa da yağmaz (ayar sonradan yüklenebilir)
    if (z - ilk > YAGIS_MS + 2000 || document.documentElement.dataset.motion === 'false') return
    if (z - ilk > YAGIS_MS) cv.style.opacity = '0'
    for (const p of taneler) {
      p.y += p.v * dt
      if (p.y > h + 8) {
        p.y = -8
        p.x = Math.random() * w
      }
      const x = p.x + Math.sin(z / 1400 + p.f) * 10
      // Açık zeminde de seçilsin diye önce mavi-gri dış halka, sonra beyaz tane
      if (p.kristal) {
        const R = p.r + 4
        c.beginPath()
        for (let i = 0; i < 6; i++) {
          const a = z / 5000 + p.f + (i * Math.PI) / 3
          const n = (u: number, s: number) => [x + Math.cos(a + s) * u, p.y + Math.sin(a + s) * u] as const
          c.moveTo(x, p.y)
          c.lineTo(...n(R, 0))
          c.moveTo(...n(R * 0.9, 0.3))
          c.lineTo(...n(R * 0.6, 0))
          c.lineTo(...n(R * 0.9, -0.3))
        }
        c.lineWidth = 2.6
        c.strokeStyle = 'rgba(70,115,135,.3)'
        c.stroke()
        c.lineWidth = 1.3
        c.strokeStyle = 'rgba(255,255,255,.95)'
        c.stroke()
      } else {
        c.fillStyle = 'rgba(70,115,135,.28)'
        c.beginPath()
        c.arc(x, p.y, p.r + 0.9, 0, 7)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,.95)'
        c.beginPath()
        c.arc(x, p.y, p.r, 0, 7)
        c.fill()
      }
    }
    no = requestAnimationFrame(ciz)
  }
  no = requestAnimationFrame(ciz)
  addEventListener('resize', boyut)
  return () => {
    cancelAnimationFrame(no)
    removeEventListener('resize', boyut)
  }
}

/** Ana sayfada adın yanında; veliye "siz", öğretmen ve öğrenciye "sen". */
export function KarKutlama() {
  const { role } = useAuth()
  if (useKar() !== 'acik') return null
  return (
    <p className="kar-kutlama">
      {role === 'veli' ? 'Yeni yılınız' : 'Yeni yılın'} kutlu olsun <span aria-hidden="true">❄</span>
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
