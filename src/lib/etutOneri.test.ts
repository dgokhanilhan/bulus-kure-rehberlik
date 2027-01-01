import { describe, expect, it } from 'vitest'
import type { Hucre } from './etut'
import { bosSaatOnerileri, enIyileriUygula, kisaDers, oneriUygula, oneriyeKapali, type OneriGirdi } from './etutOneri'

const T = [
  { id: 'tm', name: 'Ayşe Kaya', branch: 'Matematik' },
  { id: 'tf', name: 'Murat Demir', branch: 'Fen Bilimleri' },
  { id: 'tt', name: 'Selin Aydın', branch: 'Türkçe' },
  { id: 'ti', name: 'Can Öztürk', branch: 'İngilizce' },
  { id: 'tr', name: 'Rehber Hoca', branch: 'Rehberlik' },
  { id: 'tx', name: 'Gelmeyen Hoca', branch: 'Sosyal Bilgiler' },
]
const ogr = (id: string, sinif: string, grade: number) => ({ id, full_name: id.toUpperCase(), class_name: sinif, class_id: sinif, grade })
const H = (ders: number, tid: string, ogrenciler: string[], konu = 'Konu'): Hucre => ({
  ders,
  teacher_id: tid,
  teacher_name: T.find((t) => t.id === tid)!.name,
  tur: 'etut',
  konu,
  ogrenciler,
})
const yedinciler = ['a', 'b', 'c', 'd'].map((x) => ogr(x, '7/A', 7))
const temel = (hucreler: Hucre[], ek: Partial<OneriGirdi> = {}): OneriGirdi => ({
  hucreler,
  ogrenciler: [...yedinciler, ogr('s6', '6/A', 6)],
  ogretmenler: T,
  sinifOgretmen: new Map([
    ['7/A', new Set(['tm', 'tf', 'tt', 'ti', 'tx'])],
    ['6/A', new Set(['tm', 'tf'])],
  ]),
  ...ek,
})

