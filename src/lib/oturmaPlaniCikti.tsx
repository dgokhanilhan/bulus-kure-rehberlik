// Deneme oturma planı çıktısı: A4 yatay sayfa canvas'a çizilir; görsel PNG olarak, PDF'te her sınıf bir sayfa olarak iner.
// Yalnız "Görsel indir" / "PDF indir"e basılınca yüklenir. Veri: oturmaPlani.ts.
import { Document, Image, Page, pdf } from '@react-pdf/renderer'
import logo from '@/assets/okul-logo.jpg?url'
import { alfabetik, type Kitapcik, type OturmaPlani } from './oturmaPlani'

export interface OturmaBilgi {
  okul: string
  deneme: string
  /** YYYY-MM-DD */
  tarih: string
  logo?: boolean
}

const W = 1123 // A4 yatay, CSS px
const H = 794
const K = 2.5 // çözünürlük çarpanı (yazdırmada keskin)
const C = {
  ink: '#1b2a2f',
  ink2: '#3b4a50',
  muted: '#56636a',
  line: '#e3ddd0',
  sunken: '#ece6d9',
  primary: '#1f5f5b',
  primarySoft: '#e1eeeb',
  signal: '#b5541a',
  signalSoft: '#fbe9da',
  gold: '#e7c57a',
}
const KIT: Record<Kitapcik, string> = { A: C.primary, B: C.signal }
const SANS = '"IBM Plex Sans", system-ui, sans-serif'
const SERIF = 'Fraunces, Georgia, serif'
const f = (px: number, w = 400, aile = SANS) => `${w} ${px}px ${aile}`

