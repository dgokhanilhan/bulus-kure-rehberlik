// Öğrenciye özel kayıt bağlantısı (0127): yönetici listeyi hazırlar, öğrenci /o/<kod> ile kaydolur, Onaylar'da eşleşmiş gelir.
import { test, expect } from '@playwright/test'
import { loginAdmin, resetAdminMfa, service, shot } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const AD = 'Bağlantı Deneme'
const EPOSTA = 'baglanti.deneme@ornek.com'
async function temizle() {
  const { data } = await svc.from('profiles').select('id').eq('email', EPOSTA)
  for (const p of data ?? []) await svc.auth.admin.deleteUser(p.id)
  await svc.from('students').delete().eq('full_name', AD)
  await svc.from('ogrenci_davet').delete().eq('school_id', SCHOOL)
}

test.describe.serial('Öğrenci kayıt bağlantısı', () => {
  let sid = ''
  test.beforeAll(async () => {
    await temizle()
    await resetAdminMfa()
    const c = (await svc.from('classes').select('id').eq('school_id', SCHOOL).eq('name', '8/B').single()).data!
    sid = (await svc.from('students').insert({ school_id: SCHOOL, full_name: AD, class_name: '8/B', class_id: c.id, school_no: '98764' }).select('id').single()).data!.id
  })
  test.afterAll(temizle)

  test('liste → kayıt → onay', async ({ page, browser }) => {
    await loginAdmin(page)
    await page.goto('/yonetim?sekme=veli_davet')
    const kutu = page.getByRole('region', { name: 'Kayıt bağlantısı listesi' })
    await kutu.getByRole('button', { name: 'Öğrenciler' }).click()
    await kutu.getByLabel('Hangi sınıf').selectOption({ label: '8/B' })
    await kutu.getByRole('button', { name: 'Listeyi hazırla' }).click()
    const metin = await kutu.getByRole('textbox', { name: '8/B' }).inputValue()
    expect(metin).toContain('*8/B öğrenci kayıt bağlantıları*')
    const adres = metin.match(new RegExp(`${AD}\\n\\S+(/o/[A-Z2-9]{5}-[A-Z2-9]{5})`))![1]!
    await kutu.scrollIntoViewIfNeeded()
    await shot(page, 'ogrenci-davet-1-liste', false)

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const o = await ctx.newPage()
    await o.goto('/o/AAAAA-AAAAA')
    await expect(o.getByRole('alert')).toContainText('bulunamadı')
    await o.goto(adres)
    await expect(o.getByRole('heading', { name: 'Bağlantı D. · 8/B öğrenci hesabı' })).toBeVisible()
    await shot(o, 'ogrenci-davet-2-kayit')
    await o.getByLabel('E-posta').fill(EPOSTA)
    await o.getByLabel('Şifre', { exact: true }).fill('Ogrenci1234!')
    await o.getByLabel('Şifre tekrar').fill('Ogrenci1234!')
    await o.getByRole('checkbox', { name: /Aydınlatma Metni/ }).click()
    await o.getByRole('checkbox', { name: /Açık Rıza|açık rıza|onaylıyorum/i }).click()
    await o.getByRole('button', { name: 'Hesabımı aç' }).click()
    await expect(o.getByRole('heading', { name: 'Kaydın alındı' })).toBeVisible()
    await ctx.close()

    await page.goto('/onaylar')
    const kart = page.getByTestId('pending-card').filter({ hasText: EPOSTA })
    await expect(kart).toContainText('Davet koduyla geldi')
    await expect(kart.getByLabel('Öğrenci kaydıyla eşleştir')).toHaveValue(sid)
    await kart.getByRole('button', { name: 'Onayla' }).click()
    await expect(page.getByText(`${AD} onaylandı`)).toBeVisible()
    expect((await svc.from('profiles').select('student_id, status').eq('email', EPOSTA).single()).data).toEqual({ student_id: sid, status: 'approved' })
  })
})
