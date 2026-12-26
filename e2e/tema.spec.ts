import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { createClient } from '@supabase/supabase-js'
import { DEMO, login, logout, service, shot } from './helpers'

// Görünüm teması: profil menüsünden seçilir, anında uygulanır, profile kaydedilir; başka kişiyi etkilemez.
// Giriş animasyonu ortasında renkler yarı saydam ölçülmesin
test.use({ reducedMotion: 'reduce' })

const TEMALAR = [['defter', 'Okul Defteri'], ['gece', 'Gece Mavisi'], ['uzay', 'Uzay Üssü'], ['sakura', 'Sakura'], ['bogaz', 'İstanbul Boğazı'], ['cam', 'Sıvı Cam'], ['buyucu', 'Büyücü Okulu'], ['yuzuk', 'Yüzük Yolculuğu'],
  ['blok', 'Blok Dünya'], ['sarikirmizi', 'Sarı Kırmızı'], ['sarilacivert', 'Sarı Lacivert'], ['siyahbeyaz', 'Siyah Beyaz'], ['bordomavi', 'Bordo Mavi']] as const

/** Seçicinin yaptığı gibi temayı anında uygular, hesaba kaydetmez (sayfa başına bir açılışla bütün temalar ölçülür). */
async function temaDene(page: Page, id: string) {
  await page.evaluate((t) => window.dispatchEvent(new CustomEvent('bk-tema', { detail: t })), id)
  await expect(page.locator('html')).toHaveAttribute('data-skin', id)
  await page.waitForTimeout(250) // süs dosyası ve yazı tipi
}

async function temaSec(page: Page, ad: string) {
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await page.getByRole('button', { name: /^Temalar/ }).click()
  await page.getByRole('radio', { name: ad, exact: true }).click()
  await page.keyboard.press('Escape')
}

