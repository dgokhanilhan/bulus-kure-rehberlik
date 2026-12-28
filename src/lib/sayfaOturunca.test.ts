import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EN_GEC, SAKIN, sayfaOturunca } from './sayfaOturunca'

let degis = () => {}
let kapandi = 0
beforeEach(() => {
  vi.useFakeTimers()
  kapandi = 0
  vi.stubGlobal('document', { readyState: 'complete', getElementById: () => ({}), body: {} })
  vi.stubGlobal('MutationObserver', class {
    constructor(f: () => void) { degis = f }
    observe() {}
    disconnect() { kapandi++ }
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('içerik değiştikçe bekler, durulunca bir kez çalışır', () => {
  const f = vi.fn()
  sayfaOturunca(f)
  for (let i = 0; i < 5; i++) {
    vi.advanceTimersByTime(300)
    degis()
  }
  expect(f).not.toHaveBeenCalled()
  vi.advanceTimersByTime(SAKIN + 200)
  expect(f).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(EN_GEC * 2)
  expect(f).toHaveBeenCalledTimes(1)
  expect(kapandi).toBe(1)
})
it('sayfa yüklenmediyse bekler ama en geç sürede çalışır', () => {
  vi.stubGlobal('document', { readyState: 'loading', getElementById: () => null, body: {} })
  const f = vi.fn()
  sayfaOturunca(f)
  vi.advanceTimersByTime(EN_GEC - 200)
  expect(f).not.toHaveBeenCalled()
  vi.advanceTimersByTime(400)
  expect(f).toHaveBeenCalledTimes(1)
})
it('iptal edilince hiç çalışmaz', () => {
  const f = vi.fn()
  sayfaOturunca(f)()
  vi.advanceTimersByTime(EN_GEC * 2)
  expect(f).not.toHaveBeenCalled()
})
