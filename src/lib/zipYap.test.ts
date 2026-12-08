import { describe, expect, it } from 'vitest'
import { crc32, dosyaAdlari, zipYap } from './zipYap'

describe('zip', () => {
  it('crc32 bilinen değer', () => {
    expect(crc32(new TextEncoder().encode('123456789')).toString(16)).toBe('cbf43926')
  })
  it('zip başlığı, dosya sayısı ve UTF-8 ad', () => {
    const z = zipYap([
      { ad: 'Çağla Öz.pdf', veri: new Uint8Array([1, 2, 3]) },
      { ad: 'b.pdf', veri: new Uint8Array([4]) },
    ])
    const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    expect(v.getUint16(6, true)).toBe(0x0800)
    expect(v.getUint16(z.length - 22 + 10, true)).toBe(2)
    expect(new TextDecoder().decode(z.slice(30, 30 + new TextEncoder().encode('Çağla Öz.pdf').length))).toBe('Çağla Öz.pdf')
  })
  it('dosya adları: yasak karakter atılır, aynı ad numaralanır', () => {
    expect(dosyaAdlari(['Ali Kaya', 'ali kaya', 'A/B'], 'pdf')).toEqual(['Ali Kaya.pdf', 'ali kaya (2).pdf', 'A B.pdf'])
  })
})
