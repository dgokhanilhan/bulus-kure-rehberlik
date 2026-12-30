import { describe, expect, it } from 'vitest'
import { dersSatirlari, guncelProgram, haftaOku, isMetni, ozetle, tasinacaklar, yazimDuzelt, type ProgramIsi } from './haftalikProgram'

// Rehberin kullandığı Excel düzeni (uydurma içerik): başlık satırları, gün adları, ders satırları, toplam satırı
const SAYFA = [
  [null, null, null],
  ['DERS ÇALIŞMA PROGRAMI'],
  ['Saat', 'Ders', '30 aralık Çarşamba', '31 aralık Perşembe', '1 ocak Cuma ', 'TOPLAM SORU SAYISI '],
  [null, 'Matematik', 'fenomen kök dikdörtgen prizması sayfa 97 test 5-6-7', null, 'mozaik rasyonel sayıalr sayfa 30 test 13-14', null],
  [null, 'Türkçe', null, null, null, null],
  [null, 'İnkilap-Sosyal', null, 'osmanlı yenilikler konu çalışması+mozaik sayfa 79 test 8-9', null, 'bitince haber ver'],
  [null, 'Kitap Okuma ', '15 sayfa ', '15 sayfa ', '15 sayfa ', 'kitap hedefi belirle'],
  [null, 'TOPLAM SORU SAYISI ', null, null, null, null],
]

describe('hücre metni', () => {
  it.each([
    ['fenomen kök mutlak değer sayfa 15 test 6', 'Mutlak değer', 'Fenomen Kök · s. 15 · Test 6'],
    ['ata çalışma kitabı sindirim sistemi sayfa 79-94 arası ', 'Sindirim sistemi', 'Ata Çalışma Kitabı · s. 79-94'],
    ['osmanlı politikalar konu çalışması+mozaik sayfa 65 test 1-2-3', 'Osmanlı politikalar', 'Konu çalışması + mozaik s. 65 · Test 1-2-3'],
    ['nas suresi anlamı ile konu çalışması', 'Nas suresi anlamı', 'Konu çalışması'],
    ['işleyen zeka sayfa 75 test 8', 'İşleyen Zeka', 's. 75 · Test 8'],
    ['mozaik evimiz dünya sayfa 43 test7-8', 'Evimiz dünya', 'Mozaik · s. 43 · Test 7-8'],
    ['ata soru bankası sayfa 58 test 20-21+sayfa 87 test 32+test 37', 'Ata Soru Bankası', 's. 58 · Test 20-21 + s. 87 · Test 32 + Test 37'],
  ])('%s', (ham, konu, kaynak) => expect(isMetni(ham)).toEqual({ konu, kaynak }))
  it.each(['15 sayfa', '1 test', 'sözcükte anlam soru', 'konu çalışması', 'sayfa 5 test 1'])('ayrılamayan metin aynen kalır: %s', (s) => {
    const r = isMetni(s)
    expect(r.konu.toLocaleLowerCase('tr')).toBe(s)
    expect(r.kaynak).toBeNull()
  })
  it('yazım düzeltmesi doğru yazılana dokunmaz', () => {
    expect(yazimDuzelt('ata çalışma kitabı sayfa 9 İnkılap').degisen).toEqual([])
    expect(yazimDuzelt('ataçalışma kitabi ayfa 9').metin).toBe('ata çalışma kitabı sayfa 9')
  })
})

describe('Excel sayfası', () => {
  it('günler (yıl dönümü), dersler, kitap notu ve alınmayan yazı', () => {
    const h = haftaOku('30 aralık-1 ocak ', SAYFA, true, '2026-12-30')!
    expect([h.ad, h.baslangic, h.gun_sayisi, h.aciklama]).toEqual(['30 aralık-1 ocak', '2026-12-30', 3, 'Kitap hedefi belirle'])
    expect(h.isler).toHaveLength(6)
    expect(h.isler[1]).toMatchObject({ gun: '2027-01-01', ders: 'Matematik', konu: 'Rasyonel sayılar', kaynak: 'Mozaik · s. 30 · Test 13-14' })
    expect(dersSatirlari(h.isler)).toEqual(['Matematik', 'İnkılap-Sosyal', 'Kitap okuma'])
    expect(h.duzeltmeler.map((x) => x[1])).toEqual(['sayılar', 'İnkılap'])
    expect(h.uyarilar).toEqual(['İnkılap-Sosyal satırının sonundaki "bitince haber ver" yazısı alınmadı.'])
  })
  it('yıl gün adından bulunur; düzeltme istenmezse metin olduğu gibi kalır', () => {
    // Ocakta açılan dosya: aralık başlıkları geçen yıla ait
    expect(haftaOku('x', SAYFA, false, '2027-01-04')!.baslangic).toBe('2026-12-30')
    expect(haftaOku('x', SAYFA, false, '2026-12-30')!.isler[1]!.konu).toBe('Rasyonel sayıalr')
  })
  it('gün adı tutmuyorsa uyarır; program olmayan sayfa atlanır', () => {
    const h = haftaOku('x', [['Ders', '30 aralık Pazar', '31 aralık Perşembe'], ['Fen', 'a', 'b']], true, '2026-12-30')!
    expect(h.baslangic).toBe('2026-12-30')
    expect(h.uyarilar[0]).toContain('uyuşmuyor')
    expect(haftaOku('x', [['Ad', 'Soyad'], ['a', 'b']], true)).toBeNull()
  })
})

const is = (p: Partial<ProgramIsi>) => ({ gun: '2026-12-30', ders: 'Fen', durum: null, tasindi_at: null, soru: null, ...p }) as ProgramIsi
describe('hafta seçimi ve özet', () => {
  it('bugünü içeren, yoksa sıradaki, yoksa son hafta', () => {
    const l = [{ baslangic: '2026-12-30', gun_sayisi: 7 }, { baslangic: '2026-12-02', gun_sayisi: 7 }]
    expect(guncelProgram(l, '2027-01-05')).toBe(l[0])
    expect(guncelProgram(l, '2026-12-20')).toBe(l[0])
    expect(guncelProgram(l, '2027-02-01')).toBe(l[0])
    expect(guncelProgram(l, '2026-12-08')).toBe(l[1])
    expect(guncelProgram([], '2026-12-08')).toBeUndefined()
  })
  it('taşınacaklar: yarım, yapılamayan, günü geçen; kitap, biten ve taşınmış olan değil', () => {
    const l = [is({ durum: 'yapti' }), is({ durum: 'yarim' }), is({ durum: 'yapamadi', tasindi_at: 'x' }), is({}), is({ gun: '2027-01-01' }), is({ ders: 'Kitap okuma' })]
    expect(tasinacaklar(l, '2026-12-31')).toEqual([l[1], l[3]])
    expect(ozetle([...l, is({ soru: 20, durum: 'yapti' })])).toEqual({ toplam: 7, yapti: 2, yarim: 1, yapamadi: 1, soru: 20 })
  })
})
