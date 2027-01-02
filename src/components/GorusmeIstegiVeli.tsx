// Veli: mesaj yazmadan görüşme isteme (0146). İstek rehberliğe gider; saati rehber öğretmen belirler.
import { useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { useChildContacts, useRefresh } from '@/lib/data'
import { addDays, initials, localDate, todayISO } from '@/lib/format'
import { GUN_KISA, GUN_UZUN, KONU_TR, NASIL_TR, SAAT_TR, uygunMetni, type Istek, type IstekSaat } from '@/lib/gorusmeIstegi'
import { useIstekler } from '@/lib/gorusmeIstegiData'
import type { Student } from '@/lib/types'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { useToast } from './Toast'
import { Cip } from './ui'
import './GorusmeIstegi.css'

export function Alan({ baslik, ek, children }: { baslik: string; ek?: string; children: ReactNode }) {
  return (
    <fieldset className="gi-alan">
      <legend className="gi-baslik" style={{ marginBottom: 8 }}>
        {baslik} {ek && <span className="m">{ek}</span>}
      </legend>
      {children}
    </fieldset>
  )
}

/** Çocuğun derslerine giren öğretmenler (rehber öğretmenler tek satırda "Rehberlik servisi"). */
function useOgretmenler(sid: string) {
  const c = useChildContacts(sid)
  const l = useMemo(
    () =>
      (c.data ?? [])
        .filter((x) => x.branch !== 'Rehberlik' && (x.subjects.length > 0 || x.homeroom))
        .map((x) => ({ id: x.id, ad: x.full_name, alt: x.subjects.join(', ') || 'Sınıf öğretmeni' }))
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
    [c.data],
  )
  return { l, yukleniyor: c.isLoading, hata: c.isError }
}

export function GorusmeIsteBolumu({ s }: { s: Student }) {
  const [acik, setAcik] = useState(false)
  const q = useIstekler(s.id)
  const toast = useToast()
  const refresh = useRefresh()
  const og = useOgretmenler(s.id)
  const ad = (i: Istek) => (i.teacher_id ? (og.l.find((o) => o.id === i.teacher_id)?.ad ?? 'Öğretmen') : 'Rehberlik servisi')
  const sinir = addDays(todayISO(), -30)
  // Planlanan istek aşağıdaki görüşme listesinde; geri çekilen gösterilmez
  const liste = (q.data ?? []).filter((i) => i.durum === 'bekliyor' || (i.durum === 'kapatildi' && localDate(i.created_at) >= sinir))

  async function geriCek(i: Istek) {
    const { error } = await supabase.rpc('gorusme_istegi_geri_cek', { p_id: i.id })
    if (error) return toast(error.message, 'warn')
    toast('İsteğiniz geri çekildi')
    refresh('gorusme_istegi')
  }

  return (
    <>
      <button className="btn pri a" type="button" onClick={() => setAcik(true)} style={{ alignSelf: 'flex-start' }}>
        <Icon name="cal" size={18} /> Görüşme iste
      </button>
      {q.isError && (
        <p className="err" role="alert">
          İstekleriniz okunamadı.{' '}
          <button className="btn sm" type="button" onClick={() => void q.refetch()}>
            Tekrar dene
          </button>
        </p>
      )}
      {liste.length > 0 && (
        <section className="card a" style={{ overflow: 'hidden' }} aria-labelledby="gi-b" data-testid="gorusme-istekleri">
          <h2 id="gi-b" className="gor-bolum">
            İstekleriniz
          </h2>
          {liste.map((i) => (
            <div key={i.id} className="gi-istek" data-testid="gorusme-istegi">
              <div className="kv" style={{ flexWrap: 'wrap' }}>
                <b>{ad(i)}</b>
                <Cip tur={i.durum === 'bekliyor' ? 'bilgi' : 'notr'}>{i.durum === 'bekliyor' ? 'Rehberliğin yanıtı bekleniyor' : 'Yanıtlandı'}</Cip>
              </div>
              <p className="m">
                {KONU_TR[i.konu]} · {uygunMetni(i)} · {NASIL_TR[i.nasil]}
              </p>
              {i.yanit && <p>Okulun yanıtı: {i.yanit}</p>}
              {i.durum === 'bekliyor' && (
                <button className="btn" type="button" style={{ justifySelf: 'start' }} onClick={() => void geriCek(i)}>
                  İsteği geri çek
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {acik && <IstekModal s={s} ogretmenler={og} bekleyen={(q.data ?? []).filter((i) => i.durum === 'bekliyor')} onClose={() => setAcik(false)} />}
    </>
  )
}

function IstekModal({ s, ogretmenler, bekleyen, onClose }: { s: Student; ogretmenler: ReturnType<typeof useOgretmenler>; bekleyen: Istek[]; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefresh()
  const [kim, setKim] = useState<string | null>(null)
  const [konu, setKonu] = useState<Istek['konu'] | null>(null)
  const [gunler, setGunler] = useState<number[]>([])
  const [saat, setSaat] = useState<IstekSaat | null>(null)
  const [nasil, setNasil] = useState<Istek['nasil']>('okulda')
  const [not, setNot] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const kisiler = [...ogretmenler.l, { id: 'rehberlik', ad: 'Rehberlik servisi', alt: 'Genel görüşme' }]

  async function gonder() {
    if (!kim) return setErr('Kiminle görüşmek istediğinizi seçiniz.')
    if (!konu) return setErr('Görüşmenin konusunu seçiniz.')
    if (!gunler.length) return setErr('Size uygun en az bir gün seçiniz.')
    if (!saat) return setErr('Saat aralığını seçiniz.')
    setErr(null)
    setBusy(true)
    const { error } = await supabase.rpc('gorusme_iste', {
      p_student: s.id,
      p_teacher: kim === 'rehberlik' ? null : kim,
      p_konu: konu,
      p_gunler: gunler,
      p_saat: saat,
      p_nasil: nasil,
      p_not: not.trim() || null,
    })
    setBusy(false)
    if (error) return setErr(error.message || 'İstek gönderilemedi.')
    toast('İsteğiniz rehberliğe iletildi')
    refresh('gorusme_istegi')
    onClose()
  }

  return (
    <Modal
      title="Görüşme iste"
      sub={`${s.full_name} · ${s.class_name}`}
      avatar={s.full_name}
      odakPencere
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn pri" type="button" disabled={busy} onClick={() => void gonder()}>
            {busy ? 'Gönderiliyor…' : 'İsteği gönder'}
          </button>
        </>
      }
    >
      <Alan baslik="Kiminle görüşmek istiyorsunuz?">
        {ogretmenler.yukleniyor && <p className="m">Öğretmenler yükleniyor…</p>}
        {ogretmenler.hata && <p className="err">Öğretmen listesi okunamadı. Rehberlik servisini seçebilirsiniz.</p>}
        <div className="gi-kisiler">
          {kisiler.map((k) => {
            const var_ = bekleyen.some((i) => (i.teacher_id ?? 'rehberlik') === k.id)
            return (
              <button key={k.id} type="button" className="gi-kisi" aria-pressed={kim === k.id} disabled={var_} onClick={() => setKim(k.id)}>
                <span className="av s" aria-hidden="true">
                  {initials(k.ad)}
                </span>
                <span>
                  <b>{k.ad}</b>
                  <span className="m" style={{ fontSize: 13, fontWeight: 400 }}>
                    {var_ ? 'Bekleyen isteğiniz var' : k.alt}
                  </span>
                </span>
                {kim === k.id && <span aria-hidden="true">✓</span>}
              </button>
            )
          })}
        </div>
      </Alan>
      <Alan baslik="Konu">
        <div className="gi-sec">
          {Object.entries(KONU_TR).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={konu === k} onClick={() => setKonu(k as Istek['konu'])}>
              {v}
            </button>
          ))}
        </div>
      </Alan>
      <Alan baslik="Size uygun günler" ek="(birden çok seçebilirsiniz)">
        <div className="gi-sec">
          {[1, 2, 3, 4, 5].map((g) => (
            <button key={g} type="button" aria-label={GUN_UZUN[g]} aria-pressed={gunler.includes(g)} onClick={() => setGunler((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g].sort()))}>
              {GUN_KISA[g]}
            </button>
          ))}
        </div>
      </Alan>
      <Alan baslik="Saat aralığı">
        <div className="gi-sec">
          {Object.entries(SAAT_TR).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={saat === k} onClick={() => setSaat(k as IstekSaat)}>
              {v}
            </button>
          ))}
        </div>
      </Alan>
      <Alan baslik="Nasıl görüşmek istersiniz?">
        <div className="gi-sec">
          {Object.entries(NASIL_TR).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={nasil === k} onClick={() => setNasil(k as Istek['nasil'])}>
              {v}
            </button>
          ))}
        </div>
      </Alan>
      <label className="field" htmlFor="giNot">
        Kısa not (isteğe bağlı, yalnız rehberlik görür)
        <input id="giNot" maxLength={300} value={not} placeholder="Yazmanız gerekmez" onChange={(e) => setNot(e.target.value)} />
      </label>
      {err && (
        <div className="err" role="alert">
          {err}
        </div>
      )}
      <div className="aibox">
        <Icon name="bell" size={18} />
        <span>İsteğiniz rehberliğe gider. Gün ve saat belirlenince size bildirim gelir.</span>
      </div>
    </Modal>
  )
}

