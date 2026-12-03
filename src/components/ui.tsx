// Ortak arayüz bileşenleri (tasarım dalgası 2, D1). Sayfalar bu bileşenlerle aynı dili konuşur:
// - Sayfa başlığı: başlık + isteğe bağlı üst etiket/alt bilgi + en fazla bir birincil eylem; filtre satırı altta.
// - Düğme: birincil (sayfanın ana işi, ekranda bir tane), ikincil, metin, tehlikeli. Tek seferlik renk yok.
// - Çip: yükseliş (primary + ↑), düşüş (signal + ↓), nötr, bilgi. Turuncu yalnız düşüş ve gecikme içindir.
// - Boş durum: ikon + tek cümle + varsa ne yapılacağını gösteren düğme.
// Var olan .btn, .chip, .empty, .head, .tbl sınıflarının üstüne kurulur; görünüm design/tokens.json'dan gelir.
import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from '@/components/Icon'

export function SayfaBasligi({ baslik, ust, alt, eylem, children }: { baslik: ReactNode; ust?: ReactNode; alt?: ReactNode; eylem?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="head a sayfa-basligi">
        <div className="sb-metin">
          {ust && <span className="label">{ust}</span>}
          <h1 className="hd">{baslik}</h1>
          {alt && <p className="m sb-alt">{alt}</p>}
        </div>
        {eylem && <div className="btns sb-eylem">{eylem}</div>}
      </div>
      {children && <div className="btns a sb-filtre" style={{ ['--d' as string]: 1 }}>{children}</div>}
    </>
  )
}

export type DugmeTuru = 'birincil' | 'ikincil' | 'metin' | 'tehlikeli'
const DUGME_SINIF: Record<DugmeTuru, string> = { birincil: 'btn pri', ikincil: 'btn', metin: 'btn ghost', tehlikeli: 'btn tehlike' }

type DugmeOz = { tur?: DugmeTuru; kucuk?: boolean; ikon?: IconName } & ButtonHTMLAttributes<HTMLButtonElement>
export const Dugme = forwardRef<HTMLButtonElement, DugmeOz>(function Dugme({ tur = 'ikincil', kucuk, ikon, className, children, type = 'button', ...p }, ref) {
  return (
    <button ref={ref} type={type} className={`${DUGME_SINIF[tur]}${kucuk ? ' sm' : ''}${className ? ` ${className}` : ''}`} {...p}>
      {ikon && <Icon name={ikon} size={kucuk ? 16 : 18} stroke={2} />}
      {children}
    </button>
  )
})

export type CipTuru = 'yukselis' | 'dusus' | 'notr' | 'bilgi'
const CIP_SINIF: Record<CipTuru, string> = { yukselis: 'chip up', dusus: 'chip down', notr: 'chip n', bilgi: 'chip bilgi' }
const OK: Partial<Record<CipTuru, string>> = { yukselis: '↑ ', dusus: '↓ ' }

/** Çip. Yükseliş ve düşüşte ok kendiliğinden eklenir (renk tek başına anlam taşımaz). */
export function Cip({ tur = 'notr', ok = true, ikon, children, ...p }: { tur?: CipTuru; ok?: boolean; ikon?: IconName; children: ReactNode } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={CIP_SINIF[tur]} {...p}>
      {ikon && <Icon name={ikon} size={12} stroke={2} />}
      {ok && OK[tur]}
      {children}
    </span>
  )
}

/** Boş durum: ne olduğunu bir cümleyle söyler; yapılacak bir şey varsa düğmesini gösterir (bağlantı ya da tıklama). */
export function BosDurum({ ikon, children, eylem, eylemYol, onEylem, kucuk }: { ikon?: IconName; children: ReactNode; eylem?: string; eylemYol?: string; onEylem?: () => void; kucuk?: boolean }) {
  return (
    <div className={`empty bos-durum${kucuk ? ' kucuk' : ''}`}>
      {ikon && (
        <span className="bd-ikon" aria-hidden="true">
          <Icon name={ikon} size={22} />
        </span>
      )}
      <span>{children}</span>
      {eylem && eylemYol && (
        <Link className="btn sm" to={eylemYol}>
          {eylem}
        </Link>
      )}
      {eylem && !eylemYol && onEylem && (
        <button type="button" className="btn sm" onClick={onEylem}>
          {eylem}
        </button>
      )}
    </div>
  )
}

/** Kart: yüzey + çizgi + köşe; başlık ve sağda tek eylem isteğe bağlı. */
export function Kart({ baslik, eylem, children, className, ...p }: { baslik?: ReactNode; eylem?: ReactNode; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`card kart${className ? ` ${className}` : ''}`} {...p}>
      {(baslik || eylem) && (
        <div className="kv kart-bas">
          {baslik && <h2 className="sec">{baslik}</h2>}
          {eylem}
        </div>
      )}
      {children}
    </section>
  )
}

