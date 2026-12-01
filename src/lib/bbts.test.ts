import { describe, expect, it } from 'vitest'
import { adSade, degisim, degisimMetni, dersOgretmenKalibi, dersOrtalamalari, hizMi, karneEslestir, karneOku, seriTahmin, takipte, yon } from './bbts'

// Hız Yayınları karnelerinin MuPDF düz metni (biçim gerçek karnelerle aynı; okul ve sayılar uydurma).
const ORTAOKUL = [
  `KURUM SINAV
SONUÇ BELGESİ
8.SINIF HK GELİŞİM VE DEĞERLENDİRME-2

ÖRNEK KOLEJİ
Bartın - MERKEZ

PUAN

346.234

90
55.50
20.83

SORU SAYISI
20
12.00
6.00
2.00

Soru Sayısı
Doğru
Yanlış
Boş

50

TÜRKÇE

62

İNKILAP TARİHİ

Başarı %

SIRALAMA

TÜRKÇE
İNKILAP TARİHİ
FEN BİLİMLERİ

İlçe Sıra:
1

il Sıra:
1

Genel Sıra:
41

İlçe Sıra:
1

il Sıra:
1

Genel Sıra:
19

İlçe Sıra:
2

il Sıra:
3

Genel Sıra:
49
`,
  `ÖNCEKİ SINAV KARŞILAŞTIRMALARI

(ORTALAMALAR)

Sinav Adı
TÜRKÇE
İNKILAP TARİH DİN KÜLTÜRÜ
8.SINIF HK GELİŞİM VE DE
8.26
4.58

KURUM SINAV
SONUÇ BELGESİ
8.SINIF HK GELİŞİM VE DEĞERLENDİRME-2

İLÇE

Sıra
: 1
Katılım
: 1
Ortalama : 346.234

İL

Sıra
: 1
Katılım
: 2
Ortalama : 340.100

GENEL

Sıra
: 37
Katılım
: 85
Ortalama : 336.533

TÜRKÇE

D:12.00 Y:6.00
B:2.00 N:10.00 %50.00

Başarı :

İNKILAP TARİHİ

D:7.17
Y:2.78
B:0.06
N:6.24 %62.40

Başarı :

FEN BİLİMLERİ

D:12.61 Y:4.50
B:2.89 N:11.11 %55.55

Başarı :
`,
]

const LISE = [
  `KURUM SINAV
SONUÇ BELGESİ
10.SINIF HK DENEME-2

ÖRNEK KOLEJİ
Bartın - MERKEZ

PUAN
137.500

İLÇE

Sıra
: 2
Katılım
: 2
Ortalama
: 272.591

İL

Sıra
: 2
Katılım
: 2
Ortalama
: 272.591

GENEL

Sıra
: 13
Katılım
: 13
Ortalama
: 293.665

SORU SAYISI

120

TÜRK DİLİ

Soru Sayısı
Doğru
Yanlış
Boş
Net

30
8.20
13.20
8.60
4.90

Başarı :    %16

TARİH

Soru Sayısı
Doğru
Yanlış
Boş
Net

10
2.40
4.20
3.40
1.35

Başarı :    %14

FELSEFE-2

Soru Sayısı
Doğru
Yanlış
Boş
Net

5
0.85
0.08
4.08
0.83

Başarı :    %17

BİYOLOJİ

Soru Sayısı
Doğru
Yanlış
Boş
Net

10
1.00
4.80
4.20
-0.20

Başarı :    % 0
`,
  `KURUM SINAV
SONUÇ BELGESİ
KAPALI DEVRE DENEME-2

Doğru
Yanlış
Net
Başarı%

TÜRKÇE

21.46
11.23
7.31
18.65
46.63

Başarı :

FEN BİLİMLERİ

2.69
3.08
14.23
1.92
9.62
`,
]

