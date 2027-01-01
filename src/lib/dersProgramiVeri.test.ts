import { describe, expect, it } from 'vitest'
import { DEGISKEN_SAATLER, dersAdi, ogretmenGirdisi, programDosyaAdi, sinifGirdisi, type ProgramSatiri } from './dersProgramiVeri'
import { degiskenMi, satirlar } from './dersProgramiCizim'
import { adSoyad } from './format'
import { crc32, zipOlustur } from './zip'

const zil = [
  { period: 1, starts: '09:10:00', ends: '09:50:00' },
  { period: 4, starts: '11:45:00', ends: '12:25:00' },
  { period: 5, starts: '12:25:00', ends: '13:15:00' },
  { period: 6, starts: '13:15:00', ends: '13:55:00' },
]
const ortak = { okul: 'Örnek Okul', zil, tarih: '29 Kasım 2026', rozet: true }
const S = (class_id: string, weekday: number, period: number, subject: string, teacher_id: string | null = 't1'): ProgramSatiri => ({ class_id, weekday, period, subject, teacher_id })

describe('Ders programı şablonu: öğretmen', () => {
  it('ortaokul Kulüp (Pzt 9–10) ve Seçmeli (Per 6–7), lise Kulüp (Sal 7–8) notu yalnız dersi olmayan saatlere düşer', () => {
    const g = ogretmenGirdisi({ ...ortak, ad: 'deniz yılmaz', dersler: [S('c1', 1, 9, 'Türkçe'), S('c2', 2, 1, 'Türkçe')], sinifAdi: (id) => ({ c1: '7/A', c2: '6/B' })[id] })
    expect(g.baslik).toBe('Deniz Yılmaz')
    expect(g.notlar).toEqual([
      { weekday: 1, period: 10, metin: 'Ortaokul - Kulüp Saati' },
      { weekday: 2, period: 7, metin: 'Lise - Kulüp Saati' },
      { weekday: 2, period: 8, metin: 'Lise - Kulüp Saati' },
      { weekday: 4, period: 6, metin: 'Ortaokul - Seçmeli Ders' },
      { weekday: 4, period: 7, metin: 'Ortaokul - Seçmeli Ders' },
    ])
    expect(g.hucreler).toEqual([
      { weekday: 1, period: 9, ders: 'Türkçe', alt: '7/A' },
      { weekday: 2, period: 1, ders: 'Türkçe', alt: '6/B' },
    ])
  })

  it('birleşik derste aynı saatteki sınıflar tek hücrede yan yana yazılır', () => {
    const g = ogretmenGirdisi({ ...ortak, ad: 'A B', dersler: [S('c2', 3, 2, 'İngilizce'), S('c1', 3, 2, 'İngilizce')], sinifAdi: (id) => ({ c1: '7/A', c2: '7/B' })[id] })
    expect(g.hucreler).toEqual([{ weekday: 3, period: 2, ders: 'İngilizce', alt: '7/A, 7/B' }])
  })

  it('toplu indirmede rozet kapalı, kişisel indirmede açık', () => {
    expect(ogretmenGirdisi({ ...ortak, rozet: false, ad: 'A B', dersler: [], sinifAdi: () => '' }).rozet).toBe(false)
    expect(ogretmenGirdisi({ ...ortak, ad: 'A B', dersler: [], sinifAdi: () => '' }).rozet).toBe(true)
  })
})

