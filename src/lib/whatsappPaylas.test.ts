// WhatsApp paylaşımı: iPhone'da dosya + metin verilince PDF iki kez gidiyordu; iOS'ta yalnız dosya paylaşılır.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { iosMu, whatsappPaylas } from './paylas'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'

function telefon(userAgent: string, share: (d: ShareData) => Promise<void>, extra: Record<string, unknown> = {}) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: 5, platform: '', share, canShare: () => true, ...extra })
}
afterEach(() => vi.unstubAllGlobals())

describe('iosMu', () => {
  it('iPhone, iPad (masaüstü kimliğiyle de) iOS; Android ve masaüstü değil', () => {
    expect(iosMu({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe(true)
    expect(iosMu({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5, platform: 'MacIntel' })).toBe(true)
    expect(iosMu({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0, platform: 'MacIntel' })).toBe(false)
    expect(iosMu({ userAgent: ANDROID, maxTouchPoints: 5 })).toBe(false)
  })
})

describe('whatsappPaylas', () => {
  const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' })

  it('iPhone: paylaşım menüsüne yalnız tek dosya gider (metin yok)', async () => {
    const share = vi.fn(async (_d: ShareData) => {})
    telefon(IPHONE, share)
    expect(await whatsappPaylas(blob, 'Veli-Raporu.pdf', 'Buluş Küre Koleji · rapor')).toBe('paylasildi')
    expect(share).toHaveBeenCalledTimes(1)
    const d = share.mock.calls[0]![0]
    expect(d.files).toHaveLength(1)
    expect(d.files![0]!.name).toBe('Veli-Raporu.pdf')
    expect(d.text).toBeUndefined()
  })

  it('Android: dosya ve açıklama metni birlikte, bir kez', async () => {
    const share = vi.fn(async (_d: ShareData) => {})
    telefon(ANDROID, share)
    expect(await whatsappPaylas(blob, 'Veli-Raporu.pdf', 'Buluş Küre Koleji · rapor')).toBe('paylasildi')
    expect(share).toHaveBeenCalledTimes(1)
    expect(share.mock.calls[0]![0]).toMatchObject({ text: 'Buluş Küre Koleji · rapor' })
    expect(share.mock.calls[0]![0].files).toHaveLength(1)
  })

  it('paylaşım menüsü açıkken ikinci çağrı yeni paylaşım başlatmaz; kapanınca yeniden paylaşılabilir', async () => {
    let bitir: () => void = () => {}
    const share = vi.fn((_d: ShareData) => new Promise<void>((res) => (bitir = res)))
    telefon(IPHONE, share)
    const ilk = whatsappPaylas(blob, 'a.pdf', 'x')
    expect(await whatsappPaylas(blob, 'a.pdf', 'x')).toBe('iptal')
    bitir()
    expect(await ilk).toBe('paylasildi')
    expect(share).toHaveBeenCalledTimes(1)
    const ikinci = whatsappPaylas(blob, 'a.pdf', 'x')
    bitir()
    expect(await ikinci).toBe('paylasildi')
    expect(share).toHaveBeenCalledTimes(2)
  })

  it('kullanıcı vazgeçerse iptal, dokunuş isterse izin döner', async () => {
    telefon(IPHONE, async () => {
      throw new DOMException('x', 'AbortError')
    })
    expect(await whatsappPaylas(blob, 'a.pdf', 'x')).toBe('iptal')
    telefon(IPHONE, async () => {
      throw new DOMException('x', 'NotAllowedError')
    })
    expect(await whatsappPaylas(blob, 'a.pdf', 'x')).toBe('izin')
  })
})
