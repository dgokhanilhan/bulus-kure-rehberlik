import { tazelik } from '@/lib/tazelik'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { parcaYenile } from '@/lib/parcaYenile'
import { hataBildir } from '@/lib/hataKaydi'
import { AuthProvider } from '@/auth/AuthProvider'
import { ToastProvider } from '@/components/Toast'
import { ReportProvider } from '@/components/RaporAc'
import App from './App'
import { TemaUygulayici } from '@/components/Tema'
import { Kar } from '@/components/Kar'
import { initSentry } from '@/lib/sentry'
import { MOBIL } from '@/lib/platform'
import { adrestenBildirimiAl } from '@/lib/webBildirim'
// Yazı tipleri uygulamayla birlikte sunulur (Google'a istek gitmez; yalnız Latin + Türkçe karakter alt kümeleri).
import '@fontsource/fraunces/latin-500.css'
import '@fontsource/fraunces/latin-ext-500.css'
import '@fontsource/fraunces/latin-600.css'
import '@fontsource/fraunces/latin-ext-600.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-ext-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-ext-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-ext-600.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-ext-500.css'
import './styles/app.css'

initSentry()
// Telefondaki bildirime dokunarak açıldıysa (/?bildirim=…) kimlik saklanır; giriş sonrası ilgili ekran açılır
adrestenBildirimiAl()
if (MOBIL) void import('@/lib/mobil').then((m) => m.initMobil())

declare global {
  interface Window {
    __bkBooted?: boolean
    /** Yeni yayından sonra eksik sayfa parçası için yenileme başladı: hata ekranı ve hata kaydı yok */
    __bkYenileniyor?: boolean
  }
}
// Yeni yayından sonra açık sekmede eski bir sayfa parçası (lazy chunk) bulunamazsa bir kez yenile.
// Bayrak açılıştan 10 sn sonra silinir: açılışta hemen düşen bir parça sonsuz yenileme döngüsüne sokmaz.
const RETRY = 'bk.parca-yeniden'
// preventDefault yapılmaz: yapılırsa import boş döner ve yenileme bitene kadar sayfa "boş parça" ile çizilip çöker.
// Hata sınırı yenileme sürerken "Yeni sürüm yükleniyor…" gösterir; bu durum hata olarak kaydedilmez.
// Parça önbelleği atlanarak yeniden indirilir: sunucu eksik parça yerine index.html döndürdüyse tarayıcı onu saklar.
window.addEventListener('vite:preloadError', (e) => {
  // İnternet yokken yenilemek uygulamayı kapatır (tarayıcının hata sayfası): hata sınırı uyarır, uygulama açık kalır
  if (!navigator.onLine) return
  try {
    if (sessionStorage.getItem(RETRY)) return
    sessionStorage.setItem(RETRY, '1')
  } catch {
    return
  }
  void parcaYenile((e as Event & { payload?: unknown }).payload)
})

// Kullanıcının karşılaştığı hatalar sunucuya kaydedilir (Yönetim → Hata kayıtları; kişisel veri yok)
window.addEventListener('error', (e) => hataBildir('js', e.error ?? e.message))
window.addEventListener('unhandledrejection', (e) => hataBildir('promise', e.reason))
const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: tazelik } },
  // Düşen veri sorgusu (yetki, zaman aşımı, ağ): hangi sorgu olduğu ilk anahtarla birlikte kaydedilir
  queryCache: new QueryCache({ onError: (e, q) => hataBildir('veri', e, String(q.queryKey[0] ?? '')) }),
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <TemaUygulayici />
            <Kar />
            <ReportProvider>
              <App />
            </ReportProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

// Uygulama açıldı: açılış bekçisi (public/boot-check.js) devreden çıkar; yenileme bayrakları sonra temizlenir.
window.__bkBooted = true
setTimeout(() => {
  try {
    sessionStorage.removeItem('bk.acilis-yeniden')
    sessionStorage.removeItem(RETRY)
  } catch {
    /* özel pencere: yok say */
  }
}, 10_000)
