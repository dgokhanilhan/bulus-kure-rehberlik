// Paraf lise sonuç belgesi: sentetik sayfalarla biçim ailesi ve soru → konu çözücü. Gerçek PDF (kişisel veri) git'e girmez.
import { describe, expect, it } from 'vitest'

// @ts-expect-error — motor saf JS
const eng = await import('../public/engine/genel.mjs')
const F = eng.FAMILIES.PARAF

type Satir = [number, number, string]
function sayfa(n: number, rows: Satir[]) {
  const lines = rows.map(([x, y, t]) => ({ x, y, t }))
  const cs = rows.flatMap(([x, y, t]) => [...t].map((c, i) => ({ c, x0: x + i * 5, y0: y, x1: x + i * 5 + 5, y1: y + 7 })).filter((z) => z.c !== ' '))
  return { n, lines, cs, text: lines.map((l) => l.t).join('\n') }
}
const isaret = (c: string) => (c === '.' ? null : c === c.toUpperCase() ? '+' : '-')

// Tek test: Sosyal. A ve B kitapçığında aynı sorular farklı sırada; tablo A'nın soru sırasıyla basılı.
const DERS: [string, string][] = [
  ['Tarih-1', 'Tarih'],
  ['Coğrafya-1', 'Coğrafya'],
  ['Felsefe', 'Felsefe'],
  ['Din Kül. ve Ahl. Bil.', 'Din Kültürü'],
]
const KONU = [
  ['İLK ÇAĞ', 'İLK ÇAĞ', 'Orta Çağ', 'YENİ ÇAĞ', 'YENİ ÇAĞ'],
  ['HARİTA BİLGİSİ', 'İklim', 'İklim', 'NÜFUS', 'Göç'],
  ['BİLGİ FELSEFESİ', 'AHLAK', 'AHLAK', 'Varlık', 'Varlık'],
  ['İBADET', 'İBADET', "KUR'AN'A GÖRE HZ. MUHAMMED", 'Ahlak', 'Ahlak'],
]
const KEY_A = 'ABCDE' + 'BKDEA' + 'CDEAB' + 'DEABC' // K: iptal soru
const SIRA_B = [4, 3, 0, 1, 2, 5, 6, 7, 9, 8, 14, 10, 11, 12, 13, 19, 17, 18, 15, 16] // B'nin i. sorusu = A'nın SIRA_B[i]. sorusu
const KEY_B = SIRA_B.map((q) => KEY_A[q]).join('')

function ogrenci(no: number, kit: 'A' | 'B', cevapA: string) {
  const cev = kit === 'A' ? cevapA : SIRA_B.map((q) => cevapA[q]).join('')
  const key = kit === 'A' ? KEY_A : KEY_B
  const bas = (y: number): Satir[] => [
    [158, 25, 'ÖRNEK KURUM'], [186, 48, 'Paraf 0123 Maarif 1. Oturum Okul Deneme 1 TG'], [23, y, 'Öğrenci'], [80, y, `ÖĞRENCİ ${no}`],
    [298, y, 'Sınıf'], [341, y, '11-A'], [474, y, 'Öğr.No'], [516, y, String(1000 + no)],
  ]
  const say = (i0: number, n: number) => {
    const m = [...cevapA.slice(i0, i0 + n)].map(isaret)
    return [m.filter((x) => x === '+').length, m.filter((x) => x === '-').length] as const
  }
  const satir = (y: number, ad: string, n: number, d: number, yy: number): Satir[] => [
    [26, y, ad], [145, y, String(n)], [201, y, String(d)], [258, y, String(yy)], [308, y, (d - yy / 4).toFixed(2).replace('.', ',')], [369, y, '10'], [422, y, '1,00'],
  ]
  const sonuc: Satir[] = [...bas(63), [31, 177, 'Puan Türü'], [26, 201, 'TYT'], [97, 201, '231,952'], [177, 201, '305,910'], [49, 263, 'Ders / Test']]
  DERS.forEach(([ad], i) => sonuc.push(...satir(283 + i * 20, ad, 5, ...say(i * 5, 5))))
  sonuc.push([26, 603, 'TYT Sosyal'], [26, 614, 'Cevap Anahtarı'], [88, 614, kit])
  for (let q = 0; q < 20; q++) {
    const x = 100 + q * 12
    sonuc.push([q > 8 ? x - 2 : x, 590, String(q + 1)], [x, 614, key[q]!])
    if (cev[q] !== '.') sonuc.push([x, 603, cev[q]!])
  }
  const konu: Satir[] = [...bas(63), [26, 81, 'TYT Sosyal']]
  let y = 90
  DERS.forEach(([ad], i) => {
    konu.push([31, y, ad], [264, y, 'S'], [271, y, 'D'], [278, y, 'Y'], [286, y, 'B%'])
    const adlar = [...new Set(KONU[i])]
    for (const k of adlar) {
      y += 8
      const ix = KONU[i]!.flatMap((z, q) => (z === k ? [i * 5 + q] : []))
      const m = ix.map((q) => isaret(cevapA[q]!))
      const d = m.filter((z) => z === '+').length
      // Yakın sayılar bazen tek parça okunur ("2 1")
      if (no % 2) konu.push([31, y, k], [263, y, `${ix.length} ${d}`])
      else konu.push([31, y, k], [264, y, String(ix.length)], [272, y, String(d)])
      konu.push([279, y, String(m.filter((z) => z === '-').length)], [288, y, '0'])
    }
    y += 8
  })
  return [sonuc, konu]
}
// Büyük harf doğru, küçük harf yanlış, nokta boş (iptal soruda boş bırakılan doğru sayılmaz: 3. öğrenci)
const A = ['AbC.e' + 'BCd.A' + 'C.EaB' + 'De.Bc', 'a.cDE' + 'bA.E.' + '.De.B' + 'dEA.C', 'AB.d.' + '..DeA' + 'cD.A.' + '.EaB.', '.bCD.' + 'B.De.' + 'Cd.Ab' + 'D.Abc']
const B = ['Ab.De' + 'bCD..' + 'cDe.B' + 'dE.Bc', 'aBCd.' + '.BdEa' + 'CdE.b' + 'D.aBC', '.BcDe' + 'Ba.eA' + '.DEa.' + 'dEAb.', 'A.cdE' + 'B.DE.' + 'C.eAb' + '.eABc']
const PDF = [
  sayfa(1, [[40, 20, 'OKUL TEST BAZLI NET LİSTESİ'], [40, 40, 'Genel Ortalama']]),
  ...[...A.map((c, i) => ogrenci(i + 1, 'A', c)), ...B.map((c, i) => ogrenci(i + 5, 'B', c))].flat().map((r, i) => sayfa(i + 2, r)),
]

