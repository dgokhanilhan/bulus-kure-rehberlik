// Öneriden görev: rehber veli raporunda önerinin yanındaki "Görev yap" ile Görev ata penceresini dolu açar.
// Kaydetmeden kapatılır (veri yazmaz). Esc yalnız üstteki görev penceresini kapatır, raporu değil. Veli bu bölümü görmez.
import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login, openStudent } from './helpers'

test('rehber: öneriden görev penceresi dolu açılır; Esc yalnız pencereyi kapatır', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'denemeler')
  await page.getByRole('row').filter({ hasText: 'TG-5' }).getByRole('button', { name: 'Veli raporu' }).click()
  const kutu = page.getByTestId('oneri-gorev')
  await expect(kutu).toBeVisible()
  const dugme = kutu.getByRole('button', { name: /^Görev yap:/ }).first()
  await expect(dugme).toBeVisible()
  await dugme.click()
  const dlg = page.getByRole('dialog', { name: 'Görev ata' })
  await expect(dlg).toBeVisible()
  // Öneriden gelen konu ya da yazılı konu dolu; soru sayısı öneriden (varsayılan 20 değil ya da öneri 20 ise o)
  const secili = await dlg.getByRole('group', { name: 'Konu' }).getByRole('button', { pressed: true }).count()
  const yazili = await dlg.locator('#tKonuOther').inputValue()
  expect(secili > 0 || yazili.length > 0).toBe(true)
  expect(Number(await dlg.getByLabel('Soru sayısı', { exact: true }).inputValue())).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)
  await expect(page.getByTestId('report-paper')).toBeVisible() // rapor açık kaldı
})

test('veli raporda öneriden görev bölümünü görmez', async ({ page }) => {
  await login(page, ...DEMO.veli)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByText('Raporlar').click()
  const row = page.getByTestId('report-row').first()
  test.skip(!(await row.count()), 'yerelde gönderilmiş rapor yok')
  await row.click()
  await expect(page.getByTestId('report-paper')).toBeVisible()
  await expect(page.getByTestId('oneri-gorev')).toHaveCount(0)
})
