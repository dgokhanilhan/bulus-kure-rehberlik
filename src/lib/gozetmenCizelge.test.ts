import { describe, expect, it } from 'vitest'
import { cizelgeVerisi, sar, tarihParcala } from './gozetmenCizelge'
import type { Gorev, Oturum } from './gozetmen'

// Takma adlarla örnek: 1. oturumda 6/B iki öğretmene bölünmüş, 2. oturumda dinlendirici var
const oturumlar: Oturum[] = [
  { key: 's', name: '1. Oturum · Sözel', starts: '09:20', ends: '10:35' },
  { key: 'y', name: 'Sayısal', starts: '11:00', ends: '12:20' },
]
const G = (oturum_key: string, teacher_name: string, class_name: string | null, scope?: string): Gorev => ({
  oturum_key,
  role: class_name ? 'gozetmen' : 'dinlendirici',
  class_id: class_name,
  class_name,
  scope: scope ?? null,
  teacher_id: teacher_name,
  teacher_name,
})
const d = cizelgeVerisi({
  school: 'Örnek Okul',
  title: 'Deneme',
  type: 'ortaokul',
  date: '2026-11-30',
  note: '',
  oturumlar,
  siniflar: [
    { class_id: '6/B', class_name: '6/B' },
    { class_id: '5/A', class_name: '5/A' },
  ],
  gorevler: [
    G('s', 'deniz ak', '6/B', '10:00–10:35'),
    G('s', 'ayla kara', '6/B', '09:20–10:00'),
    G('s', 'deniz ak', '5/A', '09:20–10:00'),
    G('y', 'ayla kara', '5/A'),
    G('y', 'irmak su', null),
  ],
  printed: new Date('2026-11-29T09:32:00Z'),
})

describe('gözetmen çizelgesi verisi', () => {
  it('bölünen hücre her öğretmeni ayrı parça olarak, saat sırasıyla ve süresiyle verir', () => {
    expect(d.rows.map((r) => r.sinif)).toEqual(['5/A', '6/B'])
    expect(d.rows[1]!.cells[0]).toEqual([
      { ad: 'Ayla Kara', saat: '09:20–10:00', dk: 40 },
      { ad: 'Deniz Ak', saat: '10:00–10:35', dk: 35 },
    ])
    // Bütün oturumu kapsayan görevde saat yazılmaz
    expect(d.rows[0]!.cells[1]).toEqual([{ ad: 'Ayla Kara', saat: null, dk: 80 }])
    expect(d.dinlendirici[1]).toEqual([{ ad: 'İrmak Su', saat: null, dk: 80 }])
  })
  it('oturum adı üst etiket ve ad olarak ayrılır; süre dakikayla', () => {
    expect(d.oturumlar).toEqual([
      { ust: '1. Oturum', ad: 'Sözel', saat: '09:20–10:35', dk: 75 },
      { ust: '', ad: 'Sayısal', saat: '11:00–12:20', dk: 80 },
    ])
  })
  it('öğretmen bazında görevler oturum oturum ve toplam dakikayla; adlar baş harfi büyük', () => {
    expect(d.ogretmenler).toEqual([
      {
        ad: 'Ayla Kara',
        gorevler: [[{ yer: '6/B', saat: '09:20–10:00' }], [{ yer: '5/A', saat: null }]],
        dk: 120,
      },
      {
        ad: 'Deniz Ak',
        gorevler: [
          [
            { yer: '5/A', saat: '09:20–10:00' },
            { yer: '6/B', saat: '10:00–10:35' },
          ],
          [],
        ],
        dk: 75,
      },
      {
        ad: 'İrmak Su',
        gorevler: [[], [{ yer: 'Dinlendirici', saat: null }]],
        dk: 80,
      },
    ])
  })
  it('tarih başlıkta gün ve haftanın günü olarak ikiye ayrılır', () => {
    expect(d.date).toBe('30 Kasım 2026 Pazartesi')
    expect(tarihParcala(d.date)).toEqual(['30 Kasım 2026', 'Pazartesi'])
  })
  it('uzun metin kesilmeden satırlara sarılır', () => {
    const m = (t: string) => t.length * 10
    expect(sar(m, 'Selin Umay Kocaer', 120)).toEqual(['Selin Umay', 'Kocaer'])
    expect(sar(m, 'Kısa', 120)).toEqual(['Kısa'])
    expect(sar(m, 'Çokuzunbirsoyadıdeneme', 100).join('')).toBe('Çokuzunbirsoyadıdeneme')
  })
})
