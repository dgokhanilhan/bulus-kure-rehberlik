// Günün akışı: renkli ders/etüt kutuları zaman çizelgesinde, "şimdi" çizgisi ve sıradakini gösteren ibreli gösterge.
// Ana sayfadaki "Bugün" kartı (öğretmen), Etütlerim ve öğrenci/veli Etüt sayfası bunu kullanır.
import { useEffect, useState, type ReactNode } from 'react'
import { todayISO } from '@/lib/format'
import './GunAkisi.css'

export interface AkisOgesi {
  id: string
  bas: string // "09:00"
  bit: string // "09:40"
  etiket: string // kutudaki renkli rozet: "7. sınıf", "8/A", "Matematik"
  baslik: string
  alt?: string
  /** Geçmişte kalınca alt satıra eklenir ("Katıldın ✓") */
  sonra?: string
  /** Kutunun altındaki düğmeler/yoklama */
  eylem?: ReactNode
  /** Sıradaki kutusunda başlık ("1. ders · 7. sınıf etüdü") */
  ozet?: string
  className?: string
}

const dk = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const istanbulSaat = (d: Date) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false }).format(d)

/** Yarım dakikada bir yenilenen saat (Europe/Istanbul) */
export function useSimdi() {
  const [n, setN] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setN(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  return { tarih: todayISO(n), saat: istanbulSaat(n) }
}

/** Rozette sınıf varken başlığın başındaki aynı sınıf ("7. sınıflar · ", "5. Sınıflar - ") tekrar yazılmaz */
const baslikSade = (o: AkisOgesi) => {
  const m = /^(\d{1,2})\. sınıf$/.exec(o.etiket)
  if (!m) return o.baslik
  const k = o.baslik.replace(new RegExp(String.raw`^\s*${m[1]}\.\s*sınıf(lar)?\s*[·\-–—:]\s*`, 'iu'), '').trim()
  return k ? k.charAt(0).toLocaleUpperCase('tr') + k.slice(1) : o.baslik
}

const sure = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ''}` : `${m} dk`)

function Gosterge({ oran, sayi, birim }: { oran: number; sayi: string; birim: string }) {
  const C = 2 * Math.PI * 31
  const o = Math.max(0, Math.min(1, oran))
  return (
    <div className="ga-gosterge" aria-hidden>
      <svg viewBox="0 0 74 74">
        <circle cx="37" cy="37" r="31" className="ga-halka" />
        <circle cx="37" cy="37" r="31" className="ga-dolu" strokeDasharray={C} strokeDashoffset={C * (1 - o)} transform="rotate(-90 37 37)" />
        <g className="ga-ibre" transform={`rotate(${o * 360} 37 37)`}>
          <line x1="37" y1="1" x2="37" y2="12" />
        </g>
      </svg>
      <span className="ga-sayi">
        <b>{sayi}</b>
        <small>{birim}</small>
      </span>
    </div>
  )
}

/**
 * tarih: akışın günü. Bugünse ibre ve "şimdi" çizgisi çalışır; ileri bir günse yalnız program görünür.
 * bitti: gün bitince sıradaki kutusunda yazacak metin.
 */
export function GunAkisi({
  tarih,
  ogeler,
  bitti,
  sayac = true,
  eylemHep = false,
  yatay = false,
}: {
  tarih: string
  ogeler: AkisOgesi[]
  bitti?: string
  sayac?: boolean
  /** false: düğmeler yalnız şu anki (yoksa sıradaki) kutuda */
  eylemHep?: boolean
  /** Geniş ekranda dersler yan yana (ana sayfanın üstündeki "Bugünkü derslerim"); dar ekranda yine alt alta */
  yatay?: boolean
}) {
  const simdi = useSimdi()
  const bugun = tarih === simdi.tarih
  const t = dk(simdi.saat)
  const l = [...ogeler].sort((a, b) => a.bas.localeCompare(b.bas))
  const durum = (o: AkisOgesi) => (!bugun ? (tarih < simdi.tarih ? 'gecmis' : 'gelecek') : dk(o.bit) <= t ? 'gecmis' : dk(o.bas) <= t ? 'simdi' : 'gelecek')
  const suan = l.find((o) => durum(o) === 'simdi')
  const sira = l.find((o) => durum(o) === 'gelecek')
  // "şimdi" çizgisi: günün ilk dersinden 3 saat önce ile son ders bitişi arasında, sıradaki kutunun önünde.
  // Ders sürerken çizilmez (o kutudaki ilerleme çubuğu saati gösterir; çizgi dersin altında "bitti" gibi okunuyordu).
  const cizgi = bugun && !suan && l.length && t >= dk(l[0]!.bas) - 180 && t < dk(l[l.length - 1]!.bit) ? (sira?.id ?? null) : null

  let ust: ReactNode = null
  if (sayac && bugun && suan) {
    const kalan = dk(suan.bit) - t
    ust = (
      <div className="ga-ust">
        <Gosterge oran={(t - dk(suan.bas)) / Math.max(1, dk(suan.bit) - dk(suan.bas))} sayi={String(kalan)} birim="dk kaldı" />
        <div>
          <span className="ga-k">Şu an · {suan.bas}–{suan.bit}</span>
          <b>{suan.ozet ?? `${suan.etiket} · ${suan.baslik}`}</b>
          <span className="m">{sira ? `Sonra ${sira.bas} · ${sira.ozet ?? `${sira.etiket} · ${sira.baslik}`}` : 'Günün son dersi'}</span>
        </div>
      </div>
    )
  } else if (sayac && bugun && sira) {
    const kalan = dk(sira.bas) - t
    ust = (
      <div className="ga-ust">
        <Gosterge oran={1 - Math.min(kalan, 60) / 60} sayi={kalan >= 60 ? sira.bas : String(kalan)} birim={kalan >= 60 ? `${sure(kalan)} sonra` : 'dk'} />
        <div>
          <span className="ga-k">Sıradaki · {sira.bas}</span>
          <b>{sira.ozet ?? `${sira.etiket} · ${sira.baslik}`}</b>
          {sira.alt && <span className="m">{sira.alt}</span>}
        </div>
      </div>
    )
  } else if (sayac && bugun && l.length && bitti) {
    ust = (
      <div className="ga-ust ga-bitti">
        <span aria-hidden>✓</span>
        <b>{bitti}</b>
      </div>
    )
  }

  return (
    <div className={`ga${yatay ? ' ga-yatay' : ''}`}>
      {ust}
      <ol className="ga-liste">
        {l.map((o, i) => {
          const d = durum(o)
          const onceki = l[i - 1]
          const ara = onceki ? dk(o.bas) - dk(onceki.bit) : 0
          return (
            <li key={o.id} className="ga-sira">
              {ara > 15 && <div className="ga-ara">{sure(ara)} ara</div>}
              {cizgi === o.id && (
                <div className="ga-cizgi" role="img" aria-label={`Şu an ${simdi.saat}`}>
                  <span>{simdi.saat}</span>
                </div>
              )}
              <div
                className={`ga-oge ${d}${bugun && !suan && o === sira ? ' siradaki' : ''}${o.className ? ` ${o.className}` : ''}`}
                aria-current={d === 'simdi' ? 'time' : undefined}
              >
                <span className="ga-saat num">
                  {o.bas}
                  <small>{o.bit}</small>
                </span>
                <div className="ga-govde">
                  <div className="ga-bas">
                    <span className="ga-etiket">{o.etiket}</span>
                    <b>{baslikSade(o)}</b>
                    {d === 'simdi' && <span className="ga-rozet">Şu an</span>}
                  </div>
                  {(o.alt || (d === 'gecmis' && o.sonra)) && <div className="ga-alt">{[o.alt, d === 'gecmis' ? o.sonra : null].filter(Boolean).join(' · ')}</div>}
                  {d === 'simdi' && (
                    <div className="ga-ilerleme" aria-hidden>
                      <i style={{ width: `${Math.round(((t - dk(o.bas)) / Math.max(1, dk(o.bit) - dk(o.bas))) * 100)}%` }} />
                    </div>
                  )}
                  {o.eylem && (eylemHep || o === suan || (!suan && o === sira)) && <div className="ga-eylem">{o.eylem}</div>}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** "8/A" → 8; "12-M" → 12 */
export const sinifDuzeyi = (ad: string | null | undefined) => {
  const m = /^(\d{1,2})/.exec(ad ?? '')
  return m ? Number(m[1]) : null
}
/** Etütteki öğrencilerin en çok olduğu sınıf düzeyi */
export function cogunDuzey(l: (number | null)[]): number | null {
  const m = new Map<number, number>()
  for (const x of l) if (x) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}
