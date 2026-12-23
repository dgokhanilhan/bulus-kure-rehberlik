// Öğrencinin kendine özel kayıt bağlantısı (0127): /o/<kod>. Sayfa yalnız kısaltılmış adı ve sınıfı gösterir; ad, sınıf ve okul no
// sunucuda koddan yazılır. Okul yönetimi onaylayınca hesap açılır. Öğrenciye "sen".
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase, signupClient, SCHOOL_SLUG } from '@/lib/supabase'
import { ACIK_RIZA_VERSION, KVKK_VERSION, RIZA_ONAY } from '@/lib/kvkk'
import { useAuth } from '@/auth/AuthProvider'
import { Icon } from '@/components/Icon'
import { AuthLayout } from '@/pages/AuthPage'
import { kodTemizle, sonTarih } from '@/lib/veliDavetMetin'

type Gecerli = { gecerli: true; ad: string; sinif: string; son: string }
type Bilgi = Gecerli | { gecerli: false; neden: 'yok' | 'suresi' | 'dolu' }

const NEDEN: Record<'yok' | 'suresi' | 'dolu', string> = {
  yok: 'Bu kayıt bağlantısı bulunamadı. Bağlantının tamamını açtığından emin ol ya da okulla iletişime geç.',
  suresi: 'Bu bağlantının süresi dolmuş ya da bağlantı yenilenmiş. Yeni bağlantı için okulla iletişime geç.',
  dolu: 'Bu bağlantıyla kayıt yapılmış. Kaydolan sen değilsen okulla iletişime geç.',
}

export default function OgrenciDavetKayit() {
  const { session, profile } = useAuth()
  const nav = useNavigate()
  const kod = kodTemizle(useParams().kod ?? '')
  const bilgi = useQuery({
    queryKey: ['ogrenci_davet_bilgi', kod],
    enabled: !session,
    retry: false,
    // Kayıt bitince bağlantı "kullanılmış" olur; sekme odağında yeniden sorulup "Kaydın alındı" ekranı değişmesin
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ogrenci_davet_bilgi', { p_kod: kod })
      if (error) throw error
      return data as Bilgi
    },
  })

  let govde: JSX.Element
  if (session)
    govde = (
      <div className="stack a" role="status">
        <h2 className="vdk-baslik">Bu bağlantı yeni öğrenci hesabı içindir</h2>
        <p className="m">Şu an {profile?.full_name ?? 'bir hesapla'} giriş yapılmış. Kayıt olmak için önce çıkış yap, sonra bağlantıyı yeniden aç.</p>
        <button className="btn pri" onClick={() => nav('/')}>
          Ana sayfaya dön
        </button>
      </div>
    )
  else if (bilgi.isLoading)
    govde = (
      <p className="m">
        <span className="spinner" aria-hidden="true" /> Bağlantı kontrol ediliyor…
      </p>
    )
  else if (bilgi.isError || !bilgi.data)
    govde = (
      <p className="err" role="alert">
        Bağlantı kontrol edilemedi. İnternetini kontrol edip sayfayı yenile.
      </p>
    )
  else if (!bilgi.data.gecerli)
    govde = (
      <div className="stack a">
        <h2 className="vdk-baslik">Bağlantı kullanılamıyor</h2>
        <p className="err" role="alert">
          {NEDEN[bilgi.data.neden]}
        </p>
        <button className="btn" onClick={() => nav('/')}>
          Giriş ekranına git
        </button>
      </div>
    )
  else govde = <Form kod={kod} b={bilgi.data} />

  return <AuthLayout>{govde}</AuthLayout>
}

