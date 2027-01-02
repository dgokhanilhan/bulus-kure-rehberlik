import { describe, expect, it } from 'vitest'
import { bosSaatler, cakisma, uygunMetni, type Mesguliyet, type Zil } from './gorusmeIstegi'

const ziller: Zil[] = [
  { period: 1, starts: '09:10:00', ends: '09:50:00' },
  { period: 2, starts: '12:25:00', ends: '13:15:00' },
  { period: 3, starts: '14:05:00', ends: '14:40:00' },
  { period: 4, starts: '16:25:00', ends: '17:00:00' },
]
const bos: Mesguliyet = { dersler: [], tarihli: [] }
const CMT = '2027-01-02' // Cumartesi

describe('görüşme isteği: boş saatler', () => {
  it('yalnız istenen gün ve saat aralığı; dersi olan saat çıkmaz', () => {
    const m: Mesguliyet = { dersler: [{ weekday: 2, period: 3 }], tarihli: [] }
    expect(bosSaatler({ gunler: [2], saat: 'ogleden_sonra' }, CMT, m, ziller)).toEqual([
      { tarih: '2027-01-05', saat: '12:25' },
      { tarih: '2027-01-05', saat: '16:25' },
      { tarih: '2027-01-12', saat: '12:25' },
      { tarih: '2027-01-12', saat: '16:25' },
    ])
    expect(bosSaatler({ gunler: [2], saat: 'sabah' }, CMT, m, ziller).map((x) => x.saat)).toEqual(['09:10', '09:10'])
  })
  it('okuldan sonra: son zilin bitişi; etüt, görüşme ve tatil elenir', () => {
    const m: Mesguliyet = { dersler: [], tarihli: [{ tarih: '2027-01-05', bas: '17:10', bit: '17:30', ne: 'görüşme' }] }
    expect(bosSaatler({ gunler: [2, 4], saat: 'okul_sonrasi' }, CMT, m, ziller, (t) => t === '2027-01-07')).toEqual([
      { tarih: '2027-01-12', saat: '17:00' },
      { tarih: '2027-01-14', saat: '17:00' },
    ])
  })
  it('kapalı ders saati önerilmez; zil yoksa öneri yok; bugün önerilmez', () => {
    expect(bosSaatler({ gunler: [1], saat: 'sabah' }, CMT, bos, [{ ...ziller[0]!, active: false }])).toEqual([])
    expect(bosSaatler({ gunler: [1], saat: 'sabah' }, CMT, bos, [])).toEqual([])
    expect(bosSaatler({ gunler: [1], saat: 'sabah' }, '2027-01-04', bos, ziller).map((x) => x.tarih)).toEqual(['2027-01-11', '2027-01-18'])
  })
  it('elle seçilen saat için uyarı nedeni', () => {
    const m: Mesguliyet = { dersler: [{ weekday: 1, period: 1 }], tarihli: [{ tarih: '2027-01-09', bas: '10:00', bit: '10:40', ne: 'etüt' }] }
    expect(cakisma('2027-01-04', '09:00', m, ziller)).toBe('ders')
    expect(cakisma('2027-01-04', '09:50', m, ziller)).toBeNull()
    expect(cakisma('2027-01-09', '10:30', m, ziller)).toBe('etüt')
  })
  it('uygunluk metni', () => {
    expect(uygunMetni({ gunler: [2, 4], saat: 'ogleden_sonra' })).toBe('Salı ya da Perşembe · Öğleden sonra')
    expect(uygunMetni({ gunler: [1, 2, 5], saat: 'sabah' })).toBe('Pazartesi, Salı ya da Cuma · Sabah')
    expect(uygunMetni({ gunler: [1, 2, 3, 4, 5], saat: 'sabah' })).toBe('Hafta içi her gün · Sabah')
  })
})
