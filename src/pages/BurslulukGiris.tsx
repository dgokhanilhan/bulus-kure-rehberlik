// Bursluluk sınav günü girişi (0111): giriş belgesindeki karekod /bursluluk-giris?k=<kod> adresini açar.
// Okulun öğretmeni ya da yöneticisi telefonla okutur; giriş sunucuda (sch_checkin) işlenir, ikinci okutma ilk saati değiştirmez.
// Kod elle de yazılabilir (karekodu okunamayan belge için). Yönetim ekranındaki "Sınav günü" sekmesi de aynı kutuyu kullanır.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Icon } from '@/components/Icon'

interface Sonuc {
  id?: string
  error?: string
  student_name?: string
  grade?: number
  exam?: string
  hall?: string | null
  session?: { name: string | null; date: string; starts_at: string; ends_at: string } | null
  checked_in_at?: string | null
  first?: boolean
  today?: boolean
}
const saat = (t: string) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })

export function GirisKutusu({ initial = '', onDone }: { initial?: string; onDone?: () => void }) {
  const [code, setCode] = useState(initial)
  const [r, setR] = useState<(Sonuc & { code: string; again: boolean }) | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const ran = useRef(false)

  async function run(c: string) {
    if (c.replace(/[^A-Za-z0-9]/g, '').length < 10) return setR({ error: 'Takip kodunu öneki ile yaz (ör. KK-7K4P-92MX).', code: c, again: false })
    setBusy(true)
    const { data, error } = await supabase.rpc('sch_checkin', { p_code: c })
    setBusy(false)
    const d = (data ?? {}) as Sonuc
    const again = !!d.checked_in_at && d.first === false
    setR({ ...(error ? { error: error.message } : d), code: c.toUpperCase(), again })
    setCode('')
    onDone?.()
    input.current?.focus()
  }
  useEffect(() => {
    if (initial && !ran.current) {
      ran.current = true
      void run(initial)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])
  const submit = (e: FormEvent) => (e.preventDefault(), void run(code))
  const ok = r && !r.error

  return (
    <div className="stack" style={{ gap: 12 }}>
      {r && (
        <section
          className="card a"
          aria-label="Giriş sonucu"
          aria-live="polite"
          style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 6, borderColor: ok ? 'var(--primary)' : 'var(--signal)', borderWidth: 2 }}
        >
          <span className={`chip ${ok ? (r.again ? 'gold' : 'up') : 'down'}`} style={{ alignSelf: 'flex-start' }}>
            <Icon name={ok ? 'check' : 'warn'} size={14} stroke={2.4} /> {ok ? (r.again ? `Daha önce giriş yaptı · ${saat(r.checked_in_at!)}` : 'Giriş kaydedildi') : 'Giriş yapılamadı'}
          </span>
          {r.student_name && (
            <b style={{ fontSize: 22 }}>
              {r.student_name} · {r.grade}. sınıf
            </b>
          )}
          {ok && (
            <>
              <span style={{ fontSize: 18 }}>
                Salon: <b>{r.hall ?? 'atanmadı'}</b>
              </span>
              <span className="m" style={{ fontSize: 14 }}>
                {r.exam}
                {r.session ? ` · ${r.session.starts_at.slice(0, 5)}${r.session.name ? ` · ${r.session.name}` : ''}` : ''}
              </span>
              {r.today === false && <span className="err">Dikkat: bu öğrencinin seansı bugün değil.</span>}
            </>
          )}
          {r.error && <span style={{ fontSize: 15 }}>{r.error}</span>}
          <span className="m mono" style={{ fontSize: 12 }}>
            {r.code}
          </span>
        </section>
      )}
      <form className="card" style={{ padding: 16, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }} onSubmit={submit} noValidate aria-label="Kodla giriş">
        <label className="field" htmlFor="gCode" style={{ flex: 1, minWidth: 200 }}>
          Takip kodu
          <input ref={input} id="gCode" className="mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="KK-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" maxLength={20} />
        </label>
        <button className="btn pri" type="submit" disabled={busy || !code} style={{ minHeight: 46 }}>
          {busy && <span className="spinner" aria-hidden="true" />} Girişi kaydet
        </button>
      </form>
    </div>
  )
}

export default function BurslulukGiris() {
  const [sp] = useSearchParams()
  return (
    <main className="view" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="stack a" style={{ gap: 4 }}>
        <span className="m">Bursluluk</span>
        <h1 className="hd">Sınav günü girişi</h1>
        <span className="m" style={{ fontSize: 13 }}>
          Giriş belgesindeki karekodu telefonun kamerasıyla okut ya da takip kodunu yaz.
        </span>
      </div>
      <GirisKutusu initial={sp.get('k') ?? ''} />
    </main>
  )
}
