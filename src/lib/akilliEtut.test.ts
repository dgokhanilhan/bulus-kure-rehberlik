import { describe, expect, it } from 'vitest'
import type { Dataset, Question, Result } from './analiz'
import { VARSAYILAN_AYAR, grupBol, cakismaCoz, dolulukHesapla, etkiHesapla, grupOner, ihtiyacTablosu, islenenCikar, islenenler, kucukGrupKur, ogrenciCumlesi, ogretmenAta, ogretmenCakismaGider, sabitGrup, sabitPlanla, varsayilanKaydir, saatAta, tekSaatSec, type AkilliAyar, type IhtiyacTablosu, type PlanGrup, type SabitDers } from './akilliEtut'

// Durum biçimi: büyük harf doğru, küçük harf yanlış, '_' boş, '*' okunamadı
const soru = (exam: string, subject: string, q_no: number, kod: string | null, match: Question['match'] = 'code_exact'): Question => ({
  exam_id: exam,
  subject,
  q_no,
  correct_answer: null,
  outcome_code: kod,
  match,
})
const sonuc = (exam: string, sid: string, answers: Record<string, string>): Result => ({
  exam_id: exam,
  student_id: sid,
  score: null,
  subjects: {},
  answers,
  answer_format: 'status',
  outcomes_ok: true,
})

function veriSeti(results: Result[], questions: Question[], exams = [{ id: 'e1', d: '2026-11-01' }, { id: 'e2', d: '2026-11-15' }]): Dataset {
  const byExam = new Map<string, Question[]>()
  for (const q of questions) byExam.set(q.exam_id, [...(byExam.get(q.exam_id) ?? []), q])
  return {
    subjects: [{ code: 'MAT', ad: 'Matematik', short: 'Mat', q: 4 }, { code: 'FEN', ad: 'Fen', short: 'Fen', q: 2 }],
    exams: exams.map((e) => ({ id: e.id, name: e.id, publisher: null, exam_date: e.d })),
    questionsByExam: byExam,
    outcomes: [],
    results,
  }
}

// MAT: 1-2. soru "kesir" kazanımı → Kesirler; 3-4. soru "aci" → Açılar; FEN 1-2 "kuvvet" → Kuvvet
const UNITE: Record<string, string> = { 'MAT:kesir': 'Kesirler', 'MAT:aci': 'Açılar', 'FEN:kuvvet': 'Kuvvet', 'MAT:yuzde': 'Yüzdeler' }
const uniteBul = (_d: string, kod: string) => UNITE[kod] ?? null
const SORULAR = ['e1', 'e2'].flatMap((e) => [
  soru(e, 'MAT', 1, 'MAT:kesir'),
  soru(e, 'MAT', 2, 'MAT:kesir'),
  soru(e, 'MAT', 3, 'MAT:aci'),
  soru(e, 'MAT', 4, 'MAT:aci'),
  soru(e, 'FEN', 1, 'FEN:kuvvet'),
  soru(e, 'FEN', 2, 'FEN:kuvvet'),
])
const ders = (c: string) => ({ kisa: c === 'MAT' ? 'Mat' : 'Fen', kod: c })

