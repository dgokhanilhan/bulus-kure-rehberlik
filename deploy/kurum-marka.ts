// Kuruma göre derleme (VITE_SCHOOL_SLUG): index.html başlık/meta adları, manifest adı, bildirim betiğinin varsayılan başlığı,
// ana ekran simgeleri ve raporlardaki logo. Varsayılan kurumda (bulus-kure) bu eklenti hiç eklenmez: kolej derlemesi birebir aynı kalır.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Alias, Plugin } from 'vite'
import { kurumBul, VARSAYILAN_KURUM, type KurumMarka } from '../src/lib/kurumMarka.ts'

/** Kurumun kendi klasöründen alınan simgeler (public/ altındaki aynı adlı dosyaların yerine geçer). */
export const KURUM_SIMGELERI = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'] as const

const html = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** Değiştirilecek metin bulunamazsa derleme düşer: kaynak değişip eşleşme kaybolursa yanlış adla yayın çıkmasın. */
function degistir(metin: string, eski: string, yeni: string, nerede: string): string {
  if (!metin.includes(eski)) throw new Error(`Kurum derlemesi: ${nerede} içinde "${eski}" bulunamadı (deploy/kurum-marka.ts güncellenmeli).`)
  return metin.split(eski).join(yeni)
}

export function kurumIndexHtml(src: string, k: KurumMarka): string {
  let h = degistir(src, '<title>Buluş Küre Rehberlik &amp; Mentörlük</title>', `<title>${html(k.sekmeBasligi)}</title>`, 'index.html')
  h = degistir(h, '<meta name="apple-mobile-web-app-title" content="Buluş Küre Koleji" />', `<meta name="apple-mobile-web-app-title" content="${html(k.ekranAdi)}" />`, 'index.html')
  h = degistir(h, '<meta name="application-name" content="Buluş Küre Koleji" />', `<meta name="application-name" content="${html(k.ekranAdi)}" />`, 'index.html')
  return degistir(h, '<b>Buluş Küre Koleji</b>', `<b>${html(k.ad)}</b>`, 'index.html')
}

export function kurumManifest(src: string, k: KurumMarka): string {
  const m = JSON.parse(src) as Record<string, unknown>
  for (const a of ['name', 'short_name', 'description']) if (typeof m[a] !== 'string') throw new Error(`manifest.webmanifest: "${a}" yok`)
  m.name = k.uygulamaAdi
  m.short_name = k.ekranAdi
  m.description = `${k.ad} rehberlik ve mentörlük sistemi`
  return JSON.stringify(m, null, 2) + '\n'
}

export function kurumBildirimSw(src: string, k: KurumMarka): string {
  return degistir(src, "d.baslik || 'Buluş Küre Koleji'", `d.baslik || ${JSON.stringify(k.ad)}`, 'bildirim-sw.js')
}

/** Raporlar ve PDF'lerdeki okul logosu (@/assets/okul-logo.jpg) kurumun klasöründe varsa ona yönlenir. */
export function kurumAlias(slug: string | undefined): Alias[] {
  const k = kurumBul(slug)
  if (k.slug === VARSAYILAN_KURUM || !k.simgeKlasoru) return []
  const logo = resolve(k.simgeKlasoru, 'okul-logo.jpg')
  return existsSync(logo) ? [{ find: /^@\/assets\/okul-logo\.jpg/, replacement: logo }] : []
}

export function kurumMarkasi(slug: string | undefined): Plugin[] {
  const k = kurumBul(slug)
  if (k.slug === VARSAYILAN_KURUM) return []
  let outDir = 'dist'
  const simge = (ad: string) => (k.simgeKlasoru ? join(k.simgeKlasoru, ad) : null)
  return [
    {
      name: 'bk-kurum-markasi',
      transformIndexHtml(src) {
        return kurumIndexHtml(src, k)
      },
      // Geliştirme sunucusunda da kurumun manifesti, bildirim betiği ve simgeleri
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const yol = (req.url ?? '').split('?')[0]
          if (yol === '/manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json')
            return res.end(kurumManifest(readFileSync('public/manifest.webmanifest', 'utf8'), k))
          }
          if (yol === '/bildirim-sw.js') {
            res.setHeader('Content-Type', 'text/javascript')
            return res.end(kurumBildirimSw(readFileSync('public/bildirim-sw.js', 'utf8'), k))
          }
          const ad = KURUM_SIMGELERI.find((s) => yol === `/${s}`)
          const dosya = ad && simge(ad)
          if (dosya && existsSync(dosya)) {
            res.setHeader('Content-Type', 'image/png')
            return res.end(readFileSync(dosya))
          }
          next()
        })
      },
    },
    {
      name: 'bk-kurum-markasi-dist',
      apply: 'build',
      configResolved(c) {
        outDir = c.build.outDir
      },
      // public/ kopyalandıktan sonra kurumun dosyaları üstüne yazılır
      closeBundle() {
        const yaz = (ad: string, f: (s: string) => string) => writeFileSync(join(outDir, ad), f(readFileSync(join(outDir, ad), 'utf8')))
        yaz('manifest.webmanifest', (s) => kurumManifest(s, k))
        yaz('bildirim-sw.js', (s) => kurumBildirimSw(s, k))
        for (const ad of KURUM_SIMGELERI) {
          const dosya = simge(ad)
          if (dosya && existsSync(dosya)) copyFileSync(dosya, join(outDir, ad))
        }
        console.log(`kurum derlemesi: ${k.ad} (${k.slug})`)
      },
    },
  ]
}
