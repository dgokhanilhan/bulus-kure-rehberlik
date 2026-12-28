// Rapor açma: her sayfadan useOpenReport ile. Rapor ekranının kendisi (Report.tsx) büyük olduğu için
// ilk açılışta değil, bir rapor açılınca indirilir.
import { Suspense, createContext, lazy, useCallback, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { HataSiniri } from './HataSiniri'

const Report = lazy(() => import('./Report'))

// kendi: öğretmenin kendi değerlendirme raporu (ilk sayfa öğretmene özel, ayrıntılar veli raporuyla aynı). Veritabanına
// yazılmaz, rehberin veli/öğrenci raporlarıyla karışmaz, gönderilemez. pdf: açmadan PDF indirir (Raporlar listesindeki PDF düğmesi).
export type RaporHedefi = { id: string } | { type: 'veli' | 'ogretmen'; sid: string; eid: string } | { kendi: true; sid: string; eid: string; pdf?: boolean }
const Ctx = createContext<(t: RaporHedefi) => void>(() => {})
export const useOpenReport = () => useContext(Ctx)

const pencere = (icerik: ReactNode) =>
  createPortal(
    <div className="rwrap" role="dialog" aria-modal="true" aria-label="Rapor">
      {icerik}
    </div>,
    document.body,
  )

export function ReportProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<RaporHedefi | null>(null)
  const open = useCallback((x: RaporHedefi) => setT(x), [])
  const kapat = useCallback(() => setT(null), [])
  return (
    <Ctx.Provider value={open}>
      {children}
      {t && (
        // Rapor ekranı indirilemezse (bağlantı koptu) uygulama değil, yalnız rapor penceresi hata gösterir
        <HataSiniri sar={pencere}>
          <Suspense
            fallback={pencere(
              <div className="rbar">
                <b>Rapor yükleniyor…</b>
              </div>,
            )}
          >
            <Report target={t} onClose={kapat} />
          </Suspense>
        </HataSiniri>
      )}
    </Ctx.Provider>
  )
}
