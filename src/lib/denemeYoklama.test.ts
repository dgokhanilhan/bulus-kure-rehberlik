import { describe, expect, it } from 'vitest'
import type { Hucre } from './etut'
import { listesizGozetmenler, listesizSiniflar, DN_LISTE, denemeAraligi, mesgulMetni, denemeHucresiMi, denemeUygula, dnSablon, gozetmenDoluluk, hucreImza, oturumDersleri, type EtutDeneme, hucreSaati, dersEtiketi } from './denemeYoklama'
import { etutTuru } from './etutRapor'
import { ES_OTOMATIK, ES_VARSAYILAN, etutSinifiPlani } from './etutSinifi'

const saatler = [
  { bas: '09:00', bit: '09:40' },
  { bas: '09:50', bit: '10:30' },
  { bas: '10:40', bit: '11:20' },
  { bas: '11:30', bit: '12:10' },
  { bas: '12:20', bit: '13:00' },
]
const h = (ders: number, teacher_name: string, ogrenciler: string[], extra: Partial<Hucre> = {}): Hucre => ({
  ders,
  teacher_id: teacher_name.toLowerCase(),
  teacher_name,
  tur: 'etut',
  konu: 'Konu',
  salon: null,
  aciklama: null,
  talep_id: null,
  ogrenciler,
  ...extra,
})
const SINIF: Record<string, { ad: string; ogrenciler: string[] }> = { c8a: { ad: '8/A', ogrenciler: ['a1', 'a2'] }, c8b: { ad: '8/B', ogrenciler: ['b1'] } }
const OGR: Record<string, string> = { oz: 'Öğretmen A', go: 'Öğretmen B', do: 'Öğretmen C', se: 'Öğretmen D', ze: 'Öğretmen E' }
// 09:00 başlayan LGS: Sözel 09:00–10:15 (1–2. ders), 30 dk ara, Sayısal 10:45–12:05 (3–4. ders); 5. ders boş
const lgs = (gozetmen: [Record<string, string>, Record<string, string>], bas = '09:00'): EtutDeneme => ({
  id: 'd1',
  tarih: '2026-12-19',
  kademe: 'ortaokul',
  ad: 'TÖDER 1 - LGS',
  takvim_id: null,
  class_ids: ['c8a', 'c8b'],
  oturumlar: [
    { ...dnSablon('lgs', bas)[0]!, gozetmen: gozetmen[0] },
    { ...dnSablon('lgs', bas)[1]!, gozetmen: gozetmen[1] },
  ],
})
const uygula = (hucreler: Hucre[], d: EtutDeneme[]) =>
  denemeUygula({ hucreler, denemeler: d, saatler, sinif: (id) => SINIF[id] ?? null, ogretmen: (id) => (OGR[id] ? { id, name: OGR[id]! } : null) })

