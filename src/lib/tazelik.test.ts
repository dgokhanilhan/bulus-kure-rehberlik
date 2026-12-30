import { expect, it } from 'vitest'
import { TAZE_SURE, tazelik, yazmaIzle, yazmaMi } from './tazelik'

it('okuma ile yazmayı ayırır; bilinmeyen RPC yazma sayılır', () => {
  expect(yazmaMi('https://x/rest/v1/tasks?select=*')).toBe(false)
  expect(yazmaMi('https://x/rest/v1/notifications', 'HEAD')).toBe(false)
  expect(yazmaMi('https://x/rest/v1/rpc/my_conversations', 'POST')).toBe(false)
  expect(yazmaMi('https://x/auth/v1/token', 'POST')).toBe(false)
  expect(yazmaMi('https://x/rest/v1/tasks', 'POST')).toBe(true)
  expect(yazmaMi('https://x/rest/v1/tasks?id=eq.1', 'patch')).toBe(true)
  expect(yazmaMi('https://x/rest/v1/rpc/set_settings', 'POST')).toBe(true)
  expect(yazmaMi('https://x/storage/v1/object/a', 'POST')).toBe(true)
})

it('yazmadan önce (ya da yazma sürerken) gelen veri hemen bayatlar, sonra gelen taze kalır', async () => {
  let t = 1000
  const q = (dataUpdatedAt: number) => tazelik({ state: { dataUpdatedAt } })
  const f = yazmaIzle(async () => ((t = 2000), new Response('')), () => t)
  await f('https://x/rest/v1/tasks')
  expect(q(900)).toBe(TAZE_SURE)
  t = 1000
  await f('https://x/rest/v1/tasks', { method: 'POST' })
  expect(q(900)).toBe(0)
  expect(q(1500)).toBe(0)
  expect(q(2001)).toBe(TAZE_SURE)
  await expect(yazmaIzle(async () => { t = 3000; throw new Error('ağ') }, () => t)('https://x/rest/v1/tasks', { method: 'DELETE' })).rejects.toThrow('ağ')
  expect(q(2500)).toBe(0)
})
