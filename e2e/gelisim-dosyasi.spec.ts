// Gelişim dosyası (Ö8): öğrenci sayfası → Raporlar. Dönem seçimi, tek sayfalık PDF, WhatsApp (bilgisayarda indirme yolu).
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { DEMO, ELIF, login, openStudent } from './helpers'

async function pdfText(path: string) {
  // @ts-expect-error — saf JS
  const { default: mupdf } = await import('../public/engine/mupdf/mupdf.js')
  const doc = mupdf.Document.openDocument(new Uint8Array(readFileSync(path)), 'application/pdf')
  const pages = doc.countPages()
  let text = ''
  for (let i = 0; i < pages; i++) text += doc.loadPage(i).toStructuredText().asText() + '\n'
  return { pages, text }
}

test('rehber gelişim dosyası indirir ve dönemi değiştirir', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'raporlar')
  const k = page.getByTestId('gelisim-dosyasi')
  await expect(k).toBeVisible()
  await expect(k.getByTestId('gelisim-ozet')).toContainText('Son 5 denemede')
  await k.getByRole('radio', { name: 'Son 4' }).or(k.getByRole('button', { name: 'Son 4' })).first().click()
  await expect(k.getByTestId('gelisim-ozet')).toContainText('Son 4 denemede')

  const dl = page.waitForEvent('download')
  await k.getByRole('button', { name: 'Gelişim dosyası PDF indir' }).click()
  const f = await dl
  expect(f.suggestedFilename()).toBe('Gelisim-Dosyasi_elif-yildiz_TG-2-TG-5.pdf')
  const path = 'e2e-artifacts/gelisim-dosyasi.pdf'
  await f.saveAs(path)
  const { pages, text } = await pdfText(path)
  expect(pages).toBe(1)
  for (const t of ['Elif Yıldız', 'DÖNEM DEĞERLENDİRMESİ', 'DERS NETLERİ', 'DÜZELEN KONULAR', 'HÂLÂ TEKRAR EDEN KONULAR', 'TG-2', 'TG-5'])
    expect(text, t).toContain(t)
  expect(text).not.toContain('TG-1')
  expect(text).not.toMatch(/CODE_EXACT|confidence|OCR/)

  await page.evaluate(() => {
    window.open = (() => null) as typeof window.open
  })
  const wa = page.waitForEvent('download')
  await k.getByRole('button', { name: 'Gelişim dosyasını WhatsApp ile paylaş' }).click()
  await wa
})

test('branş öğretmeni gelişim dosyası kartını görmez', async ({ page }) => {
  await login(page, ...DEMO.matematik)
  await openStudent(page, ELIF, 'raporlar')
  await expect(page.getByTestId('gelisim-dosyasi')).toHaveCount(0)
})