describe('Akıllı Etüt ihtiyaç tablosu', () => {
  it('yanlış ve boş zorlanma sayılır; okunamayan ve güvenilmeyen eşleşme hesaba girmez; son deneme daha ağır', () => {
    const ds = veriSeti(
      [sonuc('e1', 's1', { MAT: 'ab**', FEN: 'AB' }), sonuc('e2', 's1', { MAT: 'A_CD', FEN: 'AB' })],
      [...SORULAR, soru('e1', 'MAT', 5, 'MAT:kesir', 'semantic')],
    )
    const t = ihtiyacTablosu(ds, ['e1', 'e2'], ['s1'], uniteBul)
    const kesir = t.satirlar.find((s) => s.unite === 'Kesirler')!.ogrenciler[0]!
    // e1 (eski, ×0,8): 2 yanlış / 2 · e2 (yeni, ×1): 1 boş / 2 → (1,6 + 1) / (1,6 + 2)
    expect(kesir).toMatchObject({ soru: 4, yanlis: 2, bos: 1, deneme: 2, zorDeneme: 2 })
    expect(kesir.ihtiyac).toBeCloseTo(2.6 / 3.6, 5)
    // e1'deki 3-4 okunamadı: Açılar yalnız e2'den (2 soru, 0 zorlanma)
    expect(t.satirlar.find((s) => s.unite === 'Açılar')!.ogrenciler[0]).toMatchObject({ soru: 2, yanlis: 0, ihtiyac: 0 })
    expect(t.disarida).toBe(3) // iki okunamayan + güvenilir olmayan (semantic) eşleşmeli 5. soru
  })

  it('boş zorlanma ayarı kapalıysa yalnız yanlış sayılır; girmediği deneme 0 sayılmaz', () => {
    const ds = veriSeti([sonuc('e2', 's1', { MAT: '__CD', FEN: 'AB' })], SORULAR)
    const kapali: AkilliAyar = { ...VARSAYILAN_AYAR, bosZorlanma: false }
    expect(ihtiyacTablosu(ds, ['e1', 'e2'], ['s1'], uniteBul, kapali).satirlar.find((s) => s.unite === 'Kesirler')!.ogrenciler[0]!.ihtiyac).toBe(0)
    const t = ihtiyacTablosu(ds, ['e1', 'e2'], ['s1', 's2'], uniteBul)
    expect(t.satirlar.find((s) => s.unite === 'Kesirler')!.ogrenciler[0]).toMatchObject({ deneme: 1, ihtiyac: 1 })
    expect(t.veriYok).toEqual(['s2'])
  })

  it('kademenin yarısından fazlası zorlanıyorsa "kademe geneli" işaretlenir', () => {
    const r = ['a', 'b', 'c', 'd', 'e'].map((s, i) => sonuc('e2', s, { MAT: i < 3 ? 'abCD' : 'ABCD', FEN: 'AB' }))
    const t = ihtiyacTablosu(veriSeti(r, SORULAR), ['e2'], ['a', 'b', 'c', 'd', 'e'], uniteBul)
    expect(t.satirlar.find((s) => s.unite === 'Kesirler')).toMatchObject({ kademeGeneli: true, tekrarEden: 0 })
    expect(t.satirlar.find((s) => s.unite === 'Açılar')!.kademeGeneli).toBe(false)
  })
})

