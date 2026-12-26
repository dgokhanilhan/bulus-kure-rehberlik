// Deneme günü yoklaması boşa düşmesin (0134): programda "GÖZETMEN" seçilince sınıf sorulur ve yoklama listesi açılır; yalnız yazı
// yazılırsa uyarı çıkar, yayınlarken sorulur; sınav sabahı listesi olmayan gözetmen sınıfını seçip listeyi kendisi açar.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
const cumartesi = (n: number) => {
  const d = new Date(Date.now() + 3 * 3600_000)
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) + 7 * n)
  return d.toISOString().slice(0, 10)
}
const TARIH = cumartesi(6)
const BUGUN = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)
const saatler = [['09:00', '09:40'], ['09:50', '10:30'], ['10:40', '11:20'], ['11:30', '12:10'], ['12:20', '13:00']].map(([bas, bit]) => ({ bas, bit }))
const temizle = async (t: string) => {
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', t)
  await svc.from('etut_denemeler').delete().eq('school_id', SCHOOL).eq('tarih', t)
}
const kisi = async (email: string) => (await svc.from('profiles').select('id, full_name').eq('email', email).single()).data!
const ogrSayisi = async () => {
  const c = (await svc.from('classes').select('id').eq('school_id', SCHOOL).in('name', ['8/A', '8/B'])).data!.map((x) => x.id)
  return (await svc.from('students').select('id').in('class_id', c).is('archived_at', null)).data!.length
}
test.afterAll(() => temizle(TARIH))

test('gözetmen yazısı uyarır; sınıf seçilince iki sınıfın tek yoklama listesi açılır', async ({ page }) => {
  test.setTimeout(120_000)
  await temizle(TARIH)
  const mat = await kisi('matematik@buluskure.k12.tr')
  const fen = await kisi('fen@buluskure.k12.tr')
  const n = await ogrSayisi()
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', saatler }).select('id').single()).data!
  for (const ders of [2, 3])
    await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders, teacher_id: mat.id, teacher_name: mat.full_name, tur: 'mesgul', aciklama: 'Sınav gözetmeni' })
  await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders: 5, teacher_id: fen.id, teacher_name: fen.full_name, tur: 'mesgul', aciklama: 'Sınav gözetmeni' })
  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByLabel('Cumartesi').first().selectOption(TARIH)

  const panel = page.getByTestId('deneme-hazirlik')
  await expect(panel).toContainText(`${mat.full_name} gözetmen yazılmış, yoklama listesi yok`)
  await page.screenshot({ path: 'test-results/deneme-hazirlik-1.png', fullPage: true })
  // Yayınlarken sorulur
  await page.getByRole('button', { name: 'Yayınla', exact: true }).click()
  const uyari = page.getByRole('dialog', { name: 'Yoklama listesi eksik' })
  await expect(uyari).toContainText(mat.full_name)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/deneme-hazirlik-2.png' })
  await page.keyboard.press('Escape')
  await expect(uyari).toBeHidden()

  // Hücre → GÖZETMEN → sınıfını seç
  await page.getByRole('button', { name: `${mat.full_name} 2. ders` }).click()
  await expect(page.getByTestId('gozetmen-liste')).toContainText('yoklama alacak mı?')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/deneme-hazirlik-3.png' })
  await page.getByRole('button', { name: 'Sınıfını seç, yoklama listesini aç' }).click()
  const pencere = page.getByRole('dialog', { name: /^Deneme ·/ })
  await pencere.getByRole('button', { name: /^8\/A/ }).click()
  await pencere.getByRole('button', { name: /^8\/B/ }).click()
  await expect(pencere.getByLabel(/tek salonda/)).toBeChecked()
  const sec = pencere.getByLabel('1. oturum 8/A, 8/B gözetmeni')
  await expect(sec).toHaveValue(mat.id)
  await page.screenshot({ path: 'test-results/deneme-hazirlik-4.png' })
  await pencere.getByTestId('deneme-kaydet').click()

  // İkinci oturumun gözetmeni de elle yazılmış: aynı deneme açılır, boş oturumuna hazır yazılır
  await expect(panel).toContainText(`${fen.full_name} gözetmen yazılmış`)
  await expect(panel).not.toContainText(mat.full_name)
  await panel.getByRole('button', { name: 'Sınıfını seç' }).click()
  await expect(sec).toHaveValue(mat.id)
  await expect(pencere.getByLabel('2. oturum 8/A, 8/B gözetmeni')).toHaveValue(fen.id)
  await pencere.getByTestId('deneme-kaydet').click()
  await expect(panel).toContainText('Değişiklikler kaydedilmedi')
  await expect(page.getByRole('button', { name: `${mat.full_name} 1. ders` })).toContainText(`Yoklama · ${n} öğrenci`)
  await panel.getByRole('button', { name: 'Programı kaydet' }).click()
  await expect(panel).toContainText('Program yayınlanmadı')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Yayınla', exact: true }).click()
  await expect(panel).toContainText('Deneme yoklaması hazır')
  await expect(panel).toContainText(`${mat.full_name} (${n} öğrenci)`)
  await page.screenshot({ path: 'test-results/deneme-hazirlik-5.png', fullPage: true })
  const h = (await svc.from('etut_hucreler').select('ders, tur, salon, aciklama, teacher_id, etut_ogrenciler(id)').eq('gun_id', gun.id).order('ders')).data!
  expect(h.filter((x) => x.teacher_id === fen.id).map((x) => `${x.ders}|${x.tur}`)).toEqual(['3|mesgul', '4|mesgul', '5|mesgul'])
  expect(h.filter((x) => x.teacher_id === mat.id).map((x) => `${x.ders}|${x.tur}|${x.etut_ogrenciler.length}`)).toEqual([`1|etut|${n}`, '2|mesgul|0', '3|mesgul|0'])
  expect(h.some((x) => x.aciklama === 'Sınav gözetmeni')).toBe(false)
  expect((await svc.from('etut_denemeler').select('id').eq('tarih', TARIH)).data).toHaveLength(1)
  const dn = (await svc.from('etut_denemeler').select('ad, class_ids, oturumlar').eq('tarih', TARIH).single()).data!
  expect(dn.ad).toBe('8. sınıf denemesi')
  expect(Object.keys(dn.oturumlar[0].gozetmen).sort()).toEqual([...dn.class_ids].sort())

  // Lise programı: aynı sınıflar için ikinci liste açılmaz, ortaokuldaki denemeye yönlendirir
  await page.getByRole('button', { name: 'Lise', exact: true }).click()
  await page.getByTestId('deneme-ekle').click()
  await pencere.getByRole('button', { name: 'Ortaokul sınıfları' }).click()
  await expect(pencere.getByRole('button', { name: /^8\/A/ })).toBeDisabled()
  await pencere.getByRole('button', { name: 'O denemeyi aç' }).click()
  await expect(pencere).toContainText('Ortaokul')
  await expect(pencere.getByLabel('1. oturum 8/A, 8/B gözetmeni')).toHaveValue(mat.id)
})

