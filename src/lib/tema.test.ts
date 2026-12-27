import { describe, expect, it } from 'vitest'
import { ESKI_TEMA, TEMALAR, VARSAYILAN_TEMA, temaGecerli } from './tema'

describe('tema', () => {
  it('bilinmeyen ya da boş tema varsayılana (Buluş Küre) döner', () => {
    expect(VARSAYILAN_TEMA).toBe('buluskure')
    expect(temaGecerli(null)).toBe('buluskure')
    expect(temaGecerli('')).toBe('buluskure')
    expect(temaGecerli('silinmis-tema')).toBe('buluskure')
    expect(temaGecerli('gece')).toBe('gece')
  })
  it('14 tema var; kaldırılan temayı seçmiş kişi en yakın temaya geçer (koyu → koyu)', () => {
    expect(TEMALAR.map((t) => t.id)).toEqual(['buluskure', 'defter', 'gece', 'uzay', 'sakura', 'bogaz', 'cam', 'buyucu', 'yuzuk', 'blok', 'sarikirmizi', 'sarilacivert', 'siyahbeyaz', 'bordomavi'])
    expect(temaGecerli('neon')).toBe('gece')
    expect(temaGecerli('noir')).toBe('gece')
    expect(temaGecerli('sakura')).toBe('sakura')
    expect(temaGecerli('kutup')).toBe('buluskure')
    for (const hedef of Object.values(ESKI_TEMA)) expect(TEMALAR.some((t) => t.id === hedef)).toBe(true)
    for (const eski of Object.keys(ESKI_TEMA)) expect(TEMALAR.some((t) => t.id === eski)).toBe(false)
  })
  it('kimlikler benzersiz ve veritabanı biçimine uyar; ilk tema varsayılan', () => {
    const ids = TEMALAR.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z]{2,20}$/)
    expect(ids[0]).toBe(VARSAYILAN_TEMA)
  })
  it('her tema için CSS tanımı var (varsayılan hariç)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/styles/temalar.css', 'utf8')
    for (const t of TEMALAR.filter((t) => t.id !== VARSAYILAN_TEMA)) expect(css).toContain(`[data-skin="${t.id}"] {`)
  })
  it('süs dosyaları yalnız kendi temasını etkiler, ana pakete girmez ve seçilince yüklenir', async () => {
    const { existsSync, readFileSync, readdirSync } = await import('node:fs')
    const kod = readFileSync('src/lib/tema.ts', 'utf8'), ana = readFileSync('src/styles/app.css', 'utf8') + readFileSync('src/styles/temalar.css', 'utf8')
    expect(ana).not.toMatch(/tema\/[a-z]+\.css|assets\/tema/)
    for (const dosya of readdirSync('src/styles/tema')) {
      const id = dosya.replace('.css', ''), css = readFileSync(`src/styles/tema/${dosya}`, 'utf8').replace(/\/\*.*?\*\//gs, '')
      expect(TEMALAR.some((t) => t.id === id), dosya).toBe(true)
      expect(kod).toContain(`import('../styles/tema/${dosya}')`)
      // Her seçici temanın özniteliğiyle başlar
      for (const m of css.replace(/url\("[^"]*"\)/g, '').matchAll(/([^{}]+)\{/g)) {
        const secici = m[1]!.trim()
        if (!secici.startsWith('@')) for (const s of secici.split(/,(?=:)/)) expect(s, dosya).toContain(`[data-skin="${id}"]`)
      }
      for (const m of css.matchAll(/url\("\.\.\/\.\.\/([^"]+)"\)/g)) expect(existsSync(`src/${m[1]}`), m[1]).toBe(true)
    }
  })
})
