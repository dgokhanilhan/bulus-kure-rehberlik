import { describe, expect, it } from 'vitest'
// @ts-expect-error motor modülü tipsiz
import { dereceKayitlari, dilim, siraAlani } from '../../public/engine/derece.mjs'
import { denemeBul, dereceEslestir, ilkYuzde, kaydaCevir, liseYuzdelikEsle, ortYuzdelik, siraMetni, yuzdelikCumlesi, yuzdelikListesi, yuzdelikNotu, type Derece, type OkunanDerece, type SonucKaydi } from './yuzdelik'
import { aileGruplariYuzde, durumYuzde, onerilerYuzde, type HedefProgram } from './hedef'

const d = (tr: number | null, il: number | null = null, tek = false): Derece => ({
  tr: tr === null ? null : { s: null, k: null, y: tr },
  il: il === null ? null : { s: null, k: null, y: il },
  tek,
})

describe('yüzdelik okuyucu (saf parçalar)', () => {
  it('sıra ve katılımdan yüzdelik; tutarsız değer null', () => {
    expect(dilim(4965, 23148)).toEqual({ s: 4965, k: 23148, y: 21.45 })
    expect(dilim(1, 200000).y).toBe(0.01)
    expect(dilim(0, 10)).toBeNull()
    expect(dilim(11, 10)).toBeNull()
    expect(dilim(null, 10)).toBeNull()
  })

  it('birden çok alan puanı olan karnede sıra, tek bir alana uyuyorsa o alandır; değilse bilinmez', () => {
    const r = (s: number, SAY: number, EA: number) => ({ tr: { s }, alanlar: { SAY, EA } })
    expect(siraAlani([r(10, 400, 300), r(20, 390, 350), r(30, 380, 310), r(40, 370, 390)])).toBe('SAY')
    expect(siraAlani([r(10, 400, 400), r(20, 390, 390), r(30, 380, 380), r(40, 370, 370)])).toBeNull()
    expect(siraAlani([r(10, 370, 300), r(20, 390, 350), r(30, 380, 310), r(40, 400, 290)])).toBeNull()
    expect(siraAlani([r(10, 400, 300), r(20, 390, 350)])).toBeNull()
  })

  // Hız karnesinin derece kutusu: başlıklar bir satırda, altında "Sıra" ve "Katılım"
  const L = (t: string, x: number, y: number) => ({ t, x, y, w: 10, h: 8, size: 8 })
  const karne = (sira: string[], kat: string[]) => {
    const bas = ['ŞUBE', 'KURUM', 'İLÇE', 'İL', 'GENEL']
    const lines = [
      L('ÖĞRENCİ SINAV SONUÇ BELGESİ', 100, 10),
      ...bas.map((b, i) => L(b, 100 + i * 60, 100)),
      ...sira.map((v, i) => L(`Sıra: ${v}`, 100 + i * 60, 112)),
      ...kat.map((v, i) => L(`Katılım: ${v}`, 100 + i * 60, 124)),
    ]
    return { n: 1, lines, text: lines.map((l) => l.t).join('\n') }
  }
  // Akbim karnesi: solda derece, sağda sınava giren sayısı
  const akbim = (il: [string, string], okul = '17') => {
    const lines = [
      L('SINAV SONUÇ BELGESİ', 200, 10),
      ...(['MEB KODU', 'ŞUBE', 'SOYADI - ADI', 'SINAV ADI'] as const).map((t, i) => L(t, 50 + i * 100, 40)),
      ...['1', '8/A', 'ÖRNEK DENİZ', 'DENEME'].map((t, i) => L(t, 50 + i * 100, 52)),
      L('SORU SAYISI', 20, 80),
      L('NET SAYISI', 20, 95),
      L('DERSLER', 20, 70),
      L('DERECELER', 400, 300),
      L('SINAVA GİREN', 460, 300),
      ...([['TÜRKİYE DERECESİ', '4.965', '23.148'], ['İL DERECESİ', ...il], ['OKUL DERECESİ', '3', okul]] as const).flatMap(([t, a, b], i) => [L(t!, 330, 320 + i * 20), L(a!, 410, 320 + i * 20), L(b!, 470, 320 + i * 20)]),
    ]
    return { n: 4, lines, text: lines.map((l) => l.t).join('\n') }
  }
  it('Türkiye ve il okunur; okul sırası çıktıya girmez; ilden yalnız okulumuz katıldıysa il boş kalır', () => {
    const [r] = dereceKayitlari([akbim(['59', '687'])])
    expect(r).toMatchObject({ sayfa: 4, tr: { s: 4965, k: 23148, y: 21.45 }, il: { s: 59, k: 687, y: 8.59 } })
    expect(dereceKayitlari([akbim(['3', '17'])])[0]).toMatchObject({ tr: { s: 4965 }, il: null, tek: true })
    expect(dereceKayitlari([akbim(['700', '687'])])[0].il).toBeNull()
  })
  it('Paraf: Türkiye sırası okunur; ilden yalnız okulumuz katıldıysa il boş; sütun eksikse hiçbiri yazılmaz', () => {
    const paraf = (sira: string[], il: string) => {
      const x = [264, 332, 400, 468, 527]
      const L: [number, number, string][] = [
        [186, 48, 'Paraf Deneme'], [23, 63, 'Öğrenci'], [80, 63, 'ÖRNEK ÖĞRENCİ'], [298, 63, 'Sınıf'], [341, 63, '11-A'], [474, 63, 'Öğr.No'], [516, 63, '1001'],
        [31, 177, 'Puan Türü'], [258, 184, 'Sınıf'], [321, 184, 'Kurum'], [396, 184, 'İlçe'], [468, 184, 'İl'], [527, 184, 'Genel'],
        [26, 201, 'TYT'], [97, 201, '231,952'], [177, 201, '305,910'], ...sira.map((t, i): [number, number, string] => [x[i]!, 201, t]),
        [183, 224, 'Katılımlar'], ...['8', '16', '16', il, '2.276'].map((t, i): [number, number, string] => [x[i]!, 224, t]),
        [49, 263, 'Ders / Test'], [26, 614, 'Cevap Anahtarı'],
      ]
      return { n: 2, lines: L.map(([lx, y, t]) => ({ x: lx, y, t })), cs: [], text: L.map((l) => l[2]).join('\n') }
    }
    expect(dereceKayitlari([paraf(['3', '6', '6', '6', '1713'], '16')])[0]).toMatchObject({ ad: 'ÖRNEK ÖĞRENCİ', puan: 231.952, tr: { s: 1713, k: 2276, y: 75.26 }, il: null, tek: true })
    expect(dereceKayitlari([paraf(['3', '6', '6', '9', '1713'], '40')])[0]).toMatchObject({ il: { s: 9, k: 40, y: 22.5 } })
    expect(dereceKayitlari([paraf(['3', '6', '6', '1713'], '40')])[0]).toMatchObject({ tr: null, il: null })
  })

  it('tanınmayan sayfa kayıt üretmez, hata da vermez', () => {
    expect(dereceKayitlari([karne(['1', '2', '3', '4', '5'], ['10', '20', '30', '40', '50'])])).toEqual([])
  })
})