export interface MenuOgesi { etiket: string; ariaEtiket?: string; ikon?: IconName; onClick: () => void; tehlikeli?: boolean; gizli?: boolean }

/** "⋯" eylem menüsü: seyrek ve geri alınamaz işlemler (sil, pasif yap) burada durur, ana düğmelerin yanında değil.
 *  Tehlikeli öğeler en altta, çizgiyle ayrılır. Escape ve dışarı tıklama kapatır. */
export function EylemMenusu({ etiket, ogeler, kucuk, metin }: { etiket: string; ogeler: MenuOgesi[]; kucuk?: boolean; /** Verilirse "⋯" yerine yazılı düğme (ör. "Rapor ▾") */ metin?: string }) {
  const [konum, setKonum] = useState<{ top: number; right: number } | null>(null)
  const dugme = useRef<HTMLButtonElement>(null)
  const liste = useRef<HTMLDivElement>(null)
  const id = useId()
  const acik = konum !== null
  useEffect(() => {
    if (!acik) return
    const yerlestir = () => {
      const l = liste.current
      const d = dugme.current
      if (!l || !d) return
      const h = l.getBoundingClientRect().height
      const r = d.getBoundingClientRect()
      const ust = r.bottom + 6 + h > window.innerHeight - 8 && r.top - 6 - h >= 8
      l.style.top = `${ust ? r.top - 6 - h : r.bottom + 6}px`
      l.style.right = `${Math.max(8, window.innerWidth - r.right)}px`
    }
    const dis = (e: MouseEvent) => {
      const h = e.target as Node
      if (!liste.current?.contains(h) && !dugme.current?.contains(h)) setKonum(null)
    }
    const tus = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setKonum(null)
      dugme.current?.focus()
    }
    // Sayfa kayarsa (ör. yüklenince bölüm görünür alana kayar) menü düğmeyi izler; düğme ekrandan çıkınca kapanır
    const izle = () => {
      const r = dugme.current?.getBoundingClientRect()
      if (!r || r.bottom < 0 || r.top > window.innerHeight) return setKonum(null)
      yerlestir()
    }
    const kapat = () => setKonum(null)
    document.addEventListener('mousedown', dis)
    document.addEventListener('keydown', tus)
    window.addEventListener('resize', kapat)
    window.addEventListener('scroll', izle, true)
    // Ekranın altına taşan menü düğmenin üstüne açılır; odak sayfayı kaydırmaz
    yerlestir()
    liste.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('mousedown', dis)
      document.removeEventListener('keydown', tus)
      window.removeEventListener('resize', kapat)
      window.removeEventListener('scroll', izle, true)
    }
  }, [acik])
  const gorunen = ogeler.filter((o) => !o.gizli)
  if (!gorunen.length) return null
  const normal = gorunen.filter((o) => !o.tehlikeli)
  const tehlikeli = gorunen.filter((o) => o.tehlikeli)
  const ac = () => {
    if (acik) return setKonum(null)
    const r = dugme.current!.getBoundingClientRect()
    setKonum({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) })
  }
  const oge = (o: MenuOgesi) => (
    <button
      key={o.etiket}
      type="button"
      role="menuitem"
      aria-label={o.ariaEtiket}
      className={`em-oge${o.tehlikeli ? ' tehlike' : ''}`}
      onClick={() => {
        setKonum(null)
        o.onClick()
      }}
    >
      {o.ikon && <Icon name={o.ikon} size={16} />}
      {o.etiket}
    </button>
  )
  return (
    <span className="eylem-menu">
      <button
        ref={dugme}
        type="button"
        className={metin ? `btn${kucuk ? ' sm' : ''}` : `btn ghost em-ac${kucuk ? ' sm' : ''}`}
        aria-label={metin ? undefined : etiket}
        aria-haspopup="menu"
        aria-expanded={acik}
        aria-controls={acik ? id : undefined}
        onClick={ac}
      >
        {metin ? (
          <>
            {metin}
            <Icon name="down" size={14} stroke={2} />
          </>
        ) : (
          <Icon name="more" size={kucuk ? 16 : 18} stroke={2} />
        )}
      </button>
      {/* Sayfadaki kartların katmanlarına takılmasın diye gövdeye açılır */}
      {konum &&
        createPortal(
          <div ref={liste} className="em-liste" role="menu" id={id} aria-label={etiket} style={{ top: konum.top, right: konum.right }}>
            {normal.map(oge)}
            {normal.length > 0 && tehlikeli.length > 0 && <hr />}
            {tehlikeli.map(oge)}
          </div>,
          document.body,
        )}
    </span>
  )
}