function Form({ kod, b }: { kod: string; b: Gecerli }) {
  const nav = useNavigate()
  const [f, setF] = useState({ email: '', pass: '', pass2: '', consent: false, riza: false })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [bitti, setBitti] = useState<null | { onay: boolean }>(null)

  async function gonder(e: FormEvent) {
    e.preventDefault()
    const h: string[] = []
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) h.push('Geçerli bir e-posta yaz.')
    if (f.pass.length < 8) h.push('Şifre en az 8 karakter olmalı.')
    else if (f.pass !== f.pass2) h.push('Şifreler aynı değil.')
    if (!f.consent) h.push('Aydınlatma Metni’ni okuduğunu belirt.')
    if (!f.riza) h.push('Açık Rıza Metni’ni onayla.')
    if (h.length) return setErr(h.join(' '))
    setErr(null)
    setBusy(true)
    const { data, error } = await signupClient().auth.signUp({
      email: f.email.trim(),
      password: f.pass,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: {
          school: SCHOOL_SLUG,
          consent_version: KVKK_VERSION,
          acik_riza_version: ACIK_RIZA_VERSION,
          // Tam ad, sınıf ve okul no sunucuda koddan yazılır
          full_name: b.ad,
          role: 'ogrenci',
          declared: { className: b.sinif, schoolNo: '' },
          ogrenci_davet: kod,
        },
      },
    })
    setBusy(false)
    if (error) {
      const m = error.message.toLowerCase()
      setErr(
        m.includes('already registered') || m.includes('already been registered')
          ? 'Bu e-posta ile zaten bir hesap var. Kendi e-postanı yaz ya da giriş yap.'
          : m.includes('password')
            ? 'Şifre en az 8 karakter olmalı.'
            : error.status === 429
              ? 'Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.'
              : 'Kayıt alınamadı. Bağlantının süresi dolmuş olabilir; okulla iletişime geç.',
      )
      return
    }
    setBitti({ onay: !data.session })
  }

  if (bitti)
    return (
      <div className="stack a" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 20 }} role="status">
        <svg width="84" height="84" viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="34" fill="var(--primary-soft)" />
          <path d="M22 37l10 10 19-21" fill="none" stroke="var(--primary)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2 className="vdk-baslik">Kaydın alındı</h2>
        <p className="m">
          {bitti.onay ? 'E-posta adresine bir doğrulama bağlantısı gönderdik; önce ona tıkla (gelmediyse gereksiz/spam klasörüne bak). ' : ''}
          Okul yönetimi onayladığında bu e-posta ve şifreyle giriş yapabilirsin; sonuçların hesabına bağlı gelir.
        </p>
        <button className="btn pri" onClick={() => nav('/')}>
          Giriş ekranına git
        </button>
      </div>
    )

  const set = (k: 'email' | 'pass' | 'pass2') => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <form className="stack a" noValidate onSubmit={gonder}>
      <h2 className="vdk-baslik">
        {b.ad} · {b.sinif} öğrenci hesabı
      </h2>
      <p className="m">
        Bu sen değilsen kayıt olma, kendi adının altındaki bağlantıyı aç. Bağlantı bir kez kullanılır ve {sonTarih(b.son)} tarihine kadar geçerli.
      </p>
      <label className="field" htmlFor="odEposta">
        E-posta
        <input id="odEposta" type="email" value={f.email} onChange={set('email')} autoComplete="email" />
      </label>
      <div className="grid2">
        <label className="field" htmlFor="odSifre">
          Şifre
          <input id="odSifre" type="password" value={f.pass} onChange={set('pass')} autoComplete="new-password" />
        </label>
        <label className="field" htmlFor="odSifre2">
          Şifre tekrar
          <input id="odSifre2" type="password" value={f.pass2} onChange={set('pass2')} autoComplete="new-password" />
        </label>
      </div>
      <div className="stack" style={{ gap: 2 }}>
        <button type="button" className="check" role="checkbox" aria-checked={f.consent} onClick={() => setF((x) => ({ ...x, consent: !x.consent }))}>
          <span className={`box ${f.consent ? 'on' : ''}`}>{f.consent && <Icon name="check" size={13} stroke={3} />}</span>
          <span style={{ flex: 1, fontSize: 14 }}>Kişisel Verilerin Korunması Hakkında Aydınlatma Metni’ni okudum ve kişisel verilerimin işlenmesi hakkında bilgi edindim.</span>
        </button>
        <a href="/kvkk" target="_blank" rel="noreferrer" style={{ fontSize: 13, marginLeft: 34 }}>
          Aydınlatma metnini oku
        </a>
        <button type="button" className="check" role="checkbox" aria-checked={f.riza} onClick={() => setF((x) => ({ ...x, riza: !x.riza }))} style={{ marginTop: 6 }}>
          <span className={`box ${f.riza ? 'on' : ''}`}>{f.riza && <Icon name="check" size={13} stroke={3} />}</span>
          <span style={{ flex: 1, fontSize: 14 }}>{RIZA_ONAY}</span>
        </button>
        <a href="/acik-riza" target="_blank" rel="noreferrer" style={{ fontSize: 13, marginLeft: 34 }}>
          Açık rıza metnini oku
        </a>
      </div>
      {err && (
        <div className="err" role="alert">
          {err}
        </div>
      )}
      <button className="btn pri" style={{ minHeight: 50, fontSize: 16 }} type="submit" disabled={busy}>
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        Hesabımı aç
      </button>
    </form>
  )
}
