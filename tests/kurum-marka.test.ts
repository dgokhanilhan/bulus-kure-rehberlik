// Kuruma göre derleme (VITE_SCHOOL_SLUG): kolej derlemesi eskisiyle aynı kalır, kurs derlemesi kendi adını ve simgesini taşır.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { kurumBul, KURUMLAR, kurumUyusmazligi, VARSAYILAN_KURUM } from '../src/lib/kurumMarka'
import { KURUM_SIMGELERI, kurumAlias, kurumBildirimSw, kurumIndexHtml, kurumManifest, kurumMarkasi } from '../deploy/kurum-marka'

const html = readFileSync('index.html', 'utf8')
const manifest = readFileSync('public/manifest.webmanifest', 'utf8')
const sw = readFileSync('public/bildirim-sw.js', 'utf8')
const kurs = KURUMLAR['kure-kurs']!

function pngSize(file: string) {
  const b = readFileSync(file)
  expect(b.subarray(1, 4).toString('latin1')).toBe('PNG')
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`
}

describe('kurum markası', () => {
  it('slug yoksa ya da boşsa Buluş Küre Koleji; bilinmeyen slug derlemeyi düşürür', () => {
    expect(kurumBul(undefined).slug).toBe(VARSAYILAN_KURUM)
    expect(kurumBul('').slug).toBe(VARSAYILAN_KURUM)
    expect(() => kurumBul('yok-boyle-kurum')).toThrow(/Bilinmeyen kurum/)
  })

  it('kolejin değerleri eski sabit metinlerle birebir aynı', () => {
    const k = kurumBul('bulus-kure')
    expect(k.ad).toBe('Buluş Küre Koleji')
    expect(k.kisaAd).toBe('Buluş Küre')
    expect(k.alanAdi).toBe('buluskurementor.com')
    expect(k.adIyelik).toBe('Buluş Küre Koleji’nin')
    expect(k.kvkkEposta).toBe('kurebulus74@gmail.com')
    // index.html ve manifest'teki kolej adları kaynaktaki dosyayla aynı (kolejde bu dosyalara dokunulmaz)
    const m = JSON.parse(manifest)
    expect(m.name).toBe(k.uygulamaAdi)
    expect(m.short_name).toBe(k.ekranAdi)
    expect(html).toContain(`<title>${k.sekmeBasligi.replace('&', '&amp;')}</title>`)
    expect(html).toContain(`<meta name="apple-mobile-web-app-title" content="${k.ekranAdi}" />`)
  })

  it('kolej derlemesinde eklenti ve logo yönlendirmesi hiç eklenmez (çıktı değişmez)', () => {
    for (const s of [undefined, '', 'bulus-kure']) {
      expect(kurumMarkasi(s)).toEqual([])
      expect(kurumAlias(s)).toEqual([])
    }
  })

  it('kurs: index.html başlığı, ana ekran adı ve açılış iskeleti kursun adını taşır', () => {
    const h = kurumIndexHtml(html, kurs)
    expect(h).not.toContain('Buluş Küre')
    expect(h).toContain('<title>Küre Kurs Rehberlik &amp; Mentörlük</title>')
    expect(h).toContain('<meta name="apple-mobile-web-app-title" content="Küre Kurs" />')
    expect(h).toContain('<meta name="application-name" content="Küre Kurs" />')
    expect(h).toContain('<b>Küre Özel Öğretim Kursu</b>')
  })

  it('kurs: manifest adı (iPhone bildirimindeki "… kaynaklı" satırı) ve bildirim varsayılan başlığı', () => {
    const m = JSON.parse(kurumManifest(manifest, kurs))
    expect(m.name).toBe('Küre Kurs Mentörlük Sistemi')
    expect(m.short_name).toBe('Küre Kurs')
    expect(m.description).toContain('Küre Özel Öğretim Kursu')
    expect(m.icons).toEqual(JSON.parse(manifest).icons)
    const s = kurumBildirimSw(sw, kurs)
    expect(s).toContain('d.baslik || "Küre Özel Öğretim Kursu"')
    expect(s).not.toContain('Buluş Küre')
  })

  it('kurs: kendi simgeleri ve rapor logosu var, boyutları kolejinkiyle aynı', () => {
    const dir = kurs.simgeKlasoru!
    for (const ad of KURUM_SIMGELERI) {
      expect(existsSync(join(dir, ad)), ad).toBe(true)
      expect(pngSize(join(dir, ad))).toBe(pngSize(join('public', ad)))
    }
    expect(existsSync(join(dir, 'okul-logo.jpg'))).toBe(true)
    const [alias] = kurumAlias('kure-kurs')
    expect(String(alias!.find)).toContain('okul-logo')
    expect(alias!.replacement).toMatch(/kure-kurs[\\/]okul-logo\.jpg$/)
  })

  it('kaynak değişip eşleşme kaybolursa kurs derlemesi düşer (yanlış adla yayın çıkmaz)', () => {
    expect(() => kurumIndexHtml(html.replace('<title>', '<title>X'), kurs)).toThrow(/bulunamadı/)
    expect(() => kurumBildirimSw('showNotification(d.baslik)', kurs)).toThrow(/bulunamadı/)
  })
})

describe('Başka kurumun hesabıyla giriş', () => {
  it('aynı kurum ya da okunamayan kurum uyarı vermez', () => {
    expect(kurumUyusmazligi('bulus-kure', 'bulus-kure')).toBeNull()
    expect(kurumUyusmazligi(null, 'kure-kurs')).toBeNull()
    expect(kurumUyusmazligi(undefined, 'bulus-kure')).toBeNull()
    expect(kurumUyusmazligi('', 'bulus-kure')).toBeNull()
  })
  it('kolej hesabı kurs adresinde, kurs hesabı kolej adresinde uyarı alır', () => {
    expect(kurumUyusmazligi('bulus-kure', 'kure-kurs')).toEqual({ slug: 'bulus-kure', marka: KURUMLAR['bulus-kure'] })
    expect(kurumUyusmazligi('kure-kurs', 'bulus-kure')?.marka?.alanAdi).toBe('kurs.buluskurementor.com')
  })
  it('listede olmayan kurum adsız uyarı alır', () => {
    expect(kurumUyusmazligi('baska-okul', 'bulus-kure')).toEqual({ slug: 'baska-okul', marka: null })
    expect(kurumUyusmazligi('__proto__', 'bulus-kure')).toEqual({ slug: '__proto__', marka: null })
  })
})
