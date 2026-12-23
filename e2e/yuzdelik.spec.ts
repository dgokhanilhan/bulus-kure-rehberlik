// Yüzdelik dilim (0126): profil ve Özet kartı, hedefte yüzdelik ölçütü, rapor özeti, Yönetim'den lise yüzdeliği ekleme.
import { test, expect, type Page } from '@playwright/test'
import { DEMO, ELIF, login, loginAdmin, logout, openStudent, resetAdminMfa, service, shot } from './helpers'

const YIL = 2094
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const ex = (n: number) => `00000000-0000-4000-8002-00000000000${n}`
const dl = (s: number, k: number) => ({ s, k, y: Math.round((s / k) * 10000) / 100 })
const DERECE = [
  [2, { tr: dl(322, 1921), il: dl(47, 415), tek: false }],
  [3, { tr: dl(900, 8000), il: null, tek: true }],
  [4, { tr: dl(4965, 23148), il: dl(59, 687), tek: false }],
  [5, { tr: dl(1200, 12000), il: dl(20, 400), tek: false }],
] as const
const OKULLAR = [
  ['Yüzdelik Fen Lisesi', 495.1, 0.5],
  ['Yüzdelik Anadolu Lisesi', 420.3, 14],
  ['Yüzdelik Kız Lisesi', 350.4, 40],
] as const

async function tasmaYok(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

test.beforeAll(async () => {
  const svc = service()
  for (const [n, derece] of DERECE) await svc.from('exam_results').update({ derece }).eq('exam_id', ex(n)).eq('student_id', ELIF)
  await svc.from('hedef_programlar').delete().eq('yil', YIL)
  const { error } = await svc.from('hedef_programlar').insert(
    OKULLAR.map(([kurum, taban_puan], i) => ({ school_id: SCHOOL, sinav: 'LGS', yil: YIL, kod: `yz-${i}`, kurum, il: 'Bartın', ilce: 'Merkez', birim: 'Anadolu Lisesi', taban_puan })),
  )
  if (error) throw error
})
test.afterAll(async () => {
  const svc = service()
  await svc.from('exam_results').update({ derece: null }).eq('student_id', ELIF)
  await svc.from('hedef_programlar').delete().eq('yil', YIL)
})

test('yönetici yüklü listeye yüzdelik ekler; rehber yüzdeliğe göre karşılaştırır; rapor özetinde görünür', async ({ page }) => {
  test.setTimeout(150_000)
  await resetAdminMfa()
  await loginAdmin(page)
  await page.goto('/yonetim?sekme=hedefler')
  const csv = ['Okul;İl;İlçe;Okul türü;Alan / dil;Taban puan;Yüzdelik;Kontenjan', ...OKULLAR.map(([a, t, y]) => `${a};Bartın;Merkez;Anadolu Lisesi;;${String(t).replace('.', ',')};${String(y).replace('.', ',')};90`)].join('\n')
  await page.locator('#hdYuzdelik').setInputFiles({ name: 'yuzdelik.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByTestId('lise-yuzdelik-onizleme')).toContainText('3 okul eşleşti.')
  await shot(page, 'yuzdelik-lise-yukle')
  await page.getByRole('button', { name: 'Yüzdelikleri kaydet' }).click()
  await expect(page.getByText('3 okulun yüzdelik dilimi kaydedildi.')).toBeVisible()
  await logout(page)

  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'gelisim')
  const kart = page.getByTestId('yuzdelik-kart').first()
  await expect(kart).toContainText('İlk %10,0')
  await expect(kart).toContainText('İlk %5,0')
  await expect(kart).toContainText('12.000 öğrencide 1.200.')
  await expect(kart.locator('.yz-son > li')).toHaveCount(4)
  await expect(kart).toContainText('LGS yüzdeliği değildir')
  await shot(page, 'yuzdelik-profil')

  await openStudent(page, ELIF, 'hedef')
  const sek = page.getByTestId('hedef-sekme')
  await expect(sek.getByTestId('hedef-yuzdelik')).toContainText('Türkiye yüzdeliği (son 3 deneme)')
  await expect(sek.getByTestId('hedef-yuzdelik')).toContainText('İlk %14,2')
  await sek.getByRole('radio', { name: 'Yüzdeliğe göre' }).or(sek.getByRole('button', { name: 'Yüzdeliğe göre' })).first().click()
  await expect(sek).toContainText('Türkiye yüzdeliğiyle karşılaştırılır; tahminidir')
  const satir = sek.getByTestId('hedef-oneri').filter({ hasText: 'Yüzdelik Anadolu Lisesi' })
  await expect(satir).toContainText('İlk %14')
  await satir.getByRole('button', { name: /hedef olarak ekle/ }).click()
  await expect(sek.getByTestId('hedefler')).toContainText('dilim var')
  await shot(page, 'yuzdelik-hedef')

})

test('veli raporu: özet, ayrıntı ve PDF yüzdelikle', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'gelisim')
  await page.getByRole('button', { name: 'Veli raporu' }).click()
  const kagit = page.getByTestId('report-paper')
  await expect(page.getByTestId('rapor-ozet').locator('.oz-ust .yz-kutu')).toHaveText([/Türkiye.*İlk %10,0/, /Bartın.*İlk %5,0/])
  await expect(kagit).toContainText('Bu denemede Türkiye genelinde ilk %10,0, Bartın genelinde ilk %5,0 içinde yer aldı')
  await page.getByTestId('rapor-ozet').screenshot({ path: 'e2e-artifacts/yuzdelik-rapor-ozet.png' })
  await expect(kagit).toContainText('Türkiye yüzdelik dilimi')
  const dl = page.waitForEvent('download')
  await page.getByRole('dialog', { name: 'Rapor' }).getByRole('button', { name: /PDF/ }).first().click()
  await (await dl).saveAs('e2e-artifacts/yuzdelik-rapor.pdf')
})

test('veli ve öğrenci: Özet kartı ve Hedefim ölçütü; telefonda taşma yok', async ({ page }) => {
  for (const [kim, ad] of [
    [DEMO.veli, 'veli'],
    [DEMO.ogrenci, 'ogrenci'],
  ] as const) {
    await login(page, ...kim)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/ozet')
    await expect(page.getByTestId('yuzdelik-kart')).toContainText('İlk %10,0')
    await tasmaYok(page)
    await shot(page, `yuzdelik-ozet-${ad}`)
    await page.goto('/hedefim')
    await page.getByRole('radio', { name: 'Yüzdeliğe göre' }).or(page.getByRole('button', { name: 'Yüzdeliğe göre' })).first().click()
    await expect(page.getByTestId('hedefim-yuzdelik')).toContainText('İlk %14,2')
    await expect(page.getByTestId('hedefim')).toContainText('LGS yüzdeliği değildir')
    await tasmaYok(page)
    await shot(page, `yuzdelik-hedefim-${ad}`)
    await page.setViewportSize({ width: 1280, height: 800 })
    await logout(page)
  }
})
