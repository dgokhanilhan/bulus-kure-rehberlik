// Haftalık program (0141): rehber Excel'den aktarır ve düzenler, öğrenci telefonda işaretler, veli izler, branş öğretmeni görmez.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import ExcelJS from 'exceljs'
import { DEMO, ELIF, login, logout, menuSayfa, openStudent, ogrenciSekme, service, shot } from './helpers'

const svc = service()
const temizle = async () => {
  await svc.from('haftalik_program').delete().eq('student_id', ELIF)
  await svc.from('notifications').delete().eq('type', 'program')
}
const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())
const gun = (n: number) => { const d = new Date(`${bugun}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d }
const bas = (n: number) => `${gun(n).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' })} ${gun(n).toLocaleDateString('tr-TR', { weekday: 'long', timeZone: 'UTC' })}`

/** Rehberin kullandığı düzende uydurma bir dosya: iki hafta; ikincisi dün başlıyor (bugün haftanın ikinci günü). */
async function excel(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  for (const [ad, ilk] of [['geçen hafta', -8], ['bu hafta', -1]] as const) {
    const ws = wb.addWorksheet(ad)
    ws.addRow([])
    ws.addRow(['DERS ÇALIŞMA PROGRAMI'])
    ws.addRow(['Saat', 'Ders', ...Array.from({ length: 7 }, (_, i) => bas(ilk + i)), 'TOPLAM SORU SAYISI'])
    ws.addRow([null, 'Matematik', 'mozaik tam sayılar sayfa 20 test 9-10', 'mozaik rasyonel sayıalr sayfa 30 test 13-14', 'fenomen kök hacim ölçme birimleri sayfa 109 test 11+problemler test 13+veri sayfa 115 test 1-2', null, null, null, 'yazılı senaryo soruları'])
    ws.addRow([null, 'Türkçe'])
    ws.addRow([null, 'Fen', 'ataçalışma kitabı kinetik enerji sayfa 53-60 arası', 'ata çalışma kitabı enerji dönüşümleri sayfa 69-76 arası', null, 'mozaik sindirim sistemi sayfa 79 test 8'])
    ws.addRow([null, 'İnkilap-Sosyal', null, 'osmanlının yenilikleri konu çalışması+mozaik sayfa 79 test 8-9'])
    ws.addRow([null, 'Kitap Okuma ', ...Array(7).fill('15 sayfa '), 'kitap hedefini belirle'])
    ws.addRow([null, 'TOPLAM SORU SAYISI'])
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

async function denetle(page: Page, ad: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${ad}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${ad}: yatay taşma`).toBeLessThanOrEqual(0)
  await shot(page, `haftalik-${ad}`)
}

test.describe.serial('Haftalık program', () => {
  test.beforeAll(temizle)
  test.afterAll(temizle)

  test('rehber Excel’den aktarır, önizlemede düzeltir, taslak kaydeder, iş ekler ve yayınlar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await login(page, ...DEMO.rehber)
    await openStudent(page, ELIF)
    await ogrenciSekme(page, 'Haftalık program')
    await expect(page.getByRole('heading', { name: 'Henüz haftalık program yok' })).toBeVisible()
    await page.getByRole('button', { name: 'Excel’den aktar' }).click()
    const d = page.getByRole('dialog', { name: 'Excel’den aktar' })
    await d.getByLabel('Excel dosyası').setInputFiles({ name: 'program.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await excel() })
    await expect(d.getByText('Dosyada 2 hafta bulundu')).toBeVisible()
    await expect(d.getByText('3 yazım düzeltmesi önerildi')).toBeVisible()
    await expect(d.getByRole('button', { name: /Rasyonel sayılar/ })).toBeVisible()
    await d.getByRole('button', { name: 'Olduğu gibi bırak' }).click()
    await expect(d.getByRole('button', { name: /Rasyonel sayıalr/ })).toBeVisible()
    await d.getByRole('button', { name: 'Hepsini uygula' }).click()
    await denetle(page, 'aktar')
    // Önizlemede bir iş düzeltilir
    await d.getByRole('button', { name: /Yazılı senaryo soruları/ }).click()
    const f = page.getByRole('dialog', { name: 'İşi düzenle' })
    await f.getByLabel('Konu', { exact: true }).fill('Senaryo soruları')
    await f.getByRole('button', { name: 'Kaydet' }).click()
    await d.getByRole('button', { name: 'Taslak olarak kaydet' }).click()
    await expect(page.getByText('Taslak · aile görmüyor')).toBeVisible()
    await expect(page.getByRole('button', { name: /Senaryo soruları\. Düzenle/ })).toBeVisible()
    await expect(page.getByText('Kitap hedefini belirle')).toBeVisible()

    // Sitede iş ekle: iki güne birden
    await page.getByRole('button', { name: 'İş ekle', exact: true }).click()
    const e = page.getByRole('dialog', { name: 'İş ekle' })
    await e.getByRole('button', { name: 'Türkçe' }).click()
    await e.getByLabel('Konu', { exact: true }).fill('Sözcükte anlam')
    const gunler = e.getByRole('group', { name: 'Günler' }).getByRole('button')
    await gunler.nth(1).click()
    await gunler.nth(3).click()
    await denetle(page, 'is-ekle')
    await e.getByRole('button', { name: 'Kaydet' }).click()
    await expect(page.getByRole('button', { name: /Sözcükte anlam\. Düzenle/ })).toHaveCount(2)
    // Birini sil
    await page.getByRole('button', { name: /Sözcükte anlam\. Düzenle/ }).nth(1).click()
    await page.getByRole('dialog', { name: 'İşi düzenle' }).getByRole('button', { name: 'Sil' }).click()
    await expect(page.getByRole('button', { name: /Sözcükte anlam\. Düzenle/ })).toHaveCount(1)
    // Rehber notu
    await page.getByRole('button', { name: 'Rehber notu ekle' }).click()
    await page.getByRole('dialog', { name: 'Rehber notu' }).getByLabel('Not').fill('Yalnız rehberlik okur')
    await page.getByRole('dialog', { name: 'Rehber notu' }).getByRole('button', { name: 'Kaydet' }).click()
    await expect(page.getByText('Yalnız rehberlik okur')).toBeVisible()

    await page.getByRole('button', { name: 'Yayınla', exact: true }).click()
    await expect(page.getByText('Yayında', { exact: true })).toBeVisible()
    await denetle(page, 'rehber')
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()])
    expect(pdf.suggestedFilename()).toMatch(/^Elif Yıldız - haftalık program .*\.pdf$/)
    await pdf.saveAs('e2e-artifacts/haftalik.pdf')
    await logout(page)
  })

  test('programı olmayan öğrencinin ana sayfasında kart çıkmaz', async ({ page }) => {
    await svc.from('haftalik_program').update({ durum: 'taslak' }).eq('student_id', ELIF)
    await login(page, ...DEMO.ogrenci)
    await Promise.all([page.waitForResponse((r) => r.url().includes('/haftalik_program?')), expect(page.getByRole('heading', { name: /^Merhaba/ })).toBeVisible()])
    await expect(page.getByTestId('haftalik-widget')).toHaveCount(0)
    await svc.from('haftalik_program').update({ durum: 'yayinda' }).eq('student_id', ELIF)
    await logout(page)
  })

  test('öğrenci telefonda işaretler, soru sayısını ve kitabını yazar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, ...DEMO.ogrenci)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    // Ana sayfadaki kart: tek dokunuşla işaretler, yenileyince durur, program sayfasından geri alınır
    const kart = page.getByTestId('haftalik-widget')
    await expect(kart.getByRole('heading', { name: 'Bugün 5 işin var' })).toBeVisible()
    await Promise.all([page.waitForResponse((r) => r.url().includes('haftalik_isaretle') && r.ok()), kart.getByRole('button', { name: /Enerji dönüşümleri: Yaptım/ }).click()])
    await expect(kart.getByRole('heading', { name: 'Bugün 4 işin kaldı' })).toBeVisible()
    await page.reload()
    await expect(kart.getByRole('listitem').last()).toContainText('Enerji dönüşümleri')
    await denetle(page, 'kart-ogrenci')
    await kart.getByRole('link', { name: 'Tüm hafta' }).click()
    await page.getByRole('article', { name: /Enerji dönüşümleri/ }).getByRole('button', { name: 'İşareti geri al' }).click()
    await expect(page.getByRole('heading', { name: 'Bugün 5 işin var' })).toBeVisible()
    await expect(page.getByText('Yalnız rehberlik okur')).toHaveCount(0)
    await page.getByRole('article', { name: /Enerji dönüşümleri/ }).getByRole('button', { name: 'Yaptım' }).click()
    const d = page.getByRole('dialog', { name: 'Eline sağlık' })
    await d.getByLabel('Çözdüğün soru sayısı').fill('24')
    await d.getByRole('button', { name: 'Orta' }).click()
    await denetle(page, 'isaret')
    await d.getByRole('button', { name: 'Kaydet' }).click()
    await expect(page.getByRole('article', { name: /Enerji dönüşümleri/ })).toContainText('24 soru çözdün')
    await page.getByRole('article', { name: /Rasyonel sayılar/ }).getByRole('button', { name: 'Yapamadım' }).click()
    const kitap = page.getByRole('article', { name: /Kitap okuma/ })
    await kitap.getByLabel('Hangi kitabı okuyorsun?').fill('Küçük Prens')
    await kitap.getByRole('button', { name: 'Sayfa artır' }).click()
    await kitap.getByRole('button', { name: 'Okudum' }).click()
    await expect(kitap).toContainText('Küçük Prens · 20 sayfa')
    await denetle(page, 'ogrenci')
    // Takıldığı işi Çözemedim'e taşıyabilir; not hazır gelir
    await page.getByRole('article', { name: /Sözcükte anlam/ }).getByRole('button', { name: /Çözemedim/ }).click()
    await expect(page.getByRole('dialog', { name: 'Çözemedim' }).getByLabel(/^Not/)).toHaveValue('Türkçe · Sözcükte anlam')
    await page.getByRole('dialog', { name: 'Çözemedim' }).getByRole('button', { name: 'Kapat' }).click()
    await page.reload()
    await expect(page.getByRole('article', { name: /Enerji dönüşümleri/ })).toContainText('24 soru çözdün')
    await logout(page)
  })

  test('veli izler, işaretleyemez; koyu temada da okunur', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, ...DEMO.veli)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    const kart = page.getByTestId('haftalik-widget')
    await expect(kart.getByRole('listitem').filter({ hasText: 'Enerji dönüşümleri' })).toContainText('Tamamlandı')
    await expect(kart.getByRole('listitem').filter({ hasText: 'Rasyonel sayılar' })).toContainText('Bekliyor')
    await expect(kart.getByRole('button')).toHaveCount(0)
    await denetle(page, 'kart-veli')
    await page.emulateMedia({ colorScheme: 'dark' })
    await denetle(page, 'kart-veli-koyu')
    await page.emulateMedia({ colorScheme: 'light' })
    await menuSayfa(page, 'Haftalık program')
    await expect(page.getByRole('heading', { name: 'Elif’in haftası' }).or(page.getByRole('heading', { name: "Elif'in haftası" }))).toBeVisible()
    await expect(page.getByRole('article', { name: /Enerji dönüşümleri/ })).toContainText('Tamamlandı')
    await expect(page.getByRole('article', { name: /Rasyonel sayılar/ })).toContainText('Bekliyor')
    await expect(page.getByRole('button', { name: 'Yaptım' })).toHaveCount(0)
    await expect(page.getByText('Yalnız rehberlik okur')).toHaveCount(0)
    await denetle(page, 'veli')
    await page.emulateMedia({ colorScheme: 'dark' })
    await denetle(page, 'veli-koyu')
    await logout(page)
  })

  test('rehber ilerlemeyi listede görür, kalan işleri taşır; branş öğretmeninde sekme yoktur', async ({ page }) => {
    await login(page, ...DEMO.rehber)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.goto('/ogrenciler')
    await page.getByRole('button', { name: 'Haftalık programlar' }).click()
    const satir = page.getByTestId('hp-takip').filter({ hasText: 'Elif Yıldız' })
    await expect(satir).toContainText('3 iş kaldı') // dünün iki işi + yapamadım
    await denetle(page, 'takip')
    await satir.getByRole('button', { name: /programını aç/ }).click()
    await expect(page.getByTestId('hp-ozet')).toContainText('2 tanesi tamam')
    await page.getByRole('button', { name: 'Kalanı taşı (3)' }).click()
    await expect(page.locator('#toast')).toContainText('3 iş')
    await page.getByRole('button', { name: 'Sonraki hafta' }).click()
    await expect(page.getByText('Taslak · aile görmüyor')).toBeVisible()
    await expect(page.getByText('3 iş · 7 gün')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await denetle(page, 'rehber-telefon')
    await logout(page)

    await page.setViewportSize({ width: 1280, height: 800 })
    await login(page, ...DEMO.matematik)
    await openStudent(page, ELIF, 'haftalik')
    await ogrenciSekme(page, 'Görevler')
    await expect(page.getByRole('tab', { name: 'Haftalık program' })).toHaveCount(0)
    await page.goto('/ogrenciler?gorunum=haftalik-program')
    await expect(page.getByRole('heading', { name: 'Öğrenciler' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Haftalık programlar' })).toHaveCount(0)
  })
})
