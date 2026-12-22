import { describe, expect, it } from 'vitest'
import { bildirimGrupla } from './bildirimGrup'
import type { Notification } from './types'

const n = (id: string, created_at: string, type: string | null = 'odev_yeni') => ({ id, text: id, link: {}, read_at: null, created_at, type }) as Notification

describe('bildirim gruplama', () => {
  const l = [
    n('a', '2026-12-22T09:00:00+03:00'),
    n('b', '2026-12-22T08:00:00+03:00', 'mesaj'),
    n('c', '2026-12-22T07:00:00+03:00'),
    n('d', '2026-12-21T22:30:00Z'), // Türkiye saatiyle 22 Aralık 01.30
    n('e', '2026-12-21T12:00:00+03:00'),
    n('f', '2026-12-18T12:00:00+03:00', null),
    n('g', '2025-12-18T12:00:00+03:00'),
  ]
  it('aynı gün aynı tür tek grupta; gün Türkiye saatine göre', () => {
    const g = bildirimGrupla(l, '2026-12-22')
    expect(g.map((x) => x.baslik)).toEqual(['Bugün', 'Dün', '18 Aralık', '18 Aralık 2025'])
    expect(g[0]!.gruplar.map((x) => x.ogeler.map((o) => o.id))).toEqual([['a', 'c', 'd'], ['b']])
    expect(g[2]!.gruplar[0]!.tur).toBe('diger')
  })
  it('hiçbir bildirim kaybolmaz; toplama kapalıyken hepsi ayrı', () => {
    for (const topla of [true, false])
      expect(bildirimGrupla(l, '2026-12-22', topla).flatMap((x) => x.gruplar.flatMap((y) => y.ogeler.map((o) => o.id))).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
    expect(bildirimGrupla(l, '2026-12-22', false)[0]!.gruplar).toHaveLength(4)
  })
})
