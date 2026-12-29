import { describe, expect, it } from 'vitest'
import type { Hucre } from './etut'
import { calismaDurumu, calismaKonusu, dersiYazilmamis, hepsiniYerlestir, ogretmenOnerileri, saatDurumlari, yaziliCalismalari, yaziliCalismasiMi, yaziliDersi, type YzOgretmen, type YzSinif } from './yaziliCalisma'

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
