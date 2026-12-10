// Program → "Boş saati olan öğrenciler": hiç etüdü olmayan öğrenciye aynı sınıf düzeyindeki yeri olan etüt önerilir;
// "Ekle" taslağa yazar, "Kaydet" programa geçirir; "Bu hafta önerme" listeden çıkarır.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const TARIH = '2027-06-19' // Cumartesi
test('boş saat önerisi: ekle, kaydet, bu hafta önerme', async ({ page }) => {
  test.setTimeout(120_000)
  const svc = service()
  await svc.from('etut_gunler').delete().eq('tarih', TARIH)
  const ogretmen = (await svc.from('profiles').select('id, full_name, school_id, branch').eq('email', DEMO.matematik[0]).single()).data!
  const elif = (await svc.from('students').select('id, full_name, class_name').eq('school_id', ogretmen.school_id).eq('full_name', 'Elif Yıldız').single()).data!
  const arkadas = (await svc.from('students').select('id, full_name, class_name').eq('class_name', elif.class_name).neq('id', elif.id).is('archived_at', null).limit(1).single()).data!
  const saat = Array.from({ length: 5 }, (_, i) => ({ bas: `1${i}:00`, bit: `1${i}:40` }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: ogretmen.school_id, tarih: TARIH, kademe: 'ortaokul', saatler: saat, durum: 'taslak' }).select('id').single()).data!
  const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: ogretmen.school_id, ders: 2, teacher_id: ogretmen.id, teacher_name: ogretmen.full_name, tur: 'etut', konu: 'E2E Oran orantı' }).select('id').single()).data!
  await svc.from('etut_ogrenciler').insert({ hucre_id: h.id, gun_id: gun.id, school_id: ogretmen.school_id, ders: 2, student_id: arkadas.id, student_name: arkadas.full_name, class_name: arkadas.class_name })
  try {
    await login(page, ...DEMO.rehber)
    await expect(menu(page).first()).toBeVisible()
    await page.goto(`/etut?tarih=${TARIH}&kademe=ortaokul`)
    await page.evaluate((t) => localStorage.removeItem(`etut-onerme:${t}:ortaokul`), TARIH)
    const kart = page.getByRole('region', { name: 'Boş saati olan öğrenciler' })
    await expect(kart).toBeVisible()
    await expect(kart.getByRole('button', { name: /^Hiç etüdü yok · \d+/ })).toHaveAttribute('aria-pressed', 'true')
    // Sınıf süzgeci yok: tüm liste içinde yerinin korunduğu görülsün
    const ac = kart.locator('.et-bs-ac', { hasText: 'Elif Yıldız' })
    if ((await ac.getAttribute('aria-expanded')) !== 'true') await ac.click()
    const ekle = kart.getByRole('button', { name: `Elif Yıldız: 2. ders ${ogretmen.branch} etüdüne ekle` })
    await expect(ekle).toBeVisible()
    const satir = kart.locator('.et-bs-liste > li').filter({ has: page.locator('.et-bs-ac', { hasText: 'Elif Yıldız' }) })
    await expect(satir.getByText('“E2E Oran orantı” · 1 öğrenci · sınıfından 1 öğrenci')).toBeVisible()
    await satir.scrollIntoViewIfNeeded()
    await kart.screenshot({ path: 'e2e-artifacts/etut-oneri.png' })
    const sira = () => kart.locator('.et-bs-liste > li .et-bs-ad b').allInnerTexts()
    const once = (await sira()).indexOf('Elif Yıldız')
    await ekle.click()
    await expect(page.getByText(/Elif Yıldız: 2\. ders .* etüdüne eklendi/)).toBeVisible()
    // Ekle'den sonra aynı listede açık kalır, diğer saatler için öneriler görünmeye devam eder
    await expect(ac).toHaveAttribute('aria-expanded', 'true')
    // Listedeki yeri değişmez (aşağı kaymaz)
    expect((await sira()).indexOf('Elif Yıldız')).toBe(once)
    await expect(satir.getByText(/^1 etüt · 4 boş saat/)).toBeVisible()
    await expect(ekle).toHaveCount(0)
    await expect(kart.getByRole('button', { name: /^Hiç etüdü yok · \d+/ })).toHaveAttribute('aria-pressed', 'true')
    // Liste değişince gerçek grubuna ("1 etüt") geçer
    await kart.getByRole('button', { name: /^1 etüt · / }).click()
    await expect(kart.locator('.et-bs-ac', { hasText: 'Elif Yıldız' })).toBeVisible()
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
    await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
    await expect
      .poll(async () => (await svc.from('etut_ogrenciler').select('student_id').eq('gun_id', gun.id).eq('student_id', elif.id)).data?.length ?? 0)
      .toBe(1)
    // Bu hafta önerme: listeden çıkar, "Yeniden göster" geri getirir
    await kart.getByRole('button', { name: 'Elif Yıldız için bu hafta önerme' }).click()
    await expect(kart.locator('.et-bs-ac', { hasText: 'Elif Yıldız' })).toHaveCount(0)
    await kart.getByRole('button', { name: 'Yeniden göster' }).click()
    await expect(kart.locator('.et-bs-ac', { hasText: 'Elif Yıldız' }).first()).toBeVisible()
  } finally {
    await svc.from('etut_gunler').delete().eq('id', gun.id)
  }
})
