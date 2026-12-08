import { describe, expect, it } from 'vitest'
import { MODULE_DEFAULTS, menuGruplari, navItems } from './roles'

const basliklar = (r: 'veli' | 'ogrenci', mods = MODULE_DEFAULTS) => menuGruplari(navItems(r, mods), r).map((g) => g.bas.label)
const hepsi = (r: 'veli' | 'ogrenci', mods = MODULE_DEFAULTS) => menuGruplari(navItems(r, mods), r).flatMap((g) => g.uyeler.map((u) => u.id))

describe('veli / öğrenci menü grupları (S44)', () => {
  it('veli menüsü: Raporlar, Takvim, Etüt doğrudan menüde; eski sayfaların hepsine grup içinden ulaşılır', () => {
    expect(basliklar('veli')).toEqual(['Ana sayfa', 'LGS özeti', 'Ödevler', 'Okul', 'Raporlar', 'Takvim', 'Etüt', 'Duyurular', 'İletişim'])
    expect(new Set(hepsi('veli'))).toEqual(new Set(navItems('veli').map((n) => n.id)))
  })
  it('öğrencide İletişim yok: son grup Görüşmeler', () => {
    expect(basliklar('ogrenci')).toEqual(['Ana sayfa', 'LGS özeti', 'Ödevler', 'Okul', 'Raporlar', 'Takvim', 'Etüt', 'Duyurular', 'Görüşmeler'])
    expect(new Set(hepsi('ogrenci'))).toEqual(new Set(navItems('ogrenci').map((n) => n.id)))
  })
  it('modül kapanınca grubun ilk açık sayfası baş olur; hiçbir sayfa kaybolmaz', () => {
    const mods = { ...MODULE_DEFAULTS, yoklama: false, ders_programi: false, yemek: false, mesaj: false }
    expect(basliklar('veli', mods)).toContain('Takvim')
    expect(basliklar('veli', mods)).toContain('Görüşmeler')
    expect(new Set(hepsi('veli', mods))).toEqual(new Set(navItems('veli', mods).map((n) => n.id)))
  })
  it('öğretmen ve yönetici menüsü değişmez', () => {
    for (const r of ['admin', 'rehber', 'brans'] as const) expect(menuGruplari(navItems(r), r).map((g) => g.bas)).toEqual(navItems(r))
  })
})
