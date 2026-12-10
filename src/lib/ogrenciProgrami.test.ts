import { describe, expect, it } from 'vitest'
import { dersAdi, dersRengi, konuMetni, ogrenciProgramlari, programDosyaAdi, programOzeti, uzunTarih, type ProgramHucre } from './ogrenciProgrami'

const saatler = [
  { bas: '09:00', bit: '09:40' },
  { bas: '09:50', bit: '10:30' },
  { bas: '10:40', bit: '11:20' },
  { bas: '11:30', bit: '12:10' },
  { bas: '12:20', bit: '13:00' },
]
const h = (p: Partial<ProgramHucre> & { ders: number; ogr: string[] }): ProgramHucre => ({
  teacher_id: 't1',
  teacher_name: 'Ayşe Kaya',
  tur: 'etut',
  konu: null,
  salon: null,
  ...p,
  etut_ogrenciler: p.ogr.map((student_id) => ({ student_id })),
})
const branslar = new Map<string, string | null>([
  ['t1', 'Matematik'],
  ['t2', 'Rehberlik'],
  ['t3', null],
  ['t4', 'İngilizce'],
])

describe('ogrenciProgramlari', () => {
  it('her öğrencinin 5 saatini çıkarır; boş saat null, meşgul hücre yok sayılır', () => {
    const m = ogrenciProgramlari(
      [
        h({ ders: 1, ogr: ['a', 'b'], konu: 'Üslü ifadeler', salon: 'ETÜT-1' }),
        h({ ders: 3, ogr: ['a'], teacher_id: 't4', teacher_name: 'Can Öztürk', konu: 'İngilizce' }),
        h({ ders: 2, ogr: ['a'], tur: 'mesgul' }),
      ],
      saatler,
      branslar,
    )
    expect([...m.keys()].sort()).toEqual(['a', 'b'])
    const a = m.get('a')!
    expect(a).toHaveLength(5)
    expect(a[0]).toEqual({ ders: 1, bas: '09:00', bit: '09:40', brans: 'Matematik', konu: 'Üslü ifadeler', ogretmen: 'Ayşe Kaya', salon: 'ETÜT-1' })
    expect(a[1]).toBeNull()
    expect(a[2]).toMatchObject({ brans: 'İngilizce', konu: 'Etüt çalışması', salon: '' })
    expect(m.get('b')!.filter(Boolean)).toHaveLength(1)
  })
  it('branşı olmayan ya da rehber öğretmende ders adı "Etüt"', () => {
    const m = ogrenciProgramlari([h({ ders: 1, ogr: ['a'], teacher_id: 't2' }), h({ ders: 2, ogr: ['a'], teacher_id: 't3' }), h({ ders: 3, ogr: ['a'], teacher_id: null })], saatler, branslar)
    expect(m.get('a')!.slice(0, 3).map((x) => x?.brans)).toEqual(['Etüt', 'Etüt', 'Etüt'])
  })
  it('aynı saatte iki etütte ilki kalır', () => {
    const m = ogrenciProgramlari([h({ ders: 1, ogr: ['a'], konu: 'İlk' }), h({ ders: 1, ogr: ['a'], konu: 'İkinci' })], saatler, branslar)
    expect(m.get('a')![0]!.konu).toBe('İlk')
  })
  it('programda olmayan öğrenci yer almaz', () => {
    expect(ogrenciProgramlari([], saatler, branslar).size).toBe(0)
  })
})

describe('metinler', () => {
  it('konu ne yazıldıysa o; boş ya da ders adıysa "Etüt çalışması"', () => {
    expect(konuMetni('  YAZILI   PROVASI ', 'Matematik')).toBe('YAZILI PROVASI')
    expect(konuMetni('', 'Matematik')).toBe('Etüt çalışması')
    expect(konuMetni(null, 'Türkçe')).toBe('Etüt çalışması')
    expect(konuMetni('İNGİLİZCE', 'İngilizce')).toBe('Etüt çalışması')
  })
  it('dersAdi', () => {
    expect(dersAdi('Fen Bilimleri')).toBe('Fen Bilimleri')
    expect(dersAdi('REHBERLİK')).toBe('Etüt')
    expect(dersAdi(undefined)).toBe('Etüt')
  })
  it('özet', () => {
    expect(programOzeti(undefined)).toBe('Bu cumartesi etüdü yok')
    const m = ogrenciProgramlari([h({ ders: 1, ogr: ['a'] }), h({ ders: 2, ogr: ['a'] }), h({ ders: 4, ogr: ['a'], teacher_id: 't4' })], saatler, branslar)
    expect(programOzeti(m.get('a'))).toBe('3 etüt · Matematik, İngilizce')
  })
  it('dosya adı Türkçe harfleri sadeleştirir', () => {
    expect(programDosyaAdi('Şule Çağlayan Öz', '2026-12-12', 'png')).toBe('Etut-Programi_Sule-Caglayan-Oz_2026-12-12.png')
    expect(programDosyaAdi('İlker Işık', '2026-12-12', 'pdf')).toBe('Etut-Programi_Ilker-Isik_2026-12-12.pdf')
  })
  it('uzun tarih', () => {
    expect(uzunTarih('2026-12-12')).toBe('12 Aralık 2026 Cumartesi')
  })
  it('ders rengi sabit; bilinmeyen branş da her seferinde aynı renk', () => {
    expect(dersRengi('Matematik')).toEqual(dersRengi('MATEMATİK'))
    expect(dersRengi('Fizik').koyu).toBe(dersRengi('Fen Bilimleri').koyu)
    expect(dersRengi('Görsel Sanatlar')).toEqual(dersRengi('Görsel Sanatlar'))
  })
})
