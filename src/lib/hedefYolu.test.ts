import { describe, expect, it } from 'vitest'
import { NET_PUAN } from './hedefSim'
import { durakAdlari, hazirYollar, hedefDenemesi, hedefSinavi, hedefSinifi, lgsYili, ornekDuraklar, provaPuani, rekorlar, yolKonumu, yolMetni, yolNetleri, yolPayi } from './hedefYolu'

const S = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, net]) => [k, { net }]))

describe('7. sınıf hedef yolu', () => {
  it('sınıflar ve sınav türü', () => {
    expect([5, 6, 7, 8, 9, 10, 11, 12, null].filter(hedefSinifi)).toEqual([7, 8, 11, 12])
    expect([7, 8, 11, 12].map(hedefSinavi)).toEqual(['LGS', 'LGS', 'YKS', 'YKS'])
  })
  it("7'de yalnız 7. sınıf denemeleri; 8'de yalnız LGS denemeleri (7'nin denemeleri girmez)", () => {
    const d = [{ exams: { exam_type: 'GENEL', grade: 7 } }, { exams: { exam_type: 'GENEL', grade: 6 } }, { exams: { exam_type: 'LGS', grade: 8 } }, { exams: { exam_type: null, grade: 8 } }]
    expect(d.map(hedefDenemesi(7))).toEqual([true, false, false, false])
    expect(d.map(hedefDenemesi(8))).toEqual([false, false, true, true])
  })
  it('netler son 3 denemenin ortalaması; okunamayan ders boş kalır', () => {
    expect(yolNetleri([{ subjects: S({ MAT: 1 }) }, { subjects: S({ MAT: 9, SOS: 6 }) }, { subjects: null }, { subjects: S({ MAT: 10 }) }, { subjects: S({ MAT: 12, SOS: 8 }) }])).toEqual({ MAT: 10.33, SOS: 7 })
    expect(yolPayi({ MAT: 10.33 }, 'MAT')).toBe(9)
    expect(yolPayi({ MAT: 10.33 }, 'TUR')).toBe(0)
  })
  it('prova puanı 500ü geçmez', () => {
    expect(provaPuani(370, { MAT: 1, DIN: 1 })).toBeCloseTo(370 + 5 * NET_PUAN)
    expect(provaPuani(490, { MAT: 10 })).toBe(500)
    expect(provaPuani(370, {})).toBe(370)
  })
  it('hazır yollar durağa ulaştırır; yetmeyen yol önerilmez', () => {
    const n = { TUR: 12, MAT: 9, FEN: 13, SOS: 6.33, DIN: 7.33, ING: 6.67 }
    const y = hazirYollar(n, 371.5, 396.88)
    expect(y.map((x) => [x.ad, yolMetni(x.ek)])).toEqual([
      ['Matematik yolu', 'Matematik 6 net daha'],
      ['Dengeli yol', 'Türkçe 2 + Matematik 2 + Fen Bilimleri 2 net daha'],
    ])
    for (const x of y) expect(provaPuani(371.5, x.ek)).toBeGreaterThanOrEqual(396.88)
    expect(hazirYollar(n, 371.5, 373.29).map((x) => x.ad)).toEqual(['Matematik yolu'])
    expect(hazirYollar(n, 400, 396)).toEqual([])
    expect(hazirYollar({ MAT: 19 }, 300, 450)).toEqual([])
    for (const x of hazirYollar(n, 371.5, 480)) for (const [k, v] of Object.entries(x.ek)) expect(v).toBeLessThanOrEqual(yolPayi(n, k as 'MAT'))
  })
  it('yoldaki yer: arada oranla, ulaşınca durağın üstünde, ulaşılmayan durağa binmez', () => {
    const d = [310, 373, 396]
    expect(yolKonumu(d, 310)).toBe(0)
    expect(yolKonumu(d, 341.5)).toBeCloseTo(0.5)
    expect(yolKonumu(d, 372.9)).toBe(0.74)
    expect(yolKonumu(d, 373)).toBe(1)
    expect(yolKonumu(d, 100)).toBe(-1)
    expect(yolKonumu(d, 450)).toBe(2.25)
    expect(yolKonumu([-31.6, -15.2], -16.4)).toBe(0.74)
  })
  it('örnek duraklar: altındaki en yakın bir, üstündeki en yakın dört okul; aynı okul bir kez', () => {
    const o = [180, 289, 310, 373, 397, 433, 494].map((t) => ({ kurum: `O${t}`, taban_puan: t as number | null }))
    expect(ornekDuraklar([...o, { kurum: 'O310', taban_puan: 290 }, { kurum: 'X', taban_puan: null }], 371).map((x) => x.taban_puan)).toEqual([310, 373, 397, 433, 494])
    expect(ornekDuraklar(o, 120).map((x) => x.taban_puan)).toEqual([180, 289, 310, 373])
    expect(ornekDuraklar(o, 499).map((x) => x.taban_puan)).toEqual([397, 433, 494])
    expect(ornekDuraklar([], 400)).toEqual([])
  })
  it('durak adı: yalnız okul; aynı okulun iki alanı varsa alanla', () => {
    const o = (kurum: string, program: string | null) => ({ kurum, program })
    expect(durakAdlari([o('A Lisesi', 'İngilizce'), o('B Lisesi', null)])).toEqual(['A Lisesi', 'B Lisesi'])
    expect(durakAdlari([o('A Lisesi', 'İngilizce'), o('A Lisesi', 'Almanca')])).toEqual(['A Lisesi · İngilizce', 'A Lisesi · Almanca'])
  })
  it('kendi rekorları; yükselen ders en az 4 denemeyle, düşüş gösterilmez', () => {
    const r = [330, 350, 388, 371].map((score, i) => ({ score, subjects: S({ MAT: [8, 12, 9, 9][i]!, FEN: [10, 12, 13, 13][i]! }) }))
    const x = rekorlar(r)
    expect([x.puan, x.mat, x.yukselen?.ad]).toEqual([388, 12, 'Fen Bilimleri'])
    expect(x.yukselen!.fark).toBeCloseTo(2.67, 1)
    expect(rekorlar(r.slice(0, 3)).yukselen).toBeNull()
    expect(rekorlar([12, 9, 9, 9].map((n) => ({ score: null, subjects: S({ MAT: n }) })))).toEqual({ puan: null, mat: 12, yukselen: null })
  })
  it('sınav yılı', () => {
    expect([lgsYili('2026-09-10'), lgsYili('2027-01-01'), lgsYili('2027-06-30')]).toEqual([2028, 2028, 2028])
  })
})
