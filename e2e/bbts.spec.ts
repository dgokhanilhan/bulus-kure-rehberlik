import { test, expect } from '@playwright/test'
import { DEMO, login, loginAdmin, menu, resetAdminMfa, service } from './helpers'

// Branş Başarı Takip Sistemi (0110): yönetici Hız denemelerini kademe / ders bazında izler, kurum karnesi yükler,
// takip edilen denemeleri seçer. Yönetici dışında kimse sayfayı görmez.
const temizle = async () => {
  const { data } = await service().from('exams').select('id').in('name', ['TG-1', 'TG-2', 'TG-3', 'TG-4', 'TG-5'])
  await service().from('bbts_deneme').delete().in('exam_id', (data ?? []).map((e) => e.id))
}
test.beforeEach(temizle)
test.afterAll(temizle)

test('yönetici Hız denemelerini ders ders izler, karne yükler ve takip edilen denemeleri seçer', async ({ page }) => {
  test.setTimeout(120_000)
  await resetAdminMfa()
  await loginAdmin(page)
  await menu(page).filter({ hasText: 'BBTS' }).click()
  await expect(page.getByRole('heading', { name: 'Branş Başarı Takip Sistemi' })).toBeVisible()
  await expect(page.getByRole('button', { name: '8. sınıf' })).toHaveAttribute('aria-pressed', 'true')

  // Yalnız yayını Hız Yayınları olan denemeler (TG-2 ATA, TG-4 TÖDER değil), eskiden yeniye
  const denemeler = page.getByTestId('bbts-denemeler').locator('li')
  await expect(denemeler).toHaveCount(3)
  await expect(denemeler.locator('.bbts-deneme-ad')).toHaveText(['TG-1', 'TG-3', 'TG-5'])

  // Türkçe: okul ortalaması ve bir önceki Hız denemesine göre değişim (yükselme: ↑ + yeşil etiket)
  const tur = page.getByTestId('bbts-ders-TUR')
  await expect(tur.getByRole('heading', { name: 'Türkçe' })).toBeVisible()
  await expect(tur.locator('.bbts-son b')).toHaveText('13,14')
  await expect(tur.locator('.bbts-son .chip.up')).toHaveText('+0,87 net')
  await expect(tur.locator('tbody tr').nth(1)).toContainText('12,27')
  await expect(tur.locator('tbody tr').nth(1).locator('.chip.up')).toHaveText('+0,29 net')
  await expect(tur.getByRole('img', { name: /Türkçe başarı yüzdesi/ })).toBeVisible()
  if (process.env.BBTS_GORSEL) await page.screenshot({ path: `${process.env.BBTS_GORSEL}/bbts-1.png`, fullPage: true })

  // Kurum karnesi: tarayıcıda okunur, aynı adlı denemeyle eşleşir, Türkiye sırası eklenir
  await page.getByTestId('bbts-karne-dosya').setInputFiles('e2e/fixtures/bbts/ornek-kurum-karnesi.pdf')
  const pencere = page.getByRole('dialog', { name: 'Karne yükle' })
  await expect(pencere.getByTestId('bbts-yukle')).toContainText('TG-3 · 6 ders · kurum puanı 330,500 · Türkiye sırası 40 / 120', { timeout: 30_000 })
  await expect(pencere.getByLabel('Deneme')).toHaveValue(/.+/)
  await expect(pencere.getByLabel('Deneme').locator('option:checked')).toContainText('TG-3')
  if (process.env.BBTS_GORSEL) await page.screenshot({ path: `${process.env.BBTS_GORSEL}/bbts-2.png` })
  await pencere.getByRole('button', { name: '1 karneyi kaydet' }).click()
  await expect(page.getByText('1 karne kaydedildi.')).toBeVisible()
  await expect(pencere).toBeHidden()

  const tg3 = denemeler.nth(1)
  await expect(tg3).toContainText('Türkiye sırası40 / 120 kurum')
  await expect(tg3).toContainText('Türkiye ort. puan310,250')
  await expect(tg3).toContainText('Karne yüklü · ornek-kurum-karnesi.pdf')
  const tg3Tur = tur.locator('tbody tr').nth(1)
  await expect(tg3Tur.locator('td').nth(2)).toHaveText('12 / 120')
  // Karnedeki kurum neti sistemdekinden farklıysa ikisi de görünür (sistem verisi değişmez)
  await expect(tg3Tur).toContainText('karnede 10,00')

  // Takip: Hız denemesi çıkarılabilir, başka yayının denemesi eklenebilir
  await page.getByText('Takip edilen denemeler').click()
  // Kutu, kayıt veritabanına yazılıp liste yenilenince değişir
  await page.getByRole('checkbox', { name: 'TG-5 takipte' }).click()
  await expect(page.getByRole('checkbox', { name: 'TG-5 takipte' })).not.toBeChecked()
  await expect(denemeler.locator('.bbts-deneme-ad')).toHaveText(['TG-1', 'TG-3'])
  await page.getByRole('checkbox', { name: 'TG-2 takipte' }).click()
  await expect(page.getByRole('checkbox', { name: 'TG-2 takipte' })).toBeChecked()
  await expect(denemeler.locator('.bbts-deneme-ad')).toHaveText(['TG-1', 'TG-2', 'TG-3'])
  await page.getByLabel('TG-2 serisi').selectOption('kurumsal')
  await expect(denemeler.nth(1)).toContainText('Kurumsal')
  // Karne kaldırılınca Türkiye bilgisi gider
  await page.getByRole('button', { name: 'Karneyi kaldır' }).click()
  await expect(denemeler.nth(2)).toContainText('Karne yüklenmedi')
  await expect(denemeler.nth(2)).not.toContainText('Türkiye sırası')
  if (process.env.BBTS_GORSEL) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: `${process.env.BBTS_GORSEL}/bbts-3-telefon.png`, fullPage: true })
  }
})

test('rehber BBTS sayfasını göremez', async ({ page }) => {
  await login(page, DEMO.rehber[0], DEMO.rehber[1])
  await expect(menu(page).first()).toBeVisible()
  await expect(menu(page).filter({ hasText: 'BBTS' })).toHaveCount(0)
  await page.goto('/bbts')
  await expect(page.getByRole('heading', { name: 'Branş Başarı Takip Sistemi' })).toHaveCount(0)
  await expect(page).not.toHaveURL(/\/bbts/)
})
