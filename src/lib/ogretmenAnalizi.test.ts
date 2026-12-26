import { describe, expect, it } from 'vitest'
import type { Dataset, Exam, Outcome, Question, Result } from './analiz'
import { konuAzalt, ogretmenAnalizi, ogretmenAnaliziDosyaAdi } from './ogretmenAnalizi'
import { sinifAnalizi, type SinifOgrenci } from './sinifAnalizi'

// Uydurma sınıf: 3 deneme, 2 ders
const exams: Exam[] = ['2026-10-01', '2026-11-01', '2026-12-01'].map((d, i) => ({ id: `e${i + 1}`, name: `Deneme ${i + 1}`, publisher: null, exam_date: d }))
const OGR: SinifOgrenci[] = [
  { id: 'a', full_name: 'Ada' },
  { id: 'b', full_name: 'Bora' },
  { id: 'c', full_name: 'Can' },
  { id: 'd', full_name: 'Derya' },
  { id: 'e', full_name: 'Ece' },
]
const outcomes: Outcome[] = [{ code: 'FEN:a2521916-6c5b', outcomeId: 'a2521916-6c5b', display: 'FB.8.1', subject: 'FEN', title: 'Basınç' }]
const questions: Question[] = [{ exam_id: 'e3', subject: 'FEN', q_no: 1, correct_answer: 'A', outcome_code: 'FEN:a2521916-6c5b', match: 'code_exact' }]
const res = (exam_id: string, student_id: string, mat: number, fen: number): Result => ({
  exam_id,
  student_id,
  score: 300 + mat + fen,
  subjects: { MAT: { d: mat, y: 0, b: 20 - mat, net: mat }, FEN: { d: fen, y: 20 - fen, b: 0, net: fen } },
  answers: { FEN: 'b'.repeat(20) },
  outcomes_ok: true,
  kazanim: null,
})
const results = [
  res('e1', 'a', 10, 10), res('e1', 'b', 15, 15), res('e1', 'c', 18, 18), res('e1', 'd', 8, 8),
  res('e2', 'a', 10, 15), res('e2', 'b', 15, 14), res('e2', 'c', 18, 19), res('e2', 'd', 8, 12),
  res('e3', 'a', 10, 5), res('e3', 'b', 15, 10), res('e3', 'd', 8, 6),
]
const ds: Dataset = {
  subjects: [{ code: 'MAT', ad: 'Matematik', short: 'Matematik', q: 20 }, { code: 'FEN', ad: 'Fen Bilimleri', short: 'Fen', q: 20 }],
  exams,
  questionsByExam: new Map([['e3', questions]]),
  outcomes,
  results,
}
const kur = (d: Dataset, ders?: string) => {
  const A = sinifAnalizi(d, OGR, { bugun: '2026-12-10', devamsizlik: Array.from({ length: 5 }, () => ({ student_id: 'e', day: '2026-11-02', status: 'devamsiz' })) })
  return ogretmenAnalizi(A, d, { sinif: '8/X', okul: 'Örnek Okul', logo: true, tarih: '10 Aralık 2026', ders })
}

describe('Öğretmen Analizi içeriği', () => {
  const d = kur(ds)
  it('ana sonuç kuralla yazılır ve veriye dayanır', () => {
    expect(d.sonuc).toBe('Son denemede düşüş var, en büyük kayıp fende.')
    expect(d.aciklama).toContain('Ders ortalamalarında fen 8,0 net')
    expect(d.aciklama).toContain('“Basınç” konusunda son denemeye giren 3 öğrencinin tamamının yanlışı var.')
  })
  it('net değişimi yalnız son iki denemeye de girenlerle; katılım bütün denemelerden', () => {
    expect(d.gostergeler.map((g) => g.deger)).toEqual(['18,0', '−6,7', '3/5', '%73'])
    expect(d.gostergeler[1]!.ad).toContain('3 öğrenci')
  })
  it('ortalama sırası; girmeyen "girmedi", denemesi olmayan sonda ve sırasız', () => {
    expect(d.ogrenciler.map((o) => [o.ad, o.sira, o.son, o.katilim])).toEqual([
      ['Can', '1', null, '2/3'],
      ['Bora', '2', '25,0', '3/3'],
      ['Ada', '3', '15,0', '3/3'],
      ['Derya', '4', '14,0', '3/3'],
      ['Ece', '—', null, '0/3'],
    ])
  })
  it('konular branşa göre; teknik kimlik yok', () => {
    expect(d.konular).toEqual([{ ders: 'Fen Bilimleri', satirlar: [{ ad: 'Basınç', kod: 'FB.8.1', yanlis: 3, toplam: 3 }] }])
    expect(JSON.stringify(d)).not.toContain('a2521916')
  })
  it('takip: yalnız dolu satırlar', () => {
    expect(d.takip).toEqual([
      { ad: 'Ortalamasının 5+ net altında', kisiler: 'Ada (−5,0)' },
      { ad: 'Girdiği son 2 denemede düşen', kisiler: 'Bora' },
      { ad: 'Son denemeye girmeyen', kisiler: 'Can, Ece' },
      { ad: 'Devamsızlık kaydı 5 ve üzeri', kisiler: 'Ece (5)' },
    ])
  })
  it('hiç denemesi olmayan ya da tek dersli sınıfta da çalışır', () => {
    const bos = kur({ ...ds, exams: [], results: [] })
    expect(bos.gostergeler.map((g) => g.deger)).toEqual(['—', '—', '0/5', '—'])
    expect(kur({ ...ds, subjects: [ds.subjects[1]!], results: results.map((r) => ({ ...r, score: null, subjects: { FEN: r.subjects.FEN! } })) }, 'Fen Bilimleri').sonuc).toBe('Fende son denemede düşüş var.')
  })
  it('sayfa taşarsa en az yaygın konu çıkar', () => {
    const s = (ad: string, yanlis: number) => ({ ad, kod: null, yanlis, toplam: 10 })
    expect(konuAzalt([{ ders: 'Fen', satirlar: [s('x', 9), s('y', 5)] }, { ders: 'Mat', satirlar: [s('z', 7)] }], 2)).toEqual([{ ders: 'Fen', satirlar: [s('x', 9)] }, { ders: 'Mat', satirlar: [s('z', 7)] }])
  })
  it('dosya adı', () => expect(ogretmenAnaliziDosyaAdi('7/B')).toBe('7-B Sinif Analizi.pdf'))
})