async function kontrast(page: Page, etiket: string) {
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect.soft(bad.map((v) => `${etiket}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([])
}

test.afterAll(async () => {
  const svc = service()
  await svc.from('profiles').update({ tema: null }).in('email', [DEMO.ogrenci[0], DEMO.rehber[0]])
})

test('tema seçimi: varsayılan Buluş Küre, seçim kaydedilir, yenilemede ve yeni girişte kalır', async ({ page }) => {
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-skin')
  await temaSec(page, 'Gece Mavisi')
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'gece')
  // Temanın yazı tipi uygulamanın kendi sunucusundan yüklenir (CSP font-src 'self')
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.replace(/["']/g, '') === 'Playfair Display' && f.status === 'loaded'))).toBe(true)
  await expect.poll(async () => (await service().from('profiles').select('tema').eq('email', DEMO.ogrenci[0]).single()).data?.tema).toBe('gece')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'gece')
  // Başka kişi bu cihazda girince kendi teması (varsayılan) gelir
  await logout(page)
  await login(page, ...DEMO.rehber)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-skin')
  await logout(page)
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'gece')
  // Buluş Küre'ye dönünce öznitelik kalkar ve profil boşalır
  await temaSec(page, 'Buluş Küre')
  await expect(page.locator('html')).not.toHaveAttribute('data-skin')
  await expect.poll(async () => (await service().from('profiles').select('tema').eq('email', DEMO.ogrenci[0]).single()).data?.tema ?? null).toBeNull()
})

test('resimli tema: resim ve süsler yalnız seçilince iner, sahne yalnız Ana sayfada; menü uzunsa resim yazıya binmez', async ({ page }) => {
  const inen: string[] = []
  page.on('request', (r) => { if (!r.url().includes('?import') && /tema\/|bogaz|buyucu|yuzuk|blok|sarikirmizi|sarilacivert|siyahbeyaz|bordomavi/.test(r.url())) inen.push(r.url()) })
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await page.waitForTimeout(500)
  // Temayı seçmemiş kişi hiçbir tema dosyası indirmez
  expect(inen.filter((u) => /\.(webp|svg)|styles\/tema\//.test(u))).toEqual([])
  await temaSec(page, 'Sarı Kırmızı')
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'sarikirmizi')
  await expect.poll(() => inen.some((u) => /sarikirmizi(?!-kucuk)[^/]*\.webp/.test(u))).toBe(true)
  expect(inen.some((u) => /(bordomavi|buyucu)(?!-kucuk)[^/]*\.webp/.test(u))).toBe(false)
  const sahne = () => page.locator('main.view').evaluate((m) => getComputedStyle(m, '::before').backgroundImage)
  await expect.poll(sahne).toContain('sarikirmizi')
  await expect.poll(async () => (await service().from('profiles').select('tema').eq('email', DEMO.ogrenci[0]).single()).data?.tema).toBe('sarikirmizi')
  // Alçak pencere: menü sığmıyorsa resim yer kaplamaz, menü maddelerini kapatmaz
  await page.setViewportSize({ width: 1280, height: 420 })
  expect(await page.locator('nav.side').evaluate((n) => parseFloat(getComputedStyle(n, '::after').height))).toBeLessThan(5)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/ozet')
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'sarikirmizi')
  expect(await sahne()).toBe('none')
  await temaSec(page, 'Buluş Küre')
  await expect(page.locator('html')).not.toHaveAttribute('data-skin')
})

test('her temada öğrenci ekranları okunur (kontrast) ve hata yok', async ({ page }) => {
  test.setTimeout(300_000) // 13 tema × birkaç ekran
  const hatalar: string[] = []
  page.on('pageerror', (e) => hatalar.push(e.message))
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  for (const yol of ['/panel', '/ozet', '/gorevler', '/takvim', '/raporlar']) {
    await page.goto(yol)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await page.waitForTimeout(500)
    for (const [id] of TEMALAR) {
      await temaDene(page, id)
      if (yol === '/panel') await shot(page, `tema-${id}-ana`, false)
      await kontrast(page, `${id} ${yol}`)
    }
  }
  expect(hatalar).toEqual([])
})

test('her temada rehber öğretmen ekranları okunur (tablolar, sınıf analizi)', async ({ page }) => {
  test.setTimeout(300_000) // 13 tema × birkaç ekran
  const hatalar: string[] = []
  page.on('pageerror', (e) => hatalar.push(e.message))
  await login(page, ...DEMO.rehber)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  for (const yol of ['/ogrenciler', '/denemeler', '/siniflar']) {
    await page.goto(yol)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await page.waitForTimeout(500)
    for (const [id] of TEMALAR) {
      await temaDene(page, id)
      if (yol === '/siniflar') await shot(page, `tema-${id}-siniflar`, false)
      await kontrast(page, `${id} ${yol}`)
    }
  }
  expect(hatalar).toEqual([])
})

test('Uzay Üssü giriş ekranı süsü görünür ve form okunur; cihazdaki son tema girişte uygulanır', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('bk-tema', 'uzay'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'uzay')
  await expect(page.locator('.login-art .tema-sus')).toBeVisible()
  await page.waitForTimeout(300)
  await shot(page, 'tema-uzay-giris', false)
  await kontrast(page, 'uzay giriş')
  await page.evaluate(() => localStorage.removeItem('bk-tema'))
})

test('Sakura giriş ekranı: güneş ve süzülen yapraklar görünür, form okunur', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('bk-tema', 'sakura'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'sakura')
  await expect(page.locator('.login-art .tema-sus')).toBeVisible()
  await expect(page.locator('.login-art .tema-sus i')).toHaveCount(12)
  await expect(page.locator('.login-art .tema-sus i').first()).toBeVisible()
  await kontrast(page, 'sakura giriş')
  await page.evaluate(() => localStorage.removeItem('bk-tema'))
})

test('kaldırılan temayı seçmiş kişi en yakın temayla açılır (koyu → Gece Mavisi, açık → Buluş Küre)', async ({ page }) => {
  await service().from('profiles').update({ tema: 'neon' }).eq('email', DEMO.ogrenci[0])
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'gece')
  await logout(page)
  await service().from('profiles').update({ tema: 'kutup' }).eq('email', DEMO.ogrenci[0])
  await login(page, ...DEMO.ogrenci)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-skin')
  // Seçicide 14 tema var
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await page.getByRole('button', { name: /^Temalar/ }).click()
  await expect(page.getByRole('radiogroup', { name: 'Temalar' }).getByRole('radio')).toHaveCount(14)
  await page.keyboard.press('Escape')
  await service().from('profiles').update({ tema: null }).eq('email', DEMO.ogrenci[0])
})

test('tema yalnız geçerli biçimde ve yalnız kendi profiline kaydedilir', async () => {
  await service().from('profiles').update({ tema: null }).in('email', [DEMO.ogrenci[0], DEMO.rehber[0]])
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  await c.auth.signInWithPassword({ email: DEMO.ogrenci[0], password: DEMO.ogrenci[1] })
  const kotu = await c.rpc('tema_kaydet', { p_tema: "x'; drop table profiles;--" })
  expect(kotu.error?.message).toMatch(/Geçersiz tema/)
  expect((await c.rpc('tema_kaydet', { p_tema: 'defter' })).error).toBeNull()
  const svc = service()
  const { data } = await svc.from('profiles').select('email, tema').in('email', [DEMO.ogrenci[0], DEMO.rehber[0]])
  expect(Object.fromEntries((data ?? []).map((r) => [r.email, r.tema]))).toEqual({ [DEMO.ogrenci[0]]: 'defter', [DEMO.rehber[0]]: null })
  // Oturumsuz çağrı reddedilir
  const anon = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  expect((await anon.rpc('tema_kaydet', { p_tema: 'gece' })).error).not.toBeNull()
  await c.rpc('tema_kaydet', { p_tema: null })
})
