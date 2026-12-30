import { SchoolAppearance } from '@/pages/OkulKontrolleri'
import { IzinliSayfalarCtx } from '@/lib/izinliSayfalar'
import { SekmeSimgesi } from '@/components/SekmeSimgesi'
import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { gateOf, useAuth } from '@/auth/AuthProvider'
import { navItems, yoklamaEkle, type PageId } from '@/lib/roles'
import { AppShell, KurumUyariPage, PendingPage, TopBar } from '@/components/Shell'
import AuthPage from '@/pages/AuthPage'
import MfaPage from '@/pages/MfaPage'
import { ConsentPage, RolePickPage, SetPasswordPage, StudentPickPage } from '@/pages/HesapPages'
import { useToast } from '@/components/Toast'
import { supabase } from '@/lib/supabase'
import { guvenOku, oturumKarari } from '@/lib/guvenilirCihaz'
import { useFamilyTracks, useModules, useSettings, useYoklamaMenusu } from '@/lib/data'
import { ayarOkuyucu, menuAyarla } from '@/lib/ayarlar'
import { analizAyarla } from '@/lib/analiz'

// Sayfalar ihtiyaç anında yüklenir (ilk açılış hızlı; Lighthouse).
const OnaylarPage = lazy(() => import('@/pages/OnaylarPage'))
const YonetimPage = lazy(() => import('@/pages/YonetimPage'))
const IletisimPage = lazy(() => import('@/pages/IletisimPage'))
const DuyurularPage = lazy(() => import('@/pages/IletisimPage').then((m) => ({ default: m.DuyurularPage })))
const GaleriPage = lazy(() => import('@/pages/GaleriPage'))
const OdevlerPage = lazy(() => import('@/pages/OdevlerPage'))
const NobetTakipPage = lazy(() => import('@/pages/NobetTakipPage'))
const panel = () => import('@/pages/PanelPage')
const PanelPage = lazy(panel)
const TakvimPage = lazy(() => import('@/pages/TakvimPage'))
const BildirimlerPage = lazy(() => import('@/pages/BildirimlerPage'))
const BugunPage = lazy(() => import('@/pages/BugunPage'))
const GozetmenPage = lazy(() => import('@/pages/GozetmenPage')) // bağımsız modül (0048), yalnız yönetici
const EtutPage = lazy(() => import('@/pages/EtutPage')) // Cumartesi etütleri (0051)
const QuizPage = lazy(() => import('@/pages/QuizPage')) // Quiz sonuçları (0131)
const ServisPage = lazy(() => import('@/pages/ServisPage')) // Servis yoklaması (0124)
const OgretmenlerOdasi = lazy(() => import('@/pages/OgretmenlerOdasi')) // Öğretmenler Odası (0068)
const DenemelerPage = lazy(() => import('@/pages/DenemelerPage'))
const BbtsPage = lazy(() => import('@/pages/BbtsPage')) // 0110: Branş Başarı Takip Sistemi, yalnız yönetici
const SiniflarPage = lazy(() => import('@/pages/SiniflarPage'))
const HesapAyarlari = lazy(() => import('@/pages/HesapAyarlari'))
const AyarlarPage = lazy(() => import('@/pages/AyarlarPage'))
const EtkinlikGunlugu = lazy(() => import('@/pages/EtkinlikGunlugu')) // 0100: yalnız etkinlik_yetki'deki yönetici
const TahtaOnay = lazy(() => import('@/pages/TahtaOnay')) // 0102: tahta yoklamasını telefondan onay (/t/<kod>)
const OgrenciDavetKayit = lazy(() => import('@/pages/OgrenciDavetKayit')) // 0127: öğrenciye özel kayıt bağlantısı (/o/<kod>), giriş gerekmez
const VeliDavetKayit = lazy(() => import('@/pages/VeliDavetKayit')) // 0103: veli davet kodu (/v/<kod>), giriş gerekmez
const KvkkPage = lazy(() => import('@/pages/KvkkPage'))
const AcikRizaPage = lazy(() => import('@/pages/AcikRizaPage'))
const BurslulukBasvuru = lazy(() => import('@/pages/BurslulukBasvuru'))
const BurslulukGiris = lazy(() => import('@/pages/BurslulukGiris')) // 0111: sınav günü girişi (/bursluluk-giris?k=<kod>), okul görevlisi
const OgrencilerPage = lazy(() => import('@/pages/OgrencilerPage'))
const BransTakipOgretmen = lazy(() => import('./pages/BransTakipPage').then((m) => ({ default: m.BransTakipOgretmen })))
const BransTakipAile = lazy(() => import('./pages/BransTakipPage').then((m) => ({ default: m.BransTakipAile })))
const OgrenciPage = lazy(() => import('@/pages/OgrenciPage'))
const fam = () => import('@/pages/FamilyPages')
const OzetPage = lazy(() => fam().then((m) => ({ default: m.OzetPage })))
const OkulPage = lazy(() => fam().then((m) => ({ default: m.OkulPage })))
const GorevlerPage = lazy(() => fam().then((m) => ({ default: m.GorevlerPage })))
const GorusmelerPage = lazy(() => fam().then((m) => ({ default: m.GorusmelerPage })))
const AileRaporlar = lazy(() => fam().then((m) => ({ default: m.RaporlarPage })))
const RaporMerkezi = lazy(() => import('@/pages/RaporMerkezi'))
/** Raporlar: veli / öğrenci kendi raporlarını, öğretmenler rapor merkezini görür (aynı adres, rol göre sayfa). */
function RaporlarPage() {
  const { role } = useAuth()
  return role === 'veli' || role === 'ogrenci' ? <AileRaporlar /> : <RaporMerkezi />
}
const YoklamaPage = lazy(() => import('@/pages/YoklamaPage')) // Seçilen yöneticinin menüsündeki Yoklama (0142)
const HaftalikProgramPage = lazy(() => import('@/pages/HaftalikProgramPage'))
const HedefimPage = lazy(() => fam().then((m) => ({ default: m.HedefimPage })))
const Wait = () => (
  <p className="m" style={{ padding: 20 }}>
    <span className="spinner" aria-hidden="true" /> Yükleniyor…
  </p>
)

