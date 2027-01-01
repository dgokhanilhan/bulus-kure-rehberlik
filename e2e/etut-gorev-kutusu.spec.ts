// Excel şablonundan gelen öğrencisiz "DERSHANE" / "OKUL" kutuları görev gibi görünür: uyarı, "0 öğrenci" ve öğretmende etüt kartı yok.
import { test, expect } from '@playwright/test'
import { DEMO, login, logout, menu, service, shot } from './helpers'

const TARIH = '2026-10-31' // Cumartesi
test('öğrencisiz DERSHANE ve OKUL uyarı vermez; öğrencisi unutulan etüt uyarır', async ({ page }) => {
  test.setTimeout(90_000)
  const svc = service()
  await svc.from('etut_gunler').delete().eq('tarih', TARIH)
  const t = (await svc.from('profiles').select('id, full_name, school_id').eq('email', DEMO.matematik[0]).single()).data!
  const ogr = (await svc.from('students').select('id, full_name, class_name').eq('school_id', t.school_id).eq('class_name', '8/B').limit(1).single()).data!
  const saatler = Array.from({ length: 5 }, (_, i) => ({ bas: `0${i + 1}:00`, bit: `0${i + 1}:40` }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: t.school_id, tarih: TARIH, kademe: 'ortaokul', saatler, durum: 'yayinda' }).select('id').single()).data!
  const hucre = { gun_id: gun.id, school_id: t.school_id, teacher_id: t.id, teacher_name: t.full_name, tur: 'etut' }
  const h = await svc
    .from('etut_hucreler')
    .insert([
      { ...hucre, ders: 1, konu: 'DERSHANE' },
      { ...hucre, ders: 2, konu: 'OKUL' },
      { ...hucre, ders: 3, konu: 'Unutulan etüt' },
      { ...hucre, ders: 4, konu: 'Üslü ifadeler' },
    ])
    .select('id, ders')
  expect(h.error).toBeNull()
  await svc.from('etut_ogrenciler').insert({ hucre_id: h.data!.find((x) => x.ders === 4)!.id, gun_id: gun.id, school_id: t.school_id, ders: 4, student_id: ogr.id, student_name: ogr.full_name, class_name: ogr.class_name })
  try {
    await page.clock.setFixedTime(new Date(`${TARIH}T10:00:00+03:00`))
    await login(page, ...DEMO.rehber)
    await menu(page).filter({ hasText: 'Etüt' }).click()
    const kutu = (d: number) => page.getByRole('button', { name: `${t.full_name} ${d}. ders`, exact: true })
    await expect(kutu(1)).toHaveText('DERSHANE')
    await expect(kutu(1)).toHaveClass(/busy/)
    await expect(kutu(2)).toHaveText('OKUL')
    await expect(kutu(4)).toContainText('1 öğrenci')
    const uyari = page.locator('.et-issues')
    await expect(uyari).toContainText(`${t.full_name} · 3. ders: etütte öğrenci yok.`)
    await expect(uyari).not.toContainText('1. ders: etütte')
    await expect(uyari).not.toContainText('2. ders: etütte')
    await shot(page, 'etut-gorev-kutusu')

    await logout(page)
    await login(page, ...DEMO.matematik)
    await menu(page).filter({ hasText: 'Etüt' }).click()
    const gunum = page.getByRole('group', { name: /etütlerim$/ }).first()
    await expect(gunum).toContainText('2 etüt')
    await expect(gunum).toContainText('Üslü ifadeler')
    await expect(gunum).not.toContainText('DERSHANE')
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
