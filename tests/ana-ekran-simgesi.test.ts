// Ana ekrana ekle (iPhone Safari, Android Chrome): okul logosu simgesi, uygulama adı ve token renkleri.
// Manifest ya da apple-touch-icon eksikse telefon ana ekranında logo yerine sayfa görüntüsü / harf simgesi çıkar.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const pub = (p: string) => join('public', p.replace(/^\//, ''))
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
const html = readFileSync('index.html', 'utf8')
const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8'))
const paper = tokens.color.tokens.find((t: { name: string }) => t.name === 'paper').value as { light: string; dark: string }

/** PNG başlığından (IHDR) genişlik × yükseklik. */
function pngSize(file: string) {
  const b = readFileSync(file)
  expect(b.subarray(1, 4).toString('latin1')).toBe('PNG')
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`
}

describe('ana ekran simgesi', () => {
  it('manifest: resmi ad, kısa ad, tek başına açılış, token renkleri', () => {
    expect(manifest.name).toBe('Buluş Küre Mentörlük Sistemi')
    expect(manifest.short_name).toBe('Buluş Küre Koleji')
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/')
    expect(manifest.lang).toBe('tr')
    expect(manifest.theme_color).toBe(paper.light)
    expect(manifest.background_color).toBe(paper.light)
  })

  it('manifest simgeleri var ve boyutları doğru (192, 512, maskable 512)', () => {
    const icons = manifest.icons as { src: string; sizes: string; type: string; purpose: string }[]
    for (const want of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']])
      expect(icons.some((i) => i.sizes === want[0] && i.purpose === want[1])).toBe(true)
    for (const i of icons) {
      expect(i.type).toBe('image/png')
      expect(existsSync(pub(i.src)), i.src).toBe(true)
      expect(pngSize(pub(i.src))).toBe(i.sizes)
    }
  })

  it('index.html: manifest, apple-touch-icon (180), uygulama adı ve tema rengi', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
    const touch = /<link rel="apple-touch-icon" sizes="180x180" href="([^"]+)"/.exec(html)?.[1]
    expect(touch).toBe('/apple-touch-icon.png')
    expect(pngSize(pub(touch!))).toBe('180x180')
    expect(html).toContain(`<meta name="apple-mobile-web-app-title" content="${manifest.short_name}" />`)
    expect(html).toContain(`<meta name="theme-color" content="${paper.light}" media="(prefers-color-scheme: light)" />`)
    expect(html).toContain(`<meta name="theme-color" content="${paper.dark}" media="(prefers-color-scheme: dark)" />`)
  })
})
