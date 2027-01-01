// Ders programı şablonu: tek tasarım, canvas'a çizilir. Görsel (PNG) bu çizimin kendisidir;
// PDF aynı çizimi A4 yatay sayfaya yerleştirir. Böylece görsel ve PDF birebir aynı görünür
// ve hiçbir metin "…" ile kesilmez (sığmayan metin küçülür, gerekirse iki satıra iner).
import { adSoyad } from './format'

export type ProgramTuru = 'sinif' | 'ogretmen'

export interface ProgramHucresi {
  weekday: number
  period: number
  /** Dersin adı (ör. "Türkçe"). */
  ders: string
  /** Sınıf programında öğretmen adı, öğretmen programında sınıf adı. Boş olabilir. */
  alt: string
}

export interface ProgramNotu {
  weekday: number
  period: number
  metin: string
}

export interface ZilSaati {
  period: number
  starts: string
  ends: string
  label?: string | null
}

export interface ProgramGirdisi {
  okul: string
  tur: ProgramTuru
  /** Sınıf adı (ör. "7/A") ya da öğretmenin adı soyadı. */
  baslik: string
  /** Sınıf etiketi ya da öğretmenin branşı gibi kısa ek bilgi. */
  ek?: string
  zil: ZilSaati[]
  hucreler: ProgramHucresi[]
  /** Boş saatlerin sol altına yazılan küçük notlar (ör. "Ortaokul - Kulüp Saati", "Lise - Kulüp Saati"). */
  notlar?: ProgramNotu[]
  /** "29 Kasım 2026" gibi; altbilgide görünür. */
  tarih: string
  logo?: CanvasImageSource | null
  /** Sağ üstteki "ders saati / hafta" rozeti. Kişisel indirmede açık, yöneticinin toplu indirmesinde kapalı. */
  rozet?: boolean
}

const GUNLER = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
export const FONT_AILESI = 'DersProgramiPlex'

// Ders renkleri: yumuşak zemin + koyu vurgu + metin. Aynı ders her şablonda aynı renkte.
const PALET: { zemin: string; vurgu: string; metin: string }[] = [
  { zemin: '#e3f1ee', vurgu: '#1f7a70', metin: '#12423d' }, // yeşil-turkuaz
  { zemin: '#e6eefb', vurgu: '#3a66c4', metin: '#1d3670' }, // mavi
  { zemin: '#fbe9e3', vurgu: '#c85a33', metin: '#6e2a12' }, // mercan
  { zemin: '#f3e8fa', vurgu: '#8a4fbf', metin: '#4a2370' }, // mor
  { zemin: '#fdf3d8', vurgu: '#c2901a', metin: '#5f4507' }, // hardal
  { zemin: '#e4f3e1', vurgu: '#4a8f3a', metin: '#244a1b' }, // yaprak
  { zemin: '#fde7ef', vurgu: '#c4467a', metin: '#6b1d3e' }, // gül
  { zemin: '#e2f2f8', vurgu: '#2a8bb0', metin: '#114458' }, // gök
  { zemin: '#efeae2', vurgu: '#8a6d4a', metin: '#45341f' }, // toprak
  { zemin: '#eae9fb', vurgu: '#5a55c4', metin: '#2b2870' }, // çivit
  { zemin: '#fdeedd', vurgu: '#d07a1e', metin: '#683a08' }, // turuncu
  { zemin: '#e6f0ea', vurgu: '#3d7d5c', metin: '#1d412e' }, // çam
]

// Öğretmen programında sınıflara verilen renk sırası (birbirinden en ayrık tonlar önce).
const SINIF_SIRASI = [1, 2, 5, 3, 4, 7, 6, 10, 0, 9, 8, 11]

// Sık dersler sabit renkte; diğerleri adından türetilir.
const SABIT: Record<string, number> = {
  türkçe: 2, matematik: 1, 'fen bilimleri': 5, fen: 5, 'sosyal bilgiler': 4, 'i̇ngilizce': 7, ingilizce: 7,
  'din kültürü': 8, 'din kültürü ve ahlak bilgisi': 8, 'beden eğitimi': 10, 'görsel sanatlar': 6, müzik: 3,
  'bilişim teknolojileri': 9, 'rehberlik': 0, 'rehberlik ve yönlendirme': 0, 't.c. i̇nkılap tarihi': 11,
  'türk dili ve edebiyatı': 2, fizik: 9, kimya: 3, biyoloji: 5, tarih: 11, coğrafya: 8, felsefe: 4,
}

const DEGISKEN = { zemin: '#efece4', vurgu: '#8a8f88', metin: '#3d4a4f' }
/** Seçmeli ders / kulüp gibi değişken saatler nötr renkte çizilir. */
export const degiskenMi = (ders: string) => /seçmeli|kulüp/i.test(ders)

