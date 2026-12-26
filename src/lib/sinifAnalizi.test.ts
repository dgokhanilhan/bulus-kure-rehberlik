import { describe, it, expect } from 'vitest'
import { konuYazisi, ortalamaSirasi, sinifAnalizi, siralama } from './sinifAnalizi'
import type { Dataset, Question, Result } from './analiz'

const q = (exam_id: string, q_no: number, code: string): Question => ({ exam_id, subject: 'MAT', q_no, correct_answer: 'A', outcome_code: code, match: 'code_exact' })
const res = (exam_id: string, student_id: string, score: number | null, mat: number, tur: number, ans = 'AA'): Result => ({
  exam_id,
  student_id,
  score,
  subjects: { MAT: { d: 0, y: 0, b: 0, net: mat }, TUR: { d: 0, y: 0, b: 0, net: tur } },
  answers: { MAT: ans },
  outcomes_ok: true,
})
const ds = (results: Result[]): Dataset => ({
  subjects: [
    { code: 'TUR', ad: 'Türkçe', short: 'Türkçe', q: 20 },
    { code: 'MAT', ad: 'Matematik', short: 'Matematik', q: 20 },
  ],
  exams: [
    { id: 'e1', name: 'TG-1', publisher: null, exam_date: '2026-09-01' },
    { id: 'e2', name: 'TG-2', publisher: null, exam_date: '2026-09-15' },
    { id: 'e3', name: 'TG-3', publisher: null, exam_date: '2026-10-01' },
    { id: 'ex', name: 'Başka şube', publisher: null, exam_date: '2026-10-05' },
  ],
  questionsByExam: new Map(['e1', 'e2', 'e3'].map((e) => [e, [q(e, 1, 'M.1'), q(e, 2, 'M.2')]])),
  outcomes: [
    { code: 'M.1', subject: 'MAT', title: 'Kesirler' },
    { code: 'M.2', subject: 'MAT', title: 'Oran' },
  ],
  results,
})
const OGR = [
  { id: 'a', full_name: 'Ada', target_score: 400 },
  { id: 'b', full_name: 'Bora', target_score: null },
  { id: 'c', full_name: 'Can' },
]

describe('sıralama', () => {
  it('puana göre; eşitler aynı sırada; puan yoksa toplam net', () => {
    const r = siralama([
      { id: 'a', score: 400, net: 50 },
      { id: 'b', score: 450, net: 55 },
      { id: 'c', score: 400, net: 48 },
      { id: 'd', score: 300, net: 30 },
    ])
    expect([...r]).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]])
    expect([...siralama([{ id: 'x', score: null, net: 10 }, { id: 'y', score: null, net: 20 }])]).toEqual([['y', 1], ['x', 2]])
  })
})

describe('sınıf analizi', () => {
  const D = ds([
    res('e1', 'a', 420, 15, 15),
    res('e1', 'b', 380, 12, 12),
    res('e1', 'c', 350, 10, 10),
    res('e2', 'a', 400, 13, 13),
    res('e2', 'b', 410, 14, 14),
    // c e2'ye girmedi
    res('e3', 'a', 380, 10, 12, 'BB'),
    res('e3', 'b', 430, 16, 16, 'BA'),
    res('e3', 'c', 300, 8, 8, 'BA'),
    res('ex', 'z', 500, 20, 20), // başka şubenin öğrencisi
  ])
  const A = sinifAnalizi(D, OGR, {
    bugun: '2026-10-10',
    gorevler: [
      { student_id: 'a', due_date: '2026-10-01', completed_at: null },
      { student_id: 'a', due_date: '2026-10-20', completed_at: null },
      { student_id: 'b', due_date: '2026-10-01', completed_at: '2026-09-30' },
    ],
    gorusmeler: [{ student_id: 'b', starts_at: '2026-10-01T10:00:00Z' }],
    devamsizlik: [
      { student_id: 'c', day: '2026-10-02', status: 'devamsiz' },
      { student_id: 'c', day: '2026-10-03', status: 'izinli' },
    ],
  })
  const row = (id: string) => A.satirlar.find((r) => r.student.id === id)!

  it('yalnız şubenin girdiği denemeler; girmeyen öğrenci o denemede boş, sıfır sayılmaz', () => {
    expect(A.denemeler.map((e) => e.id)).toEqual(['e1', 'e2', 'e3'])
    expect(row('c').hucreler[1]).toEqual({ score: null, net: null, rank: null })
    expect(row('c').katildigi).toBe(2)
    expect(row('c').ortalamaNet).toBe(18) // (20 + 16) / 2
    expect(A.ozet.katilim).toBeCloseTo(8 / 9)
  })

  it('sıra, sıra değişimi ve net değişimi', () => {
    expect(row('a').hucreler.map((h) => h.rank)).toEqual([1, 2, 2])
    expect(row('b').hucreler.map((h) => h.rank)).toEqual([2, 1, 1])
    expect(row('a').siraDegisim).toBe(0)
    expect(row('a').netDegisim).toBe(-4) // 26 → 22
    // c: girdiği son iki deneme e1 (3.) ve e3 (3.)
    expect(row('c').siraDegisim).toBe(0)
  })

  it('işaretler: düşüş, 2 denemedir düşüş, hedefin altı, görüşme yok', () => {
    expect(row('a').isaretler).toEqual(['dusus', 'iki_dusus', 'hedef_alti', 'gorusme_yok'])
    expect(row('b').isaretler).toEqual(['yukselis'])
    expect(row('b').sonGorusme).toBe('2026-10-01')
    expect(row('a').hedefFark).toBe(-20)
  })

  it('görev, devamsızlık ve en zayıf ders', () => {
    expect(row('a')).toMatchObject({ acikGorev: 2, gecikenGorev: 1 })
    expect(row('c').devamsiz).toBe(1)
    expect(row('a').zayifDers).toEqual({ code: 'MAT', pct: 50 })
  })

  it('son denemenin ortak yanlış konuları ve bulgular', () => {
    expect(A.konular.map((k) => [k.outcome.code, k.yanlis.length, k.soruldu])).toEqual([
      ['M.1', 3, 3],
      ['M.2', 1, 3],
    ])
    expect(A.bulgular.map((b) => b.metin)).toContain('Son denemede sınıfın yarısından fazlası (3/3) aynı konuda yanlış yaptı: Kesirler (M.1).')
    expect(A.ozet.sonOrtNet).toBeCloseTo((22 + 32 + 16) / 3)
  })
})

