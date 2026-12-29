import { describe, expect, it } from 'vitest'
import { SUBJECTS, type Dataset, type SubjectResult } from './analiz'
import { bransTakip, denemeBransiMi, durumMetni, eksen, parcalar, takipDersleri } from './bransTakip'

const R = (net: number, q = 20): SubjectResult => ({ d: net, y: 0, b: q - net, net })
function veri(mat: (SubjectResult | null)[]): Dataset {
  const exams = mat.map((_, i) => ({ id: `e${i}`, name: `Deneme ${i + 1}`, publisher: null, exam_date: `2026-10-${String(i + 1).padStart(2, '0')}` }))
  const sonuc = (sid: string) => exams.map((e, i) => ({ exam_id: e.id, student_id: sid, score: null, subjects: { TUR: R(10), ...(mat[i] ? { MAT: mat[i]! } : {}) }, answers: null, outcomes_ok: false }))
  return { subjects: SUBJECTS, exams, questionsByExam: new Map(), outcomes: [], results: [...sonuc('s1'), ...sonuc('s2')] }
}
const mat = (l: (SubjectResult | null)[]) => bransTakip(veri(l), 's1', ['MAT'])[0]!

describe('Branş Bazlı Takip', () => {
  it('ilk 3 ve son 3 denemenin ortalamasını karşılaştırır', () => {
    const d = mat([R(7), R(8), R(8), R(10), R(12), R(12), R(12)])
    expect([d.durum, d.son, d.enYuksek]).toEqual(['up', 12, 12])
    expect(d.cumle).toBe('İlk 3 denemede ortalama 7,7 net, son 3 denemede 12 net: ↑ 4,3 net yükseldi.')
    expect(durumMetni(d)).toBe('↑ 4,3 net')
    expect(d.satirlar.map((x) => x.degisim)).toEqual([null, 1, 0, 2, 2, 0, 0])
  })
  it('girilmeyen deneme sıfır değil boşluktur', () => {
    const d = mat([R(10), null, R(10), R(10), R(10)])
    expect([d.giren, d.ortalama, d.satirlar[1]!.sonuc, d.durum]).toEqual([4, 10, null, 'benzer'])
    expect(parcalar([1, null, 3, 4], (i) => i, (n) => n)).toBe('M0.0 1.0M2.0 3.0L3.0 4.0')
  })
  it('az denemede ve farklı soru sayısında yorum yazmaz', () => {
    expect(mat([R(5), R(15), R(18)])).toMatchObject({ durum: 'az', fark: null })
    const d = mat([R(5), R(6), R(7), R(20, 30)])
    expect([d.durum, d.fark, d.satirlar[3]!.degisim, d.q]).toEqual(['farkli', null, null, 30])
  })
  it('düşüş ok ve kelimeyle yazılır; eksen eksi neti kapsar', () => {
    const d = mat([R(12), R(12), R(12), R(8), R(8), R(8)])
    expect(d.cumle).toContain('↓ 4 net düştü')
    expect(eksen({ q: 10, satirlar: [{ ...d.satirlar[0]!, q: 10, sonuc: { d: 0, y: 4, b: 6, net: -1.33 } }] })).toEqual({ alt: -2, ust: 10, cizgiler: [0, 2, 4, 6, 8, 10] })
  })
  it('öğretmen yalnız kendi branşını görür', () => {
    expect(takipDersleri(SUBJECTS, 'Matematik')).toEqual(['MAT'])
    expect(takipDersleri(SUBJECTS, 'Sosyal Bilgiler')).toEqual(['INK'])
    expect(takipDersleri(SUBJECTS, 'Müzik')).toEqual([])
    expect(takipDersleri(SUBJECTS, null)).toEqual([])
    const lise = [['TUR', 'Türkçe'], ['FEL', 'Felsefe'], ['FEL2', 'Felsefe (ek)'], ['FIZ', 'Fizik']].map(([code, ad]) => ({ code: code!, ad: ad!, short: ad!, q: 5 }))
    expect(takipDersleri(lise, 'Türk Dili ve Edebiyatı')).toEqual(['TUR'])
    expect(takipDersleri(lise, 'Felsefe')).toEqual(['FEL', 'FEL2'])
    expect(bransTakip(veri([R(5)]), 's1', takipDersleri(SUBJECTS, 'Matematik')).map((d) => d.code)).toEqual(['MAT'])
    expect(bransTakip(veri([R(5)]), 's1', []).length).toBe(0)
    expect([denemeBransiMi('Müzik'), denemeBransiMi('Kimya')]).toEqual([false, true])
  })
})
