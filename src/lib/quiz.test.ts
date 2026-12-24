import { describe, expect, it } from 'vitest'
import { adimla, dogruSay, gelisim, kayitOf, quizMesaji, rakam, satirDurum, sinifOrtalamasi, type AileQuiz, type QuizOgr, type Satir } from './quiz'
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
