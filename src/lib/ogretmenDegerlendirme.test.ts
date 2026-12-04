import { describe, expect, it } from 'vitest'
import { SUBJECTS, type Dataset, type Result } from './analiz'
import { findForbidden, reportData } from './rapor'
import { ogretmenDegerlendirme } from './ogretmenDegerlendirme'
import { bransDersleri } from './denemeSecimi'

const sr = (d: number, y: number, b: number) => ({ d, y, b, net: d - y / 3 })
const sonuc = (exam: string, student: string, mat: [number, number, number], tur: [number, number, number]): Result => ({
  exam_id: exam,
  student_id: student,
  score: 400,
  subjects: { MAT: sr(...mat), TUR: sr(...tur) },
  answers: null,
  outcomes_ok: false,
})

function veri(): Dataset {
  return {
    subjects: SUBJECTS,
    exams: [
      { id: 'e1', name: 'Deneme A', publisher: null, exam_date: '2026-10-01' },
      { id: 'e2', name: 'Deneme B', publisher: null, exam_date: '2026-10-15' },
      { id: 'e3', name: 'Deneme C', publisher: null, exam_date: '2026-11-01' },
    ],
    questionsByExam: new Map(),
    outcomes: [],
    results: [
      sonuc('e1', 's1', [8, 6, 6], [14, 3, 3]),
      sonuc('e2', 's1', [10, 5, 5], [15, 3, 2]),
      sonuc('e3', 's1', [15, 3, 2], [12, 6, 2]),
      sonuc('e3', 's2', [10, 5, 5], [16, 2, 2]),
      sonuc('e3', 's3', [5, 5, 10], [10, 5, 5]),
    ],
  }
}

describe('öğretmen değerlendirme raporu', () => {
  it('genel yorum, sınıf ortalaması ve branş bölümü kurallarla üretilir', () => {
    const ds = veri()
    const R = reportData(ds, 's1', 'e3')!
    const o = ogretmenDegerlendirme(ds, R, ['s1', 's2', 's3'], bransDersleri(ds.subjects, 'Matematik'), 'Matematik')
    expect(o.deneme).toBe('Deneme C')
    expect(o.giren).toBe(3)
    expect(o.sinifOrt).not.toBeNull()
    expect(o.fark).toBeCloseTo(R.cur.subjects.MAT!.net + R.cur.subjects.TUR!.net - (R.prev!.subjects.MAT!.net + R.prev!.subjects.TUR!.net))
    expect(o.brans?.ad).toBe('Matematik')
    const mat = o.brans!.satirlar[0]!
    expect(mat.yon).toBe('yukselis')
    expect(o.brans!.yorumlar.join(' ')).toMatch(/Matematik dersinde 20 soruda 15 doğru, 3 yanlış, 2 boş var/)
    expect(o.brans!.yorumlar.join(' ')).toMatch(/eğilim yukarı doğru/)
    const tur = o.dersler.find((d) => d.code === 'TUR')!
    expect(tur.yon).toBe('dusus')
    expect(o.genel.join(' ')).toMatch(/Düşüş yaşadığı ders: Türkçe/)
    // konu bilgisi yok: konu uydurulmaz
    expect(o.brans!.yanlisKonular).toEqual([])
    expect(o.brans!.konuNotu).toMatch(/güvenilir okunamadığı/)
  })

  it('etiketleyici ya da teknik ifade yok', () => {
    const ds = veri()
    const R = reportData(ds, 's1', 'e3')!
    const o = ogretmenDegerlendirme(ds, R, ['s1', 's2', 's3'], ['MAT'], 'Matematik')
    const metin = [...o.genel, ...o.oneriler, ...o.brans!.yorumlar, ...o.brans!.oneriler, ...o.dersler.map((d) => d.yorum)].join(' ')
    expect(findForbidden(metin)).toEqual([])
  })

  it('sonuçları değiştirmez (kural 2)', () => {
    const ds = veri()
    const once = JSON.stringify(ds.results)
    ogretmenDegerlendirme(ds, reportData(ds, 's1', 'e3')!, ['s1', 's2', 's3'], ['MAT'], 'Matematik')
    expect(JSON.stringify(ds.results)).toBe(once)
  })

  it('branşı denemede olmayan öğretmende branş bölümü yok; tek kişilik sınıfta kıyas yapılmaz; ilk deneme', () => {
    const ds = veri()
    const o = ogretmenDegerlendirme(ds, reportData(ds, 's1', 'e1')!, ['s1'], bransDersleri(ds.subjects, 'Rehberlik'), 'Rehberlik')
    expect(o.brans).toBeNull()
    expect(o.sinifOrt).toBeNull()
    expect(o.fark).toBeNull()
    expect(o.genel.join(' ')).toMatch(/ilk denemesi/)
    expect(o.bransNotu).toMatch(/Rehberlik/)
  })
})
