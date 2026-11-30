// Bildirim kılavuzu için GERÇEK uygulama ekranları: yerel geliştirme sunucusunda demo veli hesabıyla (yalnız örnek veri)
// izin penceresi, üst çubuk düğmesi ve Hesap ayarları kartı; telefon, tablet ve bilgisayar boyutlarında.
//
//   npm run dev  (ayrı terminalde; yerel Supabase ve `npm run functions` açık)
//   node scripts/tanitim/bildirim-ekranlar.mjs          → tanitim/ekranlar/bildirim-*.png
//   BASE=http://localhost:4173 node scripts/tanitim/bildirim-ekranlar.mjs
//
// Başsız tarayıcının gerçek push servisi olmadığı için abonelik sahte bir adrese yönlendirilir; ekranlar gerçek uygulamadır.
import { mkdirSync } from 'node:fs'
import path, { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const EKRAN = join(KOK, 'tanitim', 'ekranlar')
mkdirSync(EKRAN, { recursive: true })
const BASE = process.env.BASE ?? 'http://localhost:5173'
const env = loadEnv('development', KOK, '')
const VELI = ['ayse.yildiz@ornek.com', 'Veli1234!']
const SAHTE = 'https://fcm.googleapis.com/fcm/send/kilavuz-ornek-cihaz'

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}
const CIHAZ = {
  android: { ...devices['Pixel 7'] },
  iphone: { userAgent: UA.iphone, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipad: { userAgent: UA.ipad, viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  androidTablet: { userAgent: UA.androidTablet, viewport: { width: 800, height: 1280 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  pc: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 },
}

/** Test bayrağı + izin ve abonelik taklidi (yalnız bu betikte; uygulama kodu değişmez). */
function hazirlik({ standalone, endpoint }) {
  localStorage.setItem('bk.bildirim.test', '1')
  if (standalone) Object.defineProperty(navigator, 'standalone', { get: () => true })
  let durum = sessionStorage.getItem('bk.k.izin') || 'default'
  Object.defineProperty(Notification, 'permission', { get: () => durum, configurable: true })
  Notification.requestPermission = async () => {
    durum = 'granted'
    sessionStorage.setItem('bk.k.izin', 'granted')
    return 'granted'
  }
  const yap = (k) => ({
    endpoint,
    options: { applicationServerKey: k },
    toJSON: () => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }),
    unsubscribe: async () => (localStorage.removeItem('bk.k.ab'), true),
  })
  PushManager.prototype.subscribe = async function (o) {
    localStorage.setItem('bk.k.ab', '1')
    return yap(o.applicationServerKey.buffer)
  }
  PushManager.prototype.getSubscription = async () => (localStorage.getItem('bk.k.ab') ? yap(null) : null)
}

async function sayfaAc(b, cihaz, { standalone = false } = {}) {
  const ctx = await b.newContext({ ...CIHAZ[cihaz], locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: 'light', reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  await p.addInitScript(hazirlik, { standalone, endpoint: SAHTE })
  return p
}
async function giris(p) {
  await p.goto(BASE)
  await p.getByLabel('E-posta').fill(VELI[0])
  await p.getByLabel('Şifre', { exact: true }).fill(VELI[1])
  await p.getByRole('button', { name: 'Giriş yap' }).last().click()
  await p.getByRole('navigation', { name: 'Ana menü' }).waitFor()
}
const pencere = async (p) => {
  await p.getByTestId('bildirim-izni').waitFor({ timeout: 20_000 })
  await p.waitForTimeout(700)
}
const kaydet = (p, ad, secenek = {}) => p.screenshot({ path: join(EKRAN, `bildirim-${ad}.png`), animations: 'disabled', ...secenek })

const svc = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const veliId = (await svc.from('profiles').select('id').eq('email', VELI[0]).single()).data.id
await svc.from('push_abonelikler').delete().eq('user_id', veliId)

const b = await chromium.launch()
try {
  // Giriş ekranı (telefon; çizilen tarayıcı çerçevelerinin içine)
  {
    const p = await sayfaAc(b, 'iphone')
    await p.goto(BASE)
    await p.getByLabel('E-posta').waitFor()
    await kaydet(p, 'giris-telefon')
    await p.context().close()
  }
  // İzin penceresi: her cihaz
  for (const [ad, cihaz, standalone] of [
    ['pencere-android', 'android', false],
    ['pencere-iphone', 'iphone', true],
    ['pencere-iphone-ana-ekran', 'iphone', false],
    ['pencere-ipad', 'ipad', true],
    ['pencere-android-tablet', 'androidTablet', false],
    ['pencere-pc', 'pc', false],
  ]) {
    const p = await sayfaAc(b, cihaz, { standalone })
    await giris(p)
    await pencere(p)
    await kaydet(p, ad)
    // "Şimdi değil" → üst çubuktaki düğme
    if (ad === 'pencere-android' || ad === 'pencere-pc') {
      await p.getByRole('button', { name: 'Şimdi değil' }).click()
      await p.getByTestId('bildirim-dugmesi').waitFor()
      await p.waitForTimeout(400)
      const vp = p.viewportSize()
      await kaydet(p, ad === 'pencere-pc' ? 'dugme-pc' : 'dugme-telefon', { clip: { x: 0, y: 0, width: vp.width, height: ad === 'pencere-pc' ? 140 : 160 } })
    }
    await p.context().close()
  }
  // Açıldı: bildirimler açık, Hesap ayarları kartı (telefon ve bilgisayar)
  for (const [ad, cihaz] of [
    ['ayar-telefon', 'android'],
    ['ayar-pc', 'pc'],
  ]) {
    const p = await sayfaAc(b, cihaz)
    await giris(p)
    await pencere(p)
    await p.getByRole('button', { name: 'Bildirimleri aç' }).click()
    await p.getByTestId('bildirim-izni').waitFor({ state: 'detached' })
    await p.waitForTimeout(600)
    if (ad === 'ayar-telefon') await kaydet(p, 'acildi-telefon')
    await p.goto(`${BASE}/hesap-ayarlari`)
    const kart = p.getByTestId('bildirim-ayar')
    await kart.getByText('anında geliyor').waitFor()
    await kart.scrollIntoViewIfNeeded()
    await p.waitForTimeout(300)
    await kart.screenshot({ path: join(EKRAN, `bildirim-${ad}.png`), animations: 'disabled' })
    await svc.from('push_abonelikler').delete().eq('user_id', veliId)
    await p.context().close()
  }
} finally {
  await b.close()
  await svc.from('push_abonelikler').delete().eq('user_id', veliId)
}
console.log('bildirim ekranları: tanitim/ekranlar/bildirim-*.png')
