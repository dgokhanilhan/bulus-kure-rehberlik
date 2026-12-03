// Görüşmeler (tasarım 6): yaklaşan / geçmiş ayrı; geçmiş görüşmenin sonucunu rehber işaretler, veli yalnız işaretleneni görür.
import { test, expect } from '@playwright/test'
import { DEMO, ELIF, login, logout, openStudent, service } from './helpers'

const REHBER_ID = '00000000-0000-4000-8003-000000000002'
const svc = service()

test.beforeAll(async () => {
  await svc.from('meetings').delete().like('note', 'E2E sonuç %')
  await svc.from('meetings').insert({ student_id: ELIF, with_whom: 'veli', starts_at: new Date(Date.now() - 3 * 86400000).toISOString(), note: 'E2E sonuç görüşmesi', created_by: REHBER_ID })
})
test.afterAll(async () => {
  await svc.from('meetings').delete().like('note', 'E2E sonuç %')
})

test('rehber geçmiş görüşmeyi "Yapıldı" işaretler; veli Geçmiş bölümünde sonucu görür', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await openStudent(page, ELIF, 'gorusmeler')
  const gecmis = page.getByTestId('gorusme-gecmis')
  await expect(gecmis.getByRole('heading', { name: 'Geçmiş' })).toBeVisible()
  const row = gecmis.getByTestId('meeting-row').filter({ hasText: 'E2E sonuç görüşmesi' })
  await expect(row.getByTestId('gorusme-durum')).toHaveText('Sonuç girilmedi')
  // Geçmiş görüşmede değiştir / iptal yok; tek "Görüşme planla" düğmesi üstte
  await expect(row.getByRole('button', { name: 'Değiştir' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Görüşme planla' })).toHaveCount(1)
  await row.getByRole('button', { name: /görüşmesinin sonucu$/ }).click()
  await page.getByRole('menuitem', { name: 'Yapıldı olarak işaretle' }).click()
  await expect(row.getByTestId('gorusme-durum')).toHaveText('Yapıldı')
  await logout(page)

  await login(page, ...DEMO.veli)
  await page.getByRole('link', { name: 'Görüşmeler', exact: true }).click()
  const vRow = page.getByTestId('gorusme-gecmis').getByTestId('meeting-row').filter({ hasText: 'E2E sonuç görüşmesi' })
  await expect(vRow.getByTestId('gorusme-durum')).toHaveText('Yapıldı')
  await expect(page.getByText('Sonuç girilmedi')).toHaveCount(0)
})