it('birleşik oturum varsa yalnız o sınavda herkes nete göre sıralanır', () => {
 const merged = {...res('e2','a',null,20,15), mergedSessions:true as const}
 const d=ds([res('e1','a',300,20,15),res('e1','b',450,10,15), merged,res('e2','b',450,10,15),res('e2','c',400,20,15)])
 const a=sinifAnalizi(d,OGR,{bugun:'2026-11-17'})
 expect(a.netRanking).toEqual(new Set(['e2']))
 expect(a.satirlar.find(r=>r.student.id==='a')!.hucreler.map(h=>h.rank)).toEqual([2,1])
 expect(a.satirlar.find(r=>r.student.id==='b')!.hucreler.map(h=>h.rank)).toEqual([1,3])
 expect(a.satirlar.find(r=>r.student.id==='c')!.hucreler[1]!.rank).toBe(1)
 expect(a.satirlar.find(r=>r.student.id==='a')!.hucreler[1]!.score).toBeNull()
})

describe('ortalama nete göre sıra', () => {
  const x = (id: string, ...netler: (number | null)[]) => ({ id, ad: id, netler })
  const bir = (n: number | null) => (n === null ? null : Number(n.toFixed(1)))
  it('girilmeyen deneme sıfır sayılmaz; beş denemesi olan, altı denemesi olanın önüne geçebilir', () => {
    const l = ortalamaSirasi([x('Ada', 71.7, 72, 53, 67.3, 72.7, 74.3), x('Bora', 69.6, 68.7, 62.7, 67, 76.7, null)])
    expect(l.map((r) => [r.id, r.sira, bir(r.ortalama), r.katildigi])).toEqual([['Bora', 1, 68.9, 5], ['Ada', 2, 68.5, 6]])
  })
  it('gösterilen bir ondalıkla eşit olanlar aynı sırada, sonraki sıra atlanır', () => {
    const l = ortalamaSirasi([x('a', 60), x('b', 53.84), x('c', 53.76), x('d', 53.74), x('e', 10)])
    expect(l.map((r) => r.sira)).toEqual([1, 2, 2, 4, 5])
  })
  it('tek denemesi olan sıralanır; hiç denemesi olmayan sonda ve sırasızdır', () => {
    const l = ortalamaSirasi([x('bos', null, null), x('sifir', 0, null), x('tek', null, 40)])
    expect(l.map((r) => [r.id, r.sira, r.ortalama])).toEqual([['tek', 1, 40], ['sifir', 2, 0], ['bos', null, null]])
  })
})

describe('son deneme alanları', () => {
  const A = sinifAnalizi(
    ds([res('e1', 'a', 300, 10, 10), res('e1', 'b', 400, 15, 15), res('e1', 'c', 500, 20, 20), res('e2', 'a', 350, 12, 12), res('e2', 'b', 340, 11, 11)]),
    [...OGR, { id: 'd', full_name: 'Derya' }],
    { bugun: '2026-10-10' },
  )
  const row = (id: string) => A.satirlar.find((r) => r.student.id === id)!
  it('son denemeye girmeyenin eski sırası ve değişimi gösterilmez; ortalama sırası yine vardır', () => {
    expect(row('c')).toMatchObject({ sira: 1, sonDeneme: null, sonSiraDegisim: null, sonNetDegisim: null })
    expect(row('c').isaretler).not.toContain('dusus')
    expect(row('a').sonDeneme).toMatchObject({ rank: 1, net: 24 })
    expect(row('a').sonSiraDegisim).toBe(2)
    expect(row('d')).toMatchObject({ sira: null, sonDeneme: null, ortalamaNet: null })
  })
  it('net değişimi yalnız iki denemeye de girenlerle', () => {
    expect(A.ozet.netDegisim).toEqual({ fark: -2, kisi: 2 }) // a +4, b −8
    expect(A.ozet.sonGiren).toBe(2)
  })
})

it('konu adında teknik kimlik görünmez', () => {
  const o = { subject: 'FEN' }
  expect(konuYazisi({ ...o, code: 'FEN:a2521916-6c5b', outcomeId: 'a2521916-6c5b', title: 'Basınç', display: null })).toBe('Basınç')
  expect(konuYazisi({ ...o, code: 'FEN:a2521916-6c5b', outcomeId: 'a2521916-6c5b', title: 'İş ve enerji', display: 'FB.7.2.1' })).toBe('İş ve enerji (FB.7.2.1)')
  expect(konuYazisi({ ...o, code: 'pdf-topic:MAT:KAREKÖKLÜ İFADELER', isTopic: true, title: 'KAREKÖKLÜ İFADELER' })).toBe('Kareköklü ifadeler')
  expect(konuYazisi({ ...o, code: 'pdf-topic:FEN:DNA VE GENETİK KOD', isTopic: true, title: 'DNA VE GENETİK KOD' })).toBe('DNA ve genetik kod')
})
