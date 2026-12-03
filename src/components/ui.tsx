// Ortak arayüz bileşenleri (tasarım dalgası 2, D1). Sayfalar bu bileşenlerle aynı dili konuşur:
// - Sayfa başlığı: başlık + isteğe bağlı üst etiket/alt bilgi + en fazla bir birincil eylem; filtre satırı altta.
// - Düğme: birincil (sayfanın ana işi, ekranda bir tane), ikincil, metin, tehlikeli. Tek seferlik renk yok.
// - Çip: yükseliş (primary + ↑), düşüş (signal + ↓), nötr, bilgi. Turuncu yalnız düşüş ve gecikme içindir.
// - Boş durum: ikon + tek cümle + varsa ne yapılacağını gösteren düğme.
// Var olan .btn, .chip, .empty, .head, .tbl sınıflarının üstüne kurulur; görünüm design/tokens.json'dan gelir.
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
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
