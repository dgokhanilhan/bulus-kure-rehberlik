import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { initials } from '@/lib/format'

/** Prototipteki modal: arka plan bulanık, alttan kayarak açılır; Esc ve arka plan tıklaması kapatır. */
export function Modal({
  title,
  sub,
  avatar,
  simge,
  width = 560,
  odakPencere = false,
  onClose,
  children,
  footer,
}: {
  title: string
  sub?: string
  avatar?: string
  /** Başlıktaki kişi simgesi (seçilmiş avatar); verilirse `avatar`ın yerine geçer */
  simge?: ReactNode
  width?: number
  /** Açılışta ilk alan yerine pencerenin gövdesi odaklanır (telefonda klavye açılıp listeyi kapatmasın) */
  odakPencere?: boolean
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // onClose çoğu yerde satır içi verilir; efekt ona bağlı olursa her yeniden çizimde odak ilk alana geri atlar
  // (ikinci alana yazılan metin ilk alana gider). Odak yalnız açılışta verilir.
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    // Esc kapatır; Tab odağı pencerenin içinde döndürür (aria-modal: arkadaki sayfaya geçilmez)
    const onKey = (e: KeyboardEvent) => {
      if (!ref.current) return
      // İç içe pencerede (ör. form → önizleme) yalnız en üstteki Esc'e yanıt verir ve odağı tutar; tek Esc formu da kapatıp yazılanı silmez
      if ([...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1) !== ref.current) return
      if (e.key === 'Escape') return closeRef.current()
      if (e.key !== 'Tab') return
      const f = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (x) => x.offsetParent !== null || x === document.activeElement,
      )
      if (!f.length) return
      const ilk = f[0]!
      const son = f[f.length - 1]!
      const ic = ref.current.contains(document.activeElement)
      if (e.shiftKey && (document.activeElement === ilk || !ic)) {
        e.preventDefault()
        son.focus()
      } else if (!e.shiftKey && (document.activeElement === son || !ic)) {
        e.preventDefault()
        ilk.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const first = ref.current?.querySelector<HTMLElement>(odakPencere ? '.modal-b' : 'input, select, textarea, button:not(.xbtn)')
    first?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      // Altta başka pencere açıksa sayfa kaydırması kilitli kalır
      if (!document.querySelector('[role="dialog"][aria-modal="true"]')) document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [])
  return createPortal(
    <div className="mwrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ ['--mw' as string]: `${width}px` }} ref={ref}>
        <div className="modal-h">
          {simge ?? (avatar && <span className="av">{initials(avatar)}</span>)}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{title}</h2>
            {sub && (
              <span className="m" style={{ fontSize: 13 }}>
                {sub}
              </span>
            )}
          </div>
          <button type="button" className="xbtn" onClick={onClose} aria-label="Kapat">
            <Icon name="x" size={18} stroke={2.4} />
          </button>
        </div>
        <div className="modal-b" tabIndex={0}>
          {children}
        </div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
