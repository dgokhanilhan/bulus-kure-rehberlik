// Yayından hemen sonra sayfa parçası yerine index.html dönerse (SPA yedeği) tarayıcı onu önbellekte tutar.
// "Sayfayı yenile" / "Tekrar dene" parçayı önbelleği atlayarak yeniden indirip sayfayı yeniler; sayfa açılır.
import { test, expect } from '@playwright/test'
import { DEMO, login } from './helpers'

test('yüklenemeyen sayfa parçası: Tekrar dene parçayı tazeleyip sayfayı açar', async ({ page }) => {
  let bozuk = true
  let istek = 0
  await page.route(/\/src\/pages\/BugunPage\.tsx/, async (route) => {
    istek++
    if (bozuk) return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' })
    return route.continue()
  })
  await login(page, ...DEMO.rehber)
  await expect(page.getByTestId('sayfa-hatasi')).toBeVisible()
  bozuk = false
  const once = istek
  await page.getByRole('button', { name: 'Tekrar dene' }).click()
  await expect(page.getByTestId('sayfa-hatasi')).toHaveCount(0)
  await expect(page.locator('main')).toContainText(/Bugün|Günaydın|İyi/)
  // Önce önbelleği atlayan indirme, sonra yenilenen sayfanın içe aktarması
  expect(istek - once).toBeGreaterThanOrEqual(2)
})
