// Yoklama'nın seçilen yöneticinin sol menüsünde görünmesi (0142)
import { test, expect } from '@playwright/test'
import { DEMO, login, loginAdmin, menu, resetAdminMfa, service, shot } from './helpers'

const svc = service()
const temizle = async () => {
  await svc.from('yoklama_menusu').delete().not('id', 'is', null)
}
test.beforeAll(async () => {
  await resetAdminMfa()
  await temizle()
})
test.afterAll(temizle)

test('seçilen yöneticinin menüsüne Yoklama gelir, kaldırılınca gider', async ({ page }) => {
  await loginAdmin(page)
  const yoklama = menu(page).filter({ hasText: /^Yoklama$/ })
  await expect(yoklama).toHaveCount(0)
  await page.goto('/yoklama')
  await expect(page).not.toHaveURL(/\/yoklama$/)

  await page.goto('/yonetim?sekme=yoklama_ayar')
  const kart = page.getByRole('region', { name: 'Yoklama kimin menüsünde görünsün' })
  const secim = kart.getByRole('switch').first()
  await secim.click()
  await expect(secim).toHaveAttribute('aria-checked', 'true')
  await shot(page, 'yoklama-menusu-ayar', false)

  await yoklama.click()
  await expect(page).toHaveURL(/\/yoklama$/)
  await expect(page.getByRole('heading', { name: 'Yoklama', level: 1 })).toBeVisible()
  await page.getByLabel('Sınıf').selectOption({ label: '8/A' })
  await expect(page.getByTestId('att-row').first()).toBeVisible()
  await shot(page, 'yoklama-menusu-sayfa', false)
  await page.reload()
  await expect(page).toHaveURL(/\/yoklama$/)
  await page.getByLabel('Sınıf').selectOption({ label: '8/A' })
  await expect(page.getByTestId('att-row').first()).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(yoklama).toBeVisible()
  await shot(page, 'yoklama-menusu-telefon', false)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.goto('/yonetim?sekme=yoklama_ayar')
  await secim.click()
  await expect(secim).toHaveAttribute('aria-checked', 'false')
  await expect(yoklama).toHaveCount(0)
})

test('öğretmenin menüsü değişmez', async ({ page }) => {
  await login(page, DEMO.matematik[0], DEMO.matematik[1])
  await expect(menu(page).first()).toBeVisible()
  await expect(menu(page).filter({ hasText: /^Yoklama$/ })).toHaveCount(0)
})
