import { describe, expect, it } from 'vitest'
import { adAnahtar, adEslestir, aktarmaMetniOku, dikkatListesi, servisListesi, servisOzeti, type ServisGun } from './servis'

describe('ad eşleştirme', () => {
  const havuz = [{ ad: 'Gökçe Beren Yücel' }, { ad: 'Ahmet Deniz Durualp' }, { ad: 'Sadık Zeki Ulus' }, { ad: 'Ali Kaya' }, { ad: 'Ali Kaya Demir' }, { ad: 'İrem Çiğdem' }]
  it('Türkçe harf ve büyük/küçük farkını yok sayar', () => {
    expect(adAnahtar('İREM  ÇİĞDEM')).toBe('irem cigdem')
    expect(adEslestir('irem çiğdem', havuz)).toEqual({ tur: 'tam', kayit: havuz[5] })
  })
  it('eksik orta/soyadı tek adayda kısmi eşleşir', () => {
    expect(adEslestir('Gökçe Beren', havuz)).toEqual({ tur: 'kismi', kayit: havuz[0] })
    expect(adEslestir('Sadık Ulus', havuz)).toEqual({ tur: 'kismi', kayit: havuz[2] })
  })
  it('tam ad önce gelir; yazım hatası ve tek kelime eşleşmez', () => {
    expect(adEslestir('Ali Kaya', havuz).kayit).toBe(havuz[3])
    expect(adEslestir('Ahmet Deniz Duralp', havuz)).toEqual({ tur: 'yok', kayit: null })
    expect(adEslestir('Ali', havuz).kayit).toBeNull()
  })
})

describe('içe aktarma metni', () => {
  it('başlık, rehber satırı, öğrenci ve durak (| ya da sekme)', () => {
    const r = aktarmaMetniOku('Öğrenci önce\n# 6 TOKİ\nRehber: İrem Çiğdem; Simten Kamış\nDoruk Gedik | Dallıca\nMert Sarıöz\tTOKİ 2. etap\n\n#Esentepe\nServis rehberi: Ali Kaya\nEfe\nEce Su Kaya')
    expect(r).toEqual([
      { ad: '6 TOKİ', rehberler: ['İrem Çiğdem', 'Simten Kamış'], ogrenciler: [{ ad: 'Doruk Gedik', durak: 'Dallıca' }, { ad: 'Mert Sarıöz', durak: 'TOKİ 2. etap' }] },
      { ad: 'Esentepe', rehberler: ['Ali Kaya'], ogrenciler: [{ ad: 'Efe', durak: null }, { ad: 'Ece Su Kaya', durak: null }] },
    ])
  })
})

describe('liste ve özet', () => {
  const s: ServisGun = {
    id: 'A', ad: 'A', sira: 1, rehberler: [],
    ogrenciler: [{ id: '1', ad: 'Bir', sinif: '5/A', durak: null }, { id: '2', ad: 'İki', sinif: '5/A', durak: null }, { id: '3', ad: 'Üç', sinif: '6/A', durak: null }, { id: '4', ad: 'Dört', sinif: '6/A', durak: null }],
    yoklama: [
      { student_id: '1', ad: 'Bir', sinif: '5/A', tur: 'sabah', durum: 'bindi', servis_id: 'A', servis: 'A', not: null, at: '', kim: null, bildirildi: false },
      { student_id: '2', ad: 'İki', sinif: '5/A', tur: 'sabah', durum: 'binmedi', servis_id: 'A', servis: 'A', not: null, at: '', kim: null, bildirildi: false },
      { student_id: '3', ad: 'Üç', sinif: '6/A', tur: 'sabah', durum: 'bindi', servis_id: 'B', servis: 'B', not: null, at: '', kim: null, bildirildi: false },
      { student_id: '9', ad: 'Misafir', sinif: '7/A', tur: 'sabah', durum: 'bindi', servis_id: 'A', servis: 'A', not: null, at: '', kim: null, bildirildi: false },
    ],
    gonderim: [{ tur: 'sabah', at: '', kim: null }],
    veli: [],
  }
  it('misafir listeye eklenir; başka servise binen ev öğrencisi işaretli sayılır', () => {
    const l = servisListesi(s, 'sabah')
    expect(l.map((x) => x.id)).toEqual(['1', '2', '3', '4', '9'])
    expect(l[2]).toMatchObject({ baskaServiste: 'B', yk: null })
    expect(l[4]).toMatchObject({ misafir: true })
    expect(servisOzeti(s, 'sabah')).toEqual({ toplam: 5, isaretli: 4, ok: 2, no: 1, bilgi: 1, gonderildi: true })
  })
  it('dikkat: binmedi, misafir ve gönderildiği hâlde işaretsiz', () => {
    expect(dikkatListesi([s], 'sabah').map((d) => [d.ad, d.neden])).toEqual([
      ['İki', 'Servise binmedi'],
      ['Dört', 'Gönderildi ama işaretlenmedi'],
      ['Misafir', 'Misafir: Bindi'],
    ])
  })
})