describe('Akıllı Etüt grup önerisi', () => {
  const ogr = (n: number, p = 's') => Array.from({ length: n }, (_, i) => `${p}${String(i).padStart(2, '0')}`)

  it('en çok 16 kişi: 20 zorlanan iki gruba bölünür, öğrenci bir derste bir gruba girer', () => {
    const ids = ogr(20)
    const r = ids.flatMap((s) => [sonuc('e1', s, { MAT: 'abcd', FEN: 'AB' }), sonuc('e2', s, { MAT: 'abcd', FEN: 'AB' })])
    const t = ihtiyacTablosu(veriSeti(r, SORULAR), ['e1', 'e2'], ids, uniteBul)
    const o = grupOner(t, VARSAYILAN_AYAR, ders)
    const mat = o.gruplar.filter((g) => g.ders === 'MAT')
    // Eşit puanda ünite adı sırası: Açılar 20 → 10 + 10; Kesirler: aynı öğrenciler zaten atandı → grup yok
    expect(mat.map((g) => [g.unite, g.ogrenciler.length])).toEqual([
      ['Açılar', 10],
      ['Açılar', 10],
    ])
    expect(mat.map((g) => g.ad)).toEqual(['Mat-A', 'Mat-B'])
    expect(new Set(mat.flatMap((g) => g.ogrenciler.map((x) => x.id))).size).toBe(20)
    expect(mat.every((g) => g.ogrenciler.length <= 16)).toBe(true)
    expect(o.gruplar.some((g) => g.ders === 'FEN')).toBe(false)
  })

  it('ders başına 3 grup sınırını aşan ihtiyaç yedeğe düşer', () => {
    const ids = ogr(50)
    const r = ids.map((s) => sonuc('e2', s, { MAT: 'abCD', FEN: 'AB' }))
    const o = grupOner(ihtiyacTablosu(veriSeti(r, SORULAR), ['e2'], ids, uniteBul), VARSAYILAN_AYAR, ders)
    expect(o.gruplar.map((g) => g.ogrenciler.length)).toEqual([16, 16, 16])
    expect(o.gruplar[2]!.yedek).toHaveLength(2)
    expect(o.gruplar[0]!.neden).toContain('ders içi tekrar')
  })

  it('6 kişiden az iki ünite aynı derste karma grup olur; tek kalan küçük ihtiyaç birebire önerilir', () => {
    const qs = [...SORULAR.filter((q) => q.exam_id === 'e2'), soru('e2', 'MAT', 5, 'MAT:yuzde'), soru('e2', 'MAT', 6, 'MAT:yuzde')]
    // 4 kişi Kesirler'de, 4 kişi Açılar'da zorlanıyor (farklı kişiler), 2 kişi Yüzdeler'de
    const r = [
      ...ogr(4, 'k').map((s) => sonuc('e2', s, { MAT: 'abCDEF', FEN: 'AB' })),
      ...ogr(4, 'a').map((s) => sonuc('e2', s, { MAT: 'ABcdEF', FEN: 'AB' })),
      ...ogr(2, 'y').map((s) => sonuc('e2', s, { MAT: 'ABCDef', FEN: 'AB' })),
    ]
    const ids = [...ogr(4, 'k'), ...ogr(4, 'a'), ...ogr(2, 'y')]
    const o = grupOner(ihtiyacTablosu(veriSeti(r, qs), ['e2'], ids, uniteBul), VARSAYILAN_AYAR, ders)
    expect(o.gruplar).toHaveLength(1)
    expect(o.gruplar[0]).toMatchObject({ karma: true, unite: 'Açılar + Kesirler', uniteler: ['Açılar', 'Kesirler'] })
    expect(o.gruplar[0]!.ogrenciler).toHaveLength(8)
    expect(o.kucuk).toEqual([expect.objectContaining({ unite: 'Yüzdeler' })])
    const kapali = grupOner(ihtiyacTablosu(veriSeti(r, qs), ['e2'], ids, uniteBul), { ...VARSAYILAN_AYAR, karma: false }, ders)
    expect(kapali.gruplar).toHaveLength(0)
    expect(kapali.kucuk).toHaveLength(3)
  })

  it('öğrenci başına etüt sınırı aşılırsa en düşük ihtiyaçlı grubundan yedeğe düşer', () => {
    const ids = ogr(6)
    const r = ids.map((s) => sonuc('e2', s, { MAT: 'abcd', FEN: 'ab' }))
    const o = grupOner(ihtiyacTablosu(veriSeti(r, SORULAR), ['e2'], ids, uniteBul), { ...VARSAYILAN_AYAR, ogrenciBasinaEtut: 1 }, ders)
    expect(o.sinirAsan).toHaveLength(6)
    const toplam = o.gruplar.reduce((a, g) => a + g.ogrenciler.length, 0)
    expect(toplam).toBe(6)
  })

  it('öğrenci cümlesi etiketsizdir', () => {
    expect(ogrenciCumlesi({ sid: 's', soru: 8, yanlis: 5, bos: 1, ihtiyac: 0.75, zorDeneme: 2, deneme: 3 })).toBe('3 denemede 8 sorudan 6 tanesi yanlış/boş (%75)')
  })
})

describe('Akıllı Etüt etki takibi', () => {
  it('grup ve gruba girmeyen benzer öğrencilerin aynı ünitedeki değişimini ayrı verir', () => {
    const ids = ['g1', 'g2', 'k1']
    const once = ihtiyacTablosu(veriSeti(ids.map((s) => sonuc('e1', s, { MAT: 'abCD', FEN: 'AB' })), SORULAR), ['e1'], ids, uniteBul)
    const g = grupOner(once, { ...VARSAYILAN_AYAR, grupMin: 2, grupMax: 2 }, ders).gruplar[0]!
    expect(g.ogrenciler.map((o) => o.id)).toEqual(['g1', 'g2'])
    expect(g.yedek.map((o) => o.id)).toEqual(['k1'])
    const sonra = ihtiyacTablosu(
      veriSeti([sonuc('e2', 'g1', { MAT: 'ABCD', FEN: 'AB' }), sonuc('e2', 'g2', { MAT: 'aBCD', FEN: 'AB' }), sonuc('e2', 'k1', { MAT: 'abCD', FEN: 'AB' })], SORULAR),
      ['e2'],
      ids,
      uniteBul,
    )
    const [e] = etkiHesapla([g], sonra)
    expect(e).toMatchObject({ once: 1, olculen: 2, karsiOnce: 1, karsiSonra: 1, karsiOlculen: 1, ilkIsaret: true })
    expect(e!.sonra).toBeCloseTo(0.25, 5)
  })
})