export function dersRengi(ders: string) {
  if (degiskenMi(ders)) return DEGISKEN
  const k = ders.trim().toLocaleLowerCase('tr-TR')
  if (k in SABIT) return PALET[SABIT[k]!]!
  let h = 0
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALET[h % PALET.length]!
}

/** "derya örnek" → "Derya Örnek"; Türkçe büyük harf kuralıyla (i → İ). */

const kisaSaat = (s: string) => s.slice(0, 5)

/** Çizimde kullanılan saat satırları: zil saatleri, yoksa programdaki en büyük ders saatine kadar. */
export function satirlar(g: Pick<ProgramGirdisi, 'zil' | 'hucreler' | 'notlar'>) {
  const enBuyuk = Math.max(0, ...g.hucreler.map((h) => h.period), ...(g.notlar ?? []).map((n) => n.period))
  const zil = new Map(g.zil.map((z) => [z.period, z]))
  const son = Math.max(enBuyuk, ...g.zil.map((z) => z.period))
  const out: { period: number; saat: string; ogle: boolean }[] = []
  for (let p = 1; p <= son; p++) {
    const z = zil.get(p)
    const dolu = g.hucreler.some((h) => h.period === p) || (g.notlar ?? []).some((n) => n.period === p)
    // Öğle arası: zil saatinin adı "öğle" içeriyorsa; ad yoksa 11:30–14:00 arasındaki, 45 dakikadan uzun ve bu
    // programda dersi olmayan saat. (Öğretmenin boş 4. saati 40 dakika olduğundan öğle sayılmaz.)
    const dk = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
    const ogle = !dolu && !!z && (/öğle/i.test(z.label ?? '') || (!z.label && z.starts >= '11:30' && z.ends <= '14:00' && dk(z.ends) - dk(z.starts) >= 45))
    if (!dolu && !z) continue
    out.push({ period: p, saat: z ? `${kisaSaat(z.starts)} – ${kisaSaat(z.ends)}` : '', ogle })
  }
  return out
}

export function gunler(g: Pick<ProgramGirdisi, 'hucreler'>) {
  return g.hucreler.some((h) => h.weekday === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]
}

// A4 yatay oranı (297 × 210 mm); 1 birim ≈ 0,127 mm. Ölçek 1'de 2339 × 1654 piksel (~200 dpi).
export const GENISLIK = 2339
export const YUKSEKLIK = 1654

