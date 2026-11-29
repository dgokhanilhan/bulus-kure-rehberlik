import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GUVEN_MS, YONETICI_SURE_MS, guvenKaydet, guvenOku, guvenSil, oturumKarari } from './guvenilirCihaz'

const now = Date.UTC(2026, 10, 29, 12)
const saat = 3600_000

describe('oturumKarari', () => {
  it('güvenilmeyen cihazda yönetici oturumu kod doğrulamasından 8 saat sonra kapanır', () => {
    const base = { yonetici: true, guven: null, girisAt: null, now }
    expect(oturumKarari({ ...base, mfaAt: now - YONETICI_SURE_MS + 60_000 })).toEqual({ kapat: false })
    expect(oturumKarari({ ...base, mfaAt: now - YONETICI_SURE_MS - 60_000 })).toEqual({ kapat: true, neden: 'yonetici' })
  })

  it('kod zamanı okunamazsa son giriş zamanı kullanılır', () => {
    expect(oturumKarari({ yonetici: true, guven: null, mfaAt: null, girisAt: now - 9 * saat, now })).toEqual({ kapat: true, neden: 'yonetici' })
    expect(oturumKarari({ yonetici: true, guven: null, mfaAt: null, girisAt: null, now })).toEqual({ kapat: false })
  })

  it('güvenilen cihazda yönetici oturumu 30 gün açık kalır, süre dolunca kapanır', () => {
    const guven = { uid: 'u', until: now + saat }
    expect(oturumKarari({ yonetici: true, guven, mfaAt: now - 29 * 24 * saat, girisAt: null, now })).toEqual({ kapat: false })
    expect(oturumKarari({ yonetici: true, guven, mfaAt: null, girisAt: null, now: now + 2 * saat })).toEqual({ kapat: true, neden: 'guven' })
  })

  it('yönetici olmayan hesapta güven yoksa kural değişmez (oturum kapanmaz)', () => {
    expect(oturumKarari({ yonetici: false, guven: null, mfaAt: now - 100 * saat, girisAt: now - 100 * saat, now })).toEqual({ kapat: false })
  })

  it('güven süresi dolan öğretmen/veli cihazında da oturum kapanır (yeniden kod sorulur)', () => {
    expect(oturumKarari({ yonetici: false, guven: { uid: 'u', until: now - 1 }, mfaAt: null, girisAt: null, now })).toEqual({ kapat: true, neden: 'guven' })
  })
})

describe('güven kaydı', () => {
  beforeEach(() => {
    // Birim testleri Node ortamında: tarayıcı deposunun yerine bellekte basit bir depo
    const m = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) })
    guvenSil()
  })

  it('süre son kod doğrulamasından sayılır, ileri uzatılamaz', () => {
    expect(guvenKaydet('u', now - 5 * saat, now)).toBe(now - 5 * saat + GUVEN_MS)
    expect(guvenKaydet('u', null, now)).toBe(now + GUVEN_MS)
    // Gelecek tarihli kod zamanı (saat kayması) süreyi uzatmaz
    expect(guvenKaydet('u', now + 10 * saat, now)).toBe(now + GUVEN_MS)
  })

  it('kayıt yalnız aynı kullanıcı için okunur; silinince yok', () => {
    guvenKaydet('u', null, now)
    expect(guvenOku('u')).toEqual({ uid: 'u', until: now + GUVEN_MS })
    expect(guvenOku('baska')).toBeNull()
    guvenSil()
    expect(guvenOku('u')).toBeNull()
  })
})