describe('saatAta / cakismaCoz', () => {
  const g = (id: string, ogr: string[], teacher: string | null = null, once = 0.6): PlanGrup => ({
    id, ad: id, ders: 'MAT', ders_kodu: 'MAT', unite: id, uniteler: [id], karma: false, teacher_id: teacher, ders_saati: null, salon: '', isinma_soru: 0,
    ogrenciler: ogr.map((x) => ({ id: x, kaynak: 'oneri' as const, once })), yedek: [], karsi: [], neden: '',
  })
  const cakisma = (gs: PlanGrup[]) => {
    let n = 0
    for (let i = 0; i < gs.length; i++)
      for (let j = i + 1; j < gs.length; j++) {
        if (gs[i]!.ders_saati !== gs[j]!.ders_saati) continue
        if (gs[i]!.teacher_id && gs[i]!.teacher_id === gs[j]!.teacher_id) n += 100
        n += gs[j]!.ogrenciler.filter((o) => gs[i]!.ogrenciler.some((x) => x.id === o.id)).length
      }
    return n
  }

  it('ortak öğrencisi ve öğretmeni olan grupları farklı saatlere koyar', () => {
    const gs = [g('A', ['1', '2', '3'], 't1'), g('B', ['3', '4'], 't1'), g('C', ['1', '5'], 't2'), g('D', ['2', '4', '5'], 't3'), g('E', ['6'], 't1')]
    const r = saatAta(gs, 5)
    expect(r.every((x) => x.ders_saati! >= 1 && x.ders_saati! <= 5)).toBe(true)
    expect(cakisma(r)).toBe(0)
    expect(gs[0]!.ders_saati).toBeNull() // girdi değişmez
  })

  it('kaçınılmaz çakışmada en az çakışmayı seçer; programdaki dolu saatlerden kaçar', () => {
    // 3 grup hepsi aynı öğrenciyi paylaşıyor, 2 saat var → en az 1 çakışma kaçınılmaz
    const r = saatAta([g('A', ['1']), g('B', ['1']), g('C', ['1'])], 2)
    expect(cakisma(r)).toBe(1)
    const d = saatAta([g('A', ['1'], 't1')], 3, { ogretmen: new Map([['t1', new Set([1, 2])]]) })
    expect(d[0]!.ders_saati).toBe(3)
  })

  it('çakışan öğrenci ihtiyacı yüksek grupta kalır, diğerinde yedeğe geçer; elle eklenen yerinden oynamaz', () => {
    const a = { ...g('A', ['1', '2'], null, 0.75), ders_saati: 5 }
    const b = { ...g('B', ['1'], null, 0.9), ders_saati: 5 }
    const { gruplar, kararlar } = cakismaCoz([a, b])
    expect(gruplar.find((x) => x.id === 'B')!.ogrenciler.map((o) => o.id)).toEqual(['1'])
    expect(gruplar.find((x) => x.id === 'A')!.ogrenciler.map((o) => o.id)).toEqual(['2'])
    expect(gruplar.find((x) => x.id === 'A')!.yedek.map((o) => o.id)).toEqual(['1'])
    expect(kararlar).toEqual([{ sid: '1', saat: 5, kalan: 'B', kalanIhtiyac: 0.9, cikan: [{ grup: 'A', ihtiyac: 0.75 }] }])
    const elle = { ...a, ogrenciler: [{ id: '1', kaynak: 'elle' as const, once: 0.1 }] }
    expect(cakismaCoz([elle, b]).gruplar.find((x) => x.id === 'A')!.ogrenciler).toHaveLength(1)
  })
})

