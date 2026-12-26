import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { DEMO, login, menu, menuSayfa, service, shot } from './helpers'

// Cumartesi etütleri (0051): öğretmen talebi → rehber programa yerleştirir, yayınlar, PDF alır → veli kendi etüdünü görür.
test('etüt talebi, rehber planı, yayın ve veli görünümü', async ({ page }) => {
  test.setTimeout(150_000)
  const svc = service()
  await svc.from('etut_gunler').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  await svc.from('etut_talepler').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  page.on('dialog', (d) => d.accept())

  // Öğretmen talep oluşturur
  await login(page, ...DEMO.matematik)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await expect(page.getByRole('heading', { name: 'Etüt', exact: true })).toBeVisible()
  await page.getByLabel('Konu').fill('E2E Kesirler tekrar')
  await page.getByLabel('Öğrenci ara (en az 2 harf)').fill('Elif')
  await page.getByRole('checkbox', { name: /Elif Yıldız/ }).check()
  await page.getByRole('button', { name: 'Talebi gönder' }).click()
  await expect(page.getByText('Talep rehber öğretmene iletildi')).toBeVisible()
  await expect(page.getByText('Bekliyor', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await page.getByRole('menuitem', { name: 'Çıkış yap' }).click()

  // Rehber talebi programa yerleştirir, kaydeder, yayınlar, PDF alır
  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await expect(page.getByText('E2E Kesirler tekrar')).toBeVisible()
  await page.getByRole('button', { name: 'Bu programa yerleştir' }).click()
  await expect(page.getByText('Kaydedilmemiş değişiklik')).toBeVisible()
  await expect(page.locator('.et-cell.etut')).toHaveCount(1)
  // Renkli işaret: deneme gözetmenliği (oturum sorulur)
  await page.locator('.et-cell:not(.etut):not(.busy)').first().click()
  await page.getByRole('button', { name: 'Meşgul', exact: true }).click()
  await page.getByRole('button', { name: 'GÖZETMEN', exact: true }).click()
  await page.getByRole('button', { name: 'Tamam', exact: true }).click()
  await expect(page.getByText('Gözetmenlik oturumunu seç: Sayısal ya da Sözel.')).toBeVisible()
  await page.getByRole('button', { name: 'Sayısal', exact: true }).click()
  await page.getByRole('button', { name: 'Tamam', exact: true }).click()
  await expect(page.locator('.et-cell.busy.gozetmen')).toHaveText('GÖZETMEN · Sayısal')
  // Sınıfları otomatik dağıt: etüde boş bir salon yazılır (varsayılan liste: ETÜT-1…)
  await page.getByRole('button', { name: 'Sınıfları otomatik dağıt' }).click()
  await page.getByRole('dialog', { name: 'Sınıfları otomatik dağıt' }).getByRole('button', { name: 'Dağıt', exact: true }).click()
  await expect(page.locator('.et-cell.etut')).toContainText('ETÜT-1')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
  await page.getByRole('button', { name: 'Yayınla', exact: true }).click()
  // Gözetmen yalnız yazı olarak girildi: yoklama listesi olmadığı sorulur, yine de yayınlanabilir
  await page.getByRole('dialog', { name: 'Yoklama listesi eksik' }).getByRole('button', { name: 'Yine de yayınla' }).click()
  await expect(page.getByText('Program yayınlandı')).toBeVisible()
  await expect(page.getByText('Yayında', { exact: true })).toBeVisible()
  await shot(page, 'etut-rehber')
  // Dört PDF biçimi: klasik tablo, büyük yazılı tablo, öğretmen sayfaları, telefon
  await mkdir('e2e-artifacts', { recursive: true })
  for (const [ad, ek] of [
    ['Klasik tablo', ''],
    ['Büyük yazılı tablo', '_Buyuk-Tablo'],
    ['Özet ve öğretmen sayfaları', '_Ogretmen-Sayfalari'],
    ['Telefon sayfaları', '_Telefon'],
  ] as const) {
    await page.getByRole('button', { name: 'PDF indir / yazdır' }).click()
    const pencere = page.getByRole('dialog', { name: 'PDF indir' })
    const dl = page.waitForEvent('download')
    await pencere.getByRole('button', { name: new RegExp(`^${ad}`) }).click()
    const d = await dl
    expect(d.suggestedFilename()).toMatch(new RegExp(`^Etut-Programi${ek}_[a-z]+_\\d{4}-\\d{2}-\\d{2}\\.pdf$`))
    await d.saveAs(`e2e-artifacts/etut${ek}.pdf`)
    await expect(pencere).toBeHidden()
  }
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await page.getByRole('menuitem', { name: 'Çıkış yap' }).click()

  // Veli yalnız çocuğunun etüdünü görür
  await login(page, ...DEMO.veli)
  await menuSayfa(page, 'Etüt')
  await expect(page.getByRole('region', { name: /etütleri$/ }).first()).toBeVisible()
  // Etüt günü (Cumartesi) aynı etüt hem "Sıradaki" kartında hem listede yazar
  await expect(page.getByText(/E2E Kesirler tekrar/).first()).toBeVisible()
  await shot(page, 'etut-veli')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})
