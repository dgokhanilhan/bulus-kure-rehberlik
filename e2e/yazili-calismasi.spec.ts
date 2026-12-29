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
    await expect(serit).toContainText('2 hazır yazılı çalışması (8/A, 8/B)')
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
