// Gelişim dosyası (Ö8): örnek verideki bütün öğrenciler için netler sonuçlarla birebir, düzelen / süren konu ölçütü
// doğru, yasaklı ifade ve sıralama yok. Sonuç ve kazanım ayrı: netler konu okumasından bağımsız (CLAUDE.md §2).
import { beforeAll, describe, expect, it } from 'vitest'
import { loadDataset } from './helpers'
import { findForbidden } from '../src/lib/rapor'
import { gelisimDosyasi } from '../src/lib/gelisimDosyasi'
import { indexResults, konuStatus, questionsFor, studentExams, totalNet, type Dataset } from '../src/lib/analiz'

let ds: Dataset
beforeAll(async () => {
  ds = await loadDataset()
})

describe('gelişim dosyası', () => {
  it('netler, dönem ve konu ölçütleri tutarlı; metin kurallara uygun', () => {
    const idx = indexResults(ds.results)
    const ogr = [...new Set(ds.results.map((r) => r.student_id))]
    let sayac = 0
    for (const sid of ogr) {
      const tum = studentExams(ds, sid, idx)
      for (const n of [4, 5, 0]) {
        const g = gelisimDosyasi(ds, sid, n)
        const ex = n ? tum.slice(-n) : tum
        if (ex.length < 2) {
          expect(g).toBeNull()
          continue
        }
        sayac++
        expect(g!.denemeler.map((d) => d.ad)).toEqual(ex.map((x) => x.exam.name))
        g!.denemeler.forEach((d, i) => expect(d.net).toBeCloseTo(totalNet(ex[i]!.result), 6))
        expect(g!.fark).toBeCloseTo(g!.sonNet - g!.ilkNet, 6)
        expect(g!.duzelen.length).toBeLessThanOrEqual(6)
        expect(g!.suren.length).toBeLessThanOrEqual(6)
        // Düzelen konu: dönemde en az bir kez yanlış, son sorulduğu denemede doğru
        for (const k of g!.duzelen) {
          const o = ds.outcomes.find((x) => (x.fullTitle ?? x.title) === k.konu)!
          const hist = ex.map((x) => konuStatus(x.result, questionsFor(ds, x.result), o.subject, o.code))
          expect(hist).toContain('y')
          expect(hist.filter((h) => h === 'y' || h === 'd' || h === 'b').at(-1)).toBe('d')
        }
        for (const k of g!.suren) expect(k.kez).toBeGreaterThanOrEqual(2)
        const t = g!.metin.join(' ')
        expect(findForbidden(t)).toEqual([])
        expect(t).not.toMatch(/sıra|sınıf ortalaması|OCR|confidence|CODE_EXACT/i)
        expect(g!.metin.length).toBeGreaterThanOrEqual(1)
      }
    }
    expect(sayac).toBeGreaterThan(3)
  })
})
