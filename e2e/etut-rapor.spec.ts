// Etüt → Rapor / Analiz: bir Cumartesi'nin etüt günü raporu (ortaokul / lise ayrı), görsel ve PDF indirme.
// Veri: geçmiş bir Cumartesi'ye kurulan örnek program (Akıllı Etüt pekiştirmesi, sınıf grubu, birebir, meşgul saat).
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const TARIH = '2026-10-03'
const svc = service()

test.afterAll(async () => {
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
})

test('rapor sekmesi: özet, türler, işlenen ünite, gelmeyenler; görsel ve PDF iner', async ({ page }) => {
  test.setTimeout(120_000)
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  const ogretmen = (await svc.from('profiles').select('id, full_name').eq('email', DEMO.matematik[0]).single()).data!
  const ogr = (await svc.from('students').select('id, full_name, class_name, classes!inner(grade)').eq('school_id', SCHOOL).is('archived_at', null).gte('classes.grade', 5).lte('classes.grade', 8).order('full_name').limit(5)).data!
  expect(ogr.length).toBe(5)
  const saatler = [['09:00', '09:40'], ['09:50', '10:30'], ['10:40', '11:20'], ['11:30', '12:10'], ['12:20', '13:00']].map(([bas, bit]) => ({ bas, bit }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', saatler, durum: 'yayinda' }).select('id').single()).data!
  const grade = (ogr[0]!.classes as unknown as { grade: number }).grade
  const hucre = async (ders: number, konu: string | null, aciklama: string | null, kim: number[], yoklama: ('geldi' | 'gelmedi' | null)[], tur = 'etut') => {
    const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders, teacher_id: ogretmen.id, teacher_name: ogretmen.full_name, tur, konu, aciklama }).select('id').single()).data!
    if (kim.length) {
      const r = await svc.from('etut_ogrenciler').insert(kim.map((i, j) => ({ hucre_id: h.id, gun_id: gun.id, school_id: SCHOOL, ders, student_id: ogr[i]!.id, student_name: ogr[i]!.full_name, class_name: ogr[i]!.class_name, yoklama: yoklama[j] })))
      if (r.error) throw r.error
    }
  }
  await hucre(1, `${grade}. sınıflar · Pekiştirme · Kesirler`, `Akıllı Etüt · ${grade}. sınıflar`, [0, 1, 2], ['geldi', 'gelmedi', 'geldi'])
  await hucre(2, 'Birebir', null, [1], ['gelmedi'])
  await hucre(3, 'MEB Kitabı Eksik Tamamlama', null, [3, 4], ['geldi', null])
  await hucre(4, null, 'İZİNLİ', [], [], 'mesgul')

  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Rapor / Analiz' }).click()
  const r = page.getByTestId('etut-raporu')
  await r.getByLabel('Cumartesi').selectOption(TARIH)
  await expect(r.getByLabel('Özet')).toContainText('3etüt')
  await expect(r.getByLabel('Özet')).toContainText('5öğrenci yazıldı')
  // Katılım: 3 geldi / (3 + 2 gelmedi); yoklaması alınmayan 1 kayıt katılıma girmez
  await expect(r.getByLabel('Özet')).toContainText('%60')
  await expect(r.getByLabel('Özet')).toContainText('1 yoklama yok')
  await expect(r.getByLabel('Etüt türleri')).toContainText('Akıllı Etüt (pekiştirme)')
  await expect(r.getByLabel('Etüt türleri')).toContainText('Eksik tamamlama')
  await expect(r.getByLabel('Etüt türleri')).toContainText('Birebir ve küçük grup')
  await expect(r.getByTestId('rapor-uniteler')).toContainText('Kesirler')
  await expect(r.getByTestId('rapor-gelmeyenler')).toContainText(ogr[1]!.full_name)
  await expect(r.getByTestId('rapor-gelmeyenler')).toContainText('hiç gelmedi')
  await expect(r.getByTestId('rapor-gelmeyenler')).toContainText('Kesirler · Birebir')
  await expect(r.getByLabel('Öğretmenler')).toContainText('İZİNLİ')
  await page.screenshot({ path: 'test-results/etut-rapor.png', fullPage: true })

  const png = page.waitForEvent('download')
  await r.getByTestId('rapor-png').click()
  const d1 = await png
  expect(d1.suggestedFilename()).toBe(`Etut-Raporu_Ortaokul_${TARIH}.png`)
  await d1.saveAs('test-results/etut-rapor-indirilen.png')
  const pdf = page.waitForEvent('download')
  await r.getByTestId('rapor-pdf').click()
  const d2 = await pdf
  expect(d2.suggestedFilename()).toBe(`Etut-Raporu_Ortaokul_${TARIH}.pdf`)
  await d2.saveAs('test-results/etut-rapor-indirilen.pdf')

  // Lise ayrı: bu tarihte lise programı yok
  await r.getByRole('button', { name: 'Lise' }).click()
  await expect(r).not.toContainText('Kesirler')
})

test('telefonda rapor yatay taşmaz', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Rapor / Analiz' }).click()
  await page.setViewportSize({ width: 375, height: 812 })
  const r = page.getByTestId('etut-raporu')
  await r.getByLabel('Cumartesi').selectOption(TARIH)
  await expect(r.getByLabel('Özet')).toContainText('3etüt')
  const tasma = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(tasma).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/etut-rapor-telefon.png', fullPage: true })
})