function yuvarlak(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

const yazi = (boyut: number, kalin = 400) => `${kalin} ${boyut}px ${FONT_AILESI}, "IBM Plex Sans", "Segoe UI", Arial, sans-serif`

/** Metni genişliğe sığdırır: önce tek satır, olmazsa iki satır; hâlâ olmazsa yazıyı küçültür. Asla kesmez. */
function sigdir(c: CanvasRenderingContext2D, metin: string, gen: number, boyut: number, kalin: number, enKucuk: number, satirMax = 2) {
  for (let b = boyut; b >= enKucuk; b -= 1) {
    c.font = yazi(b, kalin)
    if (c.measureText(metin).width <= gen) return { satir: [metin], boyut: b }
    if (satirMax < 2) continue
    const k = metin.split(/\s+/)
    for (let i = k.length - 1; i > 0; i--) {
      const a = k.slice(0, i).join(' ')
      const z = k.slice(i).join(' ')
      if (c.measureText(a).width <= gen && c.measureText(z).width <= gen) return { satir: [a, z], boyut: b }
    }
  }
  // En küçük boyutta da sığmıyorsa harf harf iki satıra böl (çok uzun tek kelime).
  c.font = yazi(enKucuk, kalin)
  let i = metin.length
  while (i > 1 && c.measureText(metin.slice(0, i)).width > gen) i--
  return { satir: [metin.slice(0, i), metin.slice(i)].filter(Boolean), boyut: enKucuk }
}

export function programCiz(g: ProgramGirdisi, olcek = 1, tuval?: HTMLCanvasElement): HTMLCanvasElement {
  const cv = tuval ?? document.createElement('canvas')
  cv.width = Math.round(GENISLIK * olcek)
  cv.height = Math.round(YUKSEKLIK * olcek)
  const c = cv.getContext('2d')!
  c.scale(olcek, olcek)
  c.textBaseline = 'alphabetic'
  const W = GENISLIK
  const H = YUKSEKLIK
  const KOYU = '#173f3c'
  const ANA = '#1f5f5b'

  // Zemin
  c.fillStyle = '#f7f5ef'
  c.fillRect(0, 0, W, H)

  // Üst bant: koyu yeşil, sağa doğru açılan geçiş ve yumuşak daireler
  const bantH = 230
  const gr = c.createLinearGradient(0, 0, W, bantH)
  gr.addColorStop(0, KOYU)
  gr.addColorStop(1, '#2b7a72')
  c.fillStyle = gr
  c.fillRect(0, 0, W, bantH)
  c.save()
  c.globalAlpha = 0.08
  c.fillStyle = '#ffffff'
  for (const [x, y, r] of [
    [W - 160, 30, 220],
    [W - 520, 250, 160],
    [W - 860, -60, 120],
  ] as const) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()

  // Logo: beyaz yuvarlak rozet
  const lx = 90
  const ly = bantH / 2
  const lr = 78
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.18)'
  c.shadowBlur = 18
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.arc(lx + lr, ly, lr, 0, Math.PI * 2)
  c.fill()
  c.restore()
  if (g.logo) {
    c.save()
    c.beginPath()
    c.arc(lx + lr, ly, lr - 8, 0, Math.PI * 2)
    c.clip()
    c.drawImage(g.logo, lx + 8, ly - lr + 8, (lr - 8) * 2, (lr - 8) * 2)
    c.restore()
  }

  const tx = lx + lr * 2 + 44
  c.fillStyle = 'rgba(255,255,255,0.78)'
  c.font = yazi(30, 500)
  c.fillText(g.okul, tx, 82)
  c.fillStyle = '#ffffff'
  const baslik = g.tur === 'sinif' ? `${g.baslik} Ders Programı` : adSoyad(g.baslik)
  const bs = sigdir(c, baslik, W - tx - (g.rozet !== false ? 560 : 120), 74, 700, 44, 1)
  c.font = yazi(bs.boyut, 700)
  c.fillText(bs.satir.join(' '), tx, 160)
  c.fillStyle = 'rgba(255,255,255,0.85)'
  c.font = yazi(30, 400)
  const alt = g.tur === 'sinif' ? (g.ek ? g.ek : 'Haftalık ders programı') : g.ek ? `${g.ek} · Haftalık ders programı` : 'Haftalık ders programı'
  c.fillText(alt, tx, 204)

  // Sağ üst: haftalık ders saati rozeti (kişisel indirmede)
  const toplam = g.hucreler.length
  if (g.rozet !== false) {
  const rw = 300
  const rx = W - rw - 80
  const ry = 52
  c.fillStyle = 'rgba(255,255,255,0.14)'
  yuvarlak(c, rx, ry, rw, 126, 28)
  c.fill()
  c.fillStyle = '#ffffff'
  c.textAlign = 'center'
  c.font = yazi(64, 700)
  c.fillText(String(toplam), rx + rw / 2, ry + 72)
  c.font = yazi(24, 500)
  c.fillStyle = 'rgba(255,255,255,0.85)'
  c.fillText('ders saati / hafta', rx + rw / 2, ry + 108)
  c.textAlign = 'left'
  }

  // Izgara
  const gs = gunler(g)
  const sat = satirlar(g)
  const pad = 70
  const ustY = bantH + 44
  const altY = H - 92
  const solW = 168
  const basH = 64
  const ogleH = 44
  const aralik = 10
  const sutunW = (W - pad * 2 - solW - aralik * gs.length) / gs.length
  const normalSay = sat.filter((s) => !s.ogle).length
  const ogleSay = sat.length - normalSay
  const satirH = (altY - ustY - basH - aralik - ogleSay * (ogleH + aralik) - normalSay * aralik) / Math.max(1, normalSay)

  // Gün başlıkları
  gs.forEach((d, i) => {
    const x = pad + solW + aralik + i * (sutunW + aralik)
    c.fillStyle = ANA
    yuvarlak(c, x, ustY, sutunW, basH, 18)
    c.fill()
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.font = yazi(30, 600)
    c.fillText(GUNLER[d]!, x + sutunW / 2, ustY + 42)
    c.textAlign = 'left'
  })

  const siniflar = [...new Set(g.hucreler.filter((h) => h.alt && !degiskenMi(h.ders)).map((h) => h.alt))].sort((a, b) => a.localeCompare(b, 'tr-TR', { numeric: true }))
  const sinifRengi = new Map(siniflar.map((s, i) => [s, PALET[SINIF_SIRASI[i % SINIF_SIRASI.length]!]!]))
  const hucre = new Map(g.hucreler.map((h) => [`${h.weekday}-${h.period}`, h]))
  const notlar = new Map((g.notlar ?? []).map((n) => [`${n.weekday}-${n.period}`, n.metin]))
  let y = ustY + basH + aralik
  for (const s of sat) {
    if (s.ogle) {
      c.fillStyle = '#ece6d9'
      yuvarlak(c, pad, y, W - pad * 2, ogleH, 14)
      c.fill()
      c.fillStyle = '#56636a'
      c.font = yazi(22, 600)
      c.textAlign = 'center'
      c.fillText(`Öğle arası${s.saat ? ` · ${s.saat}` : ''}`, W / 2, y + 30)
      c.textAlign = 'left'
      y += ogleH + aralik
      continue
    }
    // Sol sütun: ders saati numarası ve zil saati
    c.fillStyle = '#ffffff'
    yuvarlak(c, pad, y, solW, satirH, 16)
    c.fill()
    c.fillStyle = ANA
    c.font = yazi(34, 700)
    c.fillText(`${s.period}.`, pad + 22, y + satirH / 2 + (s.saat ? -2 : 12))
    if (s.saat) {
      c.fillStyle = '#56636a'
      c.font = yazi(19, 500)
      c.fillText(s.saat, pad + 22, y + satirH / 2 + 28)
    }
    gs.forEach((d, i) => {
      const x = pad + solW + aralik + i * (sutunW + aralik)
      const h = hucre.get(`${d}-${s.period}`)
      const not = notlar.get(`${d}-${s.period}`)
      if (h) {
        // Öğretmen programında renk sınıfa göre (her sınıf ayrı renk), sınıf programında derse göre.
        const r = g.tur === 'ogretmen' && h.alt && !degiskenMi(h.ders) ? sinifRengi.get(h.alt)! : dersRengi(h.ders)
        // Öğretmen programında büyük yazı sınıf, küçük yazı ders; sınıf programında büyük yazı ders, küçük yazı öğretmen.
        const [ust, alt] = g.tur === 'ogretmen' && h.alt ? [h.alt, h.ders] : [h.ders, h.alt]
        c.fillStyle = r.zemin
        yuvarlak(c, x, y, sutunW, satirH, 16)
        c.fill()
        c.fillStyle = r.vurgu
        yuvarlak(c, x, y, 10, satirH, 5)
        c.fill()
        const ic = sutunW - 44
        const altVar = !!alt
        const d1 = sigdir(c, ust, ic, 28, 700, 17, altVar ? 1 : 2)
        const d2 = altVar ? sigdir(c, alt, ic, 21, 500, 14, 1) : null
        const blok = d1.satir.length * d1.boyut * 1.12 + (d2 ? d2.boyut * 1.3 : 0)
        let ty = y + (satirH - blok) / 2 + d1.boyut * 0.86
        c.fillStyle = r.metin
        c.font = yazi(d1.boyut, 700)
        for (const t of d1.satir) {
          c.fillText(t, x + 26, ty)
          ty += d1.boyut * 1.12
        }
        if (d2) {
          c.fillStyle = r.vurgu
          c.font = yazi(d2.boyut, 500)
          c.fillText(d2.satir[0]!, x + 26, ty + d2.boyut * 0.18)
        }
      } else {
        c.fillStyle = '#ffffff'
        yuvarlak(c, x, y, sutunW, satirH, 16)
        c.fill()
        if (not) {
          c.save()
          c.strokeStyle = '#cfc6b4'
          c.setLineDash([8, 7])
          c.lineWidth = 2
          yuvarlak(c, x + 1, y + 1, sutunW - 2, satirH - 2, 15)
          c.stroke()
          c.restore()
        }
      }
      if (not) {
        // Sol alt köşede küçük not
        c.font = yazi(16, 600)
        const nw = c.measureText(not).width + 34
        const nh = 26
        const nx = x + (h ? 18 : 12)
        const ny = y + satirH - nh - 8
        c.fillStyle = h ? 'rgba(255,255,255,0.75)' : '#f1ece1'
        yuvarlak(c, nx, ny, Math.min(nw, sutunW - 24), nh, 13)
        c.fill()
        c.fillStyle = '#b5541a'
        c.beginPath()
        c.arc(nx + 14, ny + nh / 2, 4, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#56636a'
        c.fillText(not, nx + 25, ny + 19)
      }
    })
    y += satirH + aralik
  }

  // Altbilgi
  c.fillStyle = '#56636a'
  c.font = yazi(21, 400)
  c.fillText(`Güncelleme: ${g.tarih}`, pad, H - 40)
  if ((g.notlar ?? []).length) {
    c.textAlign = 'center'
    c.fillText('Noktalı kutular: saat okulda değişken olarak kulüp ya da seçmeli ders için ayrılmıştır.', W / 2, H - 40)
  }
  c.textAlign = 'right'
  c.fillText(g.okul, W - pad, H - 40)
  c.textAlign = 'left'
  return cv
}
