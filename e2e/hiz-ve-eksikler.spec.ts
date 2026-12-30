// 30 Aralık incelemesi: taşan telefon menüsü, "kayıt yok" sanılan sunucu hatası, çevrimdışı sayfa geçişi, telefonda gelişim grafiği,
// rehberin gelecek program listesi ve yeniden indirme tasarrufu.
import { test, expect, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { DEMO, ELIF, login, loginAdmin, menuSayfa, resetAdminMfa, service, shot } from './helpers'

/** Oturum kurulmadan adres değiştirilirse giriş yarım kalır. */
const gir = async (page: Page, kim: readonly [string, string]) => {
  await login(page, ...kim)
  await expect(page.getByRole('heading', { name: /^Merhaba|^Bugün/ }).first()).toBeVisible()
}
const TEL = { width: 390, height: 667 }

test('yönetici telefonda "Daha" menüsünün bütün sayfalarına ulaşır', async ({ page }) => {
  await resetAdminMfa()
  await loginAdmin(page)
  await page.setViewportSize(TEL)
  await page.getByRole('button', { name: /^Daha/ }).click()
  const sayfalar = page.getByRole('menu', { name: 'Diğer sayfalar' })
  await expect(sayfalar).toBeVisible()
  await page.waitForTimeout(400) // açılış canlandırması
  expect((await sayfalar.boundingBox())!.y, 'menü üst çubuğun altında kalır').toBeGreaterThanOrEqual(56)
  const ilk = sayfalar.getByRole('menuitem').first()
  await ilk.scrollIntoViewIfNeeded()
  await shot(page, 'daha-menusu', false)
  await ilk.click()
  await expect(sayfalar).toHaveCount(0)
})

test('veli: sunucu hatası "kayıt yok" gibi görünmez; tekrar deneyince gelir', async ({ page }) => {
  await gir(page, DEMO.veli)
  let bozuk = true
  for (const t of ['tasks', 'school_meals', 'meals', 'timetable'])
    await page.route(`**/rest/v1/${t}?*`, (r) => (bozuk ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"deneme hatası"}' }) : r.continue()))
  await page.goto('/gorevler')
  await expect(page.getByTestId('veri-hatasi')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('veri-seridi'), 'sayfa kendi hatasını gösteriyorsa şerit tekrarlamaz').toBeHidden()
  await page.goto('/okul')
  await expect(page.getByTestId('veri-seridi')).toContainText('Boş görünen bölümler dolu olabilir; bağlantınızı kontrol edip tekrar deneyin.', { timeout: 15_000 })
  await shot(page, 'veri-seridi', false)
  bozuk = false
  await page.getByTestId('veri-seridi').getByRole('button', { name: 'Tekrar dene' }).click()
  await expect(page.getByTestId('veri-seridi')).toHaveCount(0)
  await expect(page.getByTestId('today-lesson').or(page.getByText('Bugün okul yok.')).first()).toBeVisible()
})

test('bağlantı kesikken açılmamış sayfaya dokunmak uygulamayı kapatmaz', async ({ page, context }) => {
  await gir(page, DEMO.veli)
  await expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()
  await page.waitForTimeout(1500)
  await context.setOffline(true)
  await menuSayfa(page, 'Takvim')
  await expect(page.getByTestId('sayfa-hatasi')).toContainText('İnternet bağlantısı yok.')
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await context.setOffline(false)
  await page.getByTestId('sayfa-hatasi').getByRole('button', { name: 'Tekrar dene' }).click()
  await expect(page.getByRole('heading', { name: /Takvim/ }).first()).toBeVisible()
})

test('telefonda gelişim grafiğinde en son deneme açılışta görünür', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await gir(page, DEMO.ogrenci)
  await page.goto('/ozet')
  const son = page.getByLabel('LGS gelişimi').locator('text.lbl').filter({ hasText: 'TG-5' })
  await expect(son).toBeVisible()
  const kart = (await page.getByLabel('LGS gelişimi').boundingBox())!
  await expect.poll(async () => { const b = (await son.boundingBox())!; return b.x + b.width <= kart.x + kart.width }).toBe(true)
  await shot(page, 'gelisim-telefon')
})

test('rehber gelecek haftanın taslağını haftalık programlar listesinde görür', async ({ page }) => {
  const svc = service()
  const temizle = () => svc.from('haftalik_program').delete().eq('student_id', ELIF)
  await temizle()
  const gun = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  // Kayıt damgası oturumdan gelir: rehber hesabıyla eklenir
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  await c.auth.signInWithPassword({ email: DEMO.rehber[0], password: DEMO.rehber[1] })
  for (const n of [-1, 6]) {
    const { error } = await c.rpc('haftalik_program_kaydet', { p_student: ELIF, p_baslangic: gun(n), p_gun_sayisi: 7, p_aciklama: null, p_isler: [{ gun: gun(n), ders: 'Matematik', konu: 'Deneme işi', soru: 10 }] })
    expect(error).toBeNull()
  }
  try {
    await gir(page, DEMO.rehber)
    await page.goto('/ogrenciler?gorunum=haftalik-program')
    await expect(page.getByLabel('Bu hafta programları').getByTestId('hp-takip')).toHaveCount(1)
    const yakin = page.getByLabel('Yaklaşan programları').getByTestId('hp-takip')
    await expect(yakin).toContainText('Elif Yıldız')
    await expect(yakin).toContainText('başlıyor')
    await expect(yakin).toContainText('Taslak')
    await shot(page, 'haftalik-yaklasan', false)
  } finally {
    await temizle()
  }
})

test('ana sayfaya hemen dönünce az önce gelen veri yeniden indirilmez', async ({ page }) => {
  await gir(page, DEMO.veli)
  await expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await menuSayfa(page, 'Takvim')
  await page.waitForLoadState('networkidle')
  const istek: string[] = []
  page.on('request', (r) => { if (r.method() === 'GET' && r.url().includes('/rest/v1/')) istek.push(r.url().split('/rest/v1/')[1]!.slice(0, 60)) })
  await page.goBack()
  await expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()
  await page.waitForTimeout(1500)
  expect(istek.length, `eskiden 11-17 istek: ${istek.join(' · ')}`).toBeLessThanOrEqual(3)
})
