import { describe, expect, it } from 'vitest'
import { VARSAYILAN_SAATLER, type Hucre } from './etut'
import { ES_ELLE, ES_OTOMATIK, ES_VARSAYILAN, esImza, esMi, esOgretmenSec, etutSinifiPlani, type DigerHucre, type EsAyar, type EsGirdi } from './etutSinifi'

const H = (teacher: string, ders: number, ogrenciler: string[], tur: 'etut' | 'mesgul' = 'etut', aciklama: string | null = null): Hucre => ({
  ders,
  teacher_id: `id-${teacher}`,
  teacher_name: teacher,
  tur,
  konu: tur === 'etut' ? 'Konu' : null,
  salon: null,
  aciklama,
  talep_id: null,
  ogrenciler,
})
const havuz = ['Almira', 'Filiz', 'Bestem', 'İrem'].map((n) => ({ id: `id-${n}`, name: n }))
const ayar: EsAyar = { ...ES_VARSAYILAN, aktif: true, salon: '11-A', ogretmenler: havuz.map((t) => t.id) }
const girdi = (hucreler: Hucre[], over: Partial<EsGirdi> = {}): EsGirdi => ({
  hucreler,
  saatler: VARSAYILAN_SAATLER.ortaokul,
  diger: [],
  ayar,
  havuz,
  haric: new Set(),
  sira: (id) => id,
  ...over,
})
const es = (hs: Hucre[]) => hs.filter(esMi)
const kimde = (hs: Hucre[], ders: number) => es(hs).filter((h) => h.ders === ders).map((h) => h.teacher_name)

// Arzu, Bestem, Filiz'in etütleri; a: 3. saatte başlar; b: 1 ve 3 (2 boş); c: yalnız 1 (sonrası boş); d: hiç etüdü yok
const program = () => [
  H('Arzu', 1, ['b', 'c']),
  H('Arzu', 3, ['a', 'b']),
  H('Bestem', 1, ['x']),
  H('Bestem', 2, ['x']),
  H('Filiz', 5, ['y']),
  H('İrem', 3, [], 'mesgul', 'İzinli'),
]

describe('etüt sınıfı: öğrenciler', () => {
  it('ilk etüdünden önceki ve aradaki saatler yazılır; sonrası ve hiç etüdü olmayan yazılmaz', () => {
    const p = etutSinifiPlani(girdi(program()))
    const s = (d: number) => p.saatler[d - 1]!.ogrenciler.map((o) => o.id)
    expect(s(1)).toEqual(['a', 'y'])
    expect(s(2)).toEqual(['a', 'b', 'y'])
    expect(s(3)).toEqual(['y'])
    expect(s(4)).toEqual(['y'])
    expect(s(5)).toEqual([])
    expect(p.saatler[0]!.ogrenciler.find((o) => o.id === 'a')).toMatchObject({ neden: 'once', ilk: 3 })
    expect(p.saatler[1]!.ogrenciler.find((o) => o.id === 'b')).toMatchObject({ neden: 'ara' })
    expect(p.saatler.flatMap((x) => x.ogrenciler).some((o) => o.id === 'd')).toBe(false)
  })
  it('"son etüdünden sonra" açılınca sonrası da yazılır; kapatılan seçenek uygulanır', () => {
    const p = etutSinifiPlani(girdi(program(), { ayar: { ...ayar, sonra: true, once: false } }))
    expect(p.saatler[1]!.ogrenciler.map((o) => o.id)).toEqual(['b', 'c'])
    expect(p.saatler[3]!.ogrenciler.map((o) => o.id).sort()).toEqual(['a', 'b', 'c', 'x'])
    expect(p.saatler[0]!.ogrenciler.map((o) => o.id)).toEqual([])
  })
  it('elle çıkarılan öğrenci o saatte yazılmaz, diğer saatlerde yazılır', () => {
    const p = etutSinifiPlani(girdi(program(), { haric: new Set(['2|a']) }))
    expect(p.saatler[1]!.ogrenciler.map((o) => o.id)).toEqual(['b', 'y'])
    expect(p.saatler[0]!.ogrenciler.map((o) => o.id)).toContain('a')
  })
  it('öğrenci başka bir etüde yazılınca o saatte etüt sınıfından düşer', () => {
    const p1 = etutSinifiPlani(girdi(program()))
    const p2 = etutSinifiPlani(girdi([...p1.hucreler, H('Almira', 2, ['a'])].filter((h) => !(esMi(h) && h.teacher_name === 'Almira' && h.ders === 2))))
    expect(p2.saatler[1]!.ogrenciler.map((o) => o.id)).toEqual(['b', 'y'])
    expect(es(p2.hucreler).filter((h) => h.ders === 2).flatMap((h) => h.ogrenciler)).not.toContain('a')
  })
  it('öğrenci iki hücreye yazılmaz: etüt sınıfı öğrencileri o saatte başka etütte değil', () => {
    const p = etutSinifiPlani(girdi(program()))
    for (const d of [1, 2, 3, 4, 5]) {
      const ders = p.hucreler.filter((h) => h.ders === d && h.tur === 'etut').flatMap((h) => h.ogrenciler)
      expect(new Set(ders).size).toBe(ders.length)
    }
  })
})

