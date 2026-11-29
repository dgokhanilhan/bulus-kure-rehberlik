// Ders programı şablonu: veli/öğrenci, öğretmen kendi programını; yönetici herkesinkini toplu indirir (görsel ve PDF).
import { test, expect, type Download } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { DEMO, login, loginAdmin, resetAdminMfa } from './helpers'

const oku = async (d: Download) => readFileSync((await d.path())!)
const pngMi = (b: Buffer) => b.subarray(1, 4).toString('latin1') === 'PNG'
const pdfMi = (b: Buffer) => b.subarray(0, 4).toString('latin1') === '%PDF'

test('veli Okul sayfasından çocuğunun sınıf programını görsel ve PDF olarak indirir', async ({ page }) => {
  await login(page, ...DEMO.veli)
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Okul', exact: true }).click()
  const kart = page.getByRole('article', { name: 'Haftalık ders programı' })
  await expect(kart.getByRole('table')).toBeVisible()
  const grup = kart.getByRole('group', { name: 'Ders programını indir' })

  const [png] = await Promise.all([page.waitForEvent('download'), grup.getByRole('button', { name: 'Görsel indir' }).click()])
  expect(png.suggestedFilename()).toBe('Ders-Programi_8-A.png')
  const b = await oku(png)
  expect(pngMi(b)).toBe(true)
  // A4 yatay oranında, yüksek çözünürlüklü görsel (IHDR: genişlik ve yükseklik)
  expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([2339, 1654])

  const [pdf] = await Promise.all([page.waitForEvent('download'), grup.getByRole('button', { name: 'PDF indir' }).click()])
  expect(pdf.suggestedFilename()).toBe('Ders-Programi_8-A.pdf')
  const tek = await oku(pdf)
  expect(pdfMi(tek)).toBe(true)
  // Tek program tam bir A4 yatay sayfa: taşma ya da boş ek sayfa yok
  expect((tek.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1)
})

test('öğretmen kendi programını profil menüsünden ve ana sayfadaki derslerim kartından indirir', async ({ page }) => {
  await login(page, ...DEMO.matematik)
  await page.getByRole('button', { name: /^Profil:/ }).click()
  const menu = page.getByTestId('programim-menu')
  await expect(menu).toContainText('Ders programım')
  const [pdf] = await Promise.all([page.waitForEvent('download'), menu.getByRole('button', { name: 'PDF indir' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/^Ders-Programi_[\p{L}-]+\.pdf$/u)
  expect(pdfMi(await oku(pdf))).toBe(true)
})

test('rehber öğretmenin dersi yoksa profil menüsünde ders programı indirme çıkmaz', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await page.getByRole('button', { name: /^Profil:/ }).click()
  await expect(page.getByRole('menu', { name: 'Profil' })).toBeVisible()
  await expect(page.getByTestId('programim-menu')).toHaveCount(0)
})

test('yönetici Ders programı sekmesinden tüm sınıfları PDF, tüm öğretmenleri görsel (ZIP) olarak toplu indirir', async ({ page }) => {
  test.setTimeout(120_000) // yönetici girişi yeni TOTP penceresini bekleyebilir
  await resetAdminMfa()
  await loginAdmin(page)
  await page.goto('/yonetim?sekme=program')
  const kutu = page.getByRole('region', { name: 'Ders programlarını toplu indir' })
  await expect(kutu).toBeVisible()

  const [pdf] = await Promise.all([page.waitForEvent('download'), kutu.getByRole('button', { name: 'Tüm sınıflar: PDF indir' }).click()])
  expect(pdf.suggestedFilename()).toBe('Ders-Programlari_Siniflar.pdf')
  const p = await oku(pdf)
  expect(pdfMi(p)).toBe(true)
  expect((p.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBeGreaterThanOrEqual(1)

  const [zip] = await Promise.all([page.waitForEvent('download'), kutu.getByRole('button', { name: 'Tüm öğretmenler: görselleri indir (ZIP)' }).click()])
  expect(zip.suggestedFilename()).toBe('Ders-Programlari_Ogretmenler.zip')
  const z = await oku(zip)
  expect(z.subarray(0, 2).toString('latin1')).toBe('PK')
  expect(z.toString('utf8')).toMatch(/Ders-Programi_[\p{L}-]+\.png/u)
  await expect(page.getByText(/öğretmenin programı indirildi/)).toBeVisible()
})
