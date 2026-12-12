import { describe, expect, it } from 'vitest'
import { adSoyad, alfabetik, oturmaPlaniOlustur, sutunSayisi } from './oturmaPlani'

const ogr = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, full_name: `Ad${i} Soyad${i}` }))
const tohum = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)

describe('oturma planı', () => {
  it('sütun sayısı öğrenci sayısına göre', () => {
    expect([6, 11, 12, 13, 16, 20, 21, 31].map(sutunSayisi)).toEqual([3, 3, 3, 4, 4, 4, 5, 6])
  })

  it('11 öğrenci: 3 sütun 4 sıra, sütunlar 4-4-3, herkes bir kez', () => {
    const p = oturmaPlaniOlustur('8/A', ogr(11), { rnd: tohum(3) })
    expect([p.sutun, p.satir]).toEqual([3, 4])
    const sutunlar = [0, 1, 2].map((c) => p.koltuklar.filter((r) => r[c]).length)
    expect(sutunlar).toEqual([4, 4, 3])
    const ids = p.koltuklar.flat().filter(Boolean).map((k) => k!.id)
    expect(new Set(ids).size).toBe(11)
  })

  it('yan yana ve arka arkaya oturanlar farklı kitapçık alır', () => {
    for (const n of [6, 11, 15, 20, 27]) {
      const p = oturmaPlaniOlustur('X', ogr(n), { rnd: tohum(n) })
      p.koltuklar.forEach((row, r) =>
        row.forEach((k, c) => {
          if (!k) return
          const sag = row[c + 1]
          const arka = p.koltuklar[r + 1]?.[c]
          if (sag) expect(sag.kitapcik).not.toBe(k.kitapcik)
          if (arka) expect(arka.kitapcik).not.toBe(k.kitapcik)
        }),
      )
      const a = p.koltuklar.flat().filter((k) => k?.kitapcik === 'A').length
      expect(Math.abs(a - (n - a))).toBeLessThanOrEqual(2)
    }
  })

  it('kitapçık kapalıysa yazılmaz; sütun elle seçilebilir', () => {
    const p = oturmaPlaniOlustur('X', ogr(10), { kitapcik: false, sutun: 2, rnd: tohum(1) })
    expect([p.sutun, p.satir]).toEqual([2, 5])
    expect(p.koltuklar.flat().every((k) => k!.kitapcik === null)).toBe(true)
  })

  it('yerleşim rastgele (karıştırınca değişir)', () => {
    const a = oturmaPlaniOlustur('X', ogr(11), { rnd: tohum(1) }).koltuklar.flat().map((k) => k?.id)
    const b = oturmaPlaniOlustur('X', ogr(11), { rnd: tohum(99) }).koltuklar.flat().map((k) => k?.id)
    expect(a).not.toEqual(b)
  })

  it('ad / soyad ayrımı ve alfabetik liste', () => {
    expect(adSoyad('Ayşe Nur  Yılmaz')).toEqual({ ad: 'Ayşe Nur', soyad: 'Yılmaz' })
    expect(adSoyad('Deniz')).toEqual({ ad: 'Deniz', soyad: '' })
    const p = oturmaPlaniOlustur('X', [
      { id: '1', full_name: 'Çınar Kaya' },
      { id: '2', full_name: 'Can Demir' },
      { id: '3', full_name: 'İpek Ak' },
    ])
    expect(alfabetik(p).map((k) => k.ad)).toEqual(['Can', 'Çınar', 'İpek'])
  })
})