describe('Ders programı şablonu: sınıf', () => {
  it('"Seçmeli / Kulüp" dersi ortaokulda Pazartesi Kulüp Saati, Perşembe Seçmeli Ders; lisede Salı Kulüp Saati; başka saatte adı korunur', () => {
    expect(dersAdi('Seçmeli / Kulüp', 1, 9)).toBe('Kulüp Saati')
    expect(dersAdi('Seçmeli / Kulüp', 4, 7)).toBe('Seçmeli Ders')
    expect(dersAdi('Seçmeli / Kulüp', 2, 7)).toBe('Kulüp Saati')
    expect(dersAdi('Seçmeli / Kulüp', 2, 8)).toBe('Kulüp Saati')
    expect(dersAdi('Seçmeli / Kulüp', 3, 7)).toBe('Seçmeli / Kulüp')
    expect(dersAdi('Matematik', 1, 9)).toBe('Matematik')
  })

  it('öğretmen adı baş harfleri büyük yazılır; öğretmensiz derste alt satır boş; etiket ek bilgi olur', () => {
    const g = sinifGirdisi({
      ...ortak,
      sinif: { name: '6/A', label: 'Papatya' },
      dersler: [S('c1', 1, 1, 'Görsel Sanatlar', 't9'), S('c1', 1, 9, 'Seçmeli / Kulüp', null)],
      ogretmenAdi: (id) => (id === 't9' ? 'ayşe kaya' : undefined),
    })
    expect(g.ek).toBe('Papatya')
    expect(g.notlar).toBeUndefined()
    expect(g.hucreler).toEqual([
      { weekday: 1, period: 1, ders: 'Görsel Sanatlar', alt: 'Ayşe Kaya' },
      { weekday: 1, period: 9, ders: 'Kulüp Saati', alt: '' },
    ])
  })

  it('değişken saatler tek yerde tanımlı', () => {
    expect(DEGISKEN_SAATLER.map((d) => [d.weekday, d.periods, d.ders, d.not])).toEqual([
      [1, [9, 10], 'Kulüp Saati', 'Ortaokul - Kulüp Saati'],
      [2, [7, 8], 'Kulüp Saati', 'Lise - Kulüp Saati'],
      [4, [6, 7], 'Seçmeli Ders', 'Ortaokul - Seçmeli Ders'],
    ])
    expect(degiskenMi('Seçmeli / Kulüp')).toBe(true)
    expect(degiskenMi('Fen Bilimleri')).toBe(false)
  })
})

describe('Ders programı şablonu: satırlar ve adlar', () => {
  it('öğle arası 45 dakikadan uzun boş öğle saatidir; öğretmenin boş 4. saati öğle sayılmaz', () => {
    const r = satirlar({ zil, hucreler: [{ weekday: 1, period: 6, ders: 'Türkçe', alt: '' }] })
    expect(r.map((x) => [x.period, x.ogle])).toEqual([
      [1, false],
      [4, false],
      [5, true],
      [6, false],
    ])
  })

  it('ad biçimi ve dosya adı', () => {
    expect(adSoyad('derya örnek')).toBe('Derya Örnek')
    expect(adSoyad('ipek çiçekçi')).toBe('İpek Çiçekçi')
    expect(programDosyaAdi('11/A · SAY')).toBe('Ders-Programi_11-A-SAY')
    expect(programDosyaAdi('Arzu Denemeci')).toBe('Ders-Programi_Arzu-Denemeci')
  })
})

describe('ZIP', () => {
  it('CRC32 bilinen değer', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('iki dosyalı ZIP: yerel başlıklar, Türkçe ad ve sonlandırıcı doğru', () => {
    const a = new Uint8Array([1, 2, 3])
    const b = new Uint8Array([4, 5])
    const z = zipOlustur([
      { ad: 'Ders-Programi_7-A.png', veri: a },
      { ad: 'Öğretmen.png', veri: b },
    ])
    const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    const ad1 = new TextDecoder().decode(z.subarray(30, 30 + v.getUint16(26, true)))
    expect(ad1).toBe('Ders-Programi_7-A.png')
    expect(v.getUint32(14, true)).toBe(crc32(a))
    const son = z.length - 22
    expect(v.getUint32(son, true)).toBe(0x06054b50)
    expect(v.getUint16(son + 10, true)).toBe(2)
    const merkez = v.getUint32(son + 16, true)
    expect(v.getUint32(merkez, true)).toBe(0x02014b50)
    const ikinci = 30 + 'Ders-Programi_7-A.png'.length + 3
    expect(new TextDecoder().decode(z.subarray(ikinci + 30, ikinci + 30 + v.getUint16(ikinci + 26, true)))).toBe('Öğretmen.png')
  })
})