describe('öğretmen çakışması: kademeler arası, ana öğretmen, küçük grup', () => {
  const g = (id: string, ogr: string[], teacher: string | null = null, saat: number | null = null): PlanGrup => ({
    id, ad: id, ders: 'MAT', ders_kodu: 'MAT', unite: id, uniteler: [id], karma: false, teacher_id: teacher, ders_saati: saat, salon: '', isinma_soru: 0,
    ogrenciler: ogr.map((x) => ({ id: x, kaynak: 'oneri' as const, once: 0.6 })), yedek: [], karsi: [], neden: '',
  })
  const orta = [
    { bas: '09:00', bit: '09:40' }, { bas: '09:50', bit: '10:30' }, { bas: '10:40', bit: '11:20' }, { bas: '11:30', bit: '12:10' }, { bas: '12:20', bit: '13:00' },
  ]

  it('lise saatindeki etüt, zamanı örtüşen ortaokul ders saatlerini doldurur', () => {
    // Lise 1. ders 09:20–10:00 → ortaokul 1. (09:00–09:40) ve 2. (09:50–10:30) ders saatleriyle örtüşür
    const d = dolulukHesapla([{ saat: { bas: '09:20', bit: '10:00' }, teacher_id: 't1', ogrenciler: ['s1'], nerede: 'lise etüt programında' }], orta)
    expect([...d.ogretmen!.get('t1')!]).toEqual([1, 2])
    expect(d.neden!.get('t1|2')).toBe('lise etüt programında')
    // Bitişik saat örtüşme sayılmaz
    const b = dolulukHesapla([{ saat: { bas: '09:40', bit: '09:50' }, teacher_id: 't2', ogrenciler: [], nerede: 'x' }], orta)
    expect(b.ogretmen!.get('t2')).toBeUndefined()
  })

  it('başka sınıfın taslağındaki öğretmen saati yeni öneride kullanılmaz', () => {
    const dolu = dolulukHesapla([{ saat: orta[0]!, teacher_id: 't1', ogrenciler: [], nerede: '5. sınıf taslağında' }], orta)
    const r = saatAta([g('A', ['1'], 't1'), g('B', ['2'], 't1')], 5, dolu)
    expect(r.map((x) => x.ders_saati)).not.toContain(1)
    expect(new Set(r.map((x) => x.ders_saati)).size).toBe(2)
  })

  it('ana öğretmenin boş saati kalmazsa yedeğe geçer; kalan çakışmayı boş öğretmen alır', () => {
    const adaylar = () => ['ana', 'yedek']
    const dolu = { ogretmen: new Map([['ana', new Set([1, 2, 3])]]) } // 5 saatin 3'ü dolu → 2 grup alabilir
    const r = ogretmenAta([g('A', ['1']), g('B', ['2']), g('C', ['3'])], adaylar, 5, dolu)
    expect(r.map((x) => x.teacher_id)).toEqual(['ana', 'ana', 'yedek'])
    const c = ogretmenCakismaGider([g('A', ['1'], 'ana', 4), g('B', ['2'], 'ana', 4)], adaylar, dolu)
    expect(c.map((x) => x.teacher_id)).toEqual(['yedek', 'ana'])
  })

  it('küçük grup: birebir önerisindeki öğrenciler tek kartta, diğer grupların saatine dokunmadan boş saate', () => {
    const k = { ders: 'DIN' as const, unite: 'Allah inancı', ogrenciler: ['a', 'b', 'c'].map((sid) => ({ sid, soru: 4, yanlis: 3, bos: 0, ihtiyac: 0.75, zorDeneme: 2, deneme: 2 })) }
    const var_ = [g('A', ['a'], 't1', 1), g('B', ['x'], 't2', 2)]
    const kg = kucukGrupKur(k, { kisa: 'Din', kod: 'DIN' }, var_)
    expect(kg.kucuk).toBe(true)
    expect(kg.ad).toBe('Din-K1')
    expect(kg.ogrenciler.map((o) => o.id)).toEqual(['a', 'b', 'c'])
    const h = tekSaatSec({ ...kg, teacher_id: 't2' }, var_, 5)
    expect(h).not.toBe(1) // a öğrencisi 1. saatte A grubunda
    expect(h).not.toBe(2) // t2 2. saatte B grubunda
  })
})

