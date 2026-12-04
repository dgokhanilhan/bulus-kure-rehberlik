// Raporlar sayfası: rehber son denemeyi, denemeye göre kartları, bütün raporlar listesini ve gelişim dosyasını görür;
// toplu rapor merkezinden seçtiği öğrencinin raporunu (otomatik metinle) gönderir. Branş öğretmeni veli raporlarını
// görmez; sınıf ve denemeye göre kendi değerlendirme raporlarını açar ve PDF indirir. Test sonunda gönderilen rapor silinir.
import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login, logout, openStudent, service , satirRaporu } from './helpers'

const OGR = 'Burak Şahin' // 8/A: matematik öğretmeninin sınıfı; başka testler bu öğrencinin TG-5 veli raporunu kullanmaz

async function temizle() {
  const svc = service()
  const { data: s } = await svc.from('students').select('id').eq('full_name', OGR).single()
  const { data: e } = await svc.from('exams').select('id').eq('name', 'TG-5').single()
  await svc.from('reports').delete().eq('type', 'veli').eq('student_id', s!.id).eq('exam_id', e!.id)
}

test.beforeAll(temizle)
test.afterAll(temizle)

test('rehber Raporlar sayfasından toplu gönderir; branş öğretmeni yalnız okur ve PDF indirir', async ({ page }) => {
  test.setTimeout(180_000)
  await login(page, ...DEMO.rehber)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Raporlar' }).click()
  await expect(page.getByRole('heading', { name: 'Raporlar', level: 1 })).toBeVisible()
  await expect(page.getByTestId('rm-sayi')).toHaveCount(3)
  await expect(page.getByTestId('rm-son-deneme')).toBeVisible()

  // Denemeye göre → TG-5 → toplu rapor merkezi
  await page.getByRole('button', { name: 'TG-5 raporlarını aç' }).click()
  const kutu = page.getByTestId('toplu-rapor')
  await expect(kutu.getByRole('heading', { name: 'TG-5 · Veli raporları' })).toBeVisible()
  const satir = kutu.getByTestId('toplu-satir').filter({ hasText: OGR })
  await expect(satir.getByTestId('toplu-durum')).toHaveText('Hazırlanmadı')
  await satir.getByRole('checkbox', { name: `${OGR} seç` }).click()
  await kutu.getByRole('button', { name: 'Seçilenleri gönder (1)' }).click()
  const onay = kutu.getByTestId('toplu-onay')
  await expect(onay).toContainText('1 öğrencinin kayıtlı raporu yok; otomatik hazırlanan metinle kaydedilip gönderilecek')
  await expect(onay.getByRole('checkbox', { name: 'Veli' })).toHaveAttribute('aria-checked', 'true')
  await onay.getByRole('button', { name: '1 raporu gönder' }).click()
  await expect(page.getByText(/^1 rapor gönderildi · \d+ kişiye bildirim gitti$/)).toBeVisible()
  await expect(satir.getByTestId('toplu-durum')).toHaveText('Gönderildi')

  // Tüm raporlar: arama ve süzgeç
  await page.getByRole('button', { name: 'Tüm raporlar' }).click()
  await page.getByLabel('Öğrenci ara').fill('burak')
  const rs = page.getByTestId('rm-satir').filter({ hasText: OGR })
  await expect(rs).toHaveCount(1)
  await expect(rs.getByTestId('rm-durum')).toHaveText('Gönderildi')
  await expect(rs).toContainText('Veli')

  // Gelişim dosyası sekmesi
  await page.getByRole('button', { name: 'Gelişim dosyası' }).click()
  await page.getByLabel('Öğrenci', { exact: true }).selectOption({ label: 'Elif Yıldız · 8/A' })
  await expect(page.getByTestId('gelisim-dosyasi')).toBeVisible()
  await logout(page)

  // Branş öğretmeni: veli raporlarını görmez; sınıf sınıf kendi değerlendirme raporlarını açar ve PDF indirir
  await login(page, ...DEMO.matematik)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Raporlar' }).click()
  await expect(page.getByRole('note')).toContainText('yalnız sana özeldir')
  await expect(page.getByRole('button', { name: 'Denemeye göre' })).toHaveCount(0)
  await expect(page.getByTestId('rm-son-deneme')).toHaveCount(0)
  await expect(page.getByText('Veli raporu', { exact: true })).toHaveCount(0)
  await page.getByLabel('Sınıf', { exact: true }).selectOption('8/A')
  await page.getByLabel('Deneme', { exact: true }).selectOption({ label: 'TG-5' })
  const ms = page.getByTestId('rm-satir').filter({ hasText: OGR })
  await expect(ms).toHaveCount(1)
  await expect(ms).toContainText('Değerlendirme raporu')
  const dl = page.waitForEvent('download')
  await ms.getByRole('button', { name: `${OGR} değerlendirme raporu PDF indir (TG-5)` }).click()
  expect((await dl).suggestedFilename()).toBe('Degerlendirme-Raporu_burak-sahin_TG-5.pdf')
  await expect(page.getByRole('dialog', { name: 'Rapor' })).toHaveCount(0)
  await ms.getByRole('button', { name: `${OGR} değerlendirme raporunu aç (TG-5)` }).click()
  const dlg = page.getByRole('dialog', { name: 'Rapor' })
  await expect(dlg.getByTestId('report-paper')).toContainText('Değerlendirme ayrıntıları')
  await expect(dlg.getByTestId('report-paper')).not.toContainText('Mentör Yorumu')
  await expect(dlg.getByRole('button', { name: 'PDF indir', exact: true })).toBeVisible()
  for (const b of ['Kaydet', 'Gönder', 'Yapay zekâ ile yaz']) await expect(dlg.getByRole('button', { name: b, exact: true })).toHaveCount(0)
})

test('rapor penceresi: kaydırma çubuğuna basmak pencereyi kapatmaz, boşluğa basmak kapatır', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'denemeler')
  await satirRaporu(page.getByRole('row').filter({ hasText: 'TG-5' }), 'Veli raporu')
  const dlg = page.getByRole('dialog', { name: 'Rapor' })
  await expect(dlg.getByTestId('report-paper')).toBeVisible()
  const { cw, w } = await page.evaluate(() => {
    const r = document.querySelector('.rwrap')!
    return { cw: r.clientWidth, w: r.getBoundingClientRect().width }
  })
  if (w > cw) {
    await page.mouse.click(w - 3, 360)
    await expect(dlg).toBeVisible()
  }
  await page.mouse.click(20, 400)
  await expect(dlg).toHaveCount(0)
})
