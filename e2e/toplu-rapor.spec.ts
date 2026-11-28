// Toplu rapor merkezi: Denemeler → "Raporlar" → öğrenci listesi, PDF ve WhatsApp (bilgisayarda indirme yolu). Veri yazmaz.
import { test, expect } from '@playwright/test'
import { DEMO, login } from './helpers'

test('rehber bir denemenin veli raporlarını toplu görür, PDF indirir ve WhatsApp ile paylaşır', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, ...DEMO.rehber)
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await page.goto('/denemeler')
  await page.getByText('Yüklenen denemeler').click()
  await page.getByRole('button', { name: 'TG-5 denemesinin veli raporları' }).click()
  const kutu = page.getByTestId('toplu-rapor')
  await expect(kutu).toBeVisible()
  await expect(kutu.getByRole('heading', { name: 'TG-5 · Veli raporları' })).toBeVisible()
  const satir = kutu.getByTestId('toplu-satir').filter({ hasText: 'Elif Yıldız' })
  await expect(satir).toHaveCount(1)
  await expect(satir.getByTestId('toplu-durum')).toHaveText(/Gönderildi|Taslak|Hazırlanmadı/)

  const pdf = page.waitForEvent('download')
  await satir.getByRole('button', { name: 'Elif Yıldız veli raporu PDF indir' }).click()
  expect((await pdf).suggestedFilename()).toMatch(/^Veli-Raporu_elif-yildiz_TG-5\.pdf$/)

  // Masaüstü tarayıcıda dosya paylaşımı yok: PDF iner, WhatsApp yeni sekmede açılır (öğrenci adı bağlantıda yer almaz)
  await page.evaluate(() => {
    ;(window as unknown as { __acilan: string[] }).__acilan = []
    window.open = ((u: string) => {
      ;(window as unknown as { __acilan: string[] }).__acilan.push(u)
      return null
    }) as typeof window.open
  })
  const wa = page.waitForEvent('download')
  await satir.getByRole('button', { name: 'Elif Yıldız veli raporunu WhatsApp ile paylaş' }).click()
  await wa
  const acilan = await page.evaluate(() => (window as unknown as { __acilan: string[] }).__acilan)
  expect(acilan).toHaveLength(1)
  expect(acilan[0]).toMatch(/^https:\/\/wa\.me\/\?text=/)
  expect(decodeURIComponent(acilan[0]!)).not.toContain('Elif')

  // Aç: rapor ekranı açılır
  await satir.getByRole('button', { name: 'Elif Yıldız veli raporunu aç' }).click()
  await expect(page.getByRole('dialog', { name: 'Rapor' })).toBeVisible()
})