const PAGES: Record<PageId, JSX.Element> = {
  'nobet-takip': <NobetTakipPage />,
  bugun: <BugunPage />,
  ogrenciler: <OgrencilerPage />,
  denemeler: <DenemelerPage />,
  siniflar: <SiniflarPage />,
  onaylar: <OnaylarPage />,
  yonetim: <YonetimPage />,
  iletisim: <IletisimPage />,
  duyurular: <DuyurularPage />,
  galeri: <GaleriPage />,
  odevler: <OdevlerPage />,
  panel: <PanelPage />,
  takvim: <TakvimPage />,
  bildirimler: <BildirimlerPage />,
  ozet: <OzetPage />,
  okul: <OkulPage />,
  gorevler: <GorevlerPage />,
  raporlar: <RaporlarPage />,
  gorusmeler: <GorusmelerPage />,
  gozetmen: <GozetmenPage />,
  etut: <EtutPage />,
  servis: <ServisPage />,
  quizler: <QuizPage />,
  'ogretmenler-odasi': <OgretmenlerOdasi />,
  hedefim: <HedefimPage />,
  'haftalik-program': <HaftalikProgramPage />,
  yoklama: <YoklamaPage />,
  bbts: <BbtsPage />,
}

export default function App() {
  const auth = useAuth()
  const gate = gateOf(auth)
  const loc = useLocation()
  const toast = useToast()
  // Oturum süresi (lib/guvenilirCihaz): güvenilen cihazda kod doğrulamasından 30 gün; güvenilmeyen cihazda yönetici 8 saat.
  // Yalnız bu cihazdan çıkılır: süresi dolan bir cihaz kişinin diğer cihazlarındaki oturumu kapatmaz.
  const uid = auth.session?.user.id
  const lastSignIn = auth.session?.user.last_sign_in_at
  const yonetici = auth.roles.includes('admin')
  // Ana sayfa, kişinin bilgileri beklenirken indirilmeye başlar (indirilemezse sayfa açılırken yeniden denenir)
  useEffect(() => {
    if (uid && /^\/(panel)?$/.test(window.location.pathname)) void panel().catch(() => {})
  }, [uid])
  const { mfaAt } = auth
  useEffect(() => {
    if (!uid) return
    const check = () => {
      const karar = oturumKarari({ yonetici, guven: guvenOku(uid), mfaAt, girisAt: Date.parse(lastSignIn ?? '') || null, now: Date.now() })
      if (!karar.kapat) return
      supabase.auth.signOut({ scope: 'local' })
      toast(
        karar.neden === 'guven'
          ? 'Bu cihazdaki 30 günlük güven süresi doldu. Güvenlik için yeniden giriş gerekiyor.'
          : 'Güvenlik için yönetici oturumu 8 saatte kapanır. Yeniden giriş yap.',
        'lock',
      )
    }
    check()
    const i = setInterval(check, 60_000)
    return () => clearInterval(i)
  }, [uid, yonetici, mfaAt, lastSignIn, toast])
  if (loc.pathname === '/bursluluk')
    return (
      <>
        <TopBar />
        <Suspense fallback={<Wait />}>
          <BurslulukBasvuru />
        </Suspense>
      </>
    )
  // 0111: düzenleyen kurumun (ör. kurs) başvuru adresi — okul markası yerine kurumun adı ve logosu sayfanın içinde
  const bursAdres = /^\/bursluluk\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(loc.pathname)?.[1]
  if (bursAdres)
    return (
      <Suspense fallback={<Wait />}>
        <BurslulukBasvuru page={bursAdres} />
      </Suspense>
    )
  if (loc.pathname === '/acik-riza')
    return (
      <>
        <TopBar />
        <Suspense fallback={<Wait />}>
          <AcikRizaPage />
        </Suspense>
      </>
    )
  if (loc.pathname.startsWith('/o/'))
    return (
      <Suspense fallback={<Wait />}>
        <Routes>
          <Route path="/o/:kod" element={<OgrenciDavetKayit />} />
        </Routes>
      </Suspense>
    )
  if (loc.pathname === '/v' || loc.pathname.startsWith('/v/'))
    return (
      <Suspense fallback={<Wait />}>
        <Routes>
          <Route path="/v/:kod?" element={<VeliDavetKayit />} />
        </Routes>
      </Suspense>
    )
  if (loc.pathname === '/kvkk')
    return (
      <>
        <TopBar />
        <Suspense fallback={<Wait />}>
          <KvkkPage />
        </Suspense>
      </>
    )
  return (
    <>
      <SchoolAppearance />
      <SekmeSimgesi />
      {/* S1: girişte üst çubuk yok; okul adı formun başında tek yerde */}
      {gate !== 'login' && <TopBar />}
      {gate === 'loading' && (
        <main className="view" aria-busy="true" style={{ alignItems: 'center', paddingTop: 80 }}>
          <span className="spinner" aria-label="Yükleniyor" />
        </main>
      )}
      {gate === 'login' && <AuthPage />}
      {gate === 'kurum' && <KurumUyariPage />}
      {gate === 'password' && <SetPasswordPage />}
      {gate === 'consent' && <ConsentPage />}
      {gate === 'mfa' && <MfaPage />}
      {gate === 'pending' && <PendingPage />}
      {gate === 'rol' && <RolePickPage />}
      {gate === 'cocuk' && <StudentPickPage />}
      {gate === 'app' && <RoleRoutes />}
    </>
  )
}

