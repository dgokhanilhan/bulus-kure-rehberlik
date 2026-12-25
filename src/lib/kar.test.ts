import { expect, it } from 'vitest'
import { karZamani } from './kar'

const z = (t: string) => Date.parse(`${t}+03:00`)
it('kar süsü 3 Ocak gecesine kadar, yalnız kolej sitesinde görünür', () => {
  expect(karZamani(z('2026-12-25T23:59:59'), 'bulus-kure')).toBe(false)
  expect(karZamani(z('2026-12-26T00:00:00'), 'bulus-kure')).toBe(true)
  expect(karZamani(z('2027-01-03T23:59:59'), 'bulus-kure')).toBe(true)
  expect(karZamani(z('2027-01-04T00:00:00'), 'bulus-kure')).toBe(false)
  expect(karZamani(z('2026-12-31T12:00:00'), 'kure-kurs')).toBe(false)
})