describe('grubu böl', () => {
  it('aynı ünite iki gruba ayrılır; en çok zorlananlar ilk grupta, 4 öğrenciden azsa bölünmez', () => {
    const o = (id: string, once: number) => ({ id, kaynak: 'oneri' as const, once })
    const g: PlanGrup = { id: 'MAT-0', ad: 'Mat-A', ders: 'MAT', ders_kodu: 'MAT', unite: 'Kesirler', uniteler: ['Kesirler'], karma: false, teacher_id: 't1', ders_saati: 2, salon: '', isinma_soru: 5, ogrenciler: [o('a', 0.5), o('b', 0.9), o('c', 0.7), o('d', 0.6), o('e', 0.8)], yedek: [o('y', 0.4)], karsi: [], neden: '' }
    const r = grupBol(g, [g])!
    expect(r[0].ogrenciler.map((x) => x.id)).toEqual(['b', 'e', 'c'])
    expect(r[1].ogrenciler.map((x) => x.id)).toEqual(['d', 'a'])
    expect([r[1].id, r[1].ad, r[1].unite, r[1].isinma_soru]).toEqual(['MAT-0-2', 'Mat-A-2', 'Kesirler', 5])
    expect(r[0].yedek).toHaveLength(1)
    expect(r[1].yedek).toHaveLength(0)
    expect(grupBol({ ...g, ogrenciler: g.ogrenciler.slice(0, 3) }, [g])).toBeNull()
    expect(grupBol(g, [g, r[1]])![1].ad).toBe('Mat-A-3')
  })
})

