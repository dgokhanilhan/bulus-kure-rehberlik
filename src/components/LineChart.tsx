import { useEffect, useRef, useState } from 'react'
import { fmt } from '@/lib/analiz'
import { chartLabel } from '@/lib/chartLabel'

/**
 * Gelişim grafiği (prototipteki lineChart): primary 3px çizgi, son noktalar vurgulu,
 * isteğe bağlı kendi ortalaması (kesikli, etiketli). Deneme adları tıklanır → detay.
 * Kutuya sığar; yalnız deneme sayısı nokta başına ~56 px'i aşınca yana kayar (S13).
 */
export function LineChart({
  values,
  labels,
  adlar = labels,
  onSelect,
  avg,
  width = 640,
  height = 240,
}: {
  values: number[]
  labels: string[]
  /** Etiket kısa adsa tam adlar: ipucunda ve ekran okuyucuda görünür */
  adlar?: string[]
  onSelect?: (i: number) => void
  avg?: boolean
  width?: number
  height?: number
}) {
  const container = useRef<HTMLDivElement>(null)
  const [availableWidth, setAvailableWidth] = useState(width)
  useEffect(() => {
    const element = container.current
    if (!element) return
    const observer = new ResizeObserver(entries => {
      const next = Math.floor(entries[0]?.contentRect.width ?? width)
      setAvailableWidth(current => current === next ? current : next)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [width, values.length])
  // Yana kayan grafikte (telefonda) açılışta en son deneme görünsün
  useEffect(() => {
    const element = container.current
    if (element && element.scrollWidth > element.clientWidth) element.scrollLeft = element.scrollWidth
  }, [values.length, availableWidth])
  if (!values.length) return null
  const W = Math.max(availableWidth || width, values.length * 56, 280),
    H = height,
    top = 28,
    bot = H - 34
  const mn = Math.min(...values),
    mx = Math.max(...values)
  const lo = Math.floor((mn - 4) / 10) * 10,
    hi = Math.ceil((mx + 4) / 10) * 10
  const Y = (v: number) => bot - ((v - lo) / (hi - lo || 1)) * (bot - top)
  const pad = Math.min(88, Math.max(36, W / (values.length * 2)))
  const X = (i: number) => (values.length === 1 ? W / 2 : 42 + pad + i * ((W - 52 - 2 * pad) / (values.length - 1)))
  const grid: number[] = []
  for (let v = lo; v <= hi; v += 10) grid.push(v)
  const pts = values.map((v, i) => `${X(i)},${Y(v)}`).join(' ')
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return (
    // Tıklanabilir deneme adları varsa "group" (img rolü içindeki düğmeleri ekran okuyucu görmez).
    <>
    {avg && (
      <div className="m net-chart-lejant" data-testid="ortalama-cizgisi">
        <svg width="26" height="8" aria-hidden="true"><line x1="0" x2="26" y1="4" y2="4" stroke="var(--ink-muted)" strokeDasharray="5 5" /></svg>
        Kendi ortalaması {fmt(mean)}
      </div>
    )}
    <div ref={container} className="net-chart" tabIndex={0} role="region" aria-label="Net gelişim grafiği, yana kaydırılabilir"><svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', minWidth: W, height: H }} role={onSelect ? 'group' : 'img'} aria-label={`Toplam net: ${values.map((v) => fmt(v)).join(', ')}`}>
      {grid.map((v) => (
        <g key={v}>
          <line x1="42" x2={W - 10} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
          <text x="34" y={Y(v) + 4} textAnchor="end" fill="var(--ink-muted)" fontSize="12">
            {v}
          </text>
        </g>
      ))}
      {avg && <line x1="42" x2={W - 10} y1={Y(mean)} y2={Y(mean)} stroke="var(--ink-muted)" strokeDasharray="5 5" />}
      <polygon points={`${X(0)},${bot} ${pts} ${X(values.length - 1)},${bot}`} fill="var(--primary)" opacity=".08" />
      <polyline className="draw" pathLength={1} points={pts} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => (
        <g
          key={i}
          className={onSelect ? 'xl' : undefined}
          role={onSelect ? 'button' : undefined}
          tabIndex={onSelect ? 0 : undefined}
          aria-label={onSelect ? `${adlar[i]} detayı` : undefined}
          onClick={onSelect ? () => onSelect(i) : undefined}
          onKeyDown={onSelect ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(i)) : undefined}
        >
          <rect x={X(i) - 30} y={top - 20} width="60" height={H - top + 14} fill="transparent" />
          <circle cx={X(i)} cy={Y(v)} r="6" fill="var(--surface)" stroke="var(--primary)" strokeWidth="2.5" />
          <text x={X(i)} y={Y(v) - 13} textAnchor="middle" fill="var(--ink)" fontSize="12" fontWeight="600">
            {fmt(v)}
          </text>
          <text className="lbl" x={X(i)} y={H - 10} textAnchor="middle" fill="var(--ink-muted)" fontSize="12.5" textDecoration={onSelect ? 'underline' : undefined}>
            <title>{adlar[i]}</title>
            {chartLabel(labels[i] ?? '', Math.max(3, Math.min(28, Math.floor((W - 80) / Math.max(1, values.length) / 8))))}
          </text>
        </g>
      ))}
    </svg></div>
    </>
  )
}
