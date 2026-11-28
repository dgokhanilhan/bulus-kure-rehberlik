// Dalga 3: öneriden görev, görev durumu cümlesi ve bildirim özeti. Örnek verideki bütün öğrenciler için:
// konu uydurulmaz (yalnız katalogdaki konular), sayılar rapordan, yasaklı / teknik ifade ve sıralama yok.
import { beforeAll, describe, expect, it } from 'vitest'
import { ELIF, loadDataset, notesOf, REHBER_ID, service, signIn, snap } from './helpers'
import { bildirimOzeti, findForbidden, gorevDurumu, oneriGorevleri, reportData, yolHaritasi } from '../src/lib/rapor'
import { indexResults, studentExams, totalNet, type Dataset } from '../src/lib/analiz'

let ds: Dataset
beforeAll(async () => {
  ds = await loadDataset()
})

const herOgrenci = () => {
  const idx = indexResults(ds.results)
  return [...new Set(ds.results.map((r) => r.student_id))].map((sid) => {
    const ex = studentExams(ds, sid, idx)
    return reportData(ds, sid, ex.at(-1)!.exam.id)!
  })
}

describe('öneriden görev', () => {
  it('konular katalogda var, ders veri setinde, soru sayısı makul; konu bilgisi güvenilir değilse konu önerilmez', () => {
    const kod = new Set(ds.outcomes.map((o) => `${o.subject}|${o.code}`))
    let toplam = 0
    for (const R of herOgrenci()) {
      const g = oneriGorevleri(R)
      expect(g.length).toBeLessThanOrEqual(5)
      for (const o of g) {
        toplam++
        expect(R.subjects.some((s) => s.code === o.subject)).toBe(true)
        for (const c of o.codes) expect(kod.has(`${o.subject}|${c}`), `${o.subject} ${c}`).toBe(true)
        expect(o.codes.length || o.konu).toBeTruthy()
        expect(o.adet).toBeGreaterThan(0)
        expect(o.adet).toBeLessThanOrEqual(30)
        expect(findForbidden(o.metin + ' ' + o.not)).toEqual([])
        if (R.kzMissing) expect(o.codes).toEqual([])
      }
    }
    expect(toplam).toBeGreaterThan(0)
  })
})

describe('görev durumu', () => {
  it('önceki deneme ile bu deneme arasında verilen görevleri sayar', () => {
    const R = herOgrenci().find((r) => r.exams.length >= 2)!
    const bas = R.exams.at(-2)!.date
    const son = R.exams.at(-1)!.date
    const t = (gun: string, bitti: boolean) => ({ created_at: `${gun}T10:00:00Z`, completed_at: bitti ? `${son}T10:00:00Z` : null })
    expect(gorevDurumu(R, [])).toBeNull()
    expect(gorevDurumu(R, [t(bas, true), t(son, false), t('2000-01-01', true)])!.cumle).toBe(
      'Önceki denemeden bu yana verilen 2 görevden 1 tanesi tamamlandı.',
    )
    expect(gorevDurumu(R, [t(bas, true)])!.cumle).toBe('Önceki denemeden bu yana verilen 1 görevin hepsi tamamlandı.')
    expect(gorevDurumu(R, [t(son, false)])!.cumle).toBe('Önceki denemeden bu yana verilen 1 görev henüz tamamlanmadı.')
  })
})

describe('bildirim özeti', () => {
  it('kısa, sayısı rapordaki netle tutarlı, düşüşte sayı yok, sıralama ve yasaklı ifade yok', () => {
    for (const R of herOgrenci()) {
      const b = bildirimOzeti(R)
      expect(b.length).toBeLessThanOrEqual(120)
      expect(b).not.toMatch(/sıra|sınıf|okul|[Öö]ğrencimiz/i)
      expect(findForbidden(b)).toEqual([])
      if (R.prev && totalNet(R.cur) - totalNet(R.prev) <= -1.5) expect(b).not.toMatch(/arttı|azaldı|düştü/)
      const m = b.match(/Toplam net ([\d,]+) arttı/)
      if (m) expect(Number(m[1]!.replace(',', '.'))).toBeCloseTo(totalNet(R.cur) - totalNet(R.prev!), 1)
    }
  })
})

describe('bildirim özeti gönderimde (0105)', () => {
  it('özet varsa bildirime eklenir, yoksa bildirim eskisiyle aynı', async () => {
    const eid = ds.exams[0]!.id // e2e ve diğer testlerin kullanmadığı ilk deneme
    const ad = ds.exams[0]!.name
    const svc = service()
    const temizle = () => svc.from('reports').delete().eq('type', 'veli').eq('student_id', ELIF).eq('exam_id', eid)
    await temizle()
    try {
      const rehber = await signIn('rehber')
      const veli = await signIn('veliElif')
      const ekle = async (body: Record<string, string>) => {
        const { data, error } = await rehber
          .from('reports')
          .insert({ type: 'veli', student_id: ELIF, exam_id: eid, body: { genel: 'g', guclu: 'y', gelisim: 'z', oneriler: 'a', mentor: 'm', ...body }, created_by: REHBER_ID })
          .select('id')
          .single()
        expect(error).toBeNull()
        return data!.id as string
      }
      let id = await ekle({ bildirim: 'Toplam net 8,34 arttı. Öne çıkan ders: Fen Bilimleri.' })
      let before = await snap()
      expect((await rehber.rpc('send_report', { p_report: id, p_parent: true })).data).toBe(1)
      expect(await notesOf(veli, before)).toContainEqual(`${ad} gelişim raporu geldi: Elif Yıldız · Toplam net 8,34 arttı. Öne çıkan ders: Fen Bilimleri.`)
      await temizle()
      id = await ekle({ bildirim: '  ' })
      before = await snap()
      expect((await rehber.rpc('send_report', { p_report: id, p_parent: true })).data).toBe(1)
      expect(await notesOf(veli, before)).toContainEqual(`${ad} gelişim raporu geldi: Elif Yıldız`)
    } finally {
      await temizle()
    }
  })
})

describe('konu yol haritası', () => {
  it('öncelik sırası korunur, yarım başlık ve uydurma konu yok, en çok 12 satır', () => {
    for (const R of herOgrenci()) {
      const y = yolHaritasi(R)
      expect(y.satirlar.length).toBeLessThanOrEqual(12)
      expect(y.ozet.konu).toBe(y.satirlar.length + y.kalan)
      const o = y.satirlar.map((x) => x.oncelik)
      expect(o).toEqual([...o].sort((a, b) => a - b))
      if (R.kzMissing) expect(y.satirlar).toEqual([])
      const izinli = new Set([...R.lastWrong.filter((w) => !w.eksik).map((w) => w.title), ...R.rep.map((r) => r.outcome.fullTitle ?? r.outcome.title)])
      for (const x of y.satirlar) expect(izinli.has(x.konu), x.konu).toBe(true)
      expect(new Set(y.satirlar.map((x) => x.ders + x.konu)).size).toBe(y.satirlar.length)
      for (const k of y.kontrol) expect(findForbidden(k)).toEqual([])
      expect(y.kontrol.length).toBeLessThanOrEqual(4)
    }
  })
})
