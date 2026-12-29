// Program → "Yazılı çalışmaları": takvimdeki yazılıdan sınıf sınıf hazır etüt. Eklenen taslağa yazılır, "Kaydet"e kadar kaydedilmez.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const TARIH = '2027-05-22' // Cumartesi
const ETIKET = 'E2E yazılı çalışması'

test('yazılı çalışması: takvimden öneri, tek dokunuşla sınıf ekleme, kaydet', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  const mat = (await svc.from('profiles').select('id, full_name, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const siniflar = (await svc.from('classes').select('id, name').eq('school_id', mat.school_id).in('name', ['8/A', '8/B']).order('name')).data!
  const [a, b] = siniflar as [{ id: string; name: string }, { id: string; name: string }]
  const aOgr = (await svc.from('students').select('id').eq('class_id', a.id).is('archived_at', null)).data!
  const temizle = async () => {
    await svc.from('etut_gunler').delete().eq('school_id', mat.school_id).eq('tarih', TARIH)
    await svc.from('calendar_events').delete().eq('school_id', mat.school_id).eq('description', ETIKET)
  }
  await temizle()
  const olay = (title: string, gun: string, class_ids: string[]) => ({ school_id: mat.school_id, title, description: ETIKET, type: 'yazili', target: 'sinif', class_id: class_ids[0], class_ids, starts_on: gun, ends_on: gun })
  const ek = await svc.from('calendar_events').insert([olay('Matematik 2. yazılı', '2027-05-24', [a.id, b.id]), olay('Fen Bilimleri 2. yazılı', '2027-06-01', [a.id])])
  expect(ek.error).toBeNull()
  const kayitli = async () => (await svc.from('etut_hucreler').select('ders, konu, teacher_id, etut_gunler!inner(tarih, durum), etut_ogrenciler(student_id)').eq('etut_gunler.tarih', TARIH)).data ?? []
  try {
    await login(page, ...DEMO.rehber)
    await expect(menu(page).first()).toBeVisible()
    await page.goto(`/etut?tarih=${TARIH}&kademe=ortaokul`)
    const serit = page.getByTestId('yazili-oneri')
    await expect(serit).toContainText('24 May · 2 kaldı')
    await serit.getByRole('button', { name: 'Listeyi aç' }).click()
    const pencere = page.getByRole('dialog', { name: 'Yazılı çalışmaları' })
    const satir = pencere.getByRole('group', { name: '8/A Matematik yazılı çalışması' })
    await expect(satir.getByLabel('8/A Matematik öğretmeni')).toHaveValue(mat.id)
    // Sonraki haftanın yazılısı ayrı ve kapalı durur
    await expect(pencere.getByText('Ondan sonraki haftanın yazılıları · 1 çalışma')).toBeVisible()
    await satir.getByRole('button', { name: '8/A Matematik yazılı çalışmasını ekle' }).click()
    await expect(satir.getByText(/Eklendi/)).toBeVisible()
    // Yalnız öneri: kaydetmeden veritabanına yazılmaz
    expect(await kayitli()).toHaveLength(0)
    // Aynı öğretmen, sınıfın ikinci çalışmasında başka saate geçer
    const satirB = pencere.getByRole('group', { name: '8/B Matematik yazılı çalışması' })
    await expect(satirB.getByLabel('8/B Matematik ders saati')).toHaveValue('2')
    await page.screenshot({ path: 'e2e-artifacts/yazili-calismasi.png' })
    await page.setViewportSize({ width: 390, height: 844 })
    const tasma = await pencere.evaluate((e) => e.scrollWidth - e.clientWidth)
    expect(tasma).toBeLessThanOrEqual(1)
    await page.screenshot({ path: 'e2e-artifacts/yazili-calismasi-telefon.png' })
    await page.setViewportSize({ width: 1280, height: 900 })
    // Geri al, yeniden ekle
    await pencere.getByRole('button', { name: 'Son eklemeyi geri al' }).click()
    await expect(satir.getByText(/Eklendi/)).toHaveCount(0)
    await pencere.getByRole('button', { name: 'Kalan 2 çalışmayı yerleştir' }).click()
    await expect(pencere.getByText(/Eklendi/)).toHaveCount(2)
    await pencere.getByRole('button', { name: 'Tamam', exact: true }).click()
    await expect(serit).toHaveCount(0)
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
    await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
    await expect.poll(async () => (await kayitli()).length).toBe(2)
    const h = (await kayitli()).find((x) => x.konu === '8/A · Matematik yazılı çalışması')!
    expect(h.teacher_id).toBe(mat.id)
    expect(h.etut_ogrenciler.map((o) => o.student_id).sort()).toEqual(aOgr.map((o) => o.id).sort())
    expect((h.etut_gunler as unknown as { durum: string }).durum).toBe('taslak')
  } finally {
    await temizle()
  }
})

test('yazılı kutusu: tek dokunuşla boş saatlere yerleşir, işareti kalkan ders eklenmez, geri alınır', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  const TARIH2 = '2027-06-05'
  const mat = (await svc.from('profiles').select('id, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const [a, b] = (await svc.from('classes').select('id, name').eq('school_id', mat.school_id).in('name', ['8/A', '8/B']).order('name')).data! as unknown as [{ id: string }, { id: string }]
  const temizle = async () => {
    await svc.from('etut_gunler').delete().eq('school_id', mat.school_id).eq('tarih', TARIH2)
    await svc.from('calendar_events').delete().eq('school_id', mat.school_id).eq('description', ETIKET + ' 2')
  }
  await temizle()
  const olay = (title: string, gun: string) => ({ school_id: mat.school_id, title, description: ETIKET + ' 2', type: 'yazili', target: 'sinif', class_id: a.id, class_ids: [a.id, b.id], starts_on: gun, ends_on: gun })
  expect((await svc.from('calendar_events').insert([olay('Matematik 2. yazılı', '2027-06-07'), olay('Fen Bilimleri 2. yazılı', '2027-06-09')])).error).toBeNull()
  try {
    await login(page, ...DEMO.rehber)
    await expect(menu(page).first()).toBeVisible()
    await page.goto(`/etut?tarih=${TARIH2}&kademe=ortaokul`)
    const kutu = page.getByTestId('yazili-oneri')
    await expect(kutu).toContainText('7 – 9 Haziran')
    await kutu.getByRole('button', { name: /Fen Bilimleri/ }).click()
    await kutu.getByRole('button', { name: 'Boş saatlere otomatik yerleştir (2)' }).click()
    await expect(kutu).toContainText('✓ 2 yazılı çalışması boş saatlere yerleşti')
    await expect(page.locator('.yz-yeni')).toHaveCount(2)
    await kutu.getByRole('button', { name: 'Geri al' }).click()
    await expect(page.locator('.yz-yeni')).toHaveCount(0)
    await kutu.getByRole('button', { name: /Fen Bilimleri/ }).click()
    await kutu.getByRole('button', { name: 'Boş saatlere otomatik yerleştir (4)' }).click()
    await expect(page.locator('.yz-yeni')).toHaveCount(4)
    await page.screenshot({ path: 'e2e-artifacts/yazili-kutu.png' })
    await page.setViewportSize({ width: 390, height: 844 })
    await kutu.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await kutu.screenshot({ path: 'e2e-artifacts/yazili-kutu-telefon.png' })
    // Kaydedilmeden veritabanına yazılmaz
    expect((await svc.from('etut_gunler').select('id').eq('tarih', TARIH2).eq('school_id', mat.school_id)).data).toHaveLength(0)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
    await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
    await expect(page.locator('.yz-yeni')).toHaveCount(0)
    await expect(kutu).toHaveCount(0)
  } finally {
    await temizle()
  }
})

test('yazılı kutusu: öğretmen doluysa aynı düzeyden sınıfla birleştirme önerilir', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  const TARIH3 = '2027-06-12'
  const mat = (await svc.from('profiles').select('id, full_name, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const [a, b] = (await svc.from('classes').select('id, name').eq('school_id', mat.school_id).in('name', ['8/A', '8/B']).order('name')).data! as unknown as [{ id: string }, { id: string }]
  const temizle = async () => {
    await svc.from('etut_gunler').delete().eq('school_id', mat.school_id).eq('tarih', TARIH3)
    await svc.from('calendar_events').delete().eq('school_id', mat.school_id).eq('description', ETIKET + ' 3')
  }
  await temizle()
  expect((await svc.from('calendar_events').insert({ school_id: mat.school_id, title: 'Matematik 2. yazılı', description: ETIKET + ' 3', type: 'yazili', target: 'sinif', class_id: a.id, class_ids: [a.id, b.id], starts_on: '2027-06-14', ends_on: '2027-06-14' })).error).toBeNull()
  const saat = (bas: string, bit: string) => ({ bas, bit })
  const gun = await svc
    .from('etut_gunler')
    .insert({ school_id: mat.school_id, tarih: TARIH3, kademe: 'ortaokul', saatler: [saat('09:00', '09:40'), saat('09:50', '10:30'), saat('10:40', '11:20'), saat('11:30', '12:10'), saat('12:20', '13:00')] })
    .select('id')
    .single()
  expect(gun.error).toBeNull()
  const dolu = await svc.from('etut_hucreler').insert([2, 3, 4, 5].map((ders) => ({ school_id: mat.school_id, gun_id: gun.data!.id, ders, teacher_id: mat.id, teacher_name: mat.full_name, tur: 'mesgul', aciklama: 'Toplantı' })))
  expect(dolu.error).toBeNull()
  try {
    await login(page, ...DEMO.rehber)
    await expect(menu(page).first()).toBeVisible()
    await page.goto(`/etut?tarih=${TARIH3}&kademe=ortaokul`)
    const kutu = page.getByTestId('yazili-oneri')
    await kutu.getByRole('button', { name: 'Boş saatlere otomatik yerleştir (2)' }).click()
    await expect(kutu).toContainText('✓ 1 yazılı çalışması boş saatlere yerleşti')
    await expect(kutu.getByRole('list', { name: 'Sığmayan çalışmalar' })).toContainText('8/B · Matematik')
    await page.screenshot({ path: 'e2e-artifacts/yazili-birlestir.png' })
    await kutu.getByRole('button', { name: '8/B Matematik: 8/A ile birleştir' }).click()
    await expect(page.getByRole('button', { name: `${mat.full_name} 1. ders` })).toContainText('8/A, 8/B · Matematik yazılı çalışması')
    await expect(kutu.getByRole('list', { name: 'Sığmayan çalışmalar' })).toHaveCount(0)
  } finally {
    await temizle()
  }
})
