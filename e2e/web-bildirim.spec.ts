// Web bildirimi (0108): girişte izin penceresi, "Bildirim almak istiyorum" düğmesi, Hesap ayarları, çıkış ve bildirime
// dokununca açılış. Gerçek push servisi (FCM/Apple) yerine sahte servis: tarayıcının aboneliği ona yönlendirilir, gelen
// şifreli içerik çözülüp telefona gidecek başlık / metin doğrulanır.
import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { DEMO, login, logout, service } from './helpers'
import { sahteAbonelik, sahtePushBaslat, type SahteAbonelik } from '../tests/sahte-push'

let push: Awaited<ReturnType<typeof sahtePushBaslat>>
const svc = service()
const kimlik = async (email: string) => (await svc.from('profiles').select('id').eq('email', email).single()).data!.id as string
const abonelikler = async (uid: string) => (await svc.from('push_abonelikler').select('endpoint, cihaz').eq('user_id', uid)).data ?? []

test.beforeAll(async () => {
  push = await sahtePushBaslat()
})
test.afterAll(async () => {
  await push?.kapat()
})

/**
 * Tarayıcıyı bildirim testine hazırlar: test bayrağı (otomatik testte pencere varsayılan kapalı), izin davranışı ve
 * PushManager.subscribe'ın sahte servise yönlenen bir abonelik vermesi (başsız Chromium'un gerçek push servisi yok).
 */
async function hazirla(context: BrowserContext, page: Page, a: SahteAbonelik, izin: 'granted' | 'denied' = 'granted') {
  await page.addInitScript(
    ({ endpoint, p256dh, auth, izin }) => {
      localStorage.setItem('bk.bildirim.test', '1')
      let durum: NotificationPermission = (sessionStorage.getItem('bk.test.izin') as NotificationPermission) || 'default'
      Object.defineProperty(Notification, 'permission', { get: () => durum, configurable: true })
      Notification.requestPermission = async () => {
        durum = izin
        sessionStorage.setItem('bk.test.izin', izin)
        return izin
      }
      const b = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)).buffer
      const KEY = 'bk.test.abonelik'
      const yap = (anahtar: ArrayBuffer | null) => ({
        endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: anahtar },
        getKey: (n: string) => (n === 'p256dh' ? b(p256dh) : b(auth)),
        toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }),
        unsubscribe: async () => {
          localStorage.removeItem(KEY)
          return true
        },
      })
      PushManager.prototype.subscribe = async function (o?: PushSubscriptionOptionsInit) {
        const k = o?.applicationServerKey as Uint8Array
        localStorage.setItem(KEY, btoa(String.fromCharCode(...new Uint8Array(k))))
        return yap(k.buffer as ArrayBuffer) as unknown as PushSubscription
      }
      PushManager.prototype.getSubscription = async function () {
        const s = localStorage.getItem(KEY)
        return s ? (yap(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer) as unknown as PushSubscription) : null
      }
    },
    { endpoint: a.endpoint, p256dh: a.p256dh, auth: a.auth, izin },
  )
  push.ekle(a)
  void context
}