describe('Paraf lise sonuç belgesi', () => {
  const det = eng.detect(PDF)
  const { recs, failed } = F.parse(PDF)
  for (const r of recs) {
    r.items = eng.bindItems(r.sections, r.items)
    r.warnings = eng.check(r, 4)
  }
  F.finish(recs, PDF, det)

  it('biçim, sınıf, tür ve yayın tanınır', () => {
    expect(det.family).toBe('PARAF')
    expect([det.grade.value, det.examType.value, det.publisher.value]).toEqual([11, 'TYT', 'Paraf Yayınları'])
  })

  it('sonuçlar okunur; iptal soruda boş cevap doğru sayılmaz', () => {
    expect(failed).toEqual([])
    expect(recs).toHaveLength(8)
    expect(recs.flatMap((r: { warnings: string[] }) => r.warnings)).toEqual([])
    expect(recs[0].student).toMatchObject({ name: 'ÖĞRENCİ 1', number: '1001', class: '11/A', classGrade: 11 })
    expect(recs[0].score).toBe(231.952)
    const cog = recs[2].items.filter((q: { section: string }) => q.section === 'Coğrafya')
    expect(cog[1]).toMatchObject({ key: null, answer: null, mark: null })
  })

  it('her öğrencide konu başına D/Y, konu tablosuyla aynı; bütün sorular bağlı', () => {
    const cevap = [...A, ...B]
    recs.forEach((r: { items: { section: string; rawText: string; mark: string | null }[] }, n: number) => {
      expect(r.items.every((q) => q.rawText)).toBe(true)
      DERS.forEach(([, label], i) => {
        for (const k of new Set(KONU[i])) {
          const q = r.items.filter((x) => x.section === label && x.rawText === eng.konuYazi(k))
          const bekl = KONU[i]!.flatMap((z, j) => (z === k ? [isaret(cevap[n]![i * 5 + j]!)] : []))
          expect([q.length, q.filter((x) => x.mark === '+').length, q.filter((x) => x.mark === '-').length]).toEqual([bekl.length, bekl.filter((x) => x === '+').length, bekl.filter((x) => x === '-').length])
        }
      })
    })
  })

  it('tablonun basıldığı kitapçıkta soru → konu doğru', () => {
    const it_ = recs[0].items as { section: string; q: number; rawText: string }[]
    DERS.forEach(([, label], i) => expect(it_.filter((q) => q.section === label).map((q) => q.rawText)).toEqual(KONU[i]!.map((k) => eng.konuYazi(k))))
  })

  it('tutarsız konu tablosu tahminle bağlanmaz', () => {
    const g = { K: [{ text: 'x', s: 1 }, { text: 'y', s: 1 }], T: [[{ d: 1, y: 0 }, { d: 1, y: 0 }]], M: [['+', '-']], key: ['A', 'B'] }
    expect(eng.konuTablosuCoz([g])).toBeNull()
  })

  it('konu adı okunur yazıma çevrilir', () => {
    expect(eng.konuYazi('FİİLİMSİLER')).toBe('Fiilimsiler')
    expect(eng.konuYazi('TÜRKİSTAN’DAN TÜRKİYE’YE (1040-1299)')).toBe("Türkistan'dan Türkiye'ye (1040-1299)")
    expect(eng.konuYazi('BİLGİ VE IŞIK')).toBe('Bilgi ve Işık')
    expect(eng.konuYazi('Veriden Olasılığa')).toBe('Veriden Olasılığa')
  })
})