describe('işlenen konular, sabit dersler (0116, 0117)', () => {
  const satir = (ders: string, unite: string, sids: string[]) => ({
    ders,
    unite,
    soru: 4,
    ogrenciler: sids.map((sid) => ({ sid, ihtiyac: 0.8, soru: 4, yanlis: 3, bos: 0, zorDeneme: 2 })),
    zorlanan: sids.map((sid) => ({ sid, ihtiyac: 0.8, soru: 4, yanlis: 3, bos: 0, zorDeneme: 2 })),
    tekrarEden: sids.length,
    kademeGeneli: false,
    azSoru: false,
  })
  const tablo = (satirlar: ReturnType<typeof satir>[]) => ({ satirlar, disarida: 0, veriYok: [], denemeSayisi: 2 }) as unknown as IhtiyacTablosu
  const grup = (o: Partial<PlanGrup>): PlanGrup => ({ id: 'g', ad: 'Mat-A', ders: 'MAT', ders_kodu: 'MAT', unite: 'Kesirler', uniteler: ['Kesirler'], karma: false, teacher_id: 't', ders_saati: 1, salon: '', isinma_soru: 0, ogrenciler: [], yedek: [], karsi: [], neden: '', ...o })

  it('son denemeden sonra aktarılan ve hücresi duran etüt işlendi sayılır; gelip gelmemesine bakılmaz', () => {
    const g = grup({ hucre_id: 'h1', ogrenciler: [{ id: 'a', kaynak: 'oneri', once: 1 }, { id: 'b', kaynak: 'oneri', once: 1 }] })
    const silinen = grup({ hucre_id: 'h2', unite: 'Açılar', uniteler: ['Açılar'], ogrenciler: [{ id: 'a', kaynak: 'oneri', once: 1 }] })
    const planlar = [
      { durum: 'aktarildi', tarih: '2026-12-12', gruplar: [g, silinen] },
      { durum: 'aktarildi', tarih: '2026-11-28', gruplar: [grup({ hucre_id: 'h3', unite: 'Üslü', uniteler: ['Üslü'], ogrenciler: [{ id: 'a', kaynak: 'oneri', once: 1 }] })] },
      { durum: 'taslak', tarih: '2026-12-12', gruplar: [grup({ hucre_id: 'h4', unite: 'Oran', uniteler: ['Oran'], ogrenciler: [{ id: 'a', kaynak: 'oneri', once: 1 }] })] },
    ]
    const h = (id: string, tarih: string, ogr = ['a', 'b']) => ({ id, tarih, ders: 1, teacher_id: 't', konu: null, ogrenciler: ogr })
    const isl = islenenler(planlar, '2026-12-01', [h('h1', '2026-12-12'), h('h3', '2026-11-28'), h('h4', '2026-12-12')], '2026-12-19')
    expect([...isl].sort()).toEqual(['a|MAT|Kesirler', 'b|MAT|Kesirler'])
    // Aynı Cumartesi (ya da sonrası) için öneri hazırlanırken o günün aktarımı sayılmaz
    expect(islenenler(planlar, '2026-12-01', [h('h1', '2026-12-12')], '2026-12-12').size).toBe(0)
    const t = tablo([satir('MAT', 'Kesirler', ['a', 'b', 'c']), satir('MAT', 'Tam sayılar', ['a', 'd'])])
    const r = islenenCikar(t, isl)
    expect(r.cikan).toBe(2)
    expect(r.uniteler).toBe(1)
    expect(r.tablo.satirlar[0]!.zorlanan.map((o) => o.sid)).toEqual(['c'])
    expect(r.tablo.satirlar[1]!.zorlanan.map((o) => o.sid)).toEqual(['a', 'd'])
  })

  it('program yeniden kaydedilip hücre kimliği değişse de etüt işlendi sayılır; öğrenciler programdan alınır', () => {
    const g = grup({ hucre_id: 'eski', teacher_id: 't1', ders_saati: 3, unite: 'Places and Things', uniteler: ['Places and Things'], ders: 'ING' as never, ogrenciler: [{ id: 'a', kaynak: 'oneri', once: 1 }, { id: 'b', kaynak: 'oneri', once: 1 }] })
    const planlar = [{ durum: 'aktarildi', tarih: '2026-12-12', gruplar: [g] }]
    // Saat değişmiş (3 → 1), kimlik yeni; programda b çıkarılmış, c eklenmiş (c gelmemiş olsa da sayılır)
    const yeni = { id: 'yeni', tarih: '2026-12-12', ders: 1, teacher_id: 't1', konu: '6. sınıflar · Pekiştirme · Places and Things', ogrenciler: ['a', 'c'] }
    expect([...islenenler(planlar, '2026-12-01', [yeni], '2026-12-19')].sort()).toEqual(['a|ING|Places and Things', 'c|ING|Places and Things'])
    // Başka öğretmenin ya da başka konunun etüdü sayılmaz
    expect(islenenler(planlar, '2026-12-01', [{ ...yeni, teacher_id: 't2' }], '2026-12-19').size).toBe(0)
    expect(islenenler(planlar, '2026-12-01', [{ ...yeni, konu: 'Biographies' }], '2026-12-19').size).toBe(0)
    // Konu kısaltılmışsa aynı saat aranır; başka saatte sayılmaz
    const kisa = { ...yeni, ders: 3, konu: '6. Sınıflar - Pekiştirme' }
    expect(islenenler(planlar, '2026-12-01', [kisa], '2026-12-19').size).toBe(2)
    expect(islenenler(planlar, '2026-12-01', [{ ...kisa, ders: 2 }], '2026-12-19').size).toBe(0)
    // Programdan silinen etüt sayılmaz
    expect(islenenler(planlar, '2026-12-01', [], '2026-12-19').size).toBe(0)
  })

  it('ders başına grup sınırını aşan üniteler kaybolmaz: açıkta listesine düşer', () => {
    const ids = (p: string) => Array.from({ length: 8 }, (_, i) => `${p}${i}`)
    const t = tablo([satir('MAT', 'A', ids('a')), satir('MAT', 'B', ids('b')), satir('MAT', 'C', ids('c')), satir('MAT', 'D', ids('d'))])
    const o = grupOner(t, VARSAYILAN_AYAR, () => ({ kisa: 'Mat', kod: 'MAT' }))
    expect(o.gruplar).toHaveLength(3)
    expect(o.acikta.map((k) => [k.unite, k.ogrenciler.length])).toEqual([['D', 8]])
    // Açıktakilerden grup: en çok 16 kişi, fazlası yedek
    const buyuk = { ders: 'MAT', unite: 'E', ogrenciler: Array.from({ length: 18 }, (_, i) => ({ sid: `e${i}`, ihtiyac: 0.7, soru: 4, yanlis: 2, bos: 1, zorDeneme: 2 })) }
    const g = kucukGrupKur(buyuk as never, { kisa: 'Mat', kod: 'MAT' }, o.gruplar)
    expect(g.ogrenciler).toHaveLength(16)
    expect(g.yedek).toHaveLength(2)
  })

  it('sabit ders grupları haftalık sırayla döner', () => {
    const r: SabitDers = { id: 's1', kademe: 'ortaokul', grade: 8, ad: 'Din / İngilizce', hedef: 'grup', grup_ids: ['g1', 'g2'], teacher_ids: ['din', 'ing'], ders_saati: 2, baslangic: '2026-12-12', aktif: true }
    expect(sabitGrup(r, '2026-12-12')).toBe('g1')
    expect(sabitGrup(r, '2026-12-19')).toBe('g2')
    expect(sabitGrup(r, '2026-12-26')).toBe('g1')
    expect(sabitGrup(r, '2026-12-05')).toBeNull()
  })

  it('8\'lerin sabit dersleri: saatler haftalık kayar, Din / İngilizce grubun boş saatine oturup haftalık döner', () => {
    const d = (id: string, ad: string, g: string[], t: string, h: number): SabitDers => ({ id, kademe: 'ortaokul', grade: 8, ad, hedef: 'grup', grup_ids: g, teacher_ids: [t], ders_saati: h, baslangic: '2026-12-12', aktif: true })
    const rows = [
      d('1', 'Türkçe', ['g1'], 'dor', 1),
      d('2', 'Matematik', ['g1'], 'gok', 2),
      d('3', 'Fen', ['g1'], 'ebr', 3),
      d('4', 'İnkılap', ['g1'], 'zek', 4),
      d('5', 'Türkçe', ['g2'], 'dor', 2),
      d('6', 'Matematik', ['g2'], 'gok', 3),
      d('7', 'Fen', ['g2'], 'ebr', 1),
      d('8', 'İnkılap', ['g2'], 'zek', 5),
      d('9', 'İngilizce', ['g1', 'g2'], 'goz', 5),
      d('10', 'Din', ['g2', 'g1'], 'ozn', 4),
    ]
    const ozet = (y: ReturnType<typeof sabitPlanla>) => y.map((x) => `${x.hedef}:${x.r.ad}:${x.saat}`).sort()
    expect(varsayilanKaydir(rows, '2026-12-12')).toBe(0)
    expect(varsayilanKaydir(rows, '2026-12-19')).toBe(1)
    expect(ozet(sabitPlanla(rows, '2026-12-12', 0))).toEqual(
      ['g1:Fen:3', 'g1:Matematik:2', 'g1:Türkçe:1', 'g1:İngilizce:5', 'g1:İnkılap:4', 'g2:Din:4', 'g2:Fen:1', 'g2:Matematik:3', 'g2:Türkçe:2', 'g2:İnkılap:5'].sort(),
    )
    // Ertesi hafta: herkes bir saat sonra; Din 1. gruba, İngilizce 2. gruba geçer ve grubun boş saatine oturur
    const y = sabitPlanla(rows, '2026-12-19', 1)
    expect(ozet(y)).toEqual(['g1:Din:1', 'g1:Fen:4', 'g1:Matematik:3', 'g1:Türkçe:2', 'g1:İnkılap:5', 'g2:Fen:2', 'g2:Matematik:4', 'g2:Türkçe:3', 'g2:İngilizce:5', 'g2:İnkılap:1'].sort())
    // Programda dolu öğretmen sıradaki saate kayar
    const z = sabitPlanla(rows.slice(0, 1), '2026-12-12', 0, (t, h) => t === 'dor' && h === 1)
    expect(z[0]!.saat).toBe(2)
  })
})