describe('karne okuyucu', () => {
  it('ortaokul karnesi: başlık, puan, sıralamalar, dersler ve ders ders Türkiye sırası', () => {
    const k = karneOku(ORTAOKUL)
    expect(k.bicim).toBe('ortaokul')
    expect(k.baslik).toBe('8.SINIF HK GELİŞİM VE DEĞERLENDİRME-2')
    expect(k.sinif).toBe(8)
    expect(k.puan).toBe(346.234)
    expect(k.ilce).toEqual({ sira: 1, katilim: 1, ortalama: 346.234 })
    expect(k.il).toEqual({ sira: 1, katilim: 2, ortalama: 340.1 })
    expect(k.genel).toEqual({ sira: 37, katilim: 85, ortalama: 336.533 })
    expect(k.dersler.map((d) => [d.kod, d.soru, d.d, d.y, d.b, d.net, d.basari, d.genelSira])).toEqual([
      ['TUR', 20, 12, 6, 2, 10, 50, 41],
      ['INK', 10, 7.17, 2.78, 0.06, 6.24, 62.4, 19],
      ['FEN', 20, 12.61, 4.5, 2.89, 11.11, 55.55, 49],
    ])
    expect(k.uyarilar).toEqual([])
  })

  it('lise karnesi: ders kutuları okunur, ikinci sayfadaki alan toplamları ders sayılmaz', () => {
    const k = karneOku(LISE)
    expect(k.bicim).toBe('lise')
    expect(k.sinif).toBe(10)
    expect(k.puan).toBe(137.5)
    expect(k.genel).toEqual({ sira: 13, katilim: 13, ortalama: 293.665 })
    expect(k.dersler.map((d) => [d.kod, d.soru, d.d, d.y, d.b, d.net, d.genelSira])).toEqual([
      ['TDE', 30, 8.2, 13.2, 8.6, 4.9, null],
      ['TAR', 10, 2.4, 4.2, 3.4, 1.35, null],
      ['FEL2', 5, 0.85, 0.08, 4.08, 0.83, null],
      ['BIY', 10, 1, 4.8, 4.2, -0.2, null],
    ])
    expect(k.dersler.find((d) => d.kod === 'TDE')!.basari).toBeCloseTo(16.33, 2)
  })

  it('başlığında sınıf olmayan karne: sınıf boş kalır (uydurulmaz)', () => {
    const l = [LISE[0]!.replace('10.SINIF HK DENEME-2', 'KAPALI DEVRE DENEME-1')]
    expect(karneOku(l).sinif).toBeNull()
  })

  it('karne olmayan dosya ve ders okunamayan karne hata verir', () => {
    expect(() => karneOku(['Öğrenci sonuç belgesi'])).toThrow(/karnesine benzemiyor/)
    expect(() => karneOku(['KURUM SINAV\nSONUÇ BELGESİ\nTG-1\nPUAN\n300'])).toThrow(/ders sonuçları okunamadı/)
  })

  it('tutarsız ders satırı uyarı olarak işaretlenir', () => {
    const k = karneOku([ORTAOKUL[0]!, ORTAOKUL[1]!.replace('D:12.00 Y:6.00', 'D:15.00 Y:6.00')])
    expect(k.uyarilar).toEqual(['TÜRKÇE: net, doğru ve yanlış sayısıyla tutmuyor.'])
    const l = karneOku([LISE[0]!.replace('30\n8.20', '30\n9.20')])
    expect(l.uyarilar).toEqual(['TÜRK DİLİ: doğru + yanlış + boş soru sayısını tutmuyor.'])
  })
})

