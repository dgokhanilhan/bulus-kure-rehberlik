import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login } from './helpers'

// Rapor ekranı ilk açılışta değil, rapor açılınca indirilir. Bağlantı koparsa yalnız rapor penceresi hata gösterir, uygulama ayakta kalır.
test('rapor ekranı gerekince indirilir; indirilemezse uygulama çökmez', async ({ page }) => {
  const istek: string[] = []
  await page.route(/\/(components\/Report\.tsx|assets\/Report-[^/]+\.js)/, (r) => {
    istek.push(r.request().url())
    return r.abort()
  })
  await login(page, ...DEMO.rehber)
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await page.goto(`/ogrenciler/${ELIF}`)
  const dugme = page.getByRole('button', { name: 'Veli raporu', exact: true }).first()
  await expect(dugme).toBeVisible()
  expect(istek).toHaveLength(0)
  // Eksik parçada bir kez kendiliğinden yenileme (main.tsx) yapılmış sayılır
  await page.evaluate(() => sessionStorage.setItem('bk.parca-yeniden', '1'))
  await dugme.click()
  await expect(page.getByRole('dialog', { name: 'Rapor' }).getByTestId('sayfa-hatasi')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeAttached()
  expect(istek.length).toBeGreaterThan(0)
})
