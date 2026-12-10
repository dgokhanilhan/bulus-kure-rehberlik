// Öğrenci programı görseli (PNG, 1080×1350 dikey; WhatsApp'ta dosya açmadan görünür). Tarayıcıda canvas ile çizilir;
// yazı tipleri uygulamanın kendi yazı tipleri (Fraunces, IBM Plex Sans). Yalnız "Görsel"/"WhatsApp"a basılınca yüklenir.
import logoUrl from '@/assets/okul-logo.jpg?url'
import { dersRengi, PROGRAM_NOTU, uzunTarih, type OgrenciProgram } from './ogrenciProgrami'

export interface ProgramGorselVeri {
  okul: string
  alanAdi: string
  kademe: string // "Ortaokul"
  ad: string
  sinif: string
  tarih: string // YYYY-MM-DD
  program: OgrenciProgram
  saatler: { bas: string; bit: string }[]
  hazirlanma: string // "10.12.2026"
  logo?: boolean
}

const W = 1080
const H = 1350
const OLCEK = 2
const C = { paper: '#f6f3ec', ink: '#1b2a2f', muted: '#56636a', line: '#e3ddd0', gold: '#e7c57a', primary: '#1f5f5b', bosNo: '#ece6d9', bosYazi: '#8a8f88' }
const SANS = "'IBM Plex Sans', system-ui, sans-serif"
const SERIF = 'Fraunces, Georgia, serif'

let logoSozu: Promise<HTMLImageElement | null> | null = null
function logoYukle(): Promise<HTMLImageElement | null> {
  logoSozu ??= new Promise((res) => {
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => res(null)
    im.src = logoUrl
  })
  return logoSozu
}

async function yaziTipleri() {
  const ornek = 'AaĞğÜüŞşİıÖöÇç0123456789'
  try {
    await Promise.all(
      [`600 60px ${SERIF}`, `400 20px ${SANS}`, `500 20px ${SANS}`, `600 20px ${SANS}`].map((f) => document.fonts.load(f, ornek)),
    )
  } catch {
    // yazı tipi yüklenemezse sistem yazı tipiyle çizilir
  }
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string }

