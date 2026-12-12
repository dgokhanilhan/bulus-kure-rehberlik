import { afterEach, describe, expect, it, vi } from 'vitest'
import { parcaHatasi, parcaTazele } from './parcaYenile'

describe('yüklenemeyen sayfa parçası', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('parça hatası tanınır; başka hatalar değil', () => {
    expect(parcaHatasi(new TypeError('Failed to fetch dynamically imported module: https://x.com/assets/BugunPage-a.js'))).toBe(true)
    expect(parcaHatasi(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(parcaHatasi(new Error('Cannot read properties of undefined'))).toBe(false)
  })
  it('yalnız aynı sitenin parçası önbelleği atlanarak yeniden indirilir', async () => {
    const fetch = vi.fn().mockResolvedValue(null)
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('location', { origin: 'https://okul.com' })
    await parcaTazele(new TypeError('Failed to fetch dynamically imported module: https://okul.com/assets/BugunPage-DSSQ.js'))
    await parcaTazele(new TypeError('Failed to fetch dynamically imported module: https://kotu.com/assets/x.js'))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('https://okul.com/assets/BugunPage-DSSQ.js', { cache: 'reload', credentials: 'same-origin' })
  })
  it('parçanın içe aktardığı parçalar da tazelenir (yayın sırasında bozulan alt parça)', async () => {
    const js = (govde: string) => new Response(govde, { headers: { 'content-type': 'application/javascript' } })
    const fetch = vi.fn(async (u: string) =>
      u.endsWith('EtutPage-a.js') ? js('import{t}from"./etutData-b.js";import"./Modal-c.js";const m=["assets/x.js"]')
        : u.endsWith('etutData-b.js') ? js('import"./ortak-d.js"')
        : u.endsWith('ortak-d.js') ? js('import"./derin-e.js"')
        : new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }),
    )
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('location', { origin: 'https://okul.com' })
    await parcaTazele(new TypeError('Failed to fetch dynamically imported module: https://okul.com/assets/EtutPage-a.js'))
    const adresler = fetch.mock.calls.map((c) => c[0]).sort()
    expect(adresler).toEqual([
      'https://okul.com/assets/EtutPage-a.js',
      'https://okul.com/assets/Modal-c.js',
      'https://okul.com/assets/etutData-b.js',
      'https://okul.com/assets/ortak-d.js',
    ])
  })
})
