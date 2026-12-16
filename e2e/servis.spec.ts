// Servis yoklaması (0124): servis rehberi sabah "Bindi" işaretler ve gönderir; veliye bildirim gider ve veli Servis'te görür;
// rehberi olmayan öğretmen uyarı görür; rehber öğretmen panoda bütün servisleri ve dikkat listesini görür.
import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login, logout, menuSayfa, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
const AD = 'E2E Servis'
async function temizle() {
  await svc.from('servisler').delete().eq('school_id', SCHOOL).eq('ad', AD)
  await svc.from('school_settings').delete().eq('school_id', SCHOOL).eq('key', 'modul.servis')
}
test.afterAll(temizle)

test('servis: rehber işaretler ve gönderir, veli görür, rehberi olmayan uyarı görür', async ({ page }) => {
  test.setTimeout(120_000)
  await temizle()
  await svc.from('school_settings').upsert({ school_id: SCHOOL, key: 'modul.servis', value: true }, { onConflict: 'school_id,key' })
  const mat = (await svc.from('profiles').select('id').eq('email', DEMO.matematik[0]).single()).data!
  const s = (await svc.from('servisler').insert({ school_id: SCHOOL, ad: AD }).select('id').single()).data!
  await svc.from('servis_rehberleri').insert({ servis_id: s.id, profile_id: mat.id, school_id: SCHOOL })
  await svc.from('servis_ogrencileri').upsert({ servis_id: s.id, student_id: ELIF, school_id: SCHOOL, durak: 'Kavşak', sira: 1 }, { onConflict: 'student_id' })

  // Rehberi olmayan öğretmen: yalnız uyarı
  await login(page, 'fen@buluskure.k12.tr', 'Fen12345!')
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Servis', exact: true }).click()
  await expect(page.getByText('Herhangi bir servis rehberliğiniz bulunmamaktadır.')).toBeVisible()
  await logout(page)

  // Servis rehberi: tek servisi doğrudan açılır
  await login(page, ...DEMO.matematik)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Servis', exact: true }).click()
  await expect(page.getByRole('heading', { name: AD })).toBeVisible()
  await page.getByRole('group', { name: 'Yoklama' }).getByRole('button', { name: 'Sabah' }).click()
  const satir = page.locator('.sv-satir', { hasText: 'Elif Yıldız' })
  await expect(satir).toContainText('Kavşak')
  await satir.getByRole('button', { name: 'Bindi', exact: true }).click()
  await expect(satir.getByRole('button', { name: 'Bindi', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(satir).toContainText('Bindi · Murat K.')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Yoklamayı gönder' }).click()
  await expect(page.getByText(/Yoklama gönderildi · 1 veliye bildirim/)).toBeVisible()
  await expect(satir).toContainText('veliye bildirildi')
  await logout(page)

  // Rehber öğretmen: pano
  await login(page, ...DEMO.rehber)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Servis', exact: true }).click()
  await page.getByRole('group', { name: 'Yoklama' }).getByRole('button', { name: 'Sabah' }).click()
  await expect(page.locator('.sv-kart', { hasText: AD })).toContainText('Gönderildi')
  await page.getByRole('button', { name: 'Servis listeleri' }).click()
  await expect(page.locator('.sv-servisler')).toContainText(AD)
  await logout(page)

  // Veli: Okul altında Servis; bugünkü durum
  await login(page, ...DEMO.veli)
  await menuSayfa(page, 'Servis')
  await expect(page.getByRole('heading', { name: new RegExp(`Elif Yıldız · ${AD}`) })).toBeVisible()
  await expect(page.locator('.sv-bugun-k').first()).toContainText('Bindi')
})
