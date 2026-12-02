// Kurumun logosundan ana ekran simgeleri ve rapor logosu (deploy/kurum-marka.ts bunları kurum derlemesinde kullanır).
// Kullanım: node scripts/kurum-simge.mjs deploy/kurum/kure-kurs
// Kaynak: <klasör>/kaynak/logo-kaynak.png; yuvarlak rozet (merkez ve yarıçaplar aşağıda) kırpılıp beyaz zemine konur.
// Daha yüksek çözünürlüklü logo gelirse kaynağı değiştir, ROZET değerlerini güncelle ve betiği yeniden çalıştır.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const klasor = process.argv[2]
if (!klasor) throw new Error('Klasör ver: node scripts/kurum-simge.mjs deploy/kurum/kure-kurs')
// Küre Kurs kaynağında rozetin dış beyaz halkası (piksel): yatayda 27–211, dikeyde 10–189
const ROZET = { cx: 119.25, cy: 99.5, rx: 92.5, ry: 90 }
const kaynak = 'data:image/png;base64,' + readFileSync(join(klasor, 'kaynak', 'logo-kaynak.png')).toString('base64')

const b = await chromium.launch()
const p = await b.newPage()
for (const [ad, px, olcek, tur] of [
  ['icon-192.png', 192, 0.96, 'image/png'], ['icon-512.png', 512, 0.96, 'image/png'], ['icon-maskable-512.png', 512, 0.78, 'image/png'],
  ['apple-touch-icon.png', 180, 0.9, 'image/png'], ['okul-logo.jpg', 447, 1, 'image/jpeg'],
]) {
  const veri = await p.evaluate(async ({ kaynak, px, olcek, tur, R }) => {
    const img = new Image(); img.src = kaynak; await img.decode()
    const c = document.createElement('canvas'); c.width = px; c.height = px
    const x = c.getContext('2d')
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, px, px)
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
    const cap = (px * olcek) / 2
    x.save(); x.beginPath(); x.arc(px / 2, px / 2, cap, 0, Math.PI * 2); x.clip()
    // rozetin çevresindeki zemin dışarıda kalır; hafif basık elips daireye oturtulur
    x.drawImage(img, R.cx - R.rx, R.cy - R.ry, R.rx * 2, R.ry * 2, px / 2 - cap, px / 2 - cap, cap * 2, cap * 2)
    x.restore()
    return c.toDataURL(tur, 0.92)
  }, { kaynak, px, olcek, tur, R: ROZET })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(join(klasor, ad), Buffer.from(veri.split(',')[1], 'base64'))
}
await b.close()
