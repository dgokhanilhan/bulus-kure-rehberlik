// Bildirim merkezi (Faz D): bütün bildirimler, türe ve okunmamışa göre süzme, hepsini okundu yapma.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import { NTYPES, hepsiniOkunduYap, ntype, useOkunmamisSayisi, useOpenNotification } from '@/lib/notifications'
import { bildirimGrupla } from '@/lib/bildirimGrup'
import { ago, todayISO } from '@/lib/format'
import type { Notification } from '@/lib/types'
import { Seg } from '@/components/Indicator'
import { Icon } from '@/components/Icon'
import { VeriDurumu } from '@/components/VeriDurumu'

export default function BildirimlerPage() {
  const { profile, role } = useAuth()
  const qc = useQueryClient()
  const openN = useOpenNotification()
  const [only, setOnly] = useState<'all' | 'unread'>('all')
  const [type, setType] = useState('all')
  const q = useQuery({
    queryKey: ['notifications', profile?.id, role, 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('id, text, link, read_at, created_at, type').order('created_at', { ascending: false }).limit(300)
      if (error) throw error
      return (data as Notification[]).filter(n=>n.type!=='nobet'||role==='brans'||role==='rehber')
    },
  })
  const mark = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const all = q.data ?? []
  const types = [...new Set(all.map((n) => n.type ?? 'diger'))]
  const list = all.filter((n) => (only === 'all' || !n.read_at) && (type === 'all' || (n.type ?? 'diger') === type))
  // Tek tür süzülürken toplama yapılmaz: o türün bildirimleri tek tek listelenir
  const gunler = bildirimGrupla(list, todayISO(), type === 'all')
  const [acik, setAcik] = useState<ReadonlySet<string>>(new Set())
  const cevir = (k: string) =>
    setAcik((s) => {
      const y = new Set(s)
      if (!y.delete(k)) y.add(k)
      return y
    })
  const unread = all.filter((n) => !n.read_at)
  const sayac = useOkunmamisSayisi(profile?.id, role)
  const okunmamis = Math.max(sayac.data ?? 0, unread.length)
  const hepsi = useMutation({ mutationFn: hepsiniOkunduYap, onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }) })

  const ac = (n: Notification) => {
    if (!n.read_at) mark.mutate([n.id])
    openN(n)
  }

  return (
    <>
      <div className="head a">
        <h1 className="hd">Bildirimler</h1>
        <button className="btn head-tam" disabled={!okunmamis || hepsi.isPending} onClick={() => hepsi.mutate()}>
          <Icon name="check" size={16} /> Tümünü okundu işaretle
        </button>
      </div>
      <div className="btns a" style={{ ['--d' as string]: 1, alignItems: 'flex-end' }}>
        <Seg
          label="Okunma"
          value={only}
          onChange={setOnly}
          options={[
            ['all', 'Tümü'],
            ['unread', `Okunmamış (${okunmamis})`],
          ]}
        />
        <label className="field" style={{ minWidth: 200 }}>
          <select aria-label="Bildirim türü" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">Bütün türler</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {ntype(t).label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className="card a" style={{ ['--d' as string]: 2, overflow: 'hidden' }} aria-label="Bildirim listesi">
        {q.isError && !q.data ? (
          <VeriDurumu sorgular={[q]} padding={16} />
        ) : list.length ? (
          gunler.map((g) => (
            <div key={g.gun} role="group" aria-label={g.baslik}>
              <h2 className="bgun">{g.baslik}</h2>
              {g.gruplar.map((gr) => {
                if (gr.ogeler.length === 1) return <Satir key={gr.anahtar} n={gr.ogeler[0]!} onAc={ac} />
                const okunmamisN = gr.ogeler.filter((n) => !n.read_at)
                const a = acik.has(gr.anahtar)
                return (
                  <div key={gr.anahtar} data-testid="bildirim-grubu">
                    <button className={`nitem ${okunmamisN.length ? 'unread' : ''}`} aria-expanded={a} onClick={() => cevir(gr.anahtar)}>
                      <span className="nitem-s">
                        <Icon name={ntype(gr.tur).icon} size={18} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b style={{ display: 'block', fontSize: 14 }}>
                          {ntype(gr.tur).label} · {gr.ogeler.length} bildirim
                        </b>
                        {!a && <span className="nitem-ozet">{gr.ogeler[0]!.text}</span>}
                        <span className="m" style={{ fontSize: 12 }}>
                          {okunmamisN.length > 0 && `${okunmamisN.length} okunmamış · `}
                          {a ? 'Kapat ▴' : 'Tümünü aç ▾'}
                        </span>
                      </span>
                    </button>
                    {a && (
                      <div className="nitem-ic">
                        {gr.ogeler.map((n) => (
                          <Satir key={n.id} n={n} onAc={ac} />
                        ))}
                        {okunmamisN.length > 0 && (
                          <button className="btn ghost sm" style={{ margin: 8, minHeight: 44 }} disabled={mark.isPending} onClick={() => mark.mutate(okunmamisN.map((n) => n.id))}>
                            <Icon name="check" size={14} /> Bu {okunmamisN.length} bildirimi okundu yap
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))
        ) : (
          <div className="empty" style={{ margin: 16 }}>
            {q.isLoading ? 'Yükleniyor…' : 'Bu süzgeçte bildirim yok.'}
          </div>
        )}
      </section>
    </>
  )
}

function Satir({ n, onAc }: { n: Notification; onAc: (n: Notification) => void }) {
  return (
    <button className={`nitem ${n.read_at ? '' : 'unread'}`} onClick={() => onAc(n)} data-testid="notification">
      <span className="nitem-s">
        <Icon name={ntype(n.type).icon} size={18} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 14 }}>{n.text}</span>
        <span className="m" style={{ fontSize: 12 }}>
          {ntype(n.type).label} · {ago(n.created_at)}
        </span>
      </span>
    </button>
  )
}
export { NTYPES }