describe('etüt sınıfı: öğretmen ataması', () => {
  it('yalnız o saatte boş havuz öğretmeni; yükü az olan önce; meşgul ve etüdü olan atanmaz', () => {
    const p = etutSinifiPlani(girdi(program()))
    // yük: Almira 0, İrem 0 (meşgul 3), Filiz 1, Bestem 2
    expect(kimde(p.hucreler, 1)).toEqual(['Almira'])
    expect(kimde(p.hucreler, 2)).toEqual(['İrem'])
    // 3. saat: İrem izinli; Almira (1 etüt sınıfı) ile Filiz (1 etüt) eşit → etüt sınıfı saati az olan Filiz
    expect(kimde(p.hucreler, 3)).toEqual(['Filiz'])
    expect(kimde(p.hucreler, 4)).toEqual(['Almira'])
  })
  it('az dersi olan öğretmen daha çok saat alır (adalet)', () => {
    const p = etutSinifiPlani(girdi(program(), { havuz: havuz.filter((t) => t.name !== 'İrem' && t.name !== 'Almira') }))
    // Bestem 1-2. saatte dolu: 1 ve 2 Filiz'e; sonra Bestem'in yükü az
    expect(kimde(p.hucreler, 1)).toEqual(['Filiz'])
    expect(kimde(p.hucreler, 2)).toEqual(['Filiz'])
    expect(kimde(p.hucreler, 3)).toEqual(['Bestem'])
    expect(kimde(p.hucreler, 4)).toEqual(['Bestem'])
  })
  it('kalabalık sınırı aşılınca ikinci öğretmen; öğrenciler bölünür, ikinci sınıf yazılır', () => {
    const cok = Array.from({ length: 35 }, (_, i) => `s${String(i).padStart(2, '0')}`)
    const p = etutSinifiPlani(girdi([H('Arzu', 2, cok)], { ayar: { ...ayar, salon2: '11-B' } }))
    const h1 = es(p.hucreler).filter((h) => h.ders === 1)
    expect(h1.map((h) => h.teacher_name)).toEqual(['Almira', 'Filiz'])
    expect(h1.map((h) => h.ogrenciler.length)).toEqual([18, 17])
    expect(h1.map((h) => h.salon)).toEqual(['11-A', '11-B'])
    expect(new Set(h1.flatMap((h) => h.ogrenciler)).size).toBe(35)
  })
  it('boş öğretmen yoksa eksik bildirilir, hücre açılmaz', () => {
    const p = etutSinifiPlani(girdi([H('Arzu', 2, ['a']), H('Arzu', 1, [], 'mesgul', 'İzinli')], { havuz: [{ id: 'id-Arzu', name: 'Arzu' }] }))
    expect(p.saatler[0]!.eksik).toBe(1)
    expect(es(p.hucreler).filter((h) => h.ders === 1)).toEqual([])
  })
  it('diğer kademede dersi olan öğretmen saat örtüşmesine göre dolu; "OKUL" yer tutucusu engel değil', () => {
    const diger: DigerHucre[] = [
      { saat: { bas: '09:20', bit: '10:00' }, teacher_id: 'id-Almira', teacher_name: 'Almira', tur: 'etut', konu: 'Fizik', aciklama: null, ogrenciSayisi: 3 },
      { saat: { bas: '09:20', bit: '10:00' }, teacher_id: 'id-Filiz', teacher_name: 'Filiz', tur: 'etut', konu: 'OKUL', aciklama: null, ogrenciSayisi: 0 },
    ]
    const p = etutSinifiPlani(girdi([H('Arzu', 3, ['a'])], { diger }))
    // Lise 1. ders 09:20–10:00 → ortaokul 1. (09:00–09:40) ve 2. (09:50–10:30) derslerle örtüşür
    expect(kimde(p.hucreler, 1)).toEqual(['Filiz'])
    expect(kimde(p.hucreler, 2)).not.toContain('Almira')
    expect(p.dolu.get('almira')?.get(1)).toBe('diğer kademede etüdü var')
  })
  it('kayıtlı atama korunur (program 150 kez değişse de öğretmenler yer değiştirmez)', () => {
    let hs = program()
    const ilk = etutSinifiPlani(girdi(hs)).hucreler
    hs = ilk
    for (let i = 0; i < 150; i++) {
      // her turda birinin etüdü ekleniyor/kalkıyor; etüt sınıfının öğretmenleri değişmemeli
      const ek = i % 2 ? [] : [H('Zeki', 4, ['q'])]
      hs = etutSinifiPlani(girdi([...hs.filter((h) => h.teacher_name !== 'Zeki'), ...ek])).hucreler
    }
    expect([1, 2, 3].map((d) => kimde(hs, d))).toEqual([1, 2, 3].map((d) => kimde(ilk, d)))
    expect(esImza(etutSinifiPlani(girdi(hs)).hucreler)).toBe(esImza(hs))
  })
  it('atanan öğretmene etüt yazılırsa o saat başka boş öğretmene geçer', () => {
    const p1 = etutSinifiPlani(girdi(program())).hucreler
    const almira1 = p1.find((h) => esMi(h) && h.ders === 1 && h.teacher_name === 'Almira')!
    const p2 = etutSinifiPlani(girdi([...p1.filter((h) => h !== almira1), H('Almira', 1, ['k'])])).hucreler
    expect(kimde(p2, 1)).not.toContain('Almira')
    expect(kimde(p2, 1).length).toBe(1)
  })
  it('elle seçilen öğretmen korunur; "yeniden dağıt" elle seçimi de sıfırlar', () => {
    const p1 = etutSinifiPlani(girdi(program())).hucreler
    const elle = esOgretmenSec(p1, 1, [{ id: 'id-Filiz', name: 'Filiz' }], '11-A')
    const p2 = etutSinifiPlani(girdi(elle)).hucreler
    expect(kimde(p2, 1)).toEqual(['Filiz'])
    expect(es(p2).find((h) => h.ders === 1)!.aciklama).toBe(ES_ELLE)
    const p3 = etutSinifiPlani(girdi(p2)).hucreler
    expect(kimde(p3, 1)).toEqual(['Filiz'])
    const p4 = etutSinifiPlani(girdi(p3, { yeniden: true })).hucreler
    expect(kimde(p4, 1)).toEqual(['Almira'])
    expect(es(p4).every((h) => h.aciklama === ES_OTOMATIK)).toBe(true)
  })
  it('etüt sınıfı hücresi sıradan etüt hücresidir: konu, sınıf, öğretmen kimliği dolu', () => {
    const h = es(etutSinifiPlani(girdi(program())).hucreler)[0]!
    expect(h).toMatchObject({ tur: 'etut', salon: '11-A', teacher_id: 'id-Almira' })
    expect(h.konu).toMatch(/^Etüt sınıfı/)
  })
})
