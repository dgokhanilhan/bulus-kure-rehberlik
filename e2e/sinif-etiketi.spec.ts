import { test, expect } from '@playwright/test'
import { loginAdmin, resetAdminMfa, service } from './helpers'

const svc = service()
let id = ''
test.beforeAll(async () => {
  id = (await svc.from('classes').select('id').eq('name', '8/A').single()).data!.id
  await svc.from('classes').update({ label: null }).eq('id', id)
  await resetAdminMfa()
})
test.afterAll(async () => {
  if (id) await svc.from('classes').update({ label: null }).eq('id', id)
})

test('yönetici sınıfa etiket koyar; etiket sınıf listesinde ve ders programı seçiminde görünür, sınıf adı değişmez', async ({ page }) => {
  await loginAdmin(page)
  await page.goto('/yonetim?sekme=siniflar')
  await page.getByRole('button', { name: '8/A sınıfını düzenle' }).click()
  const modal = page.getByRole('dialog', { name: '8/A sınıfını düzenle' })
  await modal.getByLabel('Etiket (isteğe bağlı)').fill('  Bestem Hoca  ')
  await modal.getByRole('button', { name: 'Kaydet' }).click()
  await expect(modal).not.toBeVisible()
  const row = page.getByTestId('class-row').filter({ hasText: '8/A' })
  await expect(row).toContainText('Bestem Hoca')
  expect((await svc.from('classes').select('name,label').eq('id', id).single()).data).toEqual({ name: '8/A', label: 'Bestem Hoca' })
  await page.goto('/yonetim?sekme=program')
  await expect(page.getByLabel('Sınıf').locator('option', { hasText: '8/A · Bestem Hoca' })).toHaveCount(1)
})