test('sınav sabahı: listesi olmayan gözetmen sınıfını seçip listeyi açar', async ({ page }) => {
  test.skip(cumartesi(0) !== BUGUN, 'Yalnız Cumartesi günü çalışır (kural: liste sınav günü açılır)')
  // Fen: etut.spec aynı gün matematik öğretmenine de gözetmenlik yazar
  const fen = await kisi('fen@buluskure.k12.tr')
  const var_ = (await svc.from('etut_gunler').select('id').eq('school_id', SCHOOL).eq('tarih', BUGUN).eq('kademe', 'lise')).data!
  test.skip(var_.length > 0, 'Bugünün programı dolu')
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: BUGUN, kademe: 'lise', saatler, durum: 'yayinda' }).select('id').single()).data!
  try {
    await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders: 2, teacher_id: fen.id, teacher_name: fen.full_name, tur: 'mesgul', aciklama: 'Sınav gözetmeni' })
    await login(page, ...DEMO.fen)
    await menu(page).filter({ hasText: 'Etüt' }).click()
    const kart = page.getByTestId('gozetmen-liste-ac')
    await kart.getByRole('button', { name: '8/A', exact: true }).click()
    await kart.getByRole('button', { name: '8/B', exact: true }).click()
    await page.screenshot({ path: 'test-results/deneme-hazirlik-6.png' })
    await kart.getByRole('button', { name: 'Yoklama listesini aç' }).click()
    await expect(page.getByText('Yoklama listen açıldı')).toBeVisible()
    await expect(kart).toHaveCount(0)
    await page.locator('.et-yrow').filter({ hasText: 'Ayşe Çelik' }).getByRole('button', { name: 'Geldi', exact: true }).click()
    await expect.poll(async () => (await svc.from('etut_ogrenciler').select('id').eq('gun_id', gun.id).eq('yoklama', 'geldi')).data!.length).toBe(1)
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
