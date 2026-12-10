// Etüt → Öğrenci Programı: rehber sınıfı açar, öğrencinin cumartesi programını görsel / PDF indirir, WhatsApp'a hazırlar.
// Branş öğretmeni bu sekmeyi görmez.
import { test, expect } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { DEMO, login, logout, menu, service } from './helpers'

const TARIH = '2027-06-05' // Cumartesi
test('öğrenci programı: sınıf açılır, görsel ve PDF iner, WhatsApp görseli hazırlar', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  await svc.from('etut_gunler').delete().eq('tarih', TARIH)
  const ogretmen = (await svc.from('profiles').select('id, full_name, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const ogr = (await svc.from('students').select('id, full_name, class_name').eq('school_id', ogretmen.school_id).eq('full_name', 'Elif Yıldız').single()).data!
  const saat = [
    { bas: '09:00', bit: '09:40' },
    { bas: '09:50', bit: '10:30' },
    { bas: '10:40', bit: '11:20' },
    { bas: '11:30', bit: '12:10' },
    { bas: '12:20', bit: '13:00' },
  ]
  const gun = (await svc.from('etut_gunler').insert({ school_id: ogretmen.school_id, tarih: TARIH, kademe: 'ortaokul', saatler: saat, durum: 'yayinda' }).select('id').single()).data!
  for (const [ders, konu, salon] of [
    [1, 'E2E Üslü ifadeler', 'ETÜT-1'],
    [4, 'Matematik', null], // konu ders adının aynısı → "Etüt çalışması"
  ] as const) {
    const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: ogretmen.school_id, ders, teacher_id: ogretmen.id, teacher_name: ogretmen.full_name, tur: 'etut', konu, salon }).select('id').single()).data!
    await svc.from('etut_ogrenciler').insert({ hucre_id: h.id, gun_id: gun.id, school_id: ogretmen.school_id, ders, student_id: ogr.id, student_name: ogr.full_name, class_name: ogr.class_name })
  }
  try {
    // Branş öğretmeni sekmeyi görmez
    await login(page, ...DEMO.matematik)
    await menu(page).filter({ hasText: 'Etüt' }).click()
    await expect(page.getByRole('heading', { name: 'Etüt', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Öğrenci Programı' })).toHaveCount(0)
    await logout(page)

    await login(page, ...DEMO.rehber)
    await menu(page).filter({ hasText: 'Etüt' }).click()
    await page.getByRole('button', { name: 'Öğrenci Programı' }).click()
    await expect(page).toHaveURL(/sekme=ogrenci/)
    await page.getByLabel('Cumartesi').selectOption(TARIH)
    const sinif = page.locator('.et-op-sinif').filter({ hasText: ogr.class_name })
    const ac = sinif.locator('.et-op-ac')
    await expect(ac).toHaveAttribute('aria-expanded', 'false')
    await ac.click()
    await expect(ac).toHaveAttribute('aria-expanded', 'true')
    const satir = sinif.locator('li').filter({ hasText: ogr.full_name })
    await expect(satir).toContainText('2 etüt · Matematik')
    // Etüdü olmayan öğrencide düğme yok
    const bos = sinif.locator('li').filter({ hasText: 'Bu cumartesi etüdü yok' }).first()
    await expect(bos.getByRole('button')).toHaveCount(0)

    // Görsel (PNG)
    let dl = page.waitForEvent('download')
    await satir.getByRole('button', { name: /görsel indir/ }).click()
    let d = await dl
    expect(d.suggestedFilename()).toBe(`Etut-Programi_Elif-Yildiz_${TARIH}.png`)
    const png = await readFile((await d.path())!)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect(png.length).toBeGreaterThan(50_000)
    await mkdir('e2e-artifacts', { recursive: true })
    await d.saveAs('e2e-artifacts/ogrenci-programi.png')

    // PDF (tek öğrenci) ve sınıfın tamamı
    dl = page.waitForEvent('download')
    await satir.getByRole('button', { name: /PDF indir/ }).click()
    d = await dl
    expect(d.suggestedFilename()).toBe(`Etut-Programi_Elif-Yildiz_${TARIH}.pdf`)
    expect((await readFile((await d.path())!)).subarray(0, 4).toString()).toBe('%PDF')
    await d.saveAs('e2e-artifacts/ogrenci-programi.pdf')
    dl = page.waitForEvent('download')
    await sinif.getByRole('button', { name: /tüm programlarını PDF indir/ }).click()
    d = await dl
    expect(d.suggestedFilename()).toMatch(new RegExp(`^Etut-Programi_.*_${TARIH}\\.pdf$`))

    // WhatsApp: masaüstünde dosya paylaşımı yoksa görsel iner ve WhatsApp açılır
    await page.evaluate(() => {
      window.open = () => null
    })
    dl = page.waitForEvent('download')
    await satir.getByRole('button', { name: /WhatsApp ile gönder/ }).click()
    expect((await dl).suggestedFilename()).toMatch(/\.png$/)
    await expect(page.getByText('Görsel indirildi; WhatsApp’ta veliyi seçip görseli ekle.')).toBeVisible()

    // Arama: sınıf kendiliğinden açılır
    await ac.click()
    await page.getByLabel('Öğrenci ara').fill('Elif Yıl')
    await expect(sinif.locator('li').filter({ hasText: ogr.full_name })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