test.describe('Web bildirimi', () => {
  test('otomatik testlerde (bayraksız) pencere ve düğme çıkmaz — diğer testler etkilenmez', async ({ page }) => {
    await login(page, ...DEMO.veli)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.waitForTimeout(3000)
    await expect(page.getByTestId('bildirim-izni')).toHaveCount(0)
    await expect(page.getByTestId('bildirim-dugmesi')).toHaveCount(0)
  })

  test('veli: girişte pencere çıkar, "Bildirimleri aç" ile abone olunur; bildirim cihaza gider, dokununca ilgili ekran açılır', async ({ context, page }) => {
    const veli = await kimlik(DEMO.veli[0])
    await svc.from('push_abonelikler').delete().eq('user_id', veli)
    const a = sahteAbonelik()
    await hazirla(context, page, a)
    await login(page, ...DEMO.veli)
    const p = page.getByTestId('bildirim-izni')
    await expect(p).toBeVisible({ timeout: 15_000 })
    await expect(p.getByRole('heading', { name: 'Bildirimleri açalım mı?' })).toBeVisible()
    await expect(p).toContainText('bilgisayarınıza anında gelsin') // veliye "siz"; masaüstü → bilgisayar
    await p.getByRole('button', { name: 'Bildirimleri aç' }).click()
    await expect(page.getByText('Bildirimler açıldı. Artık bilgisayarınıza gelecek.')).toBeVisible()
    await expect(p).toHaveCount(0)
    await expect(page.getByTestId('bildirim-dugmesi')).toHaveCount(0)
    await expect.poll(async () => (await abonelikler(veli)).map((x) => x.endpoint)).toEqual([a.endpoint])

    // Sunucuda bildirim oluşur → telefona (sahte servise) şifreli gider
    const { data } = await svc.from('notifications').insert({ user_id: veli, text: 'Yarın: Matematik 1. yazılı.', link: { page: 'takvim' } }).select('id').single()
    const id = data!.id as string
    await push.bekle(() => push.gelen.some((g) => g.icerik?.id === id))
    expect(push.gelen.find((g) => g.icerik?.id === id)!.icerik).toEqual({ id, baslik: 'Genel', govde: 'Yarın: Matematik 1. yazılı.', url: `/?bildirim=${id}` })

    // Bildirime dokunma: arka plan betiği /?bildirim=<id> açar → takvim açılır, bildirim okundu olur
    await page.goto(`/?bildirim=${id}`)
    await expect(page).toHaveURL(/\/takvim/)
    await expect.poll(async () => (await svc.from('notifications').select('read_at').eq('id', id).single()).data?.read_at).not.toBeNull()

    // Pencere bir daha çıkmaz
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.waitForTimeout(3000)
    await expect(page.getByTestId('bildirim-izni')).toHaveCount(0)

    // Çıkış: bu tarayıcının aboneliği silinir (ortak bilgisayar)
    await logout(page)
    await expect.poll(async () => (await abonelikler(veli)).length).toBe(0)

    // Aynı kişi yeniden girince sessizce yeniden abone olunur (izin ve tercih duruyor)
    await login(page, ...DEMO.veli)
    await expect.poll(async () => (await abonelikler(veli)).length, { timeout: 15_000 }).toBe(1)
    await expect(page.getByTestId('bildirim-izni')).toHaveCount(0)
    await svc.from('push_abonelikler').delete().eq('user_id', veli)
  })

  test('öğretmen: "Şimdi değil" → zilin solunda düğme kalır; düğmeyle açılır; Hesap ayarlarından kapatılır', async ({ context, page }) => {
    const ogr = await kimlik(DEMO.matematik[0])
    await svc.from('push_abonelikler').delete().eq('user_id', ogr)
    const a = sahteAbonelik()
    await hazirla(context, page, a)
    await login(page, ...DEMO.matematik)
    const p = page.getByTestId('bildirim-izni')
    await expect(p).toBeVisible({ timeout: 15_000 })
    await expect(p).toContainText('bilgisayarına anında gelsin') // öğretmene "sen"
    await p.getByRole('button', { name: 'Şimdi değil' }).click()
    await expect(p).toHaveCount(0)
    const dugme = page.getByRole('button', { name: 'Bildirim almak istiyorum' })
    await expect(dugme).toBeVisible()
    await expect(dugme).toContainText('Bildirim almak istiyorum') // geniş ekranda yazılı
    // Zilin hemen solunda
    const [db, zb] = await Promise.all([dugme.boundingBox(), page.getByRole('button', { name: /^Bildirimler/ }).boundingBox()])
    expect(db!.x + db!.width).toBeLessThanOrEqual(zb!.x)

    await page.reload()
    await expect(dugme).toBeVisible()
    await page.waitForTimeout(2500)
    await expect(p).toHaveCount(0) // pencere bir kez sorulur

    await dugme.click()
    await expect(page.getByText('Bildirimler açıldı.')).toBeVisible()
    await expect(dugme).toHaveCount(0)
    await expect.poll(async () => (await abonelikler(ogr)).length).toBe(1)

    await page.goto('/hesap-ayarlari')
    const kart = page.getByTestId('bildirim-ayar')
    await expect(kart.getByTestId('bildirim-ayar-durum')).toContainText('Bildirimler bu bilgisayara anında geliyor.')
    await kart.getByRole('button', { name: 'Bu bilgisayarda kapat' }).click()
    await expect(page.getByText('Bu bilgisayar artık bildirim almayacak.')).toBeVisible()
    await expect.poll(async () => (await abonelikler(ogr)).length).toBe(0)
    // Bilerek kapattı: üst çubuk düğmesi geri gelmez, ayarlardan yeniden açılabilir
    await expect(page.getByTestId('bildirim-dugmesi')).toHaveCount(0)
    await expect(kart.getByRole('button', { name: 'Bildirimleri aç' })).toBeVisible()
  })

  test('telefonda düğme yalnız simge (44px), üst çubuk taşmaz', async ({ context, page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await hazirla(context, page, sahteAbonelik())
    await login(page, ...DEMO.rehber)
    const p = page.getByTestId('bildirim-izni')
    await expect(p).toBeVisible({ timeout: 15_000 })
    // Telefonda butonlar alt alta, tam genişlik
    const [ac, sd] = await Promise.all([p.getByRole('button', { name: 'Bildirimleri aç' }).boundingBox(), p.getByRole('button', { name: 'Şimdi değil' }).boundingBox()])
    expect(ac!.width).toBeGreaterThan(300)
    expect(ac!.y).toBeLessThan(sd!.y)
    await p.getByRole('button', { name: 'Şimdi değil' }).click()
    const dugme = page.getByTestId('bildirim-dugmesi')
    await expect(dugme).toBeVisible()
    await expect(dugme.locator('.bzn-dugme-yazi')).toBeHidden()
    const b = (await dugme.boundingBox())!
    expect(Math.round(b.width)).toBeGreaterThanOrEqual(44)
    expect(Math.round(b.height)).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const ust = (await page.locator('header.top').boundingBox())!
    expect(b.x + b.width).toBeLessThanOrEqual(ust.x + ust.width)
  })

  test('izin reddedilirse nasıl açılacağı anlatılır', async ({ context, page }) => {
    await hazirla(context, page, sahteAbonelik(), 'denied')
    await login(page, ...DEMO.ogrenci)
    const p = page.getByTestId('bildirim-izni')
    await expect(p).toBeVisible({ timeout: 15_000 })
    await p.getByRole('button', { name: 'Bildirimleri aç' }).click()
    const y = page.getByTestId('bildirim-yardim')
    await expect(y.getByRole('heading', { name: 'Bildirim izni kapalı' })).toBeVisible()
    await expect(y).toContainText('Bildirimler')
    await y.getByRole('button', { name: 'Tamam' }).click()
    // Düğme durur; dokununca yine yardım açılır (izin tarayıcıda kapalı)
    await page.getByTestId('bildirim-dugmesi').click()
    await expect(page.getByTestId('bildirim-yardim')).toBeVisible()
  })
})

test.describe('iPhone (Safari, ana ekrana eklenmemiş)', () => {
  test.use({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    viewport: { width: 390, height: 844 },
  })
  test('pencere önce ana ekrana eklemeyi anlatır', async ({ context, page }) => {
    await hazirla(context, page, sahteAbonelik())
    await login(page, ...DEMO.veli)
    const p = page.getByTestId('bildirim-izni')
    await expect(p).toBeVisible({ timeout: 15_000 })
    await expect(p.getByRole('heading', { name: 'Bildirim için önce ana ekrana ekleyin' })).toBeVisible()
    await expect(p).toContainText('Ana Ekrana Ekle')
    await expect(p).toContainText('telefonunuza anında gelir')
    await p.getByRole('button', { name: 'Tamam' }).click()
    await page.getByTestId('bildirim-dugmesi').click()
    await expect(page.getByTestId('bildirim-yardim').getByRole('heading', { name: 'Önce ana ekrana ekleyin' })).toBeVisible()
  })
})
