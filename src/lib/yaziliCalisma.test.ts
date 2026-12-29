import { describe, expect, it } from 'vitest'
import type { Hucre } from './etut'
import { calismaDurumu, calismaHucresi, cozumOner, calismaKonusu, dersiYazilmamis, hepsiniYerlestir, ogretmenOnerileri, saatDurumlari, yaziliCalismalari, yaziliCalismasiMi, yaziliDersi, type YzOgretmen, type YzSinif } from './yaziliCalisma'

const S = (id: string, ad: string, n: number): YzSinif => ({ id, ad, grade: Number.parseInt(ad), ogrenciler: Array.from({ length: n }, (_, i) => `${id}${i}`) })
const A = S('a', '7/A', 10)
const B = S('b', '7/B', 10)
const T = (id: string, branch: string): YzOgretmen => ({ id, name: `Öğretmen ${id}`, branch })
const H = (o: Partial<Hucre>): Hucre => ({ ders: 1, teacher_id: null, teacher_name: 'X', tur: 'etut', konu: 'Etüt', ogrenciler: [], ...o })
const CMT = '2027-01-02'
const Y = (title: string, starts_on: string, class_ids = ['a', 'b']) => ({ title, starts_on, class_ids })

describe('Takvimden yazılı çalışması', () => {
  it('ders adı başlıktan okunur; okunamazsa uydurulmaz', () => {
    expect(yaziliDersi('Matematik 2. yazılı')).toBe('Matematik')
    expect(yaziliDersi('Türkçe 2. yazılı (ülke geneli)')).toBe('Türkçe')
    expect(yaziliDersi('T.C. İnkılap Tarihi 2. yazılı')).toBe('T.C. İnkılap Tarihi')
    expect(yaziliDersi('Seçmeli Türk Dili ve Edebiyatı 2. yazılı')).toBe('Seçmeli Türk Dili ve Edebiyatı')
    expect(yaziliDersi('2. yazılı')).toBeNull()
    expect(yaziliDersi('Yazılı haftası')).toBeNull()
  })
  it('Cumartesiden sonraki iki hafta; yakın olan önce, sınıf sınıf', () => {
    const l = yaziliCalismalari([Y('İngilizce 2. yazılı', '2027-01-11'), Y('Matematik 2. yazılı', '2027-01-04'), Y('Fen Bilimleri 1. yazılı', '2027-01-02'), Y('Türkçe 1. yazılı', '2027-01-17'), Y('2. yazılı', '2027-01-05')], [B, A], CMT)
    expect(l.map((c) => [c.sinif.ad, c.ders, c.buHafta])).toEqual([['7/A', 'Matematik', true], ['7/B', 'Matematik', true], ['7/A', 'İngilizce', false], ['7/B', 'İngilizce', false]])
    expect(calismaKonusu(l[0]!)).toBe('7/A · Matematik yazılı çalışması')
    expect(calismaKonusu({ ...l[0]!, sinif: { ...A, ad: '11/A · SAY' } })).toBe('11/A SAY · Matematik yazılı çalışması')
  })
  it('yazılı çalışması başlıkları', () => {
    expect(yaziliCalismasiMi('YAZILI ÇALIŞMASI')).toBe(true)
    expect(yaziliCalismasiMi('7/A · Matematik yazılı çalışması')).toBe(true)
    expect(yaziliCalismasiMi('yazılı notu düşük, eksik tamamlama')).toBe(false)
    expect(dersiYazilmamis('YAZILI ÇALIŞMASI')).toBe(true)
    expect(dersiYazilmamis('7/A · Matematik yazılı çalışması')).toBe(false)
  })
})

