// Konu yol haritası (Şablon C): veli raporundan ayrı, tek sayfalık PDF. Öncelik sırası, ders netleri, kontrol listesi;
// teknik terim yok, sıralama yok.
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { DEMO, ELIF, login, openStudent , satirRaporu } from './helpers'

async function pdfText(path: string) {
  // @ts-expect-error — saf JS
  const { default: mupdf } = await import('../public/engine/mupdf/mupdf.js')
  const doc = mupdf.Document.openDocument(new Uint8Array(readFileSync(path)), 'application/pdf')
  const pages = doc.countPages()
  let text = ''
  for (let i = 0; i < pages; i++) text += doc.loadPage(i).toStructuredText().asText() + '\n'
  return { pages, text }
}

test('rehber yol haritası PDF indirir: tek sayfa, öncelikli konular ve kontrol listesi', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'denemeler')
  await satirRaporu(page.getByRole('row').filter({ hasText: 'TG-5' }), 'Veli raporu')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Konu yol haritası PDF indir' }).click()
  const f = await dl
  expect(f.suggestedFilename()).toBe('Yol-Haritasi_elif-yildiz_TG-5.pdf')
  const path = 'e2e-artifacts/yol-haritasi.pdf'
  await f.saveAs(path)
  const { pages, text } = await pdfText(path)
  expect(pages).toBe(1)
  for (const t of ['Elif Yıldız', 'ÖNCELİK SIRASINA GÖRE KONULAR', 'BİR SONRAKİ DENEMEDE BAKACAKLARIMIZ', 'Üslü ifadeler', '1. hafta'])
    expect(text, t).toContain(t)
  // Alt bilgi sıralamanın paylaşılmadığını söyler; onun dışında sıralama sözü geçmez
  expect(text.replace(/\s+/g, ' ').replace('sınıf ve okul sıralaması paylaşılmaz', '')).not.toMatch(/CODE_EXACT|confidence|OCR|sıralama|sınıf ortalaması/i)
})
