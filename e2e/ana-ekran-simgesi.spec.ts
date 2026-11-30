// Ana ekrana ekle: sayfanın gösterdiği manifest ve simgeler gerçekten sunuluyor (SPA geri dönüşü index.html vermiyor).
import { test, expect } from '@playwright/test'

test('manifest ve ana ekran simgeleri sunuluyor', async ({ page, request }) => {
  await page.goto('/')
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href')
  const touchUrl = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  expect(manifestUrl).toBeTruthy()
  expect(touchUrl).toBeTruthy()

  const res = await request.get(manifestUrl!)
  expect(res.ok()).toBe(true)
  const manifest = await res.json()
  expect(manifest.name).toBe('Buluş Küre Mentörlük Sistemi')
  expect(manifest.short_name).toBe('Buluş Küre Koleji')

  for (const src of [touchUrl!, ...manifest.icons.map((i: { src: string }) => i.src)]) {
    const icon = await request.get(src)
    expect(icon.ok(), src).toBe(true)
    expect(icon.headers()['content-type'], src).toContain('image/png')
  }
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Buluş Küre Koleji')
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', /^#[0-9a-f]{6}$/)
})