function yaz(ctx: Ctx, t: string, x: number, y: number, font: string, renk: string, hiza: CanvasTextAlign = 'left', aralik = '0px') {
  ctx.font = font
  ctx.fillStyle = renk
  ctx.textAlign = hiza
  if ('letterSpacing' in ctx) ctx.letterSpacing = aralik
  ctx.fillText(t, x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

/** Metni genişliğe sığdırır: önce yazı boyutunu küçültür (en az `min`), yine sığmazsa sonuna … koyar. */
function sigdir(ctx: Ctx, t: string, genislik: number, boy: number, min: number, agirlik: number, aile: string): { metin: string; font: string } {
  for (let b = boy; b >= min; b -= 1) {
    const font = `${agirlik} ${b}px ${aile}`
    ctx.font = font
    if (ctx.measureText(t).width <= genislik) return { metin: t, font }
  }
  const font = `${agirlik} ${min}px ${aile}`
  ctx.font = font
  let s = t
  while (s.length > 1 && ctx.measureText(`${s}…`).width > genislik) s = s.slice(0, -1)
  return { metin: `${s.trimEnd()}…`, font }
}

function yuvarlak(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export async function programGorseli(d: ProgramGorselVeri): Promise<Blob> {
  await yaziTipleri()
  const logo = d.logo === false ? null : await logoYukle()
  const cv = document.createElement('canvas')
  cv.width = W * OLCEK
  cv.height = H * OLCEK
  const ctx = cv.getContext('2d') as Ctx
  ctx.scale(OLCEK, OLCEK)
  ctx.textBaseline = 'alphabetic'

  // Zemin ve üst bant
  ctx.fillStyle = C.paper
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = C.ink
  ctx.fillRect(0, 0, W, 216)
  ctx.save()
  ctx.beginPath()
  ctx.rect(W * 0.62, 0, W * 0.38, 216)
  ctx.clip()
  ctx.strokeStyle = 'rgba(231,197,122,0.14)'
  ctx.lineWidth = 6
  for (let x = W * 0.62 - 120; x < W + 120; x += 40) {
    ctx.beginPath()
    ctx.moveTo(x, 216)
    ctx.lineTo(x + 100, 0)
    ctx.stroke()
  }
  ctx.restore()
  let tx = 64
  if (logo) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(124, 108, 60, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.clip()
    ctx.drawImage(logo, 70, 54, 108, 108)
    ctx.restore()
    tx = 212
  }
  yaz(ctx, d.okul.toLocaleUpperCase('tr-TR'), tx, 72, `600 20px ${SANS}`, C.gold, 'left', '3px')
  const bas = sigdir(ctx, 'Cumartesi Etüt Programı', W - tx - 48, 54, 36, 600, SERIF)
  yaz(ctx, bas.metin, tx, 134, bas.font, '#ffffff')
  yaz(ctx, `${d.kademe} · ${d.saatler.length} ders saati`, tx, 174, `400 22px ${SANS}`, 'rgba(255,255,255,0.8)')

  // Öğrenci ve tarih
  const ad = sigdir(ctx, d.ad, 600, 70, 40, 600, SERIF)
  yaz(ctx, ad.metin, 64, 322, ad.font, C.ink)
  ctx.font = `600 22px ${SANS}`
  const sw = ctx.measureText(d.sinif).width + 36
  ctx.fillStyle = C.gold
  yuvarlak(ctx, 64, 346, sw, 42, 21)
  ctx.fill()
  yaz(ctx, d.sinif, 64 + sw / 2, 375, `600 22px ${SANS}`, C.ink, 'center')
  yaz(ctx, 'Etüt günü', W - 64, 334, `500 21px ${SANS}`, C.muted, 'right')
  const tr = sigdir(ctx, uzunTarih(d.tarih), 400, 32, 22, 600, SANS)
  yaz(ctx, tr.metin, W - 64, 376, tr.font, C.primary, 'right')
  ctx.strokeStyle = C.line
  ctx.lineWidth = 2
  ctx.setLineDash([8, 8])
  ctx.beginPath()
  ctx.moveTo(64, 418)
  ctx.lineTo(W - 64, 418)
  ctx.stroke()
  ctx.setLineDash([])

  // Ders saatleri (zaman çizelgesi)
  const n = d.program.length
  const ust = 448
  const alt = 1168
  const ara = 18
  const rh = (alt - ust - ara * (n - 1)) / n
  const kx = 300
  const kw = W - 64 - kx
  ctx.fillStyle = C.line
  ctx.fillRect(234, ust + 24, 4, alt - ust - 48)
  d.program.forEach((p, i) => {
    const y = ust + i * (rh + ara)
    const cy = y + rh / 2
    const s = d.saatler[i]
    yaz(ctx, s?.bas ?? '', 188, cy + 4, `600 30px ${SANS}`, C.ink, 'right')
    yaz(ctx, s?.bit ?? '', 188, cy + 32, `400 20px ${SANS}`, C.muted, 'right')
    const r = p ? dersRengi(p.brans) : null
    ctx.beginPath()
    ctx.arc(236, cy, 26, 0, Math.PI * 2)
    ctx.fillStyle = r?.koyu ?? C.bosNo
    ctx.fill()
    yaz(ctx, String(i + 1), 236, cy + 9, `600 24px ${SANS}`, r ? '#ffffff' : C.bosYazi, 'center')
    if (!p || !r) {
      ctx.strokeStyle = C.line
      ctx.lineWidth = 2.5
      ctx.setLineDash([10, 8])
      yuvarlak(ctx, kx, y + 8, kw, rh - 16, 18)
      ctx.stroke()
      ctx.setLineDash([])
      yaz(ctx, 'Bu saatte etüt yok', kx + 36, cy + 8, `500 22px ${SANS}`, C.bosYazi)
      return
    }
    ctx.fillStyle = r.acik
    yuvarlak(ctx, kx, y, kw, rh, 18)
    ctx.fill()
    ctx.save()
    yuvarlak(ctx, kx, y, kw, rh, 18)
    ctx.clip()
    ctx.fillStyle = r.koyu
    ctx.fillRect(kx, y, 9, rh)
    ctx.restore()
    const ix = kx + 36
    const iw = kw - 60
    const br = sigdir(ctx, p.brans.toLocaleUpperCase('tr-TR'), iw, 19, 15, 600, SANS)
    yaz(ctx, br.metin, ix, y + rh * 0.3, br.font, r.koyu, 'left', '1.5px')
    const k = sigdir(ctx, p.konu, iw, 29, 20, 600, SANS)
    yaz(ctx, k.metin, ix, y + rh * 0.6, k.font, C.ink)
    const m = sigdir(ctx, [p.ogretmen, p.salon].filter(Boolean).join('   ·   '), iw, 21, 16, 500, SANS)
    yaz(ctx, m.metin, ix, y + rh * 0.86, m.font, '#3c4a50')
  })

  // Not ve alt bilgi
  ctx.fillStyle = '#ffffff'
  yuvarlak(ctx, 64, 1196, W - 128, 64, 16)
  ctx.fill()
  ctx.strokeStyle = C.line
  ctx.lineWidth = 1.5
  ctx.stroke()
  const nt = sigdir(ctx, PROGRAM_NOTU, W - 180, 21, 15, 400, SANS)
  yaz(ctx, nt.metin, W / 2, 1236, nt.font, '#3c4a50', 'center')
  yaz(ctx, `Hazırlayan: Rehberlik Servisi · ${d.hazirlanma}`, 64, 1310, `400 20px ${SANS}`, C.muted)
  yaz(ctx, d.alanAdi, W - 64, 1312, `600 27px ${SERIF}`, C.primary, 'right')

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Görsel oluşturulamadı'))), 'image/png'))
}
