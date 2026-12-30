import { expect, it } from 'vitest'
import { sunucuReddi } from './sunucuReddi'

it('yetki reddi ve sunucunun kendi iletisi yükleme hatası sayılmaz; ağ ve sunucu hatası sayılır', () => {
  expect(sunucuReddi({ code: '42501', message: 'x' })).toBe(true)
  expect(sunucuReddi(new Error('Bu işlem için yetkin yok'))).toBe(true)
  expect(sunucuReddi(new Error('permission denied for table x'))).toBe(true)
  expect(sunucuReddi({ code: 'P0001', message: 'Kodun süresi doldu' })).toBe(true)
  expect(sunucuReddi(new Error('Failed to fetch'))).toBe(false)
  expect(sunucuReddi(new Error('canceling statement due to statement timeout'))).toBe(false)
  expect(sunucuReddi(null)).toBe(false)
})
