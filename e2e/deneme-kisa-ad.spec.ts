// Deneme kısa adı: uzun addan öneri görünür, rehber değiştirir, boşaltınca öneriye döner; tam ad değişmez.
import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login, service } from './helpers'

const AD = '8.SINIF TG GELİŞİM VE DEĞERLENDİRME-77'
const svc = service()
let id = ''
test.beforeAll(async () => {
  await svc.from('exams').delete().eq('name', AD)
  const okul = (await svc.from('students').select('school_id').eq('id', ELIF).single()).data!.school_id
  const { data, error } = await svc
    .from('exams')
    .insert({ school_id: okul, name: AD, publisher: 'Hız Yayınları', exam_date: '2026-01-05', grade: 8, exam_type: 'LGS', status: 'taslak' })
    .select('id')
    .single()
  expect(error).toBeNull()
  id = data!.id
})
test.afterAll(async () => {
  await svc.from('exams').delete().eq('name', AD)
})

test('kısa ad: öneri, değiştirme ve öneriye dönüş', async ({ page }) => {
  const kayit = async () => (await svc.from('exams').select('name, short_name').eq('id', id).single()).data
  await login(page, ...DEMO.rehber)
  await page.getByRole('link', { name: 'Denemeler', exact: true }).click()
  await page.locator('summary', { hasText: 'Yüklenen denemeler' }).click()
  const kisa = page.getByRole('button', { name: `${AD} kısa adını değiştir` })
  await expect(kisa).toContainText('Hız TG-77')
  await kisa.click()
  const p = page.getByRole('dialog', { name: 'Kısa ad' })
  await p.getByLabel('Tablolarda görünecek ad').fill('Ocak denemesi')
  await p.getByRole('button', { name: 'Kaydet' }).click()
  await expect(p).toHaveCount(0)
  await expect(kisa).toContainText('Ocak denemesi')
  expect(await kayit()).toEqual({ name: AD, short_name: 'Ocak denemesi' })
  await kisa.click()
  await p.getByLabel('Tablolarda görünecek ad').fill('')
  await p.getByRole('button', { name: 'Kaydet' }).click()
  await expect(kisa).toContainText('Hız TG-77')
  expect((await kayit())!.short_name).toBeNull()
})
