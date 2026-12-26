// Quiz sonuçları (0131): öğretmen telefonda ve bilgisayarda girer, önizler, gönderir; veli bildirimden açar; düzeltme bildirimi.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, login, loginAdmin, logout, resetAdminMfa, service, shot } from './helpers'

const svc = service()
const OKUL = '00000000-0000-4000-8000-000000000001'
const KONU = `E2E Kesirler ${Date.now() % 100000}`

async function denetle(page: Page, ad: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${ad}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${ad}: yatay taşma`).toBeLessThanOrEqual(0)
  await shot(page, `quiz-${ad}`)
}
const temizle = async () => {
  await svc.from('quizler').delete().like('konu', 'E2E %')
  await svc.from('notifications').delete().like('text', '%E2E Kesirler%')
  await svc.from('school_settings').delete().eq('school_id', OKUL).eq('key', 'modul.quiz')
}
const satir = (page: Page, ad: string) => page.getByTestId('quiz-satir').filter({ hasText: ad })

test.describe.serial('Quizler', () => {
  test.beforeAll(async () => {
    await temizle()
    await svc.from('school_settings').upsert({ school_id: OKUL, key: 'modul.quiz', value: true }, { onConflict: 'school_id,key' })
  })
  test.afterAll(temizle)

  test('öğretmen telefonda quiz açar, girer; taslak kendiliğinden kaydedilir', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, ...DEMO.matematik)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await page.goto('/quizler')
    // Tek sınıfı ve tek dersi var: ikisi de kendiliğinden gelir, ders sorulmaz
    await expect(page.getByRole('button', { name: '8/A', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('quiz-secilen')).toContainText('8/A · Matematik · 7 öğrenci')
    await expect(page.getByText('Ders', { exact: true })).toHaveCount(0)
    await denetle(page, 'tel-1-liste')
    await page.getByLabel('Konu').fill(KONU)
    await page.getByRole('button', { name: 'Sonuç girmeye başla' }).click()
    const elif = satir(page, 'Elif Yıldız')
    await elif.getByRole('button', { name: 'Elif Yıldız: Yanlış artır' }).click()
    await elif.getByRole('button', { name: 'Elif Yıldız: Boş artır' }).click()
    await expect(elif.getByText('8 doğru')).toBeVisible()
    const boyut = await elif.getByRole('button', { name: 'Elif Yıldız: Yanlış artır' }).boundingBox()
    expect(Math.min(boyut!.width, boyut!.height)).toBeGreaterThanOrEqual(44)
    await satir(page, 'Ayşe Çelik').getByRole('button', { name: 'Ayşe Çelik: girmedi' }).click()
    await page.getByTestId('quiz-satir').getByRole('button', { name: /hepsi doğru/ }).first().click()
    await expect(page.getByText('✓ Taslak kaydedildi')).toBeVisible()
    await expect(page.getByText('3 / 7')).toBeVisible()
    await denetle(page, 'tel-2-giris')
    await page.reload()
    await expect(satir(page, 'Elif Yıldız').getByText('8 doğru')).toBeVisible()
    // Beklemeden geri dönülse de son değişiklik kaybolmaz
    await satir(page, 'Elif Yıldız').getByRole('button', { name: 'Elif Yıldız: Yanlış artır' }).click()
    await page.getByRole('button', { name: '← Quizler' }).click()
    const kart = page.getByTestId('quiz-kart').filter({ hasText: KONU })
    await expect(kart).toContainText('Taslak')
    await expect(kart).toContainText('4 öğrenci girilmedi')
    await kart.click()
    await expect(satir(page, 'Elif Yıldız').getByText('7 doğru')).toBeVisible()
  })

  test('bilgisayarda klavyeyle girer, hatalı toplam uyarılır, önizleyip gönderir, düzeltir', async ({ page }) => {
    await login(page, ...DEMO.matematik)
    await page.getByRole('link', { name: 'Quizler' }).click()
    await page.getByTestId('quiz-kart').filter({ hasText: KONU }).click()
    const y = page.getByLabel('Elif Yıldız: Yanlış', { exact: true })
    await y.fill('9')
    await page.getByLabel('Elif Yıldız: Boş', { exact: true }).fill('5')
    await expect(page.getByText('Yanlış ve boş toplamı 10 soruyu geçemez.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Önizle ve gönder' })).toBeDisabled()
    await y.fill('2')
    await page.getByLabel('Elif Yıldız: Boş', { exact: true }).fill('0')
    await y.focus()
    await page.keyboard.press('Enter')
    await expect(y).not.toBeFocused()
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.alan)).toBe('y')
    await expect(page.getByText('✓ Taslak kaydedildi')).toBeVisible()
    await denetle(page, 'pc-giris')
    await page.getByRole('button', { name: 'Önizle ve gönder' }).click()
    await expect(page.getByRole('heading', { name: 'Göndermeden önce bak' })).toBeVisible()
    await expect(page.getByText('Girilmedi (velisine bildirim gitmez)')).toBeVisible()
    await page.getByLabel('Sınıfa ortak not (isteğe bağlı)').fill('Payda eşitlemeyi tekrar edeceğiz.')
    await denetle(page, 'pc-onizleme')
    expect((await svc.from('notifications').select('id').like('text', `%${KONU}%`)).data).toHaveLength(0)
    await page.getByRole('button', { name: /veliye gönder$/ }).click()
    await expect(page.getByText(/✓ Velilere gitti/)).toBeVisible()
    await expect(page.getByText('Sınıf ortalaması (yalnız öğretmenler görür)')).toBeVisible()
    await expect(page.locator('.qz-ort')).toContainText('9/ 10')
    await expect(page.getByRole('img', { name: /^Doğru sayısı dağılımı/ })).toBeVisible()
    await denetle(page, 'pc-gonderildi')
    // Eksik öğrenci varken düğme düzeltme değil, eksikleri girip gönderme der
    await page.getByRole('button', { name: 'Eksik 4 öğrenciyi gir ve gönder' }).click()
    await page.getByLabel('Elif Yıldız: Yanlış', { exact: true }).fill('1')
    await page.getByRole('button', { name: 'Kaydet ve velilere gönder (1 öğrenci)' }).click()
    await expect(page.getByTestId('quiz-sonuc').filter({ hasText: 'Elif Yıldız' })).toContainText('9D 1Y 0B')
    await page.getByRole('button', { name: 'Eksik 4 öğrenciyi gir ve gönder' }).click()
    await denetle(page, 'pc-eksik-gir')
    const kalan = page.getByTestId('quiz-satir').getByRole('button', { name: /hepsi doğru/ })
    for (let n = 4; n > 0; n--) await kalan.first().click()
    await page.getByRole('button', { name: 'Kaydet ve velilere gönder (4 öğrenci)' }).click()
    await expect(page.getByRole('button', { name: 'Sonucu düzelt' })).toBeVisible()
    // Sıralama yalnız öğretmenin görünümünü değiştirir
    await page.getByRole('button', { name: 'Doğruya göre' }).click()
    await expect(page.getByTestId('quiz-sonuc').last()).toContainText('Ayşe Çelik')
    await denetle(page, 'pc-tamam')
    await page.setViewportSize({ width: 390, height: 844 })
    await denetle(page, 'tel-tamam')
  })

  test('veli bildirimden açar, yalnız kendi çocuğunu görür; öğrenci de görür', async ({ page }) => {
    // Kendi gelişimi için aynı dersten önceki bir quiz
    const q = (await svc.from('quizler').select('*').eq('konu', KONU).single()).data!
    const eski = (await svc.from('quizler').insert({ school_id: q.school_id, class_id: q.class_id, course_id: q.course_id, teacher_id: q.teacher_id, konu: 'E2E Doğal sayılar', soru: 10, tarih: '2026-09-10', gonderildi: q.gonderildi }).select('id').single()).data!
    const elifId = (await svc.from('students').select('id').eq('full_name', 'Elif Yıldız').eq('school_id', OKUL).single()).data!.id
    await svc.from('quiz_sonuclari').insert({ quiz_id: eski.id, student_id: elifId, yanlis: 4, bos: 0 })
    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, ...DEMO.veli)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await page.goto('/bildirimler')
    await page.getByRole('button', { name: /^Quiz sonucu · 2 bildirim/ }).click()
    await page.getByTestId('notification').filter({ hasText: 'quizinin sonucu güncellendi' }).click()
    await expect(page).toHaveURL(/\/quizler\?quiz=/)
    const son = page.getByTestId('quiz-son')
    await expect(son).toContainText('9doğru')
    await expect(son).toContainText('Önceki Matematik quizine göre 3 doğru fazla ↑')
    await expect(page.locator('.qz-notu').first()).toContainText('Öğretmenin notu: Payda eşitlemeyi tekrar edeceğiz.')
    await expect(page.getByTestId('quiz-gelisim')).toContainText('9 / 10 doğru')
    await expect(page.getByTestId('quiz-gelisim')).toContainText('↑ yükseldi')
    await expect(page.getByTestId('quiz-onceki')).toContainText('6D 4Y 0B')
    await expect(page.locator('.qz')).not.toContainText(/ortalama|Ayşe/)
    await denetle(page, 'tel-3-veli')
    await logout(page)
    await login(page, ...DEMO.ogrenci)
    await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
    await page.goto('/quizler')
    await expect(page.getByTestId('quiz-son')).toContainText('9doğru')
    await denetle(page, 'tel-4-ogrenci')
  })

  test('aynı quiz başka sınıfa: son konu tek dokunuşla gelir; yönetici sınıfı seçince okutulan dersler çıkar', async ({ page }) => {
    const mat = (await svc.from('quizler').select('*').eq('konu', KONU).single()).data!
    const b = (await svc.from('classes').select('id').eq('school_id', OKUL).eq('name', '8/B').single()).data!
    const atama = await svc.from('teaching_assignments').insert({ school_id: OKUL, class_id: b.id, course_id: mat.course_id, teacher_id: mat.teacher_id }).select('id').single()
    expect(atama.error).toBeNull()
    try {
      await page.setViewportSize({ width: 390, height: 844 })
      await login(page, ...DEMO.matematik)
      await expect(page.getByRole('button', { name: /^Profil:/ })).toBeVisible()
      await page.goto('/quizler')
      await expect(page.getByRole('button', { name: 'Sonuç girmeye başla' })).toBeDisabled()
      await page.getByRole('button', { name: '8/B', exact: true }).click()
      await expect(page.getByTestId('quiz-secilen')).toContainText('8/B · Matematik')
      await page.getByRole('group', { name: 'Son konuların' }).getByRole('button', { name: KONU }).click()
      await expect(page.getByLabel('Konu')).toHaveValue(KONU)
      await page.getByRole('button', { name: '15 soru' }).click()
      await expect(page.getByLabel('Soru sayısı')).toHaveValue('15')
      await denetle(page, 'tel-5-ikinci-sinif')
    } finally {
      await svc.from('teaching_assignments').delete().eq('id', atama.data!.id)
    }
    await logout(page)
    await resetAdminMfa()
    await loginAdmin(page)
    await page.goto('/quizler')
    await page.getByRole('button', { name: '8/A', exact: true }).click()
    await denetle(page, 'tel-6-yonetici')
    await expect(page.getByRole('button', { name: 'Sonuç girmeye başla' })).toBeDisabled()
  })

  test('öğretmen siler', async ({ page }) => {
    await login(page, ...DEMO.matematik)
    await page.getByRole('link', { name: 'Quizler' }).click()
    await page.getByTestId('quiz-kart').filter({ hasText: KONU }).click()
    await page.getByRole('button', { name: 'Sil', exact: true }).click()
    const dlg = page.getByRole('dialog', { name: 'Quizi sil' })
    await dlg.getByRole('textbox').fill(KONU)
    await dlg.getByRole('button', { name: /sil/i }).last().click()
    await expect(page.getByTestId('quiz-kart').filter({ hasText: KONU })).toHaveCount(0)
  })
})
