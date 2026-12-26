import { describe, expect, it } from 'vitest'
import { adimla, bildirilir, dagilim, dogruSay, gelisim, kayitOf, oncekineGore, quizMesaji, rakam, satirDurum, sinifDersleri, sinifOrtalamasi, siniflar, sonKonular, type AileQuiz, type QuizOgr, type QuizOzet, type QuizSecenek, type Satir } from './quiz'
import { MODULE_DEFAULTS, navItems } from './roles'

const bos: Satir = { y: '', b: '', g: false, n: '' }
const q = (id: string, ders: string, dogru: number | null, soru = 10): AileQuiz => ({ id, ders, konu: 'k', tarih: '2026-12-01', soru, girmedi: dogru === null, dogru, yanlis: dogru === null ? null : soru - dogru, bos: dogru === null ? null : 0, ortak_not: null, not: null })

describe('quiz girişi', () => {
  it('doğruyu hesaplar; girilmemiş ile girmedi ayrıdır, boş kutu sıfır sayılmaz', () => {
    expect(dogruSay({ ...bos, y: '1', b: '1' }, 10)).toBe(8)
    expect(dogruSay({ ...bos, y: '0', b: '0' }, 10)).toBe(10)
    expect(satirDurum(bos, 10)).toBe('yok')
    expect(satirDurum({ ...bos, g: true }, 10)).toBe('girmedi')
    expect(satirDurum({ ...bos, y: '3' }, 10)).toBe('eksik')
    expect(satirDurum({ ...bos, y: '9', b: '2' }, 10)).toBe('fazla')
    expect(dogruSay({ ...bos, y: '3' }, 10)).toBeNull()
  })
  it('− / + toplamı soru sayısında ve sıfırda durdurur', () => {
    expect(adimla(bos, 'y', 1, 10)).toMatchObject({ y: '1', b: '0' })
    expect(adimla(bos, 'y', -1, 10)).toMatchObject({ y: '0', b: '0' })
    expect(adimla({ ...bos, y: '7', b: '3' }, 'b', 1, 10)).toMatchObject({ y: '7', b: '3' })
  })
  it('sunucu kaydı: boş satır silinir, hatalı satır gönderilmez, girmedi sayı taşımaz', () => {
    expect(kayitOf('a', bos, 10)).toEqual({ student_id: 'a', sil: true })
    expect(kayitOf('a', { ...bos, y: '9', b: '9' }, 10)).toBeNull()
    expect(kayitOf('a', { ...bos, g: true, n: ' x ' }, 10)).toEqual({ student_id: 'a', yanlis: null, bos: null, girmedi: true, not: 'x' })
    expect(kayitOf('a', { ...bos, y: '2', b: '0' }, 10)).toEqual({ student_id: 'a', yanlis: 2, bos: 0, girmedi: false, not: null })
  })
  it('kutu yalnız rakam alır', () => {
    expect(rakam('0a7')).toBe('7')
    expect(rakam('0')).toBe('0')
    expect(rakam('-12,5')).toBe('125')
  })
  it('mesaj ve sınıf ortalaması', () => {
    expect(quizMesaji('Deniz Kara', 'Matematik', 10, 1, 1, 'Kesirler')).toBe('Deniz Kara, Matematik quizi: 10 soruda 8 doğru, 1 yanlış, 1 boş. Konu: Kesirler.')
    const o = (yanlis: number | null, girmedi = false): QuizOgr => ({ id: '', ad: '', veli: 0, girildi: yanlis !== null || girmedi, yanlis, bos: yanlis === null ? null : 0, girmedi, not: null })
    expect(sinifOrtalamasi({ soru: 10, ogrenciler: [o(2), o(4), o(null, true), o(null)] })).toEqual({ ort: 7, n: 2 })
    expect(sinifOrtalamasi({ soru: 10, ogrenciler: [o(null)] })).toBeNull()
  })
})

describe('kendi gelişimi', () => {
  it('yalnız aynı ders, eskiden yeniye; soru sayısı farklıysa oran karşılaştırılır; katılmadığı quiz sayılmaz', () => {
    const l = [q('d', 'Mat', 8), q('x', 'Fen', 1), q('c', 'Mat', null), q('b', 'Mat', 12, 20), q('a', 'Mat', 7)]
    expect(gelisim(l, 'Mat').map((g) => [g.id, g.yon])).toEqual([['a', null], ['b', 'dusus'], ['d', 'yukselis']])
  })
})

describe('menü', () => {
  it('modül kapalıyken görünmez; açıkken Ödevler’in yanında, ailede ilk dört sayfa değişmez', () => {
    const ac = { ...MODULE_DEFAULTS, quiz: true }
    for (const r of ['admin', 'rehber', 'brans', 'veli', 'ogrenci'] as const) {
      expect(navItems(r).some((n) => n.id === 'quizler')).toBe(false)
      expect(navItems(r, ac).filter((n) => n.id === 'quizler')).toHaveLength(1)
    }
    for (const r of ['admin', 'rehber', 'brans'] as const) {
      const l = navItems(r, ac).map((n) => n.id)
      expect(l.indexOf('quizler')).toBe(l.indexOf('odevler') + 1)
    }
    expect(navItems('veli', ac).map((n) => n.id).slice(0, 4)).toEqual(['panel', 'ozet', 'okul', 'odevler'])
  })
})

