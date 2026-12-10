// 0118: yayındaki programda kayıt sessiz; "Değişiklikleri bildir" son bildirimden bu yana etüdü değişen öğrencilere tek bildirim gönderir.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const TARIH = '2027-06-12' // Cumartesi
test('Değişiklikleri bildir: bekleyen öğrenci sayısı, onay, tek bildirim', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  await svc.from('etut_gunler').delete().eq('tarih', TARIH)
  const ogretmen = (await svc.from('profiles').select('id, full_name, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const ogr = (await svc.from('students').select('id, full_name, class_name').eq('school_id', ogretmen.school_id).eq('full_name', 'Elif Yıldız').single()).data!
  const saat = Array.from({ length: 5 }, (_, i) => ({ bas: `1${i}:00`, bit: `1${i}:40` }))
  // Bildirimi hiç yapılmamış yayındaki program: Elif bildirim bekler
  const gun = (await svc.from('etut_gunler').insert({ school_id: ogretmen.school_id, tarih: TARIH, kademe: 'ortaokul', saatler: saat, durum: 'yayinda' }).select('id').single()).data!
  const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: ogretmen.school_id, ders: 1, teacher_id: ogretmen.id, teacher_name: ogretmen.full_name, tur: 'etut', konu: 'E2E Kesirler' }).select('id').single()).data!
  await svc.from('etut_ogrenciler').insert({ hucre_id: h.id, gun_id: gun.id, school_id: ogretmen.school_id, ders: 1, student_id: ogr.id, student_name: ogr.full_name, class_name: ogr.class_name })
  try {
    await login(page, ...DEMO.rehber)
    await expect(menu(page).first()).toBeVisible()
    await page.goto(`/etut?tarih=${TARIH}&kademe=ortaokul`)
    const dugme = page.getByRole('button', { name: /^Değişiklikleri bildir/ })
    await expect(dugme).toHaveText(/Değişiklikleri bildir \(1 öğrenci\)/)
    await expect(page.getByRole('button', { name: 'Yayınla', exact: true })).toHaveCount(0)
    const once = new Date().toISOString()
    await dugme.click()
    await expect(page.getByText('1 öğrencinin etüdü son bildirimden bu yana değişti.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Bildirim gönder' }).click()
    await expect(page.getByText('1 öğrenciye ve velisine bildirim gitti')).toBeVisible()
    await expect(dugme).toBeDisabled()
    await expect(dugme).toHaveText(/^\s*Değişiklikleri bildir\s*$/)
    const n = (await svc.from('notifications').select('text').eq('type', 'etut').gte('created_at', once)).data ?? []
    expect(n.length).toBeGreaterThan(0)
    expect(n.every((x) => x.text.startsWith('Etüt programı güncellendi'))).toBe(true)
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
