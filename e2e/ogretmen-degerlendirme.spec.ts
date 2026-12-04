// Öğretmenin kendi değerlendirme raporu: öğrenci dosyasında üst sekme "Raporlar" → "Rapor oluştur". İlk sayfa öğretmene özel
// (genel yorum, sınıf ortalaması, branş bölümü), arkasında veli raporundaki ayrıntılar. Kaydedilmez, gönderilmez; veli/öğrenci
// raporlarına dokunmaz.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { DEMO, ELIF, login, openStudent, service } from './helpers'

async function pdfText(path: string) {
  // @ts-expect-error — saf JS
  const { default: mupdf } = await import('../public/engine/mupdf/mupdf.js')
  const doc = mupdf.Document.openDocument(new Uint8Array(readFileSync(path)), 'application/pdf')
  const pages = doc.countPages()
  let text = ''
  for (let i = 0; i < pages; i++) text += doc.loadPage(i).toStructuredText().asText() + '\n'
  return { pages, text }
}

const svc = service()
const sekmeler = (page: Page) => page.getByRole('tablist', { name: 'Öğrenci dosyası' }).getByRole('tab')

test('branş öğretmeni değerlendirme raporu oluşturur: ilk sayfa ona özel, kaydetme/gönderme yok, veritabanına yazılmaz', async ({ page }) => {
  const once = (await svc.from('reports').select('id', { count: 'exact', head: true }).eq('student_id', ELIF)).count
  await login(page, ...DEMO.matematik)
  await openStudent(page, ELIF)
  await expect(sekmeler(page)).toHaveText(['Genel bakış', 'Denemeler', 'Konular', 'Hedef', 'Takip', 'Devam ve kayıtlar', 'Raporlar'])
  await sekmeler(page).filter({ hasText: 'Raporlar' }).click()
  // Raporlar tek sekmeli grup: alt sekme çubuğu yok
  await expect(page.getByRole('tablist', { name: 'Raporlar bölümleri' })).toHaveCount(0)
  const kart = page.getByTestId('kendi-rapor')
  await expect(kart).toContainText('Kaydedilmez, kimseye gönderilmez')
  await kart.getByRole('button', { name: 'Rapor oluştur' }).click()

  const dlg = page.getByRole('dialog', { name: 'Rapor' })
  await expect(dlg.getByText('Değerlendirme raporu · yalnız sen görürsün')).toBeVisible()
  const ilk = dlg.getByTestId('ogretmen-ilk-sayfa')
  await expect(ilk.getByRole('heading', { name: 'Denemenin genel yorumu' })).toBeVisible()
  await expect(ilk.getByTestId('brans-bolumu')).toContainText('Senin dersin: Matematik')
  await expect(ilk.getByTestId('brans-bolumu')).toContainText('Matematik dersinde')
  await expect(ilk.getByRole('heading', { name: 'Ders ders durum' })).toBeVisible()
  await expect(ilk.getByRole('heading', { name: 'Öğretmene öneriler' })).toBeVisible()
  // Arkasında veli raporundaki ayrıntılar; veliye özel "Bir Bakışta" sayfası yok
  await expect(dlg.getByTestId('report-paper').getByRole('heading', { name: 'Genel Değerlendirme' })).toBeVisible()
  // İkinci bölüm yalnız değerlendirme ve hedefler: öğrenci bilgisi, ders tablosu ve mentör / rehber yorumu ilk sayfada ya da hiç yok
  await expect(dlg.getByTestId('report-paper').getByRole('heading', { name: 'Ders Performansı' })).toHaveCount(0)
  await expect(dlg.getByTestId('report-paper').getByRole('heading', { name: 'Mentör Yorumu' })).toHaveCount(0)
  for (const name of ['Kaydet', 'Gönder', 'WhatsApp ile PDF paylaş']) await expect(dlg.getByRole('button', { name, exact: true })).toHaveCount(0)
  // PDF indir: ilk sayfa öğretmene özel, ardından veli raporundaki ayrıntılar
  const dl = page.waitForEvent('download')
  await dlg.getByRole('button', { name: 'PDF indir', exact: true }).click()
  const f = await dl
  expect(f.suggestedFilename()).toMatch(/^Degerlendirme-Raporu_elif-yildiz_.+\.pdf$/)
  const yol = 'e2e-artifacts/degerlendirme-raporu.pdf'
  await f.saveAs(yol)
  const { pages, text } = await pdfText(yol)
  expect(pages).toBeGreaterThan(1)
  for (const t of ['ÖĞRETMEN DEĞERLENDİRMESİ', 'DENEMENİN GENEL YORUMU', 'SENİN DERSİN: MATEMATİK', 'ÖĞRETMENE ÖNERİLER', 'Elif Yıldız']) expect(text, t).toContain(t)
  expect(text).not.toMatch(/OCR|confidence|code_exact|başarısız|yetersiz|Bir Bakışta/i)
  for (const t of ['GENEL DEĞERLENDİRME', 'GÜÇLÜ YÖNLER', 'ÇALIŞMA ÖNERİLERİ']) expect(text, t).toContain(t)
  for (const t of ['ÖĞRENCİ BİLGİLERİ', 'DERS PERFORMANSI', 'MENTÖR YORUMU', 'REHBER ÖĞRETMEN YORUMU']) expect(text, t).not.toContain(t)
  await expect(dlg.getByRole('textbox')).toHaveCount(0)
  // Teknik terim yok
  await expect(ilk).not.toContainText(/OCR|confidence|code_exact|başarısız|yetersiz/i)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const r = await new AxeBuilder({ page }).include('[data-testid="ogretmen-ilk-sayfa"]').withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])

  await dlg.getByRole('button', { name: 'Kapat' }).first().click()
  const sonra = (await svc.from('reports').select('id', { count: 'exact', head: true }).eq('student_id', ELIF)).count
  expect(sonra).toBe(once)
})

test('rehber öğretmen: Raporlar üst sekmede; kendi raporu da veli raporu listesi de görünür', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'raporlar')
  await expect(sekmeler(page).filter({ hasText: 'Raporlar' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('kendi-rapor')).toBeVisible()
  await page.getByTestId('kendi-rapor').getByRole('button', { name: 'Rapor oluştur' }).click()
  const dlg = page.getByRole('dialog', { name: 'Rapor' })
  await expect(dlg.getByTestId('ogretmen-ilk-sayfa')).toBeVisible()
  // Rehberin kendi raporunda da düzenleme/gönderme yok (veli raporu ayrı akıştan gönderilir)
  await expect(dlg.getByRole('button', { name: 'Gönder', exact: true })).toHaveCount(0)
})
