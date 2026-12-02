// Bursluluk 3.0 (0111): başka kurum adına sınav (kendi adresi, adı, öneki), tanıtım izni ve "nereden duydunuz", yedek liste,
// takvim dosyası ve giriş belgesi, görevlinin karekodla girişi, sonuç girme/yayımlama ve velinin sonucu + sonuç belgesi görmesi.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, login, loginAdmin, logout, resetAdminMfa, service } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const PAGE = 'e2e-kurs'
const day = (n: number) => new Date(Date.now() + 3 * 3600_000 + n * 86400_000).toISOString().slice(0, 10)
async function axe(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([])
}
async function apply(page: Page, name: string, phone: string, extra = false) {
  await page.goto(`/bursluluk/${PAGE}`)
  await page.getByRole('group', { name: 'Sınıf seviyesi' }).getByRole('button', { name: '9. sınıf' }).click()
  await page.getByRole('group', { name: 'Seanslar' }).getByRole('button', { name: /Cumartesi/ }).click()
  await page.getByLabel('Öğrencinin adı soyadı').fill(name)
  await page.getByLabel('Velinin adı soyadı').fill('Veli ' + name)
  await page.getByLabel('Telefon').fill(phone)
  if (extra) {
    await page.getByLabel('Bizi nereden duydunuz? (isteğe bağlı)').selectOption('instagram')
    await page.getByRole('checkbox', { name: /kampanya, etkinlik ve duyurularından/ }).click()
  }
  await page.getByRole('checkbox', { name: /Aydınlatma metnini okudum/ }).click()
}

