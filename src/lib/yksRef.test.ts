import { describe, expect, it } from 'vitest'
import { alanTuru, yksReferans, type YksDeneme } from './yksRef'

const d = (t: string, tarih: string, x: Partial<YksDeneme> & { part?: string }): YksDeneme => ({
  score: null, derece: null, source: null, ...x,
  exams: { name: `${t} ${tarih}`, short_name: null, publisher: null, exam_date: tarih, exam_type: t, yks_part: x.part ?? null },
})
const dilim = (y: number) => ({ s: null, k: null, y })

describe('YKS referansı', () => {
  // Hız TYT karnesi puanı "Sayısal" kutusunda yazar; bu TYT puanıdır
  const tyt1 = d('YKS', '2026-10-14', { part: 'TYT', score: 270, source: { scores: { SAY: 270 } }, derece: { tr: dilim(40), il: null } })
  const tyt2 = d('YKS', '2026-12-10', { part: 'TYT', score: 300, source: { scores: null }, derece: { tr: dilim(30), il: null } })
  const ayt = d('AYT', '2026-12-01', { source: { scores: { SAY: 310, EA: 260 } }, derece: { tr: dilim(45), il: null, pt: 'SAY' } })

  it('AYT yokken bütün alanlar TYT puanı ve yüzdeliğiyle karşılaştırılır', () => {
    for (const t of ['SAY', 'EA', 'SOZ', 'DIL', 'TYT'] as const) {
      const r = yksReferans([tyt1, tyt2], t)
      expect([r.kaynak, r.puan, r.tr.y]).toEqual(['TYT', 285, 35])
    }
  })
  it('AYT varsa o alanın puanı kullanılır; TYT programlarında yine TYT', () => {
    const l = [tyt1, ayt, tyt2]
    expect(yksReferans(l, 'SAY')).toMatchObject({ kaynak: 'AYT', puan: 310, tr: { y: 45 } })
    // AYT'nin sırası sayısal puana göre: eşit ağırlık yüzdeliği olarak kullanılmaz
    expect(yksReferans(l, 'EA')).toMatchObject({ kaynak: 'AYT', puan: 260, tr: { y: 35 } })
    expect(yksReferans(l, 'TYT')).toMatchObject({ kaynak: 'TYT', puan: 285, tr: { y: 35 } })
    expect(yksReferans([ayt], 'EA').tr.y).toBeNull()
  })
  it('deneme yoksa boş kalır', () => {
    expect(yksReferans([], 'SAY')).toMatchObject({ kaynak: null, puan: null, tr: { y: null }, il: { y: null } })
  })
  it('alan sınıf adından okunur', () => {
    expect(['12/A · SAY', '11/B · EA', '12/C · SÖZ', '12/D · DİL', '12/A', null].map(alanTuru)).toEqual(['SAY', 'EA', 'SOZ', 'DIL', 'SAY', 'SAY'])
  })
})