describe('eşleştirme ve takip', () => {
  const denemeler = [
    { id: 'a', name: '8.SINIF HK GELİŞİM VE DEĞERLENDİRME-2', grade: 8 },
    { id: 'b', name: 'Kapalı Devre TG-1', grade: 10 },
    { id: 'c', name: 'Kapalı Devre TG-1', grade: 11 },
    { id: 'd', name: 'Kapalı Devre TG-1', grade: 9 },
  ]
  const soru: Record<string, Record<string, number>> = { a: {}, b: { TAR: 10 }, c: { TAR: 10 }, d: { TAR: 13 } }
  it('aynı ad ve sınıf eşleşir; aynı adlı birden çok deneme soru sayısıyla ayrılır, ayrılamazsa seçim yöneticide kalır', () => {
    const k = karneOku(ORTAOKUL)
    expect(karneEslestir(k, denemeler, (e) => soru[e.id]!)?.id).toBe('a')
    const ders = (s: number) => [{ kod: 'TAR', soru: s }] as never
    expect(karneEslestir({ baslik: 'KAPALI DEVRE TG-1', sinif: null, dersler: ders(13) }, denemeler, (e) => soru[e.id]!)?.id).toBe('d')
    expect(karneEslestir({ baslik: 'KAPALI DEVRE TG-1', sinif: null, dersler: ders(10) }, denemeler, (e) => soru[e.id]!)).toBeNull()
    expect(karneEslestir({ baslik: 'Başka deneme', sinif: 8, dersler: [] }, denemeler, (e) => soru[e.id]!)).toBeNull()
  })

  it('Hız: yayın Hız Yayınları ya da adında Hız; seçim varsa seçim geçerli', () => {
    expect(hizMi({ name: 'TG-1', publisher: 'Hız Yayınları' })).toBe(true)
    expect(hizMi({ name: '8.SINIF HIZ KURUMSAL', publisher: null })).toBe(true)
    expect(hizMi({ name: 'Sinan Kuzucu TG 2', publisher: 'Sinan Kuzucu Yayınları' })).toBe(false)
    expect(hizMi({ name: 'Hızlı tekrar', publisher: null })).toBe(false)
    expect(takipte({ name: 'TG-1', publisher: 'Hız Yayınları' }, { dahil: false })).toBe(false)
    expect(takipte({ name: '9.SINIF HK DENEME-2', publisher: null }, { dahil: true })).toBe(true)
    expect(takipte({ name: '9.SINIF HK DENEME-2', publisher: null })).toBe(false)
  })

  it('seri adından tahmin edilir', () => {
    expect(seriTahmin('8.SINIF TG GELİŞİM VE DEĞERLENDİRME-1')).toBe('tg')
    expect(seriTahmin('Kapalı Devre TG-1')).toBe('tg')
    expect(seriTahmin('8.SINIF HK GELİŞİM VE DEĞERLENDİRME-2')).toBe('kurumsal')
    expect(adSade(' 8.Sınıf  hk-2 ')).toBe('8 SINIF HK 2')
  })

  it('öğretmen ders adı kalıbı', () => {
    expect(dersOgretmenKalibi('MAT', 'TYT Matematik')).toBe(true)
    expect(dersOgretmenKalibi('MAT', 'MU')).toBe(false)
    expect(dersOgretmenKalibi('TAR', 'T.C. İnkılap Tarihi')).toBe(false)
    expect(dersOgretmenKalibi('INK', 'T.C. İnkılap Tarihi')).toBe(true)
    expect(dersOgretmenKalibi('FEN', 'Fen Bilimleri')).toBe(true)
    expect(dersOgretmenKalibi('TDE', 'Türk Dili ve Edebiyatı')).toBe(true)
  })
})

describe('ortalama ve değişim', () => {
  it('ders ortalaması: uygulanmayan ve okunamayan bölüm ortalamaya girmez', () => {
    const o = dersOrtalamalari(
      [
        { subjects: { TUR: { d: 10, y: 6, b: 4, net: 8 }, FEL2: { na: true } } },
        { subjects: { TUR: { d: 14, y: 3, b: 3, net: 13 }, MAT: { d: 5, y: 0, b: 15, net: 5 } } },
        { subjects: { TUR: { d: Number.NaN, y: 0, b: 0, net: 0 } } },
        { subjects: null },
      ],
      { TUR: 20, MAT: 20 },
    )
    expect(o).toEqual([
      { kod: 'TUR', n: 2, soru: 20, d: 12, y: 4.5, b: 3.5, net: 10.5, basari: 52.5 },
      { kod: 'MAT', n: 1, soru: 20, d: 5, y: 0, b: 15, net: 5, basari: 25 },
    ])
  })

  it('soru sayısı aynıysa net farkı, farklıysa başarı yüzdesi farkı', () => {
    const a = { kod: 'TUR', n: 1, soru: 20, d: 0, y: 0, b: 0, net: 8.26, basari: 41.3 }
    const b = { ...a, net: 10, basari: 50 }
    expect(degisim(a, b)).toEqual({ tur: 'net', fark: 1.74 })
    expect(degisimMetni(degisim(a, b)!)).toBe('+1,74 net')
    expect(yon(degisim(a, b))).toBe('up')
    const c = { ...a, soru: 40, net: 18.65, basari: 46.6 }
    expect(degisim(b, c)).toEqual({ tur: 'yuzde', fark: -3.4 })
    expect(degisimMetni(degisim(b, c)!)).toBe('−3,4 puan (%)')
    expect(yon(degisim(b, c))).toBe('down')
    expect(degisim(undefined, b)).toBeNull()
    expect(yon({ tur: 'net', fark: 0 })).toBe('n')
  })
})
