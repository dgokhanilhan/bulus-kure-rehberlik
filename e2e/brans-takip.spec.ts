// Branş Bazlı Takip: rehber bütün dersleri, öğretmen yalnız kendi branşını, veli ve öğrenci yalnız kendi gelişimini görür; PDF iner.
import { test, expect, type Page } from '@playwright/test'
import { DEMO, login, menu, service, shot } from './helpers'

async function elif() {
  const svc = service()
  return (await svc.from('profiles').select('student_id').eq('email', DEMO.ogrenci[0]).single()).data!.student_id as string
}
const tasma = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

test('rehber: bütün dersler, ders seçimi, PDF, telefon', async ({ page }) => {
  const sid = await elif()
  await login(page, ...DEMO.rehber)
  await expect(menu(page).first()).toBeVisible()
  await page.goto(`/ogrenciler/${sid}`)
  await page.getByRole('link', { name: 'Branş Bazlı Takip' }).click()
  await expect(page.getByRole('heading', { name: 'Branş Bazlı Takip' })).toBeVisible()
  const kartlar = page.getByTestId('brans-kart')
  await expect(kartlar).toHaveCount(6)
  const detay = page.getByTestId('brans-detay')
  await expect(detay.getByRole('heading', { name: 'Matematik' })).toBeVisible()
  await shot(page, 'brans-takip')
  const inen = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PDF indir' }).click()
  const dosya = await inen
  expect(dosya.suggestedFilename()).toMatch(/^Brans-Takip_.*matematik\.pdf$/i)
  await dosya.saveAs('e2e-artifacts/brans-takip.pdf')
  await kartlar.filter({ hasText: 'İngilizce' }).click()
  await expect(detay.getByRole('heading', { name: 'İngilizce' })).toBeVisible()
  await page.emulateMedia({ colorScheme: 'dark' })
  await shot(page, 'brans-takip-koyu')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await tasma(page)).toBeLessThanOrEqual(1)
  await shot(page, 'brans-takip-telefon')
  await page.goto(`/ogrenciler/${sid}`)
  await expect(page.getByRole('link', { name: 'Branş Bazlı Takip' })).toBeVisible()
  expect(await tasma(page)).toBeLessThanOrEqual(1)
  await shot(page, 'brans-takip-ogrenci-telefon', false)
})

test('matematik öğretmeni yalnız Matematik görür', async ({ page }) => {
  const sid = await elif()
  await login(page, ...DEMO.matematik)
  await expect(menu(page).first()).toBeVisible()
  await page.goto(`/ogrenciler/${sid}`)
  await page.getByRole('link', { name: 'Branş Bazlı Takip' }).click()
  await expect(page.getByTestId('brans-detay').getByRole('heading', { name: 'Matematik' })).toBeVisible()
  await expect(page.getByText('Yalnız kendi branşın: Matematik.')).toBeVisible()
  await expect(page.getByTestId('brans-kart')).toHaveCount(0)
  await expect(page.getByText('Fen Bilimleri')).toHaveCount(0)
})

for (const kim of ['veli', 'ogrenci'] as const)
  test(`${kim}: ana sayfadan kendi gelişimine gider; öğretmen adresi açılmaz`, async ({ page }) => {
    const sid = await elif()
    await login(page, DEMO[kim][0], DEMO[kim][1])
    await page.getByRole('link', { name: /Branş Bazlı Takip/ }).click()
    await expect(page).toHaveURL(/\/brans-takip$/)
    await expect(page.getByTestId('brans-kart')).toHaveCount(6)
    await expect(page.getByTestId('brans-detay')).not.toContainText(/sıralama|sınıf ortalaması/i)
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await tasma(page)).toBeLessThanOrEqual(1)
    await page.goto(`/ogrenciler/${sid}/brans`)
    await expect(page).not.toHaveURL(/ogrenciler/)
  })
