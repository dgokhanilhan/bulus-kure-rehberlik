import { describe, expect, it } from 'vitest'
import { liseTuru, sablonUyar, soruSayisiTuru, toplamSoru, type GenelPack } from './genelImport'
import type { ExamTemplate } from './denemeGenel'

const TG: [string, number][] = [['TÜRK DİLİ', 30], ['TARİH', 10], ['COĞRAFYA', 10], ['FELSEFE', 5], ['DİN KÜLTÜRÜ', 5], ['MATEMATİK', 30], ['FİZİK', 10], ['KİMYA', 10], ['BİYOLOJİ', 10]]
const TYT: [string, number][] = [['TÜRKÇE', 40], ['TARİH', 5], ['COĞRAFYA', 5], ['FELSEFE', 5], ['DİN KÜLTÜRÜ', 5], ['MATEMATİK', 40], ['FİZİK', 7], ['KİMYA', 7], ['BİYOLOJİ', 6]]
const AYT: [string, number][] = [['EDEBİYAT', 24], ['TARİH-1', 10], ['COĞRAFYA-1', 6], ['TARİH-2', 11], ['COĞRAFYA-2', 11], ['FELSEFE GRUBU', 12], ['DİN KÜLTÜRÜ', 6], ['MATEMATİK', 40], ['FİZİK', 14], ['KİMYA', 13], ['BİYOLOJİ', 13]]
const rec = (s: [string, number][]) => ({ sections: s.map(([label, n]) => ({ label, n, d: 1, y: 1, b: n - 2, net: 0.75 })) })
const pack = (records: ReturnType<typeof rec>[], examType?: object) => ({ records, detection: { family: 'HIZ_LISE', examType } }) as unknown as GenelPack

describe('lise denemesinde tür soru sayısından', () => {
  it('120 TYT, 160 AYT; seçmeli Din/Felsefe-2 ile 125 ve 166; başka sayı tahmin edilmez', () => {
    expect([120, 125, 160, 166].map(soruSayisiTuru)).toEqual(['TYT', 'TYT', 'AYT', 'AYT'])
    expect([0, 40, 80, 100, 119, 130, 159].map(soruSayisiTuru)).toEqual(Array(7).fill(null))
  })
  it('11. sınıf: 120 soruluk karne TYT, 160 soruluk AYT', () => {
    expect(liseTuru(pack([rec(TG)]), 11, 0.8)).toMatchObject({ soru: 120, examType: 'TYT', yksPart: null })
    expect(liseTuru(pack([rec(AYT)]), 11, 0.8)).toMatchObject({ soru: 160, examType: 'AYT', yksPart: null })
  })
  it('12. sınıf: 160 soruluk karne varsayılan TYT oturumuna düşmez', () => {
    expect(liseTuru(pack([rec(AYT)]), 12, 0.8)).toMatchObject({ examType: 'YKS', yksPart: 'AYT' })
    expect(liseTuru(pack([rec(TYT)]), 12, 0.8)).toMatchObject({ examType: 'YKS', yksPart: 'TYT' })
  })
  it('yalnız bir oturuma giren öğrenci sayıyı bozmaz; yalnız kendi alan bölümleri basılan karneler birleştirilir', () => {
    expect(toplamSoru([rec(TG.slice(0, 1)), rec(TG), rec(TG.slice(5))])).toBe(120)
    expect(toplamSoru([rec(AYT.slice(0, 7)), rec(AYT.slice(7))])).toBe(160)
  })
  it('sayı uymuyorsa ya da belgede yazanla çelişiyorsa tür boş kalır', () => {
    expect(liseTuru(pack([rec(AYT.slice(7))]), 12, 0.8)).toMatchObject({ soru: 80, examType: null, yksPart: null })
    const yazan = { value: 'AYT', yksPart: null, confidence: 0.95, evidence: [] }
    expect(liseTuru(pack([rec(TG)], yazan), 11, 0.8)).toMatchObject({ celiski: true, examType: null })
    expect(liseTuru(pack([rec(TG)], { ...yazan, confidence: 0.3 }), 11, 0.8)).toMatchObject({ celiski: false, examType: 'TYT' })
    expect(liseTuru(pack([rec(AYT.slice(7))], yazan), 11, 0.8)).toMatchObject({ celiski: false, examType: 'AYT' })
  })
  it('ortaokul ve 8. sınıfa karışmaz', () => {
    for (const g of [null, 5, 7, 8]) expect(liseTuru(pack([rec(TG)]), g, 0.8)).toBeNull()
  })
  it('aynı türdeki şablonlardan yalnız soru dağılımı tutan uyar', () => {
    const tpl = (s: [string, number][]) => ({ sections: s.map(([label, question_count], i) => ({ key: 'S' + i, label, question_count })) }) as unknown as ExamTemplate
    expect(sablonUyar(tpl(TG), [rec(TG)])).toBe(true)
    expect(sablonUyar(tpl(TYT.map(([l, n], i) => [TG[i]![0] ?? l, n])), [rec(TG)])).toBe(false)
  })
})
