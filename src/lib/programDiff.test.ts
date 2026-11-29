import { describe, expect, it } from 'vitest'
import { ogretmenCakismalari, programFarki, type MevcutDers } from './programDiff'

const C = 'sinif-1'
const L = (weekday: number, period: number, course_id: string, teacher_id: string | null): MevcutDers => ({ weekday, period, course_id, teacher_id })
const fark = (okunan: [number, number, string | null][], mevcut: MevcutDers[], atamalar: { class_id: string; course_id: string; teacher_id: string }[] = []) =>
  programFarki(okunan.map(([weekday, period, ders]) => ({ weekday, period, ders })), mevcut, atamalar, C)

describe('Görselden program güncelleme: fark ve öğretmen', () => {
  it('aynı ders aynı saatteyse değişiklik yok, öğretmen aynen kalır', () => {
    const r = fark([[1, 1, 'mat']], [L(1, 1, 'mat', 'serap')])
    expect(r).toEqual([expect.objectContaining({ tur: 'ayni', teacher_id: 'serap', kaynak: 'ayni' })])
  })

  it('iki öğretmenli derste yer değiştirmede öğretmen dersin eski saatinden gelir (Türkçe: iki öğretmen)', () => {
    // Cuma 6 Türkçe (Rumeysa) ↔ Cuma 7 Müzik; sınıfta Türkçe'yi bir de Doruk veriyor
    const mevcut = [L(5, 6, 'tur', 'rumeysa'), L(5, 7, 'muz', 'canan'), L(2, 8, 'tur', 'doruk'), L(2, 9, 'tur', 'doruk')]
    const r = fark([[5, 6, 'muz'], [5, 7, 'tur'], [2, 8, 'tur'], [2, 9, 'tur']], mevcut, [
      { class_id: C, course_id: 'tur', teacher_id: 'doruk' },
      { class_id: C, course_id: 'tur', teacher_id: 'rumeysa' },
    ])
    expect(r.find((x) => x.period === 6)).toMatchObject({ tur: 'degisti', ders: 'muz', teacher_id: 'canan', kaynak: 'tasinan' })
    expect(r.find((x) => x.period === 7)).toMatchObject({ tur: 'degisti', ders: 'tur', teacher_id: 'rumeysa', kaynak: 'tasinan' })
    expect(r.filter((x) => x.tur === 'ayni')).toHaveLength(2)
  })

  it('üçlü döngüde (Kimya → Robotik → Biyoloji) her ders öğretmeniyle taşınır', () => {
    const mevcut = [L(4, 1, 'rob', 'berkay'), L(4, 2, 'bio', 'simten'), L(4, 7, 'kim', 'esra')]
    const r = fark([[4, 1, 'kim'], [4, 2, 'rob'], [4, 7, 'bio']], mevcut)
    expect(r.map((x) => [x.period, x.ders, x.teacher_id])).toEqual([[1, 'kim', 'esra'], [2, 'rob', 'berkay'], [7, 'bio', 'simten']])
  })

  it('görselde boş okunan saatte eski ders "boşalıyor" olur; boş saat boş kalır', () => {
    const r = fark([[1, 5, null], [1, 6, null]], [L(1, 5, 'mat', 'serap')])
    expect(r).toEqual([expect.objectContaining({ weekday: 1, period: 5, tur: 'bosaldi', ders: null })])
  })

  it('karar verilemezse öğretmen sessizce boş bırakılmaz: seçim istenir', () => {
    // Yeni bir Türkçe saati eklendi; sınıfta Türkçe'yi iki öğretmen veriyor, taşınan Türkçe yok
    const mevcut = [L(2, 8, 'tur', 'doruk'), L(3, 1, 'tur', 'rumeysa')]
    const r = fark([[1, 1, 'tur'], [2, 8, 'tur'], [3, 1, 'tur']], mevcut)
    expect(r.find((x) => x.period === 1 && x.weekday === 1)).toMatchObject({ tur: 'yeni', teacher_id: null, kaynak: 'secim', adaylar: ['doruk', 'rumeysa'] })
  })

  it('programda olmayan ders: tek ders ataması varsa o öğretmen, yoksa öğretmensiz; yeni ders öğretmensiz', () => {
    const r = fark([[1, 1, 'fel'], [1, 2, 'din'], [1, 3, 'new:FDD']], [], [{ class_id: C, course_id: 'fel', teacher_id: 'sevda' }, { class_id: 'baska', course_id: 'din', teacher_id: 'oznur' }])
    expect(r.map((x) => [x.ders, x.teacher_id, x.kaynak])).toEqual([['fel', 'sevda', 'atama'], ['din', null, 'yok'], ['new:FDD', null, 'yok']])
  })

  it('öğretmeni olmayan ders (Beden) taşınınca öğretmensiz kalır, seçim istenmez', () => {
    const r = fark([[1, 1, 'bed'], [1, 2, 'mat']], [L(1, 1, 'mat', 'serap'), L(1, 2, 'bed', null)])
    expect(r.find((x) => x.period === 1)).toMatchObject({ ders: 'bed', teacher_id: null, kaynak: 'tasinan' })
    expect(r.find((x) => x.period === 2)).toMatchObject({ ders: 'mat', teacher_id: 'serap', kaynak: 'tasinan' })
  })

  it('aynı saatte başka sınıfta dersi olan öğretmen uyarı listesine girer', () => {
    const c = ogretmenCakismalari([{ weekday: 1, period: 3, teacher_id: 'ecem' }, { weekday: 1, period: 4, teacher_id: null }], [
      { class_id: 'k2', weekday: 1, period: 3, teacher_id: 'ecem' },
      { class_id: 'k3', weekday: 1, period: 4, teacher_id: 'ecem' },
    ])
    expect(c).toEqual([{ weekday: 1, period: 3, teacher_id: 'ecem', class_id: 'k2' }])
  })
})
