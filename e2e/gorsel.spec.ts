import { expect, test, type Page } from '@playwright/test'
import { DEMO, ELIF, login, loginAdmin, resetAdminMfa } from './helpers'

// Görsel güvenlik ağı (tasarım dalgaları için): ana ekranların görüntüsü kaydedilip sonraki değişikliklerle karşılaştırılır.
// Yalnız elle çalışır, CI'da atlanır (görüntüler işletim sistemine, yazı tipi çizimine ve güne bağlı).
//   Taban:       GORSEL=1 npx playwright test e2e/gorsel.spec.ts --update-snapshots
//   Karşılaştır: GORSEL=1 npx playwright test e2e/gorsel.spec.ts  (en küçük farkı da görmek için GORSEL_ESIK=0)
// Görüntüler gorsel-taban/ klasöründe durur (repoya girmez); farklar test-results/ altında yan yana görülür.
test.skip(process.env.GORSEL !== '1', 'Görsel karşılaştırma yalnız GORSEL=1 ile çalışır')
test.use({ reducedMotion: 'reduce' })

const ROLLER: Partial<Record<keyof typeof DEMO, string[]>> = {
  rehber: ['/bugun', '/ogrenciler', `/ogrenciler/${ELIF}`, `/ogrenciler/${ELIF}?sekme=denemeler`, `/ogrenciler/${ELIF}?sekme=konular`,
    `/ogrenciler/${ELIF}?sekme=gorevler`, `/ogrenciler/${ELIF}?sekme=gorusmeler`, `/ogrenciler/${ELIF}?sekme=notlar`, `/ogrenciler/${ELIF}?sekme=hedef`,
    '/siniflar', '/denemeler', '/raporlar', '/duyurular', '/takvim', '/odevler', '/iletisim', '/etut', '/ogretmenler-odasi', '/hesap-ayarlari'],
  matematik: ['/bugun', '/ogrenciler'],
  veli: ['/', '/gorusmeler', '/raporlar'],
  ogrenci: ['/', '/gorevler', '/hedefim'],
}

async function bekle(page: Page) {
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 }).catch(() => {})
  await page.waitForTimeout(600)
}

const ad = (yol: string) => yol.replace(/^\//, '').replace(/[/?=]/g, '_').replace(ELIF, 'elif') || 'ana'

async function karsilastir(page: Page, etiket: string) {
  await expect.soft(page).toHaveScreenshot(`${etiket}.png`, {
    fullPage: true, animations: 'disabled', maxDiffPixelRatio: Number(process.env.GORSEL_ESIK ?? 0.01),
    // Saat ve "x dk önce" gibi zamana bağlı alanlar maskelenir
    mask: [page.locator('time'), page.locator('[data-gorsel-maske]')],
  })
}

for (const [rol, yollar] of Object.entries(ROLLER) as [keyof typeof DEMO, string[]][]) {
  for (const genislik of [1280, 390]) {
    test(`${rol} · ${genislik}px`, async ({ page }) => {
      test.setTimeout(240_000)
      await page.setViewportSize({ width: genislik, height: genislik > 800 ? 800 : 844 })
      await login(page, DEMO[rol][0], DEMO[rol][1])
      await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible({ timeout: 20_000 })
      for (const yol of yollar) {
        await page.goto(yol)
        await bekle(page)
        await karsilastir(page, `${rol}-${genislik}-${ad(yol)}`)
      }
    })
  }
}

test('admin · 1280px', async ({ page }) => {
  test.setTimeout(240_000)
  await resetAdminMfa()
  await loginAdmin(page)
  await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible({ timeout: 20_000 })
  for (const yol of ['/bugun', '/yonetim', '/duyurular']) {
    await page.goto(yol)
    await bekle(page)
    await karsilastir(page, `admin-1280-${ad(yol)}`)
  }
})
