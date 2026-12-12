// Denemeler → "Deneme oturma planı": sınıf seç, plan oluştur, kitapçık dağıtımı, görsel ve PDF indir. Veri yazmaz.
import { test, expect } from '@playwright/test'
import { DEMO, login } from './helpers'

test('rehber 8/A için oturma planı oluşturur, karıştırır, görsel ve PDF indirir', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, ...DEMO.rehber)
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await page.goto('/denemeler')
  await page.getByText('Deneme oturma planı').click()
  await page.getByLabel('Deneme adı').last().fill('E2E Oturma')
  const olustur = page.getByRole('button', { name: 'Plan oluştur' })
  await expect(olustur).toBeDisabled()
  await page.getByRole('button', { name: /^8\/A\b/ }).click()
  await olustur.click()

  const kart = page.getByTestId('oturma-kart')
  await expect(kart).toHaveCount(1)
  await expect(kart.getByRole('heading', { name: '8/A' })).toBeVisible()
  // Yan yana ve arka arkaya aynı kitapçık yok
  const izgara = await kart.locator('.op-izgara').evaluate((el) => {
    const n = getComputedStyle(el).gridTemplateColumns.split(' ').length
    return { n, k: [...el.children].map((c) => c.querySelector('b')?.textContent ?? '') }
  })
  izgara.k.forEach((k, i) => {
    if (!k) return
    const sag = (i + 1) % izgara.n ? izgara.k[i + 1] : ''
    const arka = izgara.k[i + izgara.n]
    if (sag) expect(sag).not.toBe(k)
    if (arka) expect(arka).not.toBe(k)
  })

  await kart.getByRole('button', { name: 'Yeniden karıştır' }).click()
  await expect(kart).toHaveCount(1)

  const png = page.waitForEvent('download')
  await kart.getByRole('button', { name: 'Görsel indir' }).click()
  const p = await png
  expect(p.suggestedFilename()).toMatch(/^Oturma-Plani_E2E-Oturma_8A_\d{4}-\d{2}-\d{2}\.png$/)
  if (process.env.CIKTI) await p.saveAs(`${process.env.CIKTI}/e2e-8A.png`)

  const pdf = page.waitForEvent('download')
  await kart.getByRole('button', { name: 'PDF indir' }).click()
  const d = await pdf
  expect(d.suggestedFilename()).toMatch(/\.pdf$/)
  if (process.env.CIKTI) await d.saveAs(`${process.env.CIKTI}/e2e-8A.pdf`)
})