describe('Öğretmen önerisi', () => {
  const c = { sinif: A, ders: 'Matematik' }
  const hoca = [T('1', 'Matematik'), T('2', 'Matematik'), T('3', 'Türkçe')]
  it('sınıfın öğretmeni önce; Cumartesi gelmiyorsa gelen branştaş', () => {
    const at = [{ class_id: 'a', teacher_id: '2', ders: 'Matematik' }]
    expect(ogretmenOnerileri(c, hoca, at, new Set(['1', '2'])).map((o) => o.ogretmen.id)).toEqual(['2', '1'])
    expect(ogretmenOnerileri(c, hoca, at, new Set(['1']))).toMatchObject([{ ogretmen: { id: '1' }, neden: 'brans' }, { ogretmen: { id: '2' }, geliyor: false }])
  })
  it('seçmeli ders "Seçmeli / Kulüp" öğretmenine gitmez', () => {
    const at = [{ class_id: 'a', teacher_id: '3', ders: 'Seçmeli / Kulüp' }, { class_id: 'a', teacher_id: '1', ders: 'Tarih' }]
    expect(ogretmenOnerileri({ sinif: A, ders: 'Seçmeli Tarih' }, hoca, at, new Set()).map((o) => o.ogretmen.id)).toEqual(['1'])
  })
})

describe('Programdaki durum ve yerleştirme', () => {
  const [mA, mB] = yaziliCalismalari([Y('Matematik 2. yazılı', '2027-01-04')], [A, B], CMT) as [ReturnType<typeof yaziliCalismalari>[number], ReturnType<typeof yaziliCalismalari>[number]]
  it('dersi yazılmamış elle girilen çalışma öğretmeninden tanınır; yarım sınıf kısmi', () => {
    const elle = H({ teacher_id: '1', konu: 'YAZILI ÇALIŞMASI', ogrenciler: A.ogrenciler })
    expect(calismaDurumu(mA, [elle], (t) => t === '1').durum).toBe('ekli')
    expect(calismaDurumu(mA, [elle], () => false).durum).toBe('yok')
    expect(calismaDurumu(mB, [elle], () => true).durum).toBe('yok')
    const yarim = calismaDurumu(mA, [H({ konu: calismaKonusu(mA), ogrenciler: A.ogrenciler.slice(0, 5) })], () => true)
    expect([yarim.durum, yarim.kalan.length]).toEqual(['kismi', 5])
  })
  it('Tarih ile Seçmeli Tarih karışmaz', () => {
    const [t] = yaziliCalismalari([Y('Tarih 2. yazılı', '2027-01-05', ['a'])], [A], CMT)
    expect(calismaDurumu(t!, [H({ konu: '7/A · Seçmeli Tarih yazılı çalışması', ogrenciler: A.ogrenciler })], () => true).durum).toBe('yok')
  })
  it('dolu öğretmen, dolu öğrenci ve denemedeki öğrenci saatten düşer', () => {
    const hs = [H({ ders: 1, teacher_name: 'Öğretmen 1', tur: 'mesgul' }), H({ ders: 2, ogrenciler: ['a0'] })]
    const s = saatDurumlari(A.ogrenciler, 'öğretmen 1', hs, new Set(['3|a1']), (_, d) => d === 5)
    expect(s.map((x) => [x.ogretmenBos, x.bos.length])).toEqual([[false, 10], [true, 9], [true, 9], [true, 10], [false, 10]])
  })
  it('hepsini yerleştir: çakışma üretmez, sığmayanı nedeniyle söyler', () => {
    const tek = [T('1', 'Matematik')]
    const dolu = [3, 4, 5].map((ders) => H({ ders, teacher_name: 'Öğretmen 1', tur: 'mesgul' as const }))
    const r = hepsiniYerlestir({ calismalar: [mA, mB], hucreler: dolu, kalan: (c) => c.sinif.ogrenciler, adaylar: () => tek })
    expect(r.eklenen.map((h) => [h.ders, h.konu])).toEqual([[1, '7/A · Matematik yazılı çalışması'], [2, '7/B · Matematik yazılı çalışması']])
    const r2 = hepsiniYerlestir({ calismalar: [mA, mB], hucreler: [...dolu, H({ ders: 2, teacher_name: 'Öğretmen 1', tur: 'mesgul' })], kalan: (c) => c.sinif.ogrenciler, adaylar: () => tek })
    expect(r2.eklenen).toHaveLength(1)
    expect(r2.sigmayan).toEqual([{ calisma: mB, neden: 'Sınıfın boş olduğu saatlerde Öğretmen 1 dolu.' }])
    expect(hepsiniYerlestir({ calismalar: [mA], hucreler: [], kalan: (c) => c.sinif.ogrenciler, adaylar: () => [] }).sigmayan[0]!.neden).toMatch(/bulunamadı/)
  })
})