describe('yeni quiz: yalnız sınıf seçilir', () => {
  const s = (sinif: string, ders: string, benim: boolean, saat = 0): QuizSecenek => ({ class_id: sinif, sinif, course_id: ders, ders, ogretmen: null, benim, saat, ogrenci: 20 })
  const ders = (l: QuizSecenek[]) => l.map((x) => x.ders)
  const l = [s('9/A', 'Geometri', true, 2), s('9/A', 'TYT Matematik', true, 4), s('9/A', 'Tarih', false), s('9/B', 'Mentörlük', true, 1), s('9/B', 'Biyoloji', true, 2), s('8/A', 'Türkçe', false), s('8/A', 'Fen Bilimleri', false), s('10/A', 'Rehberlik ve Yönlendirme', true, 1)]
  it('sınıflar tekrarsız ve sırası korunur', () => expect(siniflar(l).map((x) => x.sinif)).toEqual(['9/A', '9/B', '8/A', '10/A']))
  it('öğretmene yalnız kendi dersi; saati çok olan ya da son kullandığı önde', () => {
    expect(ders(sinifDersleri(l, '9/A', false))).toEqual(['TYT Matematik', 'Geometri'])
    expect(ders(sinifDersleri(l, '9/A', false, 'Geometri'))).toEqual(['Geometri', 'TYT Matematik'])
  })
  it('mentörlük ve rehberlik saati, başka dersi varsa sorulmaz', () => {
    expect(ders(sinifDersleri(l, '9/B', false))).toEqual(['Biyoloji'])
    expect(ders(sinifDersleri(l, '10/A', false))).toEqual(['Rehberlik ve Yönlendirme'])
  })
  it('sınıf öğretmeni kendi dersi yoksa sınıfın derslerini, yönetici hepsini görür', () => {
    expect(ders(sinifDersleri(l, '8/A', false))).toEqual(['Türkçe', 'Fen Bilimleri'])
    expect(ders(sinifDersleri(l, '9/A', true))).toEqual(['TYT Matematik', 'Geometri', 'Tarih'])
  })
  it('son konular: aynı ders, bu sınıfta yapılmamış, aynı seviye önde, tekrarsız', () => {
    const z = (sinif: string, konu: string, benim = true, d = 'Fen'): QuizOzet => ({ id: sinif + konu, class_id: sinif, sinif, ders: d, konu, soru: 12, tarih: '2026-12-01', gonderildi: null, ogretmen: null, benim, girilen: 0, toplam: 0 })
    const g = [z('7/A', 'Kuvvet'), z('8/B', 'Periyodik'), z('8/B', 'Basınç'), z('8/C', 'Periyodik'), z('8/A', 'Basınç'), z('8/B', 'Paragraf', true, 'Türkçe'), z('8/B', 'Başkası', false)]
    expect(sonKonular(g, 'Fen', '8/A')).toEqual([{ konu: 'Periyodik', soru: 12 }, { konu: 'Kuvvet', soru: 12 }])
  })
})

it('gönderilmiş quizde bildirim yalnız yeni girilen ya da sonucu değişen öğrenciye gider', () => {
  const o = (x: Partial<QuizOgr>): QuizOgr => ({ id: '1', ad: 'Örnek', veli: 1, girildi: true, yanlis: 1, bos: 0, girmedi: false, not: null, ...x })
  const yeni = o({ girildi: false, yanlis: null, bos: null })
  expect(bildirilir(yeni, { ...bos, y: '0', b: '0' })).toBe(true)
  expect(bildirilir(yeni, { ...bos, g: true })).toBe(false)
  expect(bildirilir(o({}), { ...bos, y: '2', b: '0' })).toBe(true)
  expect(bildirilir(o({}), { ...bos, y: '1', b: '0', n: 'Eline sağlık' })).toBe(false)
  expect(bildirilir(o({}), { ...bos, g: true })).toBe(true)
  expect(bildirilir(o({ girmedi: true, yanlis: null, bos: null }), { ...bos, g: true, n: 'x' })).toBe(false)
})

describe('özet görünümü', () => {
  const o = (yanlis: number | null, girmedi = false): QuizOgr => ({ id: 'x', ad: 'x', veli: 1, girildi: yanlis !== null || girmedi, yanlis, bos: yanlis === null ? null : 0, girmedi, not: null })
  it('dağılım: aralıklar soru sayısını boşluksuz kapsar, girmeyen ve girilmeyen sayılmaz', () => {
    expect(dagilim({ soru: 25, ogrenciler: [o(0), o(25), o(13), o(null), o(null, true)] })).toEqual([
      { ad: '0–5', n: 1 }, { ad: '6–10', n: 0 }, { ad: '11–15', n: 1 }, { ad: '16–20', n: 0 }, { ad: '21–25', n: 1 },
    ])
    for (const soru of [5, 7, 12, 40]) {
      const hepsi = Array.from({ length: soru + 1 }, (_, y) => o(y))
      expect(dagilim({ soru, ogrenciler: hepsi }).reduce((t, x) => t + x.n, 0)).toBe(soru + 1)
    }
    expect(dagilim({ soru: 4, ogrenciler: [o(1)] })).toEqual([])
  })
  it('önceki quize göre: yalnız aynı ders; soru sayısı farklıysa sayı yazılmaz', () => {
    const l = [q('d', 'Mat', 9), q('c', 'Fen', 3), q('b', 'Mat', 6), q('a', 'Mat', 12, 15)]
    expect(oncekineGore(l, l[0]!)).toBe('Önceki Mat quizine göre 3 doğru fazla ↑')
    expect(oncekineGore(l, l[2]!)).toBe('Önceki Mat quizine göre düştü ↓')
    expect(oncekineGore(l, l[1]!)).toBeNull()
    expect(oncekineGore([q('y', 'Mat', 5), q('x', 'Mat', 5)], q('y', 'Mat', 5))).toBe('Önceki Mat quiziyle aynı')
  })
})