describe('yüzdelik metinleri', () => {
  it('yüzde, sıra ve not', () => {
    expect(ilkYuzde({ s: 1, k: 2, y: 21.45 })).toMatch(/^İlk %21,[45]$/)
    expect(ilkYuzde({ s: null, k: null, y: 0.07 })).toBe('İlk %0,07')
    expect(ilkYuzde(null)).toBe('—')
    expect(siraMetni({ s: 4965, k: 23148, y: 21.45 })).toBe('23.148 öğrencide 4.965.')
    expect(siraMetni({ s: null, k: null, y: 5 })).toBe('')
    expect(yuzdelikNotu([d(10, 5)], true)).toBe('Yalnız o denemeye giren öğrencilere göredir; LGS yüzdeliği değildir.')
    expect(yuzdelikNotu([d(10, null, true)], false)).toContain('ilden yalnız okulumuz')
    expect(yuzdelikNotu([d(10), d(10, null, true)], false)).toContain('belgede il yüzdeliği yok')
  })
  it('rapor cümlesi yalnız belgede olanı yazar', () => {
    expect(yuzdelikCumlesi(null, null, 'Bartın')).toBe('')
    expect(yuzdelikCumlesi(d(21.4, 8.6), d(30, 12), 'Bartın')).toBe(
      'Bu denemede Türkiye genelinde ilk %21,4, Bartın genelinde ilk %8,6 içinde yer aldı; önceki denemede bu oranlar %30 ve %12 idi.'.replace('%30 ', '%30,0 ').replace('%12 ', '%12,0 '),
    )
    expect(yuzdelikCumlesi(d(21.4), null, 'Bartın')).toBe('Bu denemede Türkiye genelinde ilk %21,4 içinde yer aldı.')
  })
  it('liste son dört; ortalama son üç dolu değer', () => {
    const l = yuzdelikListesi([d(50, 40), null, d(20, 10), d(30), d(40, 20), d(10, 30)].map((derece, i) => ({ exam: { name: `Deneme ${i}`, exam_date: `2026-01-0${i + 1}` }, derece })))
    expect(l).toHaveLength(4)
    expect(ortYuzdelik(l, 'tr').y).toBeCloseTo(80 / 3)
    expect(ortYuzdelik(l, 'il').y).toBeCloseTo(20)
    expect(ortYuzdelik([], 'tr').y).toBeNull()
  })
})

