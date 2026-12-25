// Yılbaşı kar süsü: tarih aralığında görünür, kişi kapatabilir, süre dolunca açık sayfada da kalkar; tıklamayı engellemez.
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, login, menuSayfa, shot } from './helpers'

const kar = (page: Page) => page.locator('html[data-kar]')
const denetle = async (page: Page, ad: string) => {
  await page.waitForTimeout(700)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${ad}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${ad}: yatay taşma`).toBeLessThanOrEqual(0)
  await shot(page, `kar-${ad}`, false)
}

test('telefonda veli: süs ve kutlama görünür, menüden kapatılır, seçim kalır', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00+03:00'))
  await page.goto('/')
  await expect(kar(page)).toHaveCount(1)
  await denetle(page, 'tel-giris')
  await login(page, ...DEMO.veli)
  await expect(page.getByText('Yeni yılınız kutlu olsun')).toBeVisible()
  await expect(page.getByTestId('kar-yagis')).toHaveCSS('z-index', '-1') // yazıların arkasında yağar
  await expect(page.getByTestId('kar-yagis'), 'yağış kısa sürer').toHaveCount(0, { timeout: 25_000 })
  await expect(page.locator('main .as-hero > .kar-ortu')).toHaveCount(1)
  await denetle(page, 'tel-veli')
  // Ana sayfaya dönünce yeniden yağmaz, biriken kar durur
  await menuSayfa(page, 'Ödevler')
  await expect(page.locator('.kar-ortu')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('main .as-hero > .kar-ortu')).toHaveCount(1)
  await expect(page.getByTestId('kar-yagis')).toHaveCount(0)
  await page.getByRole('button', { name: /^Profil:/ }).click()
  const sec = page.getByRole('menuitemcheckbox', { name: /Kar süsü/ })
  await expect(sec).toBeChecked()
  await shot(page, 'kar-tel-menu', false)
  await sec.click()
  await expect(kar(page)).toHaveCount(0)
  await expect(page.getByText('Yeni yılınız kutlu olsun')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()
  await expect(kar(page)).toHaveCount(0)
  await expect(page.locator('.kar-ortu, .kar-gok')).toHaveCount(0)
})

test('bilgisayarda öğretmen: menü altında manzara; 3 Ocak gecesi açık sayfada kendiliğinden kalkar', async ({ page }) => {
  await login(page, ...DEMO.matematik)
  await expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()
  await page.clock.install({ time: new Date('2027-01-03T23:58:00+03:00') })
  await page.reload()
  await expect(page.getByText('Yeni yılın kutlu olsun')).toBeVisible()
  await denetle(page, 'pc-ogretmen')
  await expect(page.locator('.side'), 'manzara menüyü kaydırılır yapmaz').not.toHaveAttribute('data-asagi')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(page.locator('.side')).not.toHaveAttribute('data-asagi')
  await page.setViewportSize({ width: 1280, height: 480 })
  expect(await page.locator('.kar-manzara').evaluate((e) => e.getBoundingClientRect().height), 'dar pencerede menüye yer bırakır').toBeLessThan(60)
  await expect(page.locator('.kar-cam')).toHaveCount(1)
  await page.clock.fastForward('03:00')
  await expect(kar(page)).toHaveCount(0)
  await expect(page.locator('.kar-ortu, .kar-gok, .kar-cam')).toHaveCount(0)
  await expect(page.getByText('Yeni yılın kutlu olsun')).toHaveCount(0)
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await expect(page.getByRole('button', { name: /^Temalar/ })).toBeVisible()
  await expect(page.getByText('Kar süsü')).toHaveCount(0)
})
