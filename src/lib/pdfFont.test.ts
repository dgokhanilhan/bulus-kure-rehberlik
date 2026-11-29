import { describe, expect, it, vi } from 'vitest'

const register = vi.fn()
vi.mock('@react-pdf/renderer', () => ({ Font: { register } }))

describe('yaziTipiAilesi', () => {
  it('her çağrıda yazı tipini yeni bir aile adıyla, aynı kaynaklarla kaydeder', async () => {
    const { yaziTipiAilesi } = await import('./pdfFont')
    const kaynaklar = [{ src: '/a.woff' }, { src: '/b.woff', fontWeight: 600 }]
    const yeni = yaziTipiAilesi('Deneme', kaynaklar)
    const adlar = [yeni(), yeni(), yaziTipiAilesi('Deneme', kaynaklar)()]
    expect(new Set(adlar).size).toBe(3)
    expect(adlar.every((a) => a.startsWith('Deneme-'))).toBe(true)
    expect(register).toHaveBeenCalledTimes(3)
    for (const [i, [arg]] of register.mock.calls.entries()) expect(arg).toEqual({ family: adlar[i], fonts: kaynaklar })
  })
})
