// Veli / öğrenci: ekrandaki bir veri hiç gelmediyse boş liste "kayıt yok" sanılmasın. Sayfa kendi hatasını gösteriyorsa şerit gizlenir (app.css).
import { useCallback, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { sunucuReddi } from '@/lib/sunucuReddi'

export function VeriSeridi({ veli }: { veli: boolean }) {
  const cache = useQueryClient().getQueryCache()
  const dusen = () => cache.getAll().filter((q) => q.state.status === 'error' && q.state.data === undefined && q.isActive() && !sunucuReddi(q.state.error))
  const abone = useCallback((f: () => void) => cache.subscribe(f), [cache])
  const n = useSyncExternalStore(abone, () => dusen().length)
  if (!n) return null
  return (
    <div className="card issue veri-seridi" role="alert" data-testid="veri-seridi">
      <span>
        <b>Bazı bilgiler yüklenemedi.</b> Boş görünen bölümler dolu olabilir; {veli ? 'bağlantınızı kontrol edip tekrar deneyin.' : 'bağlantını kontrol edip tekrar dene.'}
      </span>
      <button type="button" className="btn" onClick={() => dusen().forEach((q) => void q.fetch().catch(() => {}))}>
        Tekrar dene
      </button>
    </div>
  )
}
