import { expect, test } from '@playwright/test'
import { DEMO, login, resetAdminMfa, totpCode } from './helpers'

const GUN = 24 * 3600_000
const kayit = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('bk.guven') ?? 'null') as { uid: string; until: number } | null)

test('Bu cihaza 30 gün güven: kod girişinde seçilir, ayarlarda görünür ve kaldırılır; süre dolunca oturum yalnız bu cihazda kapanır', async ({ page }) => {
  await resetAdminMfa()
  await login(page, ...DEMO.admin)
  await expect(page.getByText('İki adımlı doğrulama')).toBeVisible()
  const gizli = (await page.getByTestId('totp-secret').innerText()).replace(/\s/g, '')

  // Varsayılan kapalı (okuldaki ortak bilgisayarlar)
  const sec = page.getByRole('checkbox', { name: /Bu cihaza 30 gün güven/ })
  await expect(sec).not.toBeChecked()
  await sec.check()
  await page.getByLabel('Kod').fill(await totpCode(gizli))
  await page.getByRole('button', { name: 'Doğrula ve gir' }).click()
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()

  const k = await kayit(page)
  expect(k?.until).toBeGreaterThan(Date.now() + 30 * GUN - 10 * 60_000)
  expect(k?.until).toBeLessThan(Date.now() + 30 * GUN + 60_000)

  // Yeniden açınca oturum açık (kod sorulmaz)
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()

  // Hesap ayarları: güven durumu, kaldırma ve yeniden verme
  await page.goto('/hesap-ayarlari')
  const durum = page.getByTestId('guven-durum')
  await expect(durum).toContainText('tarihine kadar güvenilir')
  await page.getByRole('button', { name: 'Bu cihazın güvenini kaldır' }).click()
  await expect(durum).toContainText('güvenilir olarak işaretli değil')
  await expect(durum).toContainText('Yönetici oturumu 8 saat sonra kapanır')
  expect(await kayit(page)).toBeNull()
  await page.getByRole('button', { name: 'Bu cihaza 30 gün güven' }).click()
  await expect(durum).toContainText('tarihine kadar güvenilir')
  // Ayarlardan verilen güven son kod girişinden sayılır: 30 günü aşmaz
  expect((await kayit(page))!.until).toBeLessThanOrEqual(k!.until + 60_000)
  await expect(page.getByRole('button', { name: 'Tüm cihazlardan çıkış yap' })).toBeVisible()

  // Süre dolunca: oturum bu cihazda kapanır, bilgi verilir, güven kaydı silinir
  await page.evaluate(() => {
    const v = JSON.parse(localStorage.getItem('bk.guven')!) as { uid: string }
    localStorage.setItem('bk.guven', JSON.stringify({ uid: v.uid, until: Date.now() - 1000 }))
  })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Giriş yap' }).last()).toBeVisible()
  await expect(page.getByRole('status')).toContainText('30 günlük güven süresi doldu')
  expect(await kayit(page)).toBeNull()

  // Yeni girişte kod yine sorulur (güven doğrulamayı atlamaz)
  await login(page, ...DEMO.admin)
  await expect(page.getByText('“Buluş Küre” hesabının 6 haneli kodunu yaz')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /Bu cihaza 30 gün güven/ })).not.toBeChecked()
})
