import { describe, expect, it } from 'vitest'
import { etutRaporu, etutTuru, uniteOf, type RaporHucre } from './etutRapor'

const saatler = [1, 2, 3, 4, 5].map((i) => ({ bas: `${String(8 + i).padStart(2, "0")}:00`, bit: `${String(8 + i).padStart(2, "0")}:40` }))
let n = 0
const h = (o: Partial<RaporHucre> & { ogr?: [string, string, 'geldi' | 'gelmedi' | null][] }): RaporHucre => ({
  id: `h${n++}`,
  ders: 1,
  teacher_id: 't1',
  teacher_name: 'Ayşe Öğretmen',
  tur: 'etut',
  konu: null,
  salon: null,
  aciklama: null,
  talep_id: null,
  etut_ogrenciler: (o.ogr ?? []).map(([id, sinif, y]) => ({ student_id: id, student_name: `Öğrenci ${id}`, class_name: sinif, yoklama: y })),
  ...o,
})

describe('etüt günü raporu', () => {
  it('etüt türü konudan bulunur', () => {
    const t = (konu: string, aciklama: string | null = null, k = 10) => etutTuru({ konu, aciklama, talep_id: null }, k)
    expect(t('7. sınıflar · Pekiştirme · Geometrik cisimler', 'Akıllı Etüt · 7. sınıflar')).toBe('akilli')
    expect(t('5. Sınıflar - Pekiştirme')).toBe('akilli')
    expect(t('8 - 1. Grup · Türkçe', 'Sabit ders')).toBe('grup')
    expect(t('8 - 2. Grup')).toBe('grup')
    expect(t('7. Sınıflar - MEB Kitabı Eksik Tamamlama')).toBe('eksik')
    expect(t('Devamsızlık - Eksik Tamamlama', null, 1)).toBe('eksik')
    expect(t('7. sınıf birebir eksik tamamlama', null, 2)).toBe('eksik')
    expect(t('Birebir', null, 1)).toBe('birebir')
    expect(t('Fonksiyonlar', null, 2)).toBe('birebir')
    expect(t('Kesirler', 'Veli talebi', 1)).toBe('talep')
    expect(etutTuru({ konu: 'Kesirler', aciklama: null, talep_id: 'x' }, 6)).toBe('talep')
    expect(t('TYT Mat. Soru Çözümü', null, 10)).toBe('konu')
    expect(t('Etüt sınıfı · Ders çalışma saati', 'Etüt sınıfı (otomatik)', 30)).toBe('sinif')
    expect(t('Etüt sınıfı · Ders çalışma saati', 'Etüt sınıfı (öğretmen elle)', 2)).toBe('sinif')
    expect(uniteOf('7. sınıflar · Pekiştirme · Metnin anlamı + Görsel')).toBe('Metnin anlamı + Görsel')
    expect(uniteOf('5. Sınıflar - Pekiştirme')).toBeNull()
  })

  it('katılım, gelmeyenler, işlenen üniteler, yazılmayanlar ve öğretmenin meşgul saatleri', () => {
    const r = etutRaporu({
      tarih: '2026-12-12',
      kademe: 'ortaokul',
      saatler,
      bekleyenTalep: 1,
      ogrenciler: [
        { id: 'a', full_name: 'A', class_name: '7/A', grade: 7 },
        { id: 'b', full_name: 'B', class_name: '7/A', grade: 7 },
        { id: 'c', full_name: 'C', class_name: '6/A', grade: 6 },
        { id: 'd', full_name: 'Dilek Yazılmadı', class_name: '6/A', grade: 6 },
      ],
      hucreler: [
        h({ ders: 1, konu: '7. sınıflar · Pekiştirme · Geometrik cisimler', ogr: [['a', '7/A', 'geldi'], ['b', '7/A', 'gelmedi']] }),
        h({ ders: 2, konu: 'Birebir', ogr: [['b', '7/A', 'gelmedi']] }),
        h({ ders: 2, teacher_id: 't2', teacher_name: 'Can Öğretmen', konu: 'Kesirler tekrar', ogr: [['c', '6/A', null], ['a', '7/A', 'geldi']] }),
        h({ ders: 3, teacher_id: 't2', teacher_name: 'Can Öğretmen', tur: 'mesgul', aciklama: 'İZİNLİ' }),
        h({ ders: 4, teacher_id: 't2', teacher_name: 'Can Öğretmen', tur: 'mesgul', aciklama: 'İZİNLİ' }),
        h({ ders: 5, konu: 'DERSHANE' }),
        h({ ders: 5, teacher_id: 't2', teacher_name: 'Can Öğretmen', tur: 'mesgul', konu: 'Deneme gözetmeni · 8/A', aciklama: 'GÖZETMEN · Sayısal (11:30–12:50)' }),
      ],
    })
    expect(r.ozet).toMatchObject({ etut: 3, ogretmen: 2, ogrenci: 3, yazilan: 5, geldi: 2, gelmedi: 2, yoklamaYok: 1, gelenOgrenci: 1, hicGelmeyen: 1, yazilmayan: 1, bekleyenTalep: 1 })
    expect(r.ozet.katilim).toBe(0.5)
    expect(r.turler.map((t) => [t.tur, t.etut])).toEqual([['akilli', 1], ['birebir', 2]])
    expect(r.uniteler).toEqual([{ duzey: 7, unite: 'Geometrik cisimler', ogretmen: 'Ayşe Öğretmen', yazilan: 2, geldi: 1, gelmedi: 1 }])
    // Hiç gelmeyen önce; kaçırdığı konular
    expect(r.gelmeyenler).toEqual([{ ad: 'Öğrenci b', sinif: '7/A', kacirilan: 2, toplam: 2, konular: ['Geometrik cisimler', 'Birebir'] }])
    expect(r.yazilmayanlar).toEqual([{ ad: 'Dilek Yazılmadı', sinif: '6/A' }])
    expect(r.duzeyler.map((d) => [d.duzey, d.toplam, d.ogrenci, d.katilim])).toEqual([
      [6, 2, 1, null],
      [7, 2, 2, 0.5],
    ])
    expect(r.mesgul).toEqual([
      { ogretmen: 'Ayşe Öğretmen', dersler: [5], not: 'DERSHANE' },
      { ogretmen: 'Can Öğretmen', dersler: [5], not: 'GÖZETMEN · Sayısal (11:30–12:50) · 8/A' },
      { ogretmen: 'Can Öğretmen', dersler: [3, 4], not: 'İZİNLİ' },
    ])
    expect(r.etutler.map((e) => [e.ders, e.saat, e.ogretmen])).toEqual([
      [1, '09:00–09:40', 'Ayşe Öğretmen'],
      [2, '10:00–10:40', 'Ayşe Öğretmen'],
      [2, '10:00–10:40', 'Can Öğretmen'],
    ])
    expect(r.yoklamasiz).toEqual([])
    expect(r.ogretmenler[0]).toMatchObject({ ad: 'Ayşe Öğretmen', etut: 2, yazilan: 3, geldi: 1, gelmedi: 2 })
  })

  it('yoklaması hiç alınmamış etüt uyarıya düşer, katılıma girmez', () => {
    const r = etutRaporu({ tarih: '2026-12-12', kademe: 'lise', saatler, ogrenciler: [], hucreler: [h({ konu: 'Trigo.', ogr: [['x', '11/A·SAY', null]] })] })
    expect(r.ozet.katilim).toBeNull()
    expect(r.yoklamasiz).toEqual(['Ayşe Öğretmen · 1. ders'])
    expect(r.duzeyler.map((d) => d.duzey)).toEqual([11])
  })
})