describe('etüt önerileri', () => {
  it('kısa ders adı', () => {
    expect(kisaDers('Matematik')).toBe('Mat')
    expect(kisaDers('Fen Bilimleri')).toBe('Fen')
    expect(kisaDers('Türk Dili ve Edebiyatı')).toBe('TDE')
    expect(kisaDers(null)).toBe('Etüt')
  })

  it('yalnız 0–2 etüdü olanlar; sınıf düzeyi tutan, yeri olan etüt; aynı derse ikinci etüt yok', () => {
    const g = temel([
      H(1, 'tm', ['a', 'b', 'c']), // 7. sınıf matematik
      H(2, 'tf', ['b', 'c']), // 7. sınıf fen
      H(3, 'tt', ['s6']), // 6. sınıf türkçe: 7'lere önerilmez
      H(4, 'tm', ['b']), // a zaten matematik alıyor
      H(5, 'tr', ['b']), // rehberlik önerilmez
    ])
    const r = bosSaatOnerileri({ ...g, enFazlaEtut: 2 })
    expect(r.map((x) => x.ogrenci.id)).not.toContain('b') // 4 etüt
    const a = r.find((x) => x.ogrenci.id === 'a')!
    expect(a.dolu).toEqual(['Matematik', null, null, null, null])
    const v = a.oneriler.filter((o) => o.tur === 'var')
    expect(v.map((o) => [o.ders, o.brans])).toEqual([[2, 'Fen Bilimleri']])
    expect(v[0]).toMatchObject({ kisi: 2, sinifArkadasi: 2 })
    // 3. ve 4. saatte okulda olup boş olan, 7/A'ya giren öğretmenlere yeni etüt; gelmeyen öğretmen (etüdü yok) önerilmez
    expect(a.oneriler.some((o) => o.teacher_id === 'tx')).toBe(false)
    expect(a.oneriler.every((o) => o.brans !== 'Matematik')).toBe(true)
    const brans = a.oneriler.map((o) => o.brans)
    expect(new Set(brans).size).toBe(brans.length) // aynı ders iki saate önerilmez
  })

  it('dolu grup önerilmez', () => {
    const g = temel([H(1, 'tm', ['b', 'c', 'd']), H(2, 'tf', ['b', 'c'])], { grupMax: 2 })
    const a = bosSaatOnerileri(g).find((x) => x.ogrenci.id === 'a')!
    expect(a.oneriler.some((o) => o.tur === 'var')).toBe(false)
  })

  it('zorlandığı dersin etüdü önce gelir ve nedeni yazılır', () => {
    const g = temel([H(1, 'tm', ['b']), H(2, 'tf', ['b']), H(3, 'tt', ['c'])], {
      zorlanma: new Map([['a', [{ dersAd: 'Türkçe', unite: 'Paragraf' }]]]),
    })
    const a = bosSaatOnerileri(g).find((x) => x.ogrenci.id === 'a')!
    const tr = a.oneriler.find((o) => o.brans === 'Türkçe')!
    expect(tr.neden).toContain('“Paragraf”')
    expect(Math.max(...a.oneriler.map((o) => o.puan))).toBe(tr.puan)
  })

  it('ekle ve etüt aç taslağı değiştirir; toplu eklemede doluluk yeniden hesaplanır', () => {
    const h = [H(1, 'tm', ['b'])]
    const eklendi = oneriUygula(h, { ders: 1, tur: 'var', teacher_id: 'tm', teacher_name: 'Ayşe Kaya', brans: 'Matematik', konu: 'Konu', kisi: 1, sinifArkadasi: 1, neden: null, puan: 0 }, 'a')
    expect(eklendi[0]!.ogrenciler).toEqual(['b', 'a'])
    const acildi = oneriUygula(h, { ders: 2, tur: 'ac', teacher_id: 'tm', teacher_name: 'Ayşe Kaya', brans: 'Matematik', konu: 'Kesirler', kisi: 0, sinifArkadasi: 0, neden: null, puan: 0 }, 'a')
    expect(acildi[1]).toMatchObject({ ders: 2, tur: 'etut', konu: 'Kesirler', ogrenciler: ['a'] })

    const g = temel([H(1, 'tm', ['d']), H(2, 'tf', [])], { grupMax: 2 })
    const sonuc = enIyileriUygula(g, ['a', 'b', 'c'])
    expect(sonuc.eklenen).toBe(3)
    for (const x of sonuc.hucreler) expect(x.ogrenciler.length).toBeLessThanOrEqual(2)
  })

  it('DERSHANE / OKUL kutusuna öğrenci önerilmez ve eklenmez', () => {
    const g = temel([H(1, 'tm', [], 'DERSHANE'), H(2, 'tf', [], 'OKUL'), H(3, 'tt', ['b'])])
    const a = bosSaatOnerileri(g).find((x) => x.ogrenci.id === 'a')!
    expect(a.oneriler.map((o) => o.teacher_id)).toEqual(['tt'])
    const o = { ...a.oneriler[0]!, ders: 1, teacher_id: 'tm', teacher_name: 'Ayşe Kaya' }
    expect(oneriUygula(g.hucreler, o, 'a')).toEqual(g.hucreler)
    expect(oneriUygula(g.hucreler, { ...o, tur: 'ac' }, 'a')).toEqual(g.hucreler)
  })
  it('deneme yoklaması ve birebir etüt önerilmez; toplu eklemede de öğrenci eklenmez', () => {
    const yoklama: Hucre = { ...H(2, 'ti', ['a']), konu: '8/A', aciklama: 'Deneme yoklaması (10:00–12:50)' }
    const birebir = H(3, 'tf', ['b'], 'Birebir · Fen Bilimleri: Kuvvet')
    const birebirNot: Hucre = { ...H(4, 'tt', ['b']), aciklama: 'Birebir · Akıllı Etüt' }
    expect([yoklama, birebir, birebirNot].map(oneriyeKapali)).toEqual([true, true, true])
    expect(oneriyeKapali(H(1, 'tm', ['a'], '7. sınıflar · Pekiştirme · Rasyonel sayılar'))).toBe(false)
    const g = temel([yoklama, birebir, birebirNot])
    const c = bosSaatOnerileri(g).find((x) => x.ogrenci.id === 'c')!
    expect(c.oneriler.some((o) => o.tur === 'var')).toBe(false)
    // Aynı öğretmene "yeni etüt" önerisi gelse de kapalı hücreye öğrenci yazılmaz
    const ac = { ders: 3, tur: 'ac' as const, teacher_id: 'tf', teacher_name: 'Murat Demir', brans: 'Fen Bilimleri', konu: 'Fen', kisi: 0, sinifArkadasi: 0, neden: null, puan: 0 }
    expect(oneriUygula([birebir], ac, 'c')[0]!.ogrenciler).toEqual(['b'])
    const sonuc = enIyileriUygula(g, ['c', 'd'])
    for (const x of sonuc.hucreler.filter(oneriyeKapali)) expect(x.ogrenciler.length).toBe(1)
  })
})