describe('PDF kaydı ↔ sonuç eşleşmesi', () => {
  const s = (id: string, ad: string, score: number | null, page: number | null = null, exam_id = 'e1'): SonucKaydi => ({ exam_id, student_id: id, ad, score, page })
  const k = (sayfa: number, ad: string, puan: number | null, tr: number | null = 10): OkunanDerece => ({ sayfa, ad, no: null, sinif: null, puan, ...d(tr) })
  const rs = [s('1', 'Deniz Örnek', 400.12, 1), s('2', 'Ece Deneme Kaya', 350.5, 2), s('3', 'Can Temsili', 300, 3)]

  it('ad ve puan tutan kaydedilir; puanı farklı olan ve yüzdeliği olmayan kaydedilmez', () => {
    const e = dereceEslestir([k(1, 'DENİZ ÖRNEK', 400.12), k(2, 'ECE KAYA', 350.5), k(3, 'CAN TEMSİLİ', 310), k(4, 'BAŞKA KİŞİ', 200)], rs, false)
    expect(e.map((x) => x.durum)).toEqual(['tamam', 'tamam', 'puan_farkli', 'bulunamadi'])
    expect(kaydaCevir(e).map((x) => x.student_id)).toEqual(['1', '2'])
    expect(dereceEslestir([k(1, 'DENİZ ÖRNEK', 400.12, null)], rs, false)[0]!.durum).toBe('yuzdelik_yok')
  })
  it('aynı öğrenciye iki kayıt düşerse ikisi de yazılmaz', () => {
    expect(kaydaCevir(dereceEslestir([k(1, 'DENİZ ÖRNEK', 400.12), k(5, 'DENİZ ÖRNEK', 400.12)], rs, false))).toEqual([])
  })
  it('deneme: aynı dosya, yoksa çoğunluğu tutan tek deneme; benzer değilse null', () => {
    const dosya = { sha256: 'x', kayitlar: [k(1, 'DENİZ ÖRNEK', 400.12), k(2, 'ECE KAYA', 350.5), k(3, 'CAN TEMSİLİ', 300)] }
    expect(denemeBul(dosya, [{ id: 'e9', sha: 'x' }], rs)).toEqual({ exam_id: 'e9', ayniDosya: true })
    expect(denemeBul(dosya, [], rs)).toEqual({ exam_id: 'e1', ayniDosya: false })
    expect(denemeBul(dosya, [], rs.map((r) => ({ ...r, score: r.score! + 5 })))).toBeNull()
  })
})

describe('yüzdeliğe göre hedef', () => {
  it('durum dörtte bir payla', () => {
    expect(durumYuzde(11.2, 10.63)).toBe('yakin')
    expect(durumYuzde(11.2, 15.24)).toBe('ulasilabilir')
    expect(durumYuzde(11.2, 5.05)).toBe('zorlayici')
  })
  it('öneri ve aile grupları; yüzdeliği olmayan okul dışarıda', () => {
    const p = (id: string, yuzdelik: number | null) => ({ id, yuzdelik }) as HedefProgram
    const l = [p('a', 5.05), p('b', 10.63), p('c', 15.24), p('d', null), p('e', 40)]
    const g = onerilerYuzde(l, 11.2)
    expect([g.zorlayici, g.yakin, g.ulasilabilir].map((x) => x.map((y) => y.id))).toEqual([['a'], ['b'], ['c', 'e']])
    expect(g.zorlayici[0]!.fark).toBeCloseTo(-6.15)
    expect(aileGruplariYuzde(l, 11.2)).toMatchObject({ calis: [{ id: 'a' }], yakin: [{ id: 'b' }], rahat: [{ id: 'c' }, { id: 'e' }] })
  })
  it('lise listesi: il + ad + taban tutmalı; çelişen değer yazılmaz', () => {
    const liste = [
      { id: '1', kurum: 'Örnek Fen Lisesi', il: 'Bartın', taban_puan: 450.1 },
      { id: '2', kurum: 'Örnek Anadolu Lisesi', il: 'Bartın', taban_puan: 400 },
      { id: '3', kurum: 'Başka Lise', il: 'Bartın', taban_puan: 390 },
    ]
    const f = (kurum: string, taban_puan: number, yuzdelik: number) => ({ kurum, il: 'BARTIN', taban_puan, yuzdelik })
    const r = liseYuzdelikEsle([f('ÖRNEK FEN LİSESİ', 450.1, 5), f('Örnek Anadolu Lisesi', 401, 9), f('Başka Lise', 390, 8), f('Başka Lise', 390, 9)], liste)
    expect(r.satirlar).toEqual([{ id: '1', yuzdelik: 5 }])
    expect(r.eslesmeyen.map((x) => x.id)).toEqual(['2', '3'])
  })
})
