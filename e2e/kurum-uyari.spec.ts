// Başka kurumun hesabıyla giriş (ör. kurs hesabıyla kolej adresi): bekleme, KVKK ya da veri ekranı açılmaz; kişi kendi kurumunun
// adresine yönlendirilir. Okul satırı okunamayan (onaysız) hesapta kurum, kayıtta yazılan user_metadata.school'dan gelir.
// Kurs derlemesinde (VITE_SCHOOL_SLUG=kure-kurs) kolej hesabı aynı uyarıyı okul satırından (RLS, my_school) alır.
import { test, expect } from '@playwright/test'
import { DEMO, login, logout, service } from './helpers'

const svc = service()
const PASS = 'Kurum123!'
const U = { email: `e2e-kurum-${Date.now() % 100000}@ornek.com`, id: '' }

test.describe.serial('Başka kurumun hesabıyla giriş', () => {
  test.beforeAll(async () => {
    const { data, error } = await svc.auth.admin.createUser({
      email: U.email,
      password: PASS,
      email_confirm: true,
      user_metadata: { school: 'bulus-kure', consent_version: 'v1', acik_riza_version: 'ACIK-RIZA-1.0', role: 'ogretmen', full_name: 'Kurum Deneme', branch: 'Matematik' },
    })
    if (error) throw error
    U.id = data.user.id
    // Kurs kaydını taklit eder: hesabın kurumu kure-kurs (profil satırı onaysız kalır, hiçbir veri okuyamaz)
    await svc.auth.admin.updateUserById(U.id, { user_metadata: { school: 'kure-kurs' } })
  })
  test.afterAll(async () => {
    if (U.id) await svc.auth.admin.deleteUser(U.id)
  })

  test('kurs hesabı kolej adresinde uyarı görür, bekleme ekranı açılmaz', async ({ page }) => {
    await login(page, U.email, PASS)
    await expect(page.getByRole('heading', { name: 'Bu hesap başka bir kuruma kayıtlı' })).toBeVisible()
    await expect(page.getByText('Küre Özel Öğretim Kursu', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'kurs.buluskurementor.com adresine git' })).toBeVisible()
    await expect(page.getByText('Kaydın onay bekliyor')).toHaveCount(0)
    await page.getByRole('button', { name: 'Çıkış yap' }).click()
    await expect(page.getByRole('button', { name: 'Giriş yap' }).last()).toBeVisible()
  })

  test('kolej hesabı kolej adresinde uyarı görmez', async ({ page }) => {
    await login(page, ...DEMO.matematik)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Bu hesap başka bir kuruma kayıtlı' })).toHaveCount(0)
    await logout(page)
  })
})