describe('Cumartesi programında deneme', () => {
  it('1. oturumun gözetmenine yoklama hücresi, diğer saatlere GÖZETMEN meşguliyeti', () => {
    const r = uygula([], [lgs([{ c8a: 'oz', c8b: 'go' }, { c8a: 'do', c8b: 'se' }])])
    const yk = r.hucreler.filter((x) => x.tur === 'etut')
    expect(yk.map((x) => [x.ders, x.teacher_name, x.salon, x.ogrenciler.join(), x.aciklama, x.konu])).toEqual([
      [1, 'Öğretmen A', '8/A', 'a1,a2', 'Deneme yoklaması (09:00–12:05)', 'Deneme · TÖDER 1 - LGS · Sözel'],
      [1, 'Öğretmen B', '8/B', 'b1', 'Deneme yoklaması (09:00–12:05)', 'Deneme · TÖDER 1 - LGS · Sözel'],
    ])
    const ms = r.hucreler.filter((x) => x.tur === 'mesgul').map((x) => `${x.ders}|${x.teacher_name}|${x.aciklama}|${x.konu}`)
    expect(ms).toEqual([
      '2|Öğretmen A|GÖZETMEN · Sözel (09:00–10:15)|Deneme gözetmeni · 8/A',
      '2|Öğretmen B|GÖZETMEN · Sözel (09:00–10:15)|Deneme gözetmeni · 8/B',
      '3|Öğretmen C|GÖZETMEN · Sayısal (10:45–12:05)|Deneme gözetmeni · 8/A',
      '4|Öğretmen C|GÖZETMEN · Sayısal (10:45–12:05)|Deneme gözetmeni · 8/A',
      '3|Öğretmen D|GÖZETMEN · Sayısal (10:45–12:05)|Deneme gözetmeni · 8/B',
      '4|Öğretmen D|GÖZETMEN · Sayısal (10:45–12:05)|Deneme gözetmeni · 8/B',
    ])
    expect(r.hucreler.every(denemeHucresiMi)).toBe(true)
    expect(r.uyarilar).toEqual([])
    expect([...r.mesgulOgr].filter((k) => k.endsWith('|a1')).sort()).toEqual(['1|a1', '2|a1', '3|a1', '4|a1'])
  })

  it('iki sınıf tek salondaysa (aynı gözetmen) yoklama listesi tek hücrede birleşir', () => {
    const r = uygula([], [lgs([{ c8a: 'oz', c8b: 'oz' }, { c8a: 'do', c8b: 'do' }])])
    expect(r.hucreler.map((x) => `${x.ders}|${x.teacher_name}|${x.tur}|${x.tur === 'etut' ? x.salon : x.konu}|${x.ogrenciler.join()}`)).toEqual([
      '1|Öğretmen A|etut|8/A, 8/B|a1,a2,b1',
      '2|Öğretmen A|mesgul|Deneme gözetmeni · 8/A, 8/B|',
      '3|Öğretmen C|mesgul|Deneme gözetmeni · 8/A, 8/B|',
      '4|Öğretmen C|mesgul|Deneme gözetmeni · 8/A, 8/B|',
    ])
    expect(r.uyarilar).toEqual([])
    // Sınıfların kendi listeleri değişmez
    expect(SINIF.c8a!.ogrenciler).toEqual(['a1', 'a2'])
  })

  const elle = (ders: number, ad: string) => h(ders, ad, [], { tur: 'mesgul', konu: null, aciklama: 'Sınav gözetmeni' })
  it('elle yazılmış gözetmenlik: listesiz sayılır; denemede seçilince engel olmaz, yerini liste alır', () => {
    const el = [1, 2, 5].map((x) => elle(x, 'Öğretmen A'))
    expect(listesizGozetmenler(el, [])).toEqual([{ teacher_name: 'Öğretmen A', teacher_id: 'öğretmen a', ders: 1 }])
    const d = lgs([{ c8a: 'oz', c8b: 'oz' }, { c8a: 'do', c8b: 'do' }])
    const r = uygula(el, [d])
    expect(r.uyarilar).toEqual([])
    expect(r.hucreler.filter((x) => x.teacher_name === 'Öğretmen A').map((x) => `${x.ders}|${x.tur}|${x.aciklama}`)).toEqual([
      '5|mesgul|Sınav gözetmeni',
      '1|etut|Deneme yoklaması (09:00–12:05)',
      '2|mesgul|GÖZETMEN · Sözel (09:00–10:15)',
    ])
    expect(listesizGozetmenler(r.hucreler, [])).toEqual([])
    expect(listesizSiniflar(r.hucreler, d, (id) => SINIF[id] ?? null)).toEqual([])
    // Diğer işler yine engel; gözetmenlik yazısı "dolu" saymaz
    expect([...gozetmenDoluluk([elle(1, 'Öğretmen B')], [], saatler, () => false).keys()]).toEqual([])
  })

  it('1. oturum gözetmeni seçilmeyen sınıf listesiz görünür', () => {
    const d = lgs([{ c8a: 'oz' }, { c8a: 'do', c8b: 'do' }])
    expect(listesizSiniflar(uygula([], [d]).hucreler, d, (id) => SINIF[id] ?? null)).toEqual(['c8b'])
  })

  it('diğer kademenin denemesi: öğrencileri burada da meşgul; gözetmenin açtığı liste korunur', () => {
    const liste = h(1, 'Öğretmen C', ['a1', 'a2'], { aciklama: DN_LISTE })
    const r = denemeUygula({
      hucreler: [h(2, 'Öğretmen E', ['a1', 'x7']), liste],
      denemeler: [],
      diger: [lgs([{}, {}])],
      saatler,
      sinif: (id) => SINIF[id] ?? null,
      ogretmen: () => null,
    })
    expect(r.hucreler.map((x) => `${x.ders}|${x.ogrenciler.join()}`)).toEqual(['2|x7', '1|a1,a2'])
    expect(r.uyarilar).toEqual([])
  })

  it('çakışan etütler: deneme öğrencisi çıkar, boş kalan hücre kalkar; 5. ders yerinde', () => {
    const r = uygula(
      [h(1, 'Öğretmen E', ['b1'], { konu: '8 - 2. Grup · İnkılap', aciklama: 'Sabit ders' }), h(2, 'Öğretmen C', ['a1', 'x7']), h(5, 'Öğretmen E', ['a1', 'a2'])],
      [lgs([{ c8a: 'oz' }, {}])],
    )
    expect(r.cikarilan).toEqual([
      { ders: 1, teacher_name: 'Öğretmen E', konu: '8 - 2. Grup · İnkılap', ogrenci: 1, silindi: true },
      { ders: 2, teacher_name: 'Öğretmen C', konu: 'Konu', ogrenci: 1, silindi: false },
    ])
    expect(r.hucreler.find((x) => x.teacher_name === 'Öğretmen C' && x.ders === 2)?.ogrenciler).toEqual(['x7'])
    expect(r.hucreler.some((x) => x.teacher_name === 'Öğretmen E' && x.ders === 1)).toBe(false)
    expect(r.hucreler.find((x) => x.teacher_name === 'Öğretmen E' && x.ders === 5)?.ogrenciler).toEqual(['a1', 'a2'])
    // 8/B'nin Sözel gözetmeni yok: yoklama uyarısı; Sayısal'ın hiç gözetmeni yok
    expect(r.uyarilar[0]).toContain('8/B: gözetmen seçilmedi, yoklama listesi kimseye gitmez')
    expect(r.uyarilar).toHaveLength(3)
  })

  it('gözetmen o saatte başka işteyse yazılmaz, uyarı çıkar; önceki deneme hücreleri yeniden kurulur', () => {
    const once = uygula([h(2, 'Öğretmen A', ['x1'])], [lgs([{ c8a: 'oz' }, {}])])
    expect(once.uyarilar.some((u) => u.includes('Öğretmen A 2. derste başka bir işte'))).toBe(true)
    expect(once.hucreler.filter((x) => x.teacher_name === 'Öğretmen A').map((x) => `${x.ders}${x.tur}`)).toEqual(['2etut', '1etut'])
    // Gözetmen değişti: eski deneme hücreleri kalkar
    const sonra = uygula(once.hucreler, [lgs([{ c8a: 'ze' }, {}])])
    expect(sonra.hucreler.filter(denemeHucresiMi).map((x) => `${x.ders}|${x.teacher_name}`)).toEqual(['1|Öğretmen E', '2|Öğretmen E'])
    expect(sonra.hucreler.find((x) => x.teacher_name === 'Öğretmen A' && x.ders === 2)?.ogrenciler).toEqual(['x1'])
    // Deneme kaldırıldı: hücreler de kalkar
    expect(uygula(sonra.hucreler, []).hucreler.filter(denemeHucresiMi)).toEqual([])
  })

  it('gözetmen denemenin ilk dersinde doluysa liste boş olduğu ilk derse yazılır', () => {
    // TYT 09:55–12:40: 2–5. ders; gözetmenin 2. derste başka sınıfla etüdü var, iki sınıf tek salonda
    const tyt: EtutDeneme = { ...lgs([{}, {}]), ad: 'TYT', oturumlar: [{ ad: 'TYT', bas: '09:55', sure: 165, gozetmen: { c8a: 'oz', c8b: 'oz' } }] }
    const r = uygula([h(2, 'Öğretmen A', ['x1'])], [tyt])
    expect(r.hucreler.map((x) => `${x.ders}|${x.tur}|${x.ogrenciler.join()}`)).toEqual(['2|etut|x1', '3|etut|a1,a2,b1', '4|mesgul|', '5|mesgul|'])
    expect(r.hucreler[1]!.aciklama).toBe('Deneme yoklaması (09:55–12:40)')
    expect(r.uyarilar[0]).toBe('Öğretmen A 2. derste başka bir işte; TYT · 8/A gözetmenliği yazılamadı, yoklama listesi 3. derse yazıldı.')
    expect(listesizSiniflar(r.hucreler, tyt, (id) => SINIF[id] ?? null)).toEqual([])
    // Yeniden hesaplanınca aynı kalır
    expect(hucreImza(uygula(r.hucreler, [tyt]).hucreler)).toBe(hucreImza(r.hucreler))
    // Bütün derslerde doluysa liste yazılamaz ve uyarılır
    const dolu = uygula([2, 3, 4, 5].map((d) => h(d, 'Öğretmen A', ['x1'])), [tyt])
    expect(dolu.hucreler.filter(denemeHucresiMi)).toEqual([])
    expect(dolu.uyarilar[0]).toContain('gözetmenliği ve yoklaması yazılamadı')
  })

  it('etüt sınıfı: denemedeki öğrenci deneme saatinde boş sayılmaz', () => {
    const d = lgs([{ c8a: 'oz', c8b: 'go' }, { c8a: 'do', c8b: 'se' }])
    const r = uygula([h(5, 'Öğretmen E', ['a1']), h(3, 'Ebru', ['x1'])], [d])
    const es = etutSinifiPlani({
      hucreler: r.hucreler,
      saatler,
      diger: [],
      ayar: { ...ES_VARSAYILAN, aktif: true, salon: '11-A', ogretmenler: ['ar'] },
      havuz: [{ id: 'ar', name: 'Arzu' }],
      haric: new Set(),
      sira: (x) => x,
      mesgulOgr: r.mesgulOgr,
    })
    const s = es.saatler.map((x) => x.ogrenciler.map((o) => o.id).join())
    // a1: 1–4 deneme, 5 ders → boşluk yok. x1: yalnız 3. ders → 1, 2 önce
    expect(s).toEqual(['x1', 'x1', '', '', ''])
    expect(es.hucreler.filter((x) => x.aciklama === ES_OTOMATIK).every((x) => !x.ogrenciler.includes('a1'))).toBe(true)
  })

  it('okulun LGS düzeni (09:30): Sözel 75 dk, Sayısal 80 dk; ortak derste aynı gözetmen bir kez, uyarısız', () => {
    const o = dnSablon('lgs')
    expect(o.map((x) => `${x.ad} ${x.bas} ${x.sure}`)).toEqual(['Sözel 09:30 75', 'Sayısal 11:15 80'])
    expect(oturumDersleri(o[0]!, saatler)).toEqual([1, 2, 3])
    expect(oturumDersleri(o[1]!, saatler)).toEqual([3, 4, 5])
    expect(dnSablon('tyt', '10:00').map((x) => `${x.ad} ${x.bas} ${x.sure}`)).toEqual(['TYT 10:00 165'])
    expect(dnSablon('ayt').map((x) => `${x.ad} ${x.bas} ${x.sure}`)).toEqual(['AYT 10:00 180'])
    const r = uygula([], [lgs([{ c8a: 'oz' }, { c8a: 'oz' }], '09:30')])
    expect(r.uyarilar.filter((u) => u.includes('Öğretmen A'))).toEqual([])
    expect(r.hucreler.filter((x) => x.teacher_name === 'Öğretmen A').map((x) => `${x.ders}|${x.aciklama}`)).toEqual([
      '1|Deneme yoklaması (09:30–12:35)',
      '2|GÖZETMEN · Sözel (09:30–10:45)',
      '3|GÖZETMEN · Sözel (09:30–10:45)',
      '4|GÖZETMEN · Sayısal (11:15–12:35)',
      '5|GÖZETMEN · Sayısal (11:15–12:35)',
    ])
    // Programın saatleriyle örtüşmeyen oturum uyarı verir
    const gec = uygula([], [{ ...lgs([{ c8a: 'oz' }, {}]), oturumlar: [{ ad: 'Akşam', bas: '17:00', sure: 60, gozetmen: { c8a: 'oz' } }] }])
    expect(gec.uyarilar[0]).toContain('ders saatleriyle örtüşmüyor')
  })

  it('gözetmenin sınıfı görünen metinde yazar; diğer meşgul hücreleri olduğu gibi kalır', () => {
    const r = uygula([], [lgs([{ c8a: 'oz' }, { c8a: 'oz' }], '09:30')])
    expect(r.hucreler.filter((x) => x.tur === 'mesgul').map((x) => `${x.ders}|${mesgulMetni(x)}`)).toEqual([
      '2|GÖZETMEN · Sözel (09:30–10:45) · 8/A',
      '3|GÖZETMEN · Sözel (09:30–10:45) · 8/A',
      '4|GÖZETMEN · Sayısal (11:15–12:35) · 8/A',
      '5|GÖZETMEN · Sayısal (11:15–12:35) · 8/A',
    ])
    expect(mesgulMetni({ konu: null, aciklama: 'İZİNLİ' })).toBe('İZİNLİ')
    expect(mesgulMetni({ konu: null, aciklama: ' ' })).toBe('Meşgul')
  })

  it('saat aralığı açıklamadan okunur; doluluk ve imza', () => {
    expect(denemeAraligi('Deneme yoklaması (09:30–12:35)')).toEqual({ bas: '09:30', bit: '12:35' })
    expect(denemeAraligi('Etüt sınıfı (otomatik)')).toBeNull()
    const r = uygula([h(3, 'Öğretmen D', ['x'])], [lgs([{ c8a: 'oz' }, {}])])
    const dolu = gozetmenDoluluk(r.hucreler, [{ saat: { bas: '09:30', bit: '10:10' }, teacher_id: null, teacher_name: 'Öğretmen B', tur: 'etut', konu: 'K', aciklama: null, ogrenciSayisi: 3 }], saatler, denemeHucresiMi)
    expect(dolu.get('öğretmen a')).toBeUndefined()
    expect(dolu.get('öğretmen d')?.get(3)).toBe('3. derste etüdü var')
    expect([...(dolu.get('öğretmen b')?.keys() ?? [])]).toEqual([1, 2])
    expect(hucreImza([h(1, 'A', ['b', 'a'])])).toBe(hucreImza([h(1, 'a ', ['a', 'b'])]))
  })
})