/** Rol bazlı yönlendirme: menüde olmayan sayfaya gidilirse rolün ilk sayfasına döner. */
function RoleRoutes() {
  const { role, session } = useAuth()
  const yokMenu = useYoklamaMenusu()
  const loc = useLocation()
  const mods = useModules()
  const settings = useSettings()
  const fam = useFamilyTracks(role === 'veli' || role === 'ogrenci')
  const allowed = yoklamaEkle(menuAyarla(navItems(role!, mods, fam), role!, ayarOkuyucu(settings.data)), role!, mods, !!session && !!yokMenu.data?.includes(session.user.id)).map((n) => n.id)
  const home = `/${allowed[0]}`
  // Modül ayarları yüklenmeden yönlendirme kararı verilmez (varsayılanı kapalı modülün sayfasına doğrudan gelen ana sayfaya atılmasın)
  analizAyarla({ tekrarEsik: ayarOkuyucu(settings.data).num('analiz.tekrar_esik') })
  if (settings.isLoading || (yokMenu.isLoading && loc.pathname === '/yoklama')) return <Wait />
  // Menü dışında herkese açık yollar da bağlantı denetiminde izinli sayılır
  const izinli = [...allowed, 'bildirimler', 'hesap-ayarlari', ...(allowed.includes('duyurular') ? ['iletisim'] : []), ...(role === 'admin' ? ['ayarlar', 'etkinlik'] : []), ...((role === 'veli' || role === 'ogrenci') && mods.lgs ? ['brans-takip'] : []), 't', ...(role === 'admin' || role === 'rehber' || role === 'brans' ? ['bursluluk-giris'] : [])]
  return (
    <IzinliSayfalarCtx.Provider value={izinli}>
    <Routes>
      <Route element={<AppShell />}>
        {allowed.map((id) => (
          <Route key={id} path={id} element={<Suspense fallback={<Wait />}>{PAGES[id]}</Suspense>} />
        ))}
        {allowed.includes('ogrenciler') && (
          <Route
            path="ogrenciler/:sid"
            element={
              <Suspense fallback={<Wait />}>
                <OgrenciPage />
              </Suspense>
            }
          />
        )}
        {allowed.includes('ogrenciler') && mods.lgs && (
          <Route
            path="ogrenciler/:sid/brans"
            element={
              <Suspense fallback={<Wait />}>
                <BransTakipOgretmen />
              </Suspense>
            }
          />
        )}
        {(role === 'veli' || role === 'ogrenci') && mods.lgs && (
          <Route
            path="brans-takip"
            element={
              <Suspense fallback={<Wait />}>
                <BransTakipAile />
              </Suspense>
            }
          />
        )}
        {/* Öğrenci mesajlaşmaz: eski /iletisim (duyurular) bağlantısı /duyurular'a */}
        {!allowed.includes('iletisim') && allowed.includes('duyurular') && <Route path="iletisim" element={<Navigate to="/duyurular" replace />} />}
        <Route
          path="bildirimler"
          element={
            <Suspense fallback={<Wait />}>
              <BildirimlerPage />
            </Suspense>
          }
        />
        <Route
          path="hesap-ayarlari"
          element={
            <Suspense fallback={<Wait />}>
              <HesapAyarlari />
            </Suspense>
          }
        />
        {/* Tahtadaki QR: her rol açabilir, onay yetkisini sunucu denetler (öğretmen / yönetici) */}
        <Route
          path="t/:kod"
          element={
            <Suspense fallback={<Wait />}>
              <TahtaOnay />
            </Suspense>
          }
        />
        {/* Bursluluk giriş belgesindeki QR: yetkiyi sunucu denetler (okulun öğretmeni / yöneticisi) */}
        {(role === 'admin' || role === 'rehber' || role === 'brans') && (
          <Route
            path="bursluluk-giris"
            element={
              <Suspense fallback={<Wait />}>
                <BurslulukGiris />
              </Suspense>
            }
          />
        )}
        {role === 'admin' && (
          <Route
            path="ayarlar"
            element={
              <Suspense fallback={<Wait />}>
                <AyarlarPage />
              </Suspense>
            }
          />
        )}
        {role === 'admin' && (
          <Route
            path="etkinlik"
            element={
              <Suspense fallback={<Wait />}>
                <EtkinlikGunlugu />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
    </IzinliSayfalarCtx.Provider>
  )
}
