import { describe, expect, it } from 'vitest'
import { salonAdlari, salonCakismalari, salonDagit, salonlariOku, type DagitimHucre } from './etutSalon'

const LISTE = '5A*,6A*,6B*,7A*,7B*,8A*,8B*,9A*,10A*,11A,11B,12A,12B'.split(',')
const S = salonlariOku(LISTE)

// Öğrenci kimliği "7-3" → 7. sınıf
const duzey = (id: string) => Number(id.split('-')[0])
const ogr = (d: number, n: number, bas = 0) => Array.from({ length: n }, (_, k) => `${d}-${bas + k}`)
const h = (ders: number, teacher_name: string, ogrenciler: string[], salon: string | null = null): DagitimHucre => ({ ders, teacher_name, tur: 'etut', salon, ogrenciler })

describe('salonlariOku', () => {
  it('yıldız akıllı tahtayı, baştaki sayı düzeyi verir', () => {
    expect(S[0]).toEqual({ ad: '5A', akilli: true, duzey: 5 })
    expect(S.find((s) => s.ad === '11B')).toEqual({ ad: '11B', akilli: false, duzey: 11 })
    expect(salonlariOku(['ETÜT-1', ' etüt-1 ', ''])).toEqual([{ ad: 'ETÜT-1', akilli: false, duzey: null }])
    expect(salonAdlari(['5A*', '11A'])).toEqual(['5A', '11A'])
  })
})

describe('salonDagit', () => {
  const g8 = [
    { ad: '8-1. Grup', ogrenciler: ogr(8, 10) },
    { ad: '8-2. Grup', ogrenciler: ogr(8, 12, 100) },
  ]

  it('8. sınıf grupları hep 8A ve 8B; küçük gruplar da boş akıllı tahtalı sınıfa (önce kendi düzeyi)', () => {
    const hs = [
      h(1, 'A', ogr(8, 12, 100)),
      h(1, 'B', ogr(8, 10)),
      h(1, 'C', ogr(7, 13)),
      h(1, 'D', ogr(5, 11)),
      h(1, 'E', ogr(6, 5)),
      h(1, 'F', ogr(7, 1, 50)),
    ]
    const r = salonDagit(hs, S, duzey, g8)
    expect(r.salonlar).toEqual(['8B', '8A', '7A', '5A', '6A', '7B'])
    expect(r.atanamayan).toEqual([])
  })

  it('aynı düzeyden iki kalabalık grup: ikinci kendi düzeyinin öbür sınıfına, o yoksa aynı kademenin akıllı sınıfına', () => {
    const hs = [h(2, 'A', ogr(7, 15)), h(2, 'B', ogr(7, 10, 20)), h(2, 'C', ogr(5, 9)), h(2, 'D', ogr(5, 6, 20)), h(2, 'E', ogr(6, 7))]
    const r = salonDagit(hs, S, duzey, g8)
    expect(r.salonlar).toEqual(['7A', '7B', '5A', '6B', '6A'])
  })

  it('ortaokulun akıllı sınıfları dolunca 9A/10A, sonra 8A/8B (8 grubu yoksa), en son akıllı tahtasız sınıf', () => {
    const hs = [5, 5, 6, 6, 7, 7, 7, 7, 7].map((d, k) => h(1, `T${k}`, ogr(d, 8, k * 20)))
    const r = salonDagit(hs, S, duzey, g8)
    expect(r.salonlar).toEqual(['5A', '9A', '6A', '6B', '7A', '7B', '10A', '8A', '8B'])
    // 8. sınıf grubu yoksa 8A/8B'den önce 9A/10A; hepsi doluysa akıllı tahtasız sınıf
    const r2 = salonDagit([...hs, h(1, 'X', ogr(7, 9, 500))], S, duzey, g8)
    expect(r2.salonlar.filter((x) => x === '11A')).toHaveLength(1)
    expect(r2.atanamayan).toEqual([])
  })

  it('öğretmen uygunsa önceki dersteki sınıfında kalır', () => {
    const hs = [h(1, 'A', ogr(7, 10)), h(1, 'B', ogr(7, 12, 20)), h(2, 'A', ogr(7, 10, 40)), h(2, 'B', ogr(7, 9, 60))]
    const r = salonDagit(hs, S, duzey, g8)
    expect(r.salonlar).toEqual(['7B', '7A', '7B', '7A'])
  })

  it('elle yazılan salona dokunmaz (hepsi seçilmedikçe); mesgul ve öğrencisiz etüt atlanır', () => {
    const hs: DagitimHucre[] = [h(1, 'A', ogr(7, 10), '7A'), h(1, 'B', ogr(7, 12, 20)), { ders: 1, teacher_name: 'C', tur: 'mesgul', ogrenciler: [] }, h(1, 'D', [])]
    expect(salonDagit(hs, S, duzey).salonlar).toEqual(['7A', '7B', null, null])
    const r = salonDagit(hs, S, duzey, [], { hepsi: true })
    expect(r.salonlar).toEqual(['7B', '7A', null, null])
    expect(r.degisen).toBe(2)
  })

  it('sınıf kalmazsa salonsuz bırakır ve bildirir', () => {
    const hs = [h(3, 'A', ogr(5, 3)), h(3, 'B', ogr(5, 2, 10))]
    const r = salonDagit(hs, salonlariOku(['11A']), duzey)
    expect(r.salonlar).toEqual(['11A', null])
    expect(r.atanamayan).toEqual([{ ders: 3, teacher_name: 'B' }])
  })
})

describe('salonDagit · küçük gruplar', () => {
  it('kendi düzeyi doluysa ortaokulun akıllı sınıfı, o da doluysa 9A/10A, en son akıllı tahtasız sınıf', () => {
    // 7A, 7B dolu (kalabalık 7'ler) → 7. sınıf birebirleri 5A, 6A, 6B, sonra 9A, 10A, sonra 11A
    const hs = [h(1, 'A', ogr(7, 14)), h(1, 'B', ogr(7, 12, 20)), ...[1, 1, 1, 1, 1, 1].map((n, k) => h(1, `K${k}`, ogr(7, n, 100 + k)))]
    const r = salonDagit(hs, salonlariOku('5A*,6A*,6B*,7A*,7B*,9A*,10A*,11A,11B'.split(',')), duzey)
    expect(r.salonlar).toEqual(['7A', '7B', '5A', '6A', '6B', '9A', '10A', '11A'])
  })
})

describe('salonDagit · liste sırası', () => {
  it('aynı öncelikte iki boş sınıftan listede önce yazılan seçilir (10A*,9A*)', () => {
    const liste = salonlariOku('5A*,7A*,10A*,9A*,11A'.split(','))
    const r = salonDagit([h(1, 'A', ogr(7, 12)), h(1, 'B', ogr(7, 8, 20)), h(1, 'C', ogr(7, 6, 40)), h(1, 'D', ogr(7, 2, 60))], liste, duzey)
    expect(r.salonlar).toEqual(['7A', '5A', '10A', '9A'])
  })
})

describe('salonCakismalari', () => {
  it('aynı derste aynı salon iki etütteyse bildirir', () => {
    const hs = [h(1, 'A', ['x'], '7A'), h(1, 'B', ['y'], ' 7a '), h(2, 'C', ['z'], '7A')]
    expect(salonCakismalari(hs)).toEqual([{ ders: 1, salon: '7A', ogretmenler: ['A', 'B'] }])
  })
})