describe('Akıllı yerleştirme ve çözüm önerisi', () => {
  const siniflar = [A, B, S('c', '6/A', 12)]
  const liste = yaziliCalismalari([Y('Matematik 2. yazılı', '2027-01-04'), Y('Din Kültürü 2. yazılı', '2027-01-06', ['a', 'b', 'c'])], siniflar, CMT)
  const T1 = T('1', 'Matematik')
  const T2 = T('2', 'Din Kültürü')
  const adaylar = (c: { ders: string }) => (c.ders === 'Matematik' ? [T1] : [T2])
  const kalan = (c: { sinif: YzSinif }) => c.sinif.ogrenciler
  const bul = (ad: string, ders: string) => liste.find((c) => c.sinif.ad === ad && c.ders === ders)!
  const mesgul = (t: YzOgretmen, dersler: number[]) => dersler.map((ders) => H({ ders, teacher_id: t.id, teacher_name: t.name, tur: 'mesgul' }))

  it('en çok çalışmayı sığdırır; kimse aynı saatte iki yerde olmaz; sonuç değişmez', () => {
    const p = { calismalar: liste, hucreler: [...mesgul(T1, [3, 4, 5]), ...mesgul(T2, [4, 5])], kalan, adaylar }
    const r = hepsiniYerlestir(p)
    expect(r.eklenen).toHaveLength(5)
    expect(r.sigmayan).toEqual([])
    const yer = r.eklenen.flatMap((h) => [`${h.ders}|${h.teacher_name}`, `${h.ders}|${h.konu!.slice(0, 3)}`])
    expect(new Set(yer).size).toBe(yer.length)
    expect(hepsiniYerlestir(p)).toEqual(r)
  })
  it('aynı düzeyden sınıfın çalışmasıyla birleştirmeyi önerir; farklı düzeyle önermez', () => {
    const c = bul('7/A', 'Matematik')
    const h7 = calismaHucresi(bul('7/B', 'Matematik'), T1, 2, B.ogrenciler)
    const dolu = [h7, ...mesgul(T1, [1, 3, 4, 5])]
    const o = cozumOner(c, { hucreler: dolu, kalan, adaylar, siniflar })!
    expect([o.tur, o.metin]).toEqual(['birlestir', '2. derste 7/B ile birlikte yapılsın (20 öğrenci).'])
    const y = o.uygula(dolu).find((h) => h.ders === 2)!
    expect([y.konu, y.ogrenciler.length]).toEqual(['7/A, 7/B · Matematik yazılı çalışması', 20])
    // Birleşen çalışma iki sınıf için de ekli sayılır
    expect(calismaDurumu(c, [y], () => false).durum).toBe('ekli')
    expect(calismaDurumu(bul('7/B', 'Matematik'), [y], () => false).durum).toBe('ekli')
    const h6 = calismaHucresi(bul('6/A', 'Din Kültürü'), T2, 2, siniflar[2]!.ogrenciler)
    expect(cozumOner(bul('7/A', 'Din Kültürü'), { hucreler: [h6, ...mesgul(T2, [1, 3, 4, 5])], kalan, adaylar, siniflar })).toBeNull()
  })
  it('sınıfın başka çalışmasını taşıyarak yer açar; taslak değiştiyse dokunmaz', () => {
    const c = bul('7/A', 'Matematik')
    const din = calismaHucresi(bul('7/A', 'Din Kültürü'), T2, 1, A.ogrenciler)
    const hs = [din, ...mesgul(T1, [2, 3, 4, 5])]
    const o = cozumOner(c, { hucreler: hs, kalan, adaylar, siniflar })!
    expect(o.tur).toBe('tasi')
    const r = o.uygula(hs)
    expect(r.filter((h) => h.tur === 'etut').map((h) => [h.ders, h.teacher_name])).toEqual([[2, 'Öğretmen 2'], [1, 'Öğretmen 1']])
    const baska = mesgul(T1, [2])
    expect(o.uygula(baska)).toBe(baska)
  })
})