export function tarihUzun(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

/** Yazıyı genişliğe sığdırır: önce yazı küçülür (en az min), yine sığmazsa sonu "…" ile kısalır. */
function sigdir(g: CanvasRenderingContext2D, t: string, maxW: number, px: number, w: number, min: number, aile = SANS): number {
  let s = px
  g.font = f(s, w, aile)
  while (s > min && g.measureText(t).width > maxW) g.font = f((s -= 0.5), w, aile)
  return s
}
function yaz(g: CanvasRenderingContext2D, t: string, x: number, y: number, maxW: number) {
  if (g.measureText(t).width <= maxW) return g.fillText(t, x, y)
  let k = t
  while (k.length > 1 && g.measureText(`${k}…`).width > maxW) k = k.slice(0, -1)
  g.fillText(`${k}…`, x, y)
}

let logoImg: Promise<HTMLImageElement | null> | null = null
const logoYukle = () =>
  (logoImg ??= new Promise((res) => {
    const i = new window.Image()
    i.onload = () => res(i)
    i.onerror = () => res(null)
    i.src = logo
  }))

async function ciz(p: OturmaPlani, b: OturmaBilgi): Promise<HTMLCanvasElement> {
  await Promise.all(
    [f(16, 400), f(16, 500), f(16, 600), f(16, 600, SERIF)].map((x) => document.fonts?.load(x, 'ÇĞİÖŞÜçğıöşü Aa0').catch(() => null)),
  ).catch(() => null)
  const cv = document.createElement('canvas')
  cv.width = W * K
  cv.height = H * K
  const g = cv.getContext('2d')!
  g.scale(K, K)
  g.textBaseline = 'alphabetic'

  // Zemin: beyaz, köşelerde yumuşak renk
  g.fillStyle = '#fff'
  g.fillRect(0, 0, W, H)
  for (const [x, y, r, c] of [
    [W, 0, 520, 'rgba(225,238,235,.9)'],
    [0, H, 420, 'rgba(251,243,226,.9)'],
  ] as const) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, c)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, W, H)
  }

  // Başlık
  const L = 40
  let tx = L
  const img = b.logo === false ? null : await logoYukle()
  if (img) {
    g.save()
    g.beginPath()
    g.arc(L + 28, 62, 28, 0, Math.PI * 2)
    g.clip()
    g.drawImage(img, L, 34, 56, 56)
    g.restore()
    g.strokeStyle = C.gold
    g.lineWidth = 2
    g.beginPath()
    g.arc(L + 28, 62, 29, 0, Math.PI * 2)
    g.stroke()
    tx = L + 72
  }
  // Sağdaki sınıf rozeti (genişliği başlığın sınırını belirler)
  const ogrSay = p.koltuklar.flat().filter(Boolean).length
  g.font = f(34, 600, SERIF)
  const sw = g.measureText(p.sinif).width
  const alt1 = `${ogrSay} öğrenci`
  const alt2 = `${p.sutun} sütun · ${p.satir} sıra`
  g.font = f(13, 500)
  const aw = Math.max(g.measureText(alt1).width, g.measureText(alt2).width)
  const bw = 20 + sw + 14 + aw + 20
  const bx = W - 40 - bw
  g.fillStyle = C.primary
  rr(g, bx, 36, bw, 60, 18)
  g.fill()
  g.fillStyle = '#fff'
  g.font = f(34, 600, SERIF)
  g.fillText(p.sinif, bx + 20, 78)
  g.font = f(13, 500)
  g.globalAlpha = 0.9
  g.fillText(alt1, bx + 20 + sw + 14, 62)
  g.fillText(alt2, bx + 20 + sw + 14, 80)
  g.globalAlpha = 1

  const baslikW = bx - 24 - tx
  g.fillStyle = C.muted
  g.font = f(12.5, 600)
  g.letterSpacing = '1px'
  yaz(g, `${b.okul.toLocaleUpperCase('tr')} · DENEME OTURMA PLANI`, tx, 50, baslikW)
  g.letterSpacing = '0px'
  g.fillStyle = C.primary
  sigdir(g, b.deneme, baslikW, 30, 600, 20, SERIF)
  yaz(g, b.deneme, tx, 86, baslikW)
  g.fillStyle = C.muted
  g.font = f(14, 600)
  yaz(g, tarihUzun(b.tarih), tx, 110, baslikW)

  // Gövde: solda sınıf, sağda liste
  const top = 136
  const bottom = H - 66
  const listW = 252
  const sx = L
  const sR = W - 40 - listW - 26
  const sW = sR - sx
  g.fillStyle = 'rgba(255,255,255,.82)'
  rr(g, sx, top, sW, bottom - top, 22)
  g.fill()
  g.strokeStyle = C.line
  g.lineWidth = 1.5
  g.stroke()

  // Tahta ve öğretmen masası
  const tw = Math.min(460, sW * 0.6)
  g.fillStyle = C.ink
  rr(g, sx + (sW - tw) / 2, top + 16, tw, 30, 10)
  g.fill()
  g.fillStyle = '#f6f3ec'
  g.font = f(12, 600)
  g.letterSpacing = '6px'
  g.textAlign = 'center'
  g.fillText('TAHTA', sx + sW / 2 + 3, top + 36)
  g.letterSpacing = '0px'
  g.textAlign = 'left'
  g.font = f(12, 600)
  const om = 'Öğretmen masası'
  const ow = g.measureText(om).width + 22
  g.fillStyle = '#f6f3ec'
  rr(g, sR - 22 - ow, top + 56, ow, 26, 8)
  g.fill()
  g.strokeStyle = '#c5dcd7'
  g.stroke()
  g.fillStyle = C.muted
  g.fillText(om, sR - 22 - ow + 11, top + 73)

  // Sıralar (tekli)
  const gx0 = sx + 26
  const gw = sW - 52
  const gy0 = top + 96
  const gh = bottom - 20 - gy0
  const gapX = p.sutun <= 3 ? 48 : p.sutun === 4 ? 32 : 20
  const gapY = 14
  const dw = (gw - gapX * (p.sutun - 1)) / p.sutun
  const dh = Math.min(96, (gh - gapY * (p.satir - 1)) / Math.max(1, p.satir))
  // Ön sıralar tahtaya yakın başlar; az sırada boşluk altta kalır
  const yBas = gy0 + Math.min(24, (gh - (dh * p.satir + gapY * (p.satir - 1))) / 2)
  const rozet = Math.max(9, Math.min(12, dh / 6.5))
  // Kitapçık rozeti kartın üst şeridinde; ad-soyad altında tam genişlikte. Bütün kartlarda aynı yazı boyu:
  // en uzun ada göre küçülür, yine sığmazsa yalnız o ad kısaltılır.
  const kitapcikli = p.koltuklar.some((r) => r.some((k) => k?.kitapcik))
  const ustBos = kitapcikli ? 10 + rozet * 2 + 2 : 6
  const maxW = dw - 20
  const dolu = p.koltuklar.flat().filter((k): k is NonNullable<typeof k> => !!k)
  const enKucuk = (ts: string[], px: number, w: number, min: number) => Math.min(px, ...ts.map((t) => (t ? sigdir(g, t, maxW, px, w, min) : px)))
  const alanH = dh - ustBos - 6
  const adPx = enKucuk(dolu.map((k) => k.ad), Math.min(17, alanH / 2.3), 600, 10)
  const soyPx = enKucuk(dolu.map((k) => k.soyad.toLocaleUpperCase('tr')), Math.min(14, alanH / 2.8), 500, 9)
  p.koltuklar.forEach((row, r) =>
    row.forEach((k, c) => {
      const x = gx0 + c * (dw + gapX)
      const y = yBas + r * (dh + gapY)
      if (!k) {
        g.setLineDash([5, 4])
        g.strokeStyle = '#cfc6b4'
        g.lineWidth = 1.2
        rr(g, x, y, dw, dh, 12)
        g.stroke()
        g.setLineDash([])
        return
      }
      const renk = k.kitapcik ? KIT[k.kitapcik] : C.primary
      g.save()
      g.shadowColor = 'rgba(27,42,47,.12)'
      g.shadowBlur = 10
      g.shadowOffsetY = 3
      g.fillStyle = '#fff'
      rr(g, x, y, dw, dh, 12)
      g.fill()
      g.restore()
      g.save()
      rr(g, x, y, dw, dh, 12)
      g.clip()
      g.fillStyle = renk
      g.fillRect(x, y, dw, 5)
      g.restore()
      g.strokeStyle = C.line
      g.lineWidth = 1
      rr(g, x, y, dw, dh, 12)
      g.stroke()
      // Kitapçık rozeti (sol üst)
      if (k.kitapcik) {
        g.fillStyle = renk
        g.beginPath()
        g.arc(x + 8 + rozet, y + 10 + rozet, rozet, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#fff'
        g.font = f(rozet * 1.15, 600)
        g.textAlign = 'center'
        g.fillText(k.kitapcik, x + 8 + rozet, y + 10 + rozet * 1.42)
        g.textAlign = 'left'
      }
      const soy = k.soyad.toLocaleUpperCase('tr')
      const blok = adPx + (soy ? soyPx + 5 : 0)
      const yb = y + ustBos + (dh - ustBos - 6 - blok) / 2 + adPx * 0.82
      g.textAlign = 'center'
      g.fillStyle = C.ink
      g.font = f(adPx, 600)
      yaz(g, k.ad, x + dw / 2, yb, maxW)
      if (soy) {
        g.fillStyle = C.ink2
        g.font = f(soyPx, 500)
        g.letterSpacing = '0.4px'
        yaz(g, soy, x + dw / 2, yb + soyPx + 5, maxW)
        g.letterSpacing = '0px'
      }
      g.textAlign = 'left'
    }),
  )

  // Sağ liste: kim hangi kitapçık
  const lx = W - 40 - listW
  const liste = alfabetik(p)
  g.fillStyle = C.muted
  g.font = f(12.5, 600)
  g.letterSpacing = '1px'
  g.fillText(kitapcikli ? 'KİM HANGİ KİTAPÇIK?' : 'ÖĞRENCİ LİSTESİ', lx + 2, top + 12)
  g.letterSpacing = '0px'
  const ly0 = top + 26
  const lejH = kitapcikli ? 58 : 0
  const satH = Math.min(30, (bottom - ly0 - lejH - 16) / Math.max(1, liste.length))
  const kutuH = satH * liste.length + 12
  g.fillStyle = 'rgba(255,255,255,.82)'
  rr(g, lx, ly0, listW, kutuH, 16)
  g.fill()
  g.strokeStyle = C.line
  g.lineWidth = 1.5
  g.stroke()
  const lPx = Math.max(8.5, Math.min(13.5, satH * 0.48))
  liste.forEach((k, i) => {
    const y = ly0 + 6 + i * satH
    if (i) {
      g.strokeStyle = '#f0ebe0'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(lx + 12, y)
      g.lineTo(lx + listW - 12, y)
      g.stroke()
    }
    g.fillStyle = C.ink
    g.font = f(lPx, 500)
    yaz(g, `${k.ad} ${k.soyad}`.trim(), lx + 14, y + satH / 2 + lPx * 0.36, listW - 28 - (k.kitapcik ? 40 : 0))
    if (k.kitapcik) {
      const ph = Math.min(20, satH - 6)
      const pw = 30
      const px = lx + listW - 14 - pw
      g.fillStyle = k.kitapcik === 'A' ? C.primarySoft : C.signalSoft
      rr(g, px, y + (satH - ph) / 2, pw, ph, 6)
      g.fill()
      g.fillStyle = KIT[k.kitapcik]
      g.font = f(Math.min(12, ph * 0.62), 600)
      g.textAlign = 'center'
      g.fillText(k.kitapcik, px + pw / 2, y + satH / 2 + ph * 0.22)
      g.textAlign = 'left'
    }
  })
  if (kitapcikli) {
    let y = ly0 + kutuH + 22
    let x = lx + 2
    for (const kk of ['A', 'B'] as const) {
      g.fillStyle = KIT[kk]
      rr(g, x, y - 10, 12, 12, 3)
      g.fill()
      g.fillStyle = C.muted
      g.font = f(12, 500)
      g.fillText(`${kk} kitapçığı`, x + 18, y)
      x += 110
    }
    y += 20
    g.font = f(11.5, 400)
    yaz(g, 'Yan yana ve arka arkaya oturanlar', lx + 2, y, listW)
    yaz(g, 'farklı kitapçık alır.', lx + 2, y + 16, listW)
  }

  // Alt satır: not ve imza
  g.fillStyle = C.muted
  g.font = f(12, 400)
  g.fillText('Yerler rastgele belirlendi.', L, H - 28)
  for (const [x, t] of [
    [W - 40 - 200 - 30 - 200, 'Gözetmen öğretmen'],
    [W - 40 - 200, 'İmza'],
  ] as const) {
    g.strokeStyle = '#8a8f88'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(x, H - 46)
    g.lineTo(x + 200, H - 46)
    g.stroke()
    g.fillText(t, x, H - 28)
  }
  return cv
}

export async function oturmaPng(p: OturmaPlani, b: OturmaBilgi): Promise<Blob> {
  const cv = await ciz(p, b)
  return new Promise((res, rej) => cv.toBlob((x) => (x ? res(x) : rej(new Error('Görsel oluşturulamadı'))), 'image/png'))
}

/** Her sınıf bir sayfa (A4 yatay). */
export async function oturmaPdf(planlar: OturmaPlani[], b: OturmaBilgi): Promise<Blob> {
  const sayfalar: string[] = []
  for (const p of planlar) sayfalar.push((await ciz(p, b)).toDataURL('image/jpeg', 0.92))
  return pdf(
    <Document title={`Oturma planı · ${b.deneme}`} author={b.okul} language="tr">
      {sayfalar.map((src, i) => (
        <Page key={i} size="A4" orientation="landscape" style={{ padding: 0 }} wrap={false}>
          <Image src={src} style={{ width: 841.89, height: 595.28 }} />
        </Page>
      ))}
    </Document>,
  ).toBlob()
}