test.describe.serial('Bursluluk · kurum adına', () => {
  let secret = ''
  let exam = ''
  let code = ''
  test.beforeAll(async () => {
    await svc.from('scholarship_exams').delete().like('name', 'E2E Kurum %')
    await svc.from('school_settings').upsert({ school_id: SCHOOL, key: 'modul.bursluluk', value: true }, { onConflict: 'school_id,key' })
    await resetAdminMfa()
    const e = await svc
      .from('scholarship_exams')
      .insert({
        school_id: SCHOOL, name: 'E2E Kurum Bursluluk', exam_date: day(20), grades: [9, 10], apply_from: day(0), apply_until: day(10),
        org_name: 'Deneme Özel Öğretim Kursu', org_address: 'Deneme Mah. 1', org_phone: '0378 000 00 00', page_slug: PAGE, code_prefix: 'KK',
        marketing_consent: true, ask_source: true, waitlist: true, rules: 'Kimlik kartını getir.', base_rate: 20, barem: [{ min: 300, rate: 50 }],
        self_edit: true, edit_until: day(15),
      })
      .select('id')
      .single()
    expect(e.error).toBeNull()
    exam = e.data!.id
    const s = await svc.from('scholarship_sessions').insert({ exam_id: exam, school_id: SCHOOL, name: 'Cumartesi', session_date: day(20), starts_at: '10:00', ends_at: '12:00', location: 'Kurs binası' }).select('id').single()
    await svc.from('scholarship_session_quotas').insert({ session_id: s.data!.id, grade: 9, capacity: 1, enabled: true })
  })
  test.afterAll(async () => {
    await svc.from('scholarship_exams').delete().like('name', 'E2E Kurum %')
    await svc.from('school_settings').delete().or('key.eq.modul.bursluluk,key.like.bursluluk.%')
    await svc.from('scholarship_rate').delete().neq('k', '')
  })

  test('kurumun adresinde kurum adı; başvuru, takvim dosyası ve giriş belgesi', async ({ page }) => {
    await page.goto(`/bursluluk/${PAGE}`)
    await expect(page.getByText('Deneme Özel Öğretim Kursu').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Bursluluk sınavı', exact: true })).toBeVisible()
    await apply(page, 'Ada Kurum', '0532 700 00 01', true)
    await axe(page, 'kurum başvuru formu')
    await page.getByRole('button', { name: 'Başvuruyu tamamla' }).click()
    const done = page.getByRole('region', { name: 'Başvuru alındı' })
    await expect(done).toBeVisible()
    await expect(page.getByTestId('tracking-code')).toHaveText(/^KK-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    code = (await page.getByTestId('tracking-code').textContent())!
    const ics = page.waitForEvent('download')
    await done.getByRole('button', { name: 'Takvime ekle' }).click()
    const f = await ics
    expect(f.suggestedFilename()).toBe('bursluluk-ada-kurum.ics')
    const txt = (await (await f.createReadStream()).toArray()).map(String).join('')
    expect(txt).toContain('TRIGGER:-P1D')
    expect(txt).toContain('LOCATION:Kurs binası')
    const pdf = page.waitForEvent('download')
    await done.getByRole('button', { name: 'Giriş belgesi (PDF)' }).click()
    expect((await pdf).suggestedFilename()).toBe('giris-belgesi-ada-kurum.pdf')
    const row = (await svc.from('scholarship_applications').select('marketing_consent, heard_from').eq('tracking_code', code).single()).data!
    expect(row).toEqual({ marketing_consent: true, heard_from: 'instagram' })
  })

  test('seans dolunca yedek listeye alınır ve sırası görünür', async ({ page }) => {
    await apply(page, 'Bora Kurum', '0532 700 00 02')
    await expect(page.getByText('Bu seans dolu: başvurunuz yedek listeye alınır')).toBeVisible()
    await page.getByRole('button', { name: 'Yedek listeye başvur', exact: true }).click()
    await expect(page.getByText('Yedek listeye alındınız · 1. sıra')).toBeVisible()
    await page.getByRole('region', { name: 'Başvuru alındı' }).getByRole('button', { name: 'Başvurumu görüntüle' }).click()
    await page.getByRole('button', { name: 'Görüntüle', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Başvuru' }).getByText('Yedek listede · 1. sıra')).toBeVisible()
  })

  test('görevli karekod adresiyle giriş yapar', async ({ page }) => {
    await login(page, ...DEMO.rehber)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.goto(`/bursluluk-giris?k=${code}`)
    const r = page.getByRole('region', { name: 'Giriş sonucu' })
    await expect(r).toContainText('Giriş kaydedildi')
    await expect(r).toContainText('Ada Kurum · 9. sınıf')
    await page.getByLabel('Takip kodu').fill(code)
    await page.getByRole('button', { name: 'Girişi kaydet' }).click()
    await expect(r).toContainText('Daha önce giriş yaptı')
    await logout(page)
  })

  test('yönetici sonucu girer ve yayımlar; veli sonucu ve sonuç belgesini görür', async ({ page }) => {
    secret = await loginAdmin(page)
    await page.goto('/yonetim?sekme=bursluluk')
    await page.getByRole('group', { name: 'Sınavlar' }).getByRole('button', { name: 'E2E Kurum Bursluluk' }).click()
    await expect(page.getByText(`/bursluluk/${PAGE}`).first()).toBeVisible()
    await page.getByRole('group', { name: 'Sınav bölümleri' }).getByRole('button', { name: 'Sonuçlar' }).click()
    await page.getByLabel('Ada Kurum puan').fill('312,5')
    await expect(page.getByTestId('result-row').filter({ hasText: 'Ada Kurum' })).toContainText('%50')
    await page.getByRole('button', { name: /Sonuçları kaydet/ }).click()
    await expect(page.getByText('1 sonuç kaydedildi')).toBeVisible()
    await page.getByRole('switch', { name: 'Sonuçları yayımla' }).click()
    await expect(page.getByRole('switch', { name: /Sonuçlar yayında/ })).toBeVisible()
    await axe(page, 'sonuçlar')
    await page.getByRole('group', { name: 'Sınav bölümleri' }).getByRole('button', { name: 'Kayıt takibi' }).click()
    await expect(page.getByTestId('followup-row').filter({ hasText: 'Ada Kurum' })).toBeVisible()
    await expect(page.getByLabel('Ada Kurum takip durumu')).toHaveValue('aranacak')
    await logout(page)
    await page.goto(`/bursluluk/${PAGE}?sekme=takip&kod=${code}`)
    await page.getByRole('button', { name: 'Görüntüle', exact: true }).click()
    const box = page.getByRole('region', { name: 'Başvuru' })
    await expect(box).toContainText('312,5')
    await expect(box).toContainText('%50')
    const pdf = page.waitForEvent('download')
    await box.getByRole('button', { name: 'Sonuç belgesi (PDF)' }).click()
    expect((await pdf).suggestedFilename()).toBe('sonuc-belgesi-ada-kurum.pdf')
    expect(secret).toBeTruthy()
  })
})
