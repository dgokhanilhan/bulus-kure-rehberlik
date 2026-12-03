import {createClient} from '@supabase/supabase-js'
import {changeOwnPassword} from '@/lib/accountSecurity'
import {readPreference,writePreference} from '@/lib/preferences'
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import MfaPage from './MfaPage'
import { Modal } from '@/components/Modal'
import { KvkkBasvuruFormu } from '@/components/Kvkk'
import { TahtaPinKarti } from '@/components/AkilliTahta'
import { MOBIL } from '@/lib/platform'
import { BildirimAyarKarti } from '@/components/BildirimIzni'
import { GUVEN_GUN, guvenKaydet, guvenOku, guvenSil } from '@/lib/guvenilirCihaz'
export default function HesapAyarlari() {
  const { session, roles, aal, role, mfaAt, signOut } = useAuth(),
    qc = useQueryClient()
  const uid = session!.user.id
  const [theme, setTheme] = useState(() => readPreference(uid,'theme') || 'school')
  const [text, setText] = useState(() => readPreference(uid,'text') || 'school')
  const [factors, setFactors] = useState<{ id: string; status: string }[] | null>(null)
  const [setup, setSetup] = useState(false),
    [disable, setDisable] = useState(false),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  const [currentPassword, setCurrentPassword] = useState(''),
    [password, setPassword] = useState(''),
    [confirmPassword, setConfirmPassword] = useState(''),
    [email, setEmail] = useState(''),
    [nonce, setNonce] = useState(''),
    [accountMessage, setAccountMessage] = useState('')
  const admin = roles.includes('admin')
  const [guven, setGuven] = useState(() => guvenOku(uid))
  const [herYerden, setHerYerden] = useState(false)
  // Veliye "siz" diye hitap edilir (öğretmen/öğrenci "sen")
  const h = (sen: string, siz: string) => (role === 'veli' ? siz : sen)
  async function changePassword() {
    setAccountMessage('')
    if (password.length < 10 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^a-zA-Z0-9]/.test(password))
      return setAccountMessage('Şifre en az 10 karakter; büyük/küçük harf, rakam ve özel karakter içermeli.')
    if (password !== confirmPassword) return setAccountMessage('Yeni şifreler aynı değil.')
    if (!currentPassword) return setAccountMessage(h('Mevcut şifreni yaz.', 'Mevcut şifrenizi yazın.'))
    setBusy(true)
    const verifier=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
    const { error } = await changeOwnPassword(supabase,verifier,currentPassword,password,nonce.trim()||undefined)
    setBusy(false)
    if (error)
      return setAccountMessage(
        error.code === 'reauthentication_needed'
          ? h('E-posta doğrulama kodu gönderip kodu girerek tekrar dene.', 'E-posta doğrulama kodu gönderip kodu girerek tekrar deneyin.')
          : h('Şifre değiştirilemedi. Mevcut şifreni ve güvenlik kodunu kontrol et.', 'Şifre değiştirilemedi. Mevcut şifrenizi ve güvenlik kodunu kontrol edin.'),
      )
    setCurrentPassword('')
    setPassword('')
    setConfirmPassword('')
    setNonce('')
    setAccountMessage(h('Şifren güncellendi.', 'Şifreniz güncellendi.'))
  }
  async function sendCode() {
    setBusy(true)
    const { error } = await supabase.auth.reauthenticate()
    setBusy(false)
    setAccountMessage(error ? h('Kod gönderilemedi. Biraz sonra tekrar dene.', 'Kod gönderilemedi. Biraz sonra tekrar deneyin.') : h('Doğrulama kodu e-posta adresine gönderildi.', 'Doğrulama kodu e-posta adresinize gönderildi.'))
  }
  async function changeEmail() {
    setAccountMessage('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setAccountMessage(h('Geçerli bir e-posta adresi yaz.', 'Geçerli bir e-posta adresi yazın.'))
    if (email.trim().toLowerCase() === session!.user.email?.toLowerCase()) return setAccountMessage(h('Yeni adres mevcut adresinle aynı.', 'Yeni adres mevcut adresinizle aynı.'))
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: window.location.origin + '/hesap-ayarlari' })
    setBusy(false)
    setAccountMessage(
      error
        ? h('E-posta değişikliği başlatılamadı. Adresi kontrol edip tekrar dene.', 'E-posta değişikliği başlatılamadı. Adresi kontrol edip tekrar deneyin.')
        : h('E-posta değişikliği için doğrulama bağlantısı gönderildi. Gelen kutularını kontrol edip bağlantıları onayla.', 'E-posta değişikliği için doğrulama bağlantısı gönderildi. Gelen kutularınızı kontrol edip bağlantıları onaylayın.'),
    )
    if (!error) setEmail('')
  }

  async function load() {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) setErr('Doğrulama bilgisi alınamadı.')
    else setFactors(data.totp)
  }
  useEffect(() => {
    void load()
  }, [uid, aal])
  useEffect(() => {
    if (aal === 'aal2') setSetup(false)
  }, [aal])
  function preference(key:'theme'|'text',value:string){writePreference(uid,key,value)}
  async function remove() {
    setBusy(true)
    setErr('')
    for (const f of factors ?? []) {
      if (f.status !== 'verified') continue
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
      if (error) {
        setErr(h('Doğrulama kapatılamadı. Güncel Authenticator koduyla tekrar giriş yap.', 'Doğrulama kapatılamadı. Güncel Authenticator koduyla tekrar giriş yapın.'))
        setBusy(false)
        return
      }
    }
    setBusy(false)
    setDisable(false)
    await qc.invalidateQueries({ queryKey: ['me'] })
    await load()
  }
  const enabled = factors?.some((f) => f.status === 'verified')
  return (
    <div className="stack">
      {/* Sayfa başlığı kalıbı; giriş animasyonu yok (tema değişince başlık soluk yakalanmasın) */}
      <div className="head sayfa-basligi">
        <div className="sb-metin">
          <h1 className="hd">Hesap ayarları</h1>
        </div>
      </div>
      {/* S48: bölümler solda küçük menü; geniş ekranda yapışkan, telefonda yatay şerit */}
      <div className="hesap">
      <nav className="hesap-menu" aria-label="Hesap bölümleri">
        {[
          ['h-gorunum', 'Görünüm'],
          ['h-guvenlik', 'Güvenlik'],
          ...(!MOBIL ? [['h-bildirim', 'Bildirimler']] : []),
          ...(roles.includes('ogretmen') || admin ? [['h-tahta', 'Akıllı tahta']] : []),
          ['h-sifre', 'Şifre ve e-posta'],
          ['h-kvkk', 'KVKK'],
        ].map(([id, ad]) => (
          <button key={id} type="button" onClick={() => document.getElementById(id!)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}>
            {ad}
          </button>
        ))}
      </nav>
      <div className="stack hesap-icerik">
      <section className="card stack" style={{ padding: 20 }} id="h-gorunum">
        <h2>Görünüm</h2>
        <p className="m">{h('Bu tercihler yalnız bu tarayıcıdaki kendi hesabın için geçerlidir.', 'Bu tercihler yalnız bu tarayıcıdaki kendi hesabınız için geçerlidir.')}</p>
        <label className="field">
          Tema
          <select aria-label="Tema"
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value)
              preference('theme', e.target.value)
            }}
          >
            <option value="school">Okulun varsayılanı</option>
            <option value="auto">Cihazın ayarı</option>
            <option value="light">Gündüz modu</option>
            <option value="dark">Gece modu</option>
          </select>
        </label>
        <label className="field">
          Yazı boyutu
          <select aria-label="Yazı boyutu"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              preference('text', e.target.value)
            }}
          >
            <option value="school">Okulun varsayılanı</option>
            <option value="normal">Normal</option>
            <option value="buyuk">Büyük</option>
          </select>
        </label>
      </section>
      <section className="card stack" style={{ padding: 20 }} id="h-guvenlik">
        <h2>İki faktörlü doğrulama</h2>
        <p>
          {h('Girişte şifrene ek olarak telefonundaki', 'Girişte şifrenize ek olarak telefonunuzdaki')} Authenticator uygulamasından kod istenir. Yönetici hesaplarında zorunludur; diğer hesaplarda isteğe bağlıdır.
        </p>
        <p>{h('Telefonunu değiştirmeden önce hesabına erişebildiğinden emin ol. Telefonuna erişemiyorsan okul yönetimiyle iletişime geç.', 'Telefonunuzu değiştirmeden önce hesabınıza erişebildiğinizden emin olun. Telefonunuza erişemiyorsanız okul yönetimiyle iletişime geçin.')}</p>
        {factors === null ? (
          <p>Yükleniyor…</p>
        ) : (
          <>
            <b>{enabled ? 'Aktif' : 'Kapalı'}</b>
            {!enabled ? (
              <button className="btn pri" onClick={() => setSetup(true)}>
                Authenticator ile etkinleştir
              </button>
            ) : admin ? (
              <p className="m">Yönetici rolü nedeniyle kapatılamaz.</p>
            ) : (
              <button className="btn" onClick={() => setDisable(true)}>
                İki faktörlü doğrulamayı kapat
              </button>
            )}
          </>
        )}
        {err && (
          <p role="alert" className="err">
            {err}
          </p>
        )}
      </section>
      {enabled && aal === 'aal2' && (
        <section className="card stack" style={{ padding: 20 }} aria-labelledby="guvenBaslik">
          <h2 id="guvenBaslik">Bu cihaz</h2>
          {guven ? (
            <>
              <p data-testid="guven-durum">
                Bu cihaz <b>{new Date(guven.until).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</b> tarihine kadar güvenilir.
                {h(' Bu tarihe kadar açtığında oturumun açık olur, kod sorulmaz.', ' Bu tarihe kadar açtığınızda oturumunuz açık olur, kod sorulmaz.')}
              </p>
              <button className="btn" onClick={() => (guvenSil(), setGuven(null))}>
                Bu cihazın güvenini kaldır
              </button>
            </>
          ) : (
            <>
              <p data-testid="guven-durum">
                {h(
                  `Bu cihaz güvenilir olarak işaretli değil.${admin ? ' Yönetici oturumu 8 saat sonra kapanır.' : ''} Kendi telefonun ya da bilgisayarınsa ${GUVEN_GUN} gün güvenebilirsin; süre son kod girişinden sayılır.`,
                  `Bu cihaz güvenilir olarak işaretli değil. Kendi telefonunuz ya da bilgisayarınızsa ${GUVEN_GUN} gün güvenebilirsiniz; süre son kod girişinden sayılır.`,
                )}
              </p>
              <button className="btn pri" onClick={() => (guvenKaydet(uid, mfaAt), setGuven(guvenOku(uid)))}>
                Bu cihaza {GUVEN_GUN} gün güven
              </button>
            </>
          )}
          <p className="m">
            {h(
              'Telefonunu kaybettiysen ya da ortak bir bilgisayarda oturumu açık unuttuysan tüm cihazlardan çıkış yap: bütün oturumlar kapanır, güvenler biter.',
              'Telefonunuzu kaybettiyseniz ya da ortak bir bilgisayarda oturumu açık unuttuysanız tüm cihazlardan çıkış yapın: bütün oturumlar kapanır, güvenler biter.',
            )}
          </p>
          {herYerden ? (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn warn" onClick={() => void signOut('global')}>
                Evet, tüm cihazlardan çık
              </button>
              <button className="btn ghost" onClick={() => setHerYerden(false)}>
                Vazgeç
              </button>
            </div>
          ) : (
            <button className="btn" onClick={() => setHerYerden(true)}>
              Tüm cihazlardan çıkış yap
            </button>
          )}
        </section>
      )}
      {!MOBIL && (
        <div id="h-bildirim">
          <BildirimAyarKarti />
        </div>
      )}
      {(roles.includes('ogretmen') || admin) && (
        <div id="h-tahta">
          <TahtaPinKarti />
        </div>
      )}
      <section className="card stack" style={{ padding: 20 }} id="h-sifre">
        <h2>Şifre değiştir</h2>
        <label className="field">
          Mevcut şifre
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        </label>
        <label className="field">
          Yeni şifre
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="field">
          Yeni şifre tekrar
          <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
        </label>
        <p className="m">{h('En az 10 karakter; büyük/küçük harf, rakam ve özel karakter kullan.', 'En az 10 karakter; büyük/küçük harf, rakam ve özel karakter kullanın.')}</p>
        <label className="field">
          E-posta güvenlik kodu (istenirse)
          <input autoComplete="one-time-code" value={nonce} onChange={(e) => setNonce(e.target.value)} />
        </label>
        <button className="btn" disabled={busy} onClick={sendCode}>
          E-posta doğrulama kodu gönder
        </button>
        <button className="btn pri" disabled={busy} onClick={changePassword}>
          Şifremi değiştir
        </button>
      </section>
      <section className="card stack" style={{ padding: 20 }}>
        <h2>E-posta değiştir</h2>
        <p>Mevcut adres: {session?.user.email}</p>
        <label className="field">
          Yeni e-posta
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button className="btn pri" disabled={busy} onClick={changeEmail}>
          E-posta değişikliği için doğrulama gönder
        </button>
      </section>
      <div id="h-kvkk">
        <KvkkBasvuruFormu />
      </div>
      {accountMessage && <p role="status">{accountMessage}</p>}
      </div>
      </div>
      {setup && (
        <Modal title="Authenticator kurulumu" onClose={() => setSetup(false)}>
          <MfaPage embedded onCancel={() => setSetup(false)} />
        </Modal>
      )}
      {disable && (
        <Modal
          title="İki faktörlü doğrulamayı kapat"
          onClose={() => setDisable(false)}
          footer={
            <>
              <button className="btn" onClick={() => setDisable(false)}>
                Vazgeç
              </button>
              <button className="btn pri" disabled={busy} onClick={remove}>
                Kapat
              </button>
            </>
          }
        >
          <p>Sonraki girişlerinde yalnız e-posta ve şifre kullanacaksın.</p>
        </Modal>
      )}
    </div>
  )
}
