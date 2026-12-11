// Bugün kartı (öğretmen ana sayfası) ve öğrenci Etüt sayfası: cumartesi yayımlanan etütler zaman akışında, sıradaki/şu anki ders ve şimdi çizgisi.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, login, logout, menu, service } from './helpers'

const T = '2026-11-21' // Cumartesi
const PZT = '2026-11-23'
const OUT = 'e2e-artifacts/bugun-akisi'
const erisim = async (page: Page, sec: string) => {
  // Kart açılışı ve tema renk geçişleri bitmeden ölçme (sonsuz döngülü nabız animasyonları hariç)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  const r = await new AxeBuilder({ page }).include(sec).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([])
}

test('Bugün kartı ve etüt akışı: sıradaki, şu an, öğrenci görünümü', async ({ page }) => {
  test.setTimeout(240_000)
  const svc = service()
  await svc.from('etut_gunler').delete().eq('tarih', T)
  const t = async (email: string | null, ad: string) =>
    (await (email ? svc.from('profiles').select('id, full_name, school_id').eq('email', email) : svc.from('profiles').select('id, full_name, school_id').eq('full_name', ad)).single()).data!
  const mat = await t(DEMO.matematik[0], '')
  const fen = await t(null, 'Esra Demir')
  const tr = await t(null, 'Hakan Oral')
  const elif = (await svc.from('students').select('id, full_name, class_name').eq('full_name', 'Elif Yıldız').single()).data!
  const diger = (await svc.from('students').select('id, full_name, class_name').eq('school_id', mat.school_id).neq('id', elif.id).limit(40)).data!
  const saatler = ['09:00', '09:50', '10:40', '11:30', '12:20'].map((b) => {
    const [h, m] = b.split(':').map(Number)
    const e = h! * 60 + m! + 40
    return { bas: b, bit: `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}` }
  })
  const gun = (await svc.from('etut_gunler').insert({ school_id: mat.school_id, tarih: T, kademe: 'ortaokul', saatler, durum: 'yayinda' }).select('id').single()).data!
  const hucre = async (ders: number, o: typeof mat, konu: string, salon: string, ogr: typeof diger, sinif?: string) => {
    const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: mat.school_id, ders, teacher_id: o.id, teacher_name: o.full_name, tur: 'etut', konu, salon }).select('id').single()).data!
    await svc.from('etut_ogrenciler').insert(ogr.map((s) => ({ hucre_id: h.id, gun_id: gun.id, school_id: mat.school_id, ders, student_id: s.id, student_name: s.full_name, class_name: sinif && s.id !== elif.id ? sinif : s.class_name })))
  }
  await hucre(1, mat, 'Üslü ifadeler', 'B12', [elif, ...diger.slice(0, 9)], '8/B')
  await hucre(2, fen, 'Basınç', 'Fen lab', [elif, ...diger.slice(9, 14)])
  await hucre(3, mat, 'Kareköklü ifadeler', 'B12', diger.slice(14, 26), '6/A')
  await hucre(3, tr, 'Paragrafta anlam', 'B10', [elif])
  await hucre(4, mat, 'Olasılık', 'B12', [elif, ...diger.slice(26, 34)], '8/A')
  await hucre(2, mat, 'Sayı örüntüleri', 'B12', diger.slice(34, 40), '5/A')
  await hucre(5, mat, '7. sınıflar · Pekiştirme · Cebirsel ifadeler', 'B12', diger.slice(5, 14), '7/B')
  await page.setViewportSize({ width: 400, height: 900 })
  const kart = page.locator('[data-card="derslerim"]')
  try {
    await page.clock.setFixedTime(new Date(`${T}T08:47:00+03:00`))
    await login(page, ...DEMO.matematik)
    await expect(kart).toBeVisible()
    await kart.scrollIntoViewIfNeeded()
    await expect(kart.getByRole('heading', { name: 'Cumartesi etüt günü' })).toBeVisible()
    await expect(kart).toContainText('Sıradaki · 09:00')
    await expect(kart).toContainText('13')
    await expect(kart.getByRole('img', { name: 'Şu an 08:47' })).toHaveCount(1)
    // "Bugün" özetinde ders yerine etüt sayısı
    const ozet = page.getByTestId('ogretmen-ozet')
    await expect(ozet).toContainText('Etüdüm')
    await expect(ozet).not.toContainText('bugün ders yok')
    // Rozette sınıf varken başlıktaki "7. sınıflar ·" tekrar yazılmaz
    await expect(kart.locator('.ga-oge').filter({ hasText: 'Cebirsel ifadeler' })).toContainText('Pekiştirme · Cebirsel ifadeler')
    await expect(kart.locator('.ga-oge').filter({ hasText: 'Cebirsel ifadeler' }).locator('b').first()).not.toContainText('7. sınıflar')
    await kart.screenshot({ path: `${OUT}/1-ogretmen-cumartesi-0847.png` })
    await page.clock.setFixedTime(new Date(`${T}T10:52:00+03:00`))
    await page.reload()
    await expect(kart).toBeVisible()
    await expect(kart).toContainText('Şu an · 10:40–11:20')
    await expect(kart).toContainText('28')
    await expect(kart.locator('[aria-current="time"]')).toContainText('Kareköklü ifadeler')
    // Ders sürerken "şimdi" çizgisi çizilmez (ilerleme çubuğu gösterir)
    await expect(kart.locator('.ga-cizgi')).toHaveCount(0)
    await kart.screenshot({ path: `${OUT}/2-ogretmen-cumartesi-1052.png` })
    await erisim(page, '[data-card="derslerim"]')
    await page.clock.setFixedTime(new Date(`${T}T08:47:00+03:00`))
    await page.goto('/etut')
    const etutlerim = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Etütlerim' }) })
    await expect(etutlerim).toBeVisible()
    // Etüt gününde Etütlerim (yoklama) talep formundan önce gelir
    const basliklar = await page.locator('main h2').allInnerTexts()
    expect(basliklar.indexOf('Etütlerim')).toBeLessThan(basliklar.indexOf('Etüt talebi oluştur'))
    await expect(etutlerim.locator('.et-item').filter({ hasText: 'Üslü ifadeler' }).getByRole('button', { name: 'Geldi' }).first()).toBeVisible()
    await etutlerim.screenshot({ path: `${OUT}/4-etutlerim.png` })
    // Etüt gününden önce, koyu temalarda: "Öğrenciler" düğmesi okunur, açılınca adlar görünür
    await page.clock.setFixedTime(new Date(`2026-11-20T18:00:00+03:00`))
    await page.reload()
    // Etüt günü değilken de Etütlerim en üstte
    await expect(etutlerim).toBeVisible()
    const basliklar2 = await page.locator('main h2').allInnerTexts()
    expect(basliklar2.indexOf('Etütlerim')).toBeLessThan(basliklar2.indexOf('Etüt talebi oluştur'))
    const oge = etutlerim.locator('.et-item').filter({ hasText: 'Üslü ifadeler' })
    for (const tema of ['gece', 'uzay']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-skin', t), tema)
      await expect(oge.locator('summary')).toBeVisible()
      await erisim(page, 'main')
    }
    await oge.locator('summary').click()
    await expect(oge).toContainText(elif.full_name)
    await etutlerim.screenshot({ path: `${OUT}/4b-etutlerim-uzay.png` })
    await page.evaluate(() => document.documentElement.removeAttribute('data-skin'))
    await page.clock.setFixedTime(new Date(`${PZT}T08:20:00+03:00`))
    await page.goto('/')
    await expect(kart).toBeVisible()
    await kart.screenshot({ path: `${OUT}/3-ogretmen-pazartesi-0820.png` })
    await page.clock.setFixedTime(new Date(`${PZT}T11:05:00+03:00`))
    await page.reload()
    await expect(kart).toBeVisible()
    await kart.screenshot({ path: `${OUT}/3b-ogretmen-pazartesi-1105.png` })
    await logout(page)
    await page.clock.setFixedTime(new Date(`${T}T09:44:00+03:00`))
    await login(page, ...DEMO.ogrenci)
    await expect(menu(page).first()).toBeVisible()
    // Ana sayfada bugünkü etütler kartı
    const pk = page.locator('[data-card="program"]')
    await expect(pk.getByRole('heading', { name: 'Bugünkü etütlerin' })).toBeVisible()
    await expect(pk).toContainText('Sıradaki · 09:50')
    await expect(pk).toContainText('Fen Bilimleri')
    await erisim(page, '[data-card="program"]')
    await pk.screenshot({ path: `${OUT}/7-ogrenci-ana-etut.png` })
    await page.goto('/etut')
    const bolum = page.getByRole('region', { name: /etütleri$/ }).first()
    await expect(bolum).toBeVisible()
    await expect(bolum).toContainText('Sıradaki · 09:50')
    await expect(bolum).toContainText('Fen Bilimleri')
    await expect(bolum.locator('.ga-oge.gecmis')).toContainText('Üslü ifadeler')
    await erisim(page, 'main')
    await page.screenshot({ path: `${OUT}/5-ogrenci-etut-0944.png`, fullPage: true })
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.screenshot({ path: `${OUT}/6-ogrenci-etut-masaustu.png`, fullPage: true })
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