describe('deneme görünümü', () => {
  const saatler = [
    { bas: '09:00', bit: '09:40' },
    { bas: '09:50', bit: '10:30' },
    { bas: '10:40', bit: '11:20' },
    { bas: '11:30', bit: '12:10' },
    { bas: '12:20', bit: '13:00' },
  ]
  it('deneme yoklaması bütün aralığı gösterir, normal etüt tek ders', () => {
    expect(hucreSaati(saatler, { ders: 1, aciklama: 'Deneme yoklaması (09:30–12:35)' })).toEqual({ bas: '09:30', bit: '12:35' })
    expect(dersEtiketi({ ders: 1, aciklama: 'Deneme yoklaması (09:30–12:35)' })).toBe('Deneme')
    expect(hucreSaati(saatler, { ders: 3, aciklama: null })).toEqual({ bas: '10:40', bit: '11:20' })
    expect(dersEtiketi({ ders: 3 })).toBe('3. ders')
    expect(hucreSaati(saatler, { ders: 6 })).toBeNull()
  })
  it('raporda deneme ayrı tür', () => {
    expect(etutTuru({ konu: 'Deneme · TÖDER 1 · Sözel', aciklama: 'Deneme yoklaması (09:30–12:35)', talep_id: null }, 11)).toBe('deneme')
    expect(etutTuru({ konu: 'Etüt sınıfı', aciklama: 'Etüt sınıfı (11-A)', talep_id: null }, 11)).toBe('sinif')
  })
})
