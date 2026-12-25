// Yılbaşı karı (src/lib/kar.ts tarihleri belirler): arka planda kısa yağış, kartların üstünde biriken örtü, çamlık.
// Yalnız canvas'a çizer; yazıların önünden kar geçmez, tıklamayı engellemez. Safari için ctx.filter kullanılmaz.
type Ctx = CanvasRenderingContext2D

/** Yeni tane bu kadar saniye doğar; son taneler ve birikme BITIS'te tamamlanır. */
const YAGIS = 5.5
const BITIS = 9.5
/** Üstünde kar biriken pencereler (iç içe olanların yalnız dıştakisi) */
const KARTLAR = '.as-hero,.as-exp,.card,section.dark,details.dd'
/** Örtü tuvalinin kartın üstünde / altında kalan payı (px) */
const UST = 26
const ALT = 34

const oranBul = () => Math.min(devicePixelRatio || 1, 2)
const yum = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
/** Tohumlu rastgele: aynı kartta aynı örtü çıkar */
function rasgele(tohum: number) {
  let s = tohum
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296
  }
}
function gurultu(tohum: number) {
  const g = Array.from({ length: 512 }, rasgele(tohum))
  return (x: number) => {
    const i = Math.floor(x)
    const f = x - i
    const u = f * f * (3 - 2 * f)
    return g[i & 511]! * (1 - u) + g[(i + 1) & 511]! * u
  }
}
function tuval(w: number, h: number, sinif: string): [HTMLCanvasElement, Ctx | null] {
  const c = document.createElement('canvas')
  const oran = oranBul()
  c.width = Math.ceil(w * oran)
  c.height = Math.ceil(h * oran)
  c.style.width = `${w}px`
  c.style.height = `${h}px`
  c.className = sinif
  c.setAttribute('aria-hidden', 'true')
  const g = c.getContext('2d')
  g?.scale(oran, oran)
  return [c, g]
}

/* ---- Taneler: yumuşak, düzensiz kümeler ---- */
interface Tane { c: HTMLCanvasElement; b: number }
interface Katman { hiz: number; ruzgar: number; alfa: number; pay: number; taneler: Tane[] }

function taneCiz(r: number, koyuZemin: boolean, tohum: number): Tane {
  const b = Math.ceil(r * 4 + 6)
  const [c, g] = tuval(b, b, '')
  if (!g) return { c, b }
  const a = rasgele(tohum)
  const parca = Array.from({ length: r < 1.6 ? 1 : 4 }, (_, i, d = i ? r * 0.55 : 0, t = a() * 6.3) => ({ x: b / 2 + Math.cos(t) * d, y: b / 2 + Math.sin(t) * d, r: i ? r * (0.5 + a() * 0.25) : r * 0.85 }))
  const leke = (x: number, y: number, R: number, renk: string, alfa: number, sert: number) => {
    const d = g.createRadialGradient(x, y, 0, x, y, R)
    d.addColorStop(0, `rgba(${renk},${alfa})`)
    d.addColorStop(sert, `rgba(${renk},${alfa})`)
    d.addColorStop(1, `rgba(${renk},0)`)
    g.fillStyle = d
    g.fillRect(x - R, y - R, 2 * R, 2 * R)
  }
  // Açık zeminde beyaz tane, altındaki yumuşak mavi-gri gölgeyle seçilir
  if (!koyuZemin) for (const p of parca) leke(p.x, p.y + 0.9, p.r * 1.55 + 0.8, '84,124,150', 0.34, 0.3)
  for (const p of parca) leke(p.x, p.y, p.r * 1.25 + 0.3, koyuZemin || r >= 1.6 ? '255,255,255' : '200,218,229', 0.97, 0.5)
  return { c, b }
}
const katmanlar = (koyu: boolean): Katman[] => [
  { hiz: 95, ruzgar: 0.5, alfa: 0.6, pay: 0.5, taneler: [1, 1.25, 1.5].map((r, i) => taneCiz(r, koyu, 11 + i)) },
  { hiz: 150, ruzgar: 0.8, alfa: 0.85, pay: 0.35, taneler: [1.7, 2, 2.3, 2.6].map((r, i) => taneCiz(r, koyu, 31 + i)) },
  { hiz: 225, ruzgar: 1.25, alfa: 0.9, pay: 0.15, taneler: [2.9, 3.4, 3.9].map((r, i) => taneCiz(r, koyu, 51 + i)) },
]

/* ---- Kartın üstünde biriken örtü ---- */
class Ortu {
  readonly w: number
  private readonly n: number
  private readonly c: HTMLCanvasElement
  private readonly g: Ctx | null
  private readonly hedef: Float32Array
  private readonly esik: Float32Array
  private readonly taban: Float32Array
  private readonly sark: Float32Array
  private readonly ek: Float32Array
  /** Kart taşanı kesiyorsa (overflow) örtü bir üst kutuya konur ve yeri elle izlenir */
  private readonly kap: HTMLElement
  private readonly konumVerildi: boolean
  private readonly kenar: { x: number; y: number }

  constructor(readonly el: HTMLElement, private readonly no: number, readonly tavan: number) {
    const cs = getComputedStyle(el)
    const w = (this.w = el.offsetWidth)
    const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, 28)
    this.kap = cs.overflowY === 'visible' ? el : el.parentElement!
    this.konumVerildi = getComputedStyle(this.kap).position === 'static' && !this.kap.style.position
    if (this.konumVerildi) this.kap.style.position = 'relative'
    this.kenar = { x: parseFloat(cs.borderLeftWidth) || 0, y: parseFloat(cs.borderTopWidth) || 0 }
    ;[this.c, this.g] = tuval(w + 12, UST + ALT, 'kar-ortu')
    this.yerles()
    this.kap.append(this.c)
    const n = (this.n = Math.ceil(w / 2) + 1)
    const dizi = () => new Float32Array(n)
    this.hedef = dizi()
    this.esik = dizi()
    this.taban = dizi()
    this.sark = dizi()
    this.ek = dizi()
    const n1 = gurultu(100 + no * 7)
    const n2 = gurultu(200 + no * 13)
    const n3 = gurultu(300 + no * 5)
    const egim = n1(77) - 0.5
    const bas = r * 0.34 + 1
    for (let k = 0; k < n; k++) {
      const x = k * 2
      const kenar = Math.min(x, w - x)
      const uc = Math.sqrt(yum(bas, bas + 20 + 22 * n3(x > w / 2 ? 9 : 3), kenar))
      this.hedef[k] = uc * tavan * (0.42 + 0.46 * n1(x / 88) + 0.17 * n2(x / 30) + 0.05 * n3(x / 9) + egim * (x / w - 0.5) * 0.5)
      this.esik[k] = n2(x / 13 + 40) * 0.7 + n3(x / 4.5) * 0.3
      const d = Math.max(0, r - kenar)
      this.taban[k] = r - Math.sqrt(Math.max(0, r * r - d * d)) // kartın yuvarlak köşesini izler
      this.sark[k] = uc * (1 + 3.4 * n1(x / 31 + 80) ** 2.2 + 1.1 * n3(x / 11 + 20))
    }
  }
  yerles() {
    const { el, kap, kenar } = this
    this.c.style.left = `${kap === el ? -6 - kenar.x : el.offsetLeft - 6}px`
    this.c.style.top = `${kap === el ? -UST - kenar.y : el.offsetTop - UST}px`
  }
  yenile() { return new Ortu(this.el, this.no, this.tavan) }
  kaldir() {
    this.c.remove()
    if (this.konumVerildi && !this.kap.querySelector(':scope > .kar-ortu')) this.kap.style.position = ''
  }
  /** Tane düştüğü yerde küçük bir tümsek bırakır */
  kon(x: number, miktar: number) {
    const k = Math.round(x / 2)
    for (let i = Math.max(0, k - 5); i <= Math.min(this.n - 1, k + 5); i++) this.ek[i] = Math.min(2.4, this.ek[i]! + miktar * Math.exp(-((i - k) ** 2) / 6))
  }
  /** p: 0 çıplak … 1 birikmiş */
  ciz(p: number) {
    const { g, n, w, tavan, taban, sark } = this
    if (!g) return
    const oran = oranBul()
    g.clearRect(0, 0, w + 12, UST + ALT)
    if (p <= 0) return
    const y = new Float32Array(n)
    for (let k = 0; k < n; k++) y[k] = Math.max(0, this.hedef[k]! * p * yum(0, 0.7, p * 1.7 - this.esik[k]!) + this.ek[k]! * (1 - p * 0.75) * yum(0, 0.12, this.hedef[k]! / tavan))
    for (let t = 0; t < 2; t++) for (let k = 1; k < n - 1; k++) y[k] = (y[k - 1]! + y[k]! * 2 + y[k + 1]!) / 4

    const yol = () => {
      g.beginPath()
      let bas = -1
      for (let k = 0; k <= n; k++) {
        const var_ = k < n && y[k]! > 0.25
        if (var_) {
          if (bas < 0) {
            bas = k
            g.moveTo(k * 2, taban[k]! + 0.4)
          }
          g.lineTo(k * 2, taban[k]! - y[k]!)
        } else if (bas >= 0) {
          for (let j = k - 1; j >= bas; j--) g.lineTo(j * 2, taban[j]! + sark[j]! * Math.min(1, y[j]! / 5))
          g.closePath()
          bas = -1
        }
      }
    }
    g.save()
    g.translate(6, UST)
    // Karta düşen yumuşak gölge
    g.save()
    g.shadowColor = 'rgba(38,66,84,.34)'
    g.shadowBlur = 5 * oran
    g.shadowOffsetY = 2.2 * oran
    g.fillStyle = '#e6eef3'
    yol()
    g.fill()
    g.restore()
    // Gövde
    const d = g.createLinearGradient(0, -tavan, 0, 7)
    d.addColorStop(0, '#fff')
    d.addColorStop(0.55, '#fafdff')
    d.addColorStop(0.82, '#e3edf3')
    d.addColorStop(1, '#cfdee7')
    g.fillStyle = d
    yol()
    g.fill()
    g.save()
    yol()
    g.clip()
    // Hacim: ışık sol üstten, sağ alt içe doğru yumuşak gölge
    const kalin = Math.min(1, (p * tavan) / 13)
    g.shadowColor = `rgba(98,140,168,${0.12 + 0.4 * kalin * kalin})`
    g.shadowBlur = (2 + 5 * kalin) * oran
    g.shadowOffsetX = -1.6 * kalin * oran
    g.shadowOffsetY = -3 * kalin * oran
    yol()
    g.rect(-60, -80, w + 120, 160)
    g.fillStyle = '#000'
    g.fill('evenodd')
    g.shadowColor = 'transparent'
    // İnce doku
    const q = rasgele(900 + n)
    for (let i = 0; i < w * 0.9; i++) {
      const x = q() * w
      const k = Math.min(n - 1, x >> 1)
      const yy = taban[k]! - y[k]! * q() + 2 * q()
      g.fillStyle = q() > 0.5 ? 'rgba(255,255,255,.9)' : 'rgba(128,162,184,.2)'
      g.fillRect(x, yy, 0.8, 0.8)
    }
    g.restore()
    // Açık zeminde seçilsin diye çok ince soğuk kenar
    g.lineWidth = 0.6
    g.strokeStyle = 'rgba(112,148,170,.4)'
    g.beginPath()
    let cizgi = false
    for (let k = 0; k < n; k++) {
      const dolu = y[k]! > 0.25
      if (dolu) g[cizgi ? 'lineTo' : 'moveTo'](k * 2, taban[k]! - y[k]!)
      cizgi = dolu
    }
    g.stroke()
    g.restore()
  }
}

/* ---- Çamlık: yan menünün altı ve giriş ekranı ---- */
function cam(g: Ctx, x: number, y: number, h: number, a: () => number, ton: string[], kar: number) {
  g.lineCap = 'round'
  g.strokeStyle = ton[0]!
  g.lineWidth = Math.max(1, h * 0.03)
  g.beginPath()
  g.moveTo(x, y + 2)
  g.lineTo(x, y - h * 0.95)
  g.stroke()
  g.fillStyle = ton[ton.length - 1]!
  g.beginPath()
  g.moveTo(x, y - h)
  g.lineTo(x + h * 0.17, y - h * 0.04)
  g.lineTo(x - h * 0.17, y - h * 0.04)
  g.fill()
  const kat = Math.round(h / 2.5)
  for (let i = 0; i < kat; i++) {
    const t = i / kat
    const yy = y - h + h * 0.95 * t + (a() - 0.5) * h * 0.03
    const gen = (h * 0.05 + h * 0.27 * t ** 0.85) * (0.78 + a() * 0.4)
    for (const s of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const u = gen * (0.5 + a() * 0.5)
        const dus = u * (0.28 + a() * 0.22)
        g.strokeStyle = ton[j % ton.length]!
        g.lineWidth = Math.max(0.7, h * 0.017)
        g.beginPath()
        g.moveTo(x, yy)
        g.quadraticCurveTo(x + s * u * 0.55, yy + dus * 0.25, x + s * u, yy + dus)
        g.stroke()
        if (a() < 0.5) {
          g.strokeStyle = `rgba(236,245,250,${kar * (0.55 + a() * 0.45)})`
          g.lineWidth = Math.max(0.55, h * 0.02)
          g.beginPath()
          g.moveTo(x + s * u * 0.25, yy + dus * 0.1 - 0.8)
          g.quadraticCurveTo(x + s * u * 0.6, yy + dus * 0.3 - 1, x + s * u, yy + dus - 0.9)
          g.stroke()
        }
      }
  }
}
/** Kabı sislerin içinde üç sıra çamla doldurur; genişlik değişince yeniden çizer. */
export function manzaraKur(kap: HTMLElement) {
  let genislik = 0
  const ciz = () => {
    const w = kap.clientWidth
    if (!w || w === genislik) return
    genislik = w
    const h = 150
    const [c, g] = tuval(w, h, 'kar-cam')
    kap.replaceChildren(c)
    if (!g) return
    const a = rasgele(4242)
    const tepe = (y0: number, gen: number, ust: string, alt: string, tohum: number) => {
      const n = gurultu(tohum)
      const y = (x: number) => y0 - gen * n(Math.max(0, x) / 70) - gen * 0.25 * n(Math.max(0, x) / 23 + 9)
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w + 2; x += 2) g.lineTo(x, y(x))
      g.lineTo(w, h)
      const d = g.createLinearGradient(0, y0 - gen, 0, h)
      d.addColorStop(0, ust)
      d.addColorStop(1, alt)
      g.fillStyle = d
      g.fill()
      return y
    }
    const sis = (y: number, k: number) => {
      const d = g.createLinearGradient(0, y - 46, 0, y + 14)
      d.addColorStop(0, 'rgba(126,160,174,0)')
      d.addColorStop(1, `rgba(126,160,174,${k})`)
      g.fillStyle = d
      g.fillRect(0, y - 46, w, 60)
    }
    let y = tepe(h - 58, 14, '#3c565f', '#4d6a74', 3)
    for (let x = -4; x < w + 6; x += 7 + a() * 6) cam(g, x, y(x) + 3, 24 + a() * 20, a, ['#36515a', '#3b5760'], 0.16)
    sis(h - 58, 0.42)
    y = tepe(h - 40, 14, '#6d8c99', '#87a4b0', 7)
    for (let x = 4; x < w; x += 19 + a() * 24) cam(g, x, y(x) + 3, 44 + a() * 26, a, ['#28434a', '#2f4d52', '#24393f'], 0.5)
    sis(h - 36, 0.3)
    y = tepe(h - 20, 13, '#dfe9ef', '#fff', 12)
    for (let sol = 0; sol < w; sol += 224)
      for (const [dx, b] of [[29, 78], [63, 54], [186, 92], [155, 50]] as const) {
        const x = sol + dx + (sol ? (a() - 0.5) * 50 : 0)
        g.fillStyle = 'rgba(70,104,124,.22)'
        g.beginPath()
        g.ellipse(x + b * 0.1, y(x) + 5, b * 0.3, 3.4, 0, 0, 7)
        g.fill()
        cam(g, x, y(x) + 5, b, a, ['#1c3a36', '#25483f', '#173029'], 0.92)
      }
    tepe(h - 5, 10, '#fff', '#eef4f8', 21)
  }
  const ro = new ResizeObserver(ciz)
  ro.observe(kap)
  ciz()
  return () => {
    ro.disconnect()
    kap.replaceChildren()
  }
}

/* ---- Yağış ve birikme ---- */
interface Ucan { t: Tane; k: Katman; koyu: boolean; x: number; y: number; v: number; f: number; hiz: number; genlik: number; aci: number; don: number }

const sakinMi = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'false'

/**
 * Sahneyi kurar. yagsin=false ya da hareket istenmiyorsa örtü birikmiş hâliyle gelir.
 * yagdi: yağış gerçekten görüldüğünde (birkaç saniye sonra) çağrılır.
 * Kartlar sonradan yüklenebilir: izlenir, geldikçe örtülür.
 */
export function karSahnesi(yagsin: boolean, yagdi: () => void) {
  const govde = document.body
  const koyuTema = (getComputedStyle(govde).color.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((t, v) => t + Number(v), 0) > 382
  const main = document.querySelector<HTMLElement>('main.view')
  const ortuler = new Map<HTMLElement, Ortu>()
  let p = yagsin && !sakinMi() ? 0 : 1
  let sira = 0

  const boyutIzle = new ResizeObserver((olaylar) => {
    for (const { target } of olaylar) {
      const o = ortuler.get(target as HTMLElement)
      if (!o || o.w === o.el.offsetWidth) continue
      o.kaldir()
      ortuler.delete(o.el)
      if (!o.el.offsetWidth) continue
      const yeni = o.yenile()
      ortuler.set(o.el, yeni)
      yeni.ciz(p)
    }
    ortuler.forEach((o) => o.yerles())
  })
  const tara = () => {
    for (const [el, o] of ortuler)
      if (!el.isConnected) {
        boyutIzle.unobserve(el)
        o.kaldir()
        ortuler.delete(el)
      }
    main?.querySelectorAll<HTMLElement>(KARTLAR).forEach((el) => {
      if (ortuler.has(el) || el.offsetWidth < 120 || el.parentElement?.closest(KARTLAR) || getComputedStyle(el.parentElement!).overflowX !== 'visible') return
      const o = new Ortu(el, sira++, !el.matches('.as-hero,.as-exp') ? 9.5 : innerWidth > 860 ? 15 : 12)
      ortuler.set(el, o)
      o.ciz(p)
      boyutIzle.observe(el)
    })
    ortuler.forEach((o) => o.yerles())
  }
  let taraNo = 0
  const degisim = new MutationObserver(() => {
    cancelAnimationFrame(taraNo)
    taraNo = requestAnimationFrame(tara)
  })
  if (main) degisim.observe(main, { childList: true, subtree: true })
  tara()

  const yagisDur = p === 1 ? () => {} : yagdir(ortuler, koyuTema, (yeni) => (p = yeni), yagdi)
  return () => {
    yagisDur()
    cancelAnimationFrame(taraNo)
    degisim.disconnect()
    boyutIzle.disconnect()
    ortuler.forEach((o) => o.kaldir())
  }
}

function yagdir(ortuler: Map<HTMLElement, Ortu>, koyuTema: boolean, ilerle: (p: number) => void, yagdi: () => void) {
  const W = document.documentElement.clientWidth
  const H = innerHeight
  const [gok, g] = tuval(W, H, 'kar-gok')
  gok.dataset.testid = 'kar-yagis'
  document.body.prepend(gok)
  // Koyu paneller (yan menü, giriş görseli) arka planı örttüğü için kendi tuvallerini alır
  const panel = W > 860 ? document.querySelector<HTMLElement>('.side,.login-art') : null
  const PW = panel?.clientWidth ?? 0
  const PH = panel?.clientHeight ?? 0
  const [yan, yg] = panel ? tuval(PW, PH, 'kar-yan') : [null, null]
  if (yan) panel?.prepend(yan)

  const acikK = katmanlar(koyuTema)
  const koyuK = panel ? katmanlar(true) : []
  const ucanlar: Ucan[] = []
  const dogur = (koyu: boolean) => {
    const K = koyu ? koyuK : acikK
    const z = Math.random()
    const k = K[z < 0.5 ? 0 : z < 0.85 ? 1 : 2]!
    ucanlar.push({
      t: k.taneler[Math.floor(Math.random() * k.taneler.length)]!, k, koyu,
      x: Math.random() * ((koyu ? PW : W) + 160) - 80, y: -10 - Math.random() * 60, v: k.hiz * (0.8 + Math.random() * 0.45),
      f: Math.random() * 6.3, hiz: 1.4 + Math.random() * 2.6, genlik: 5 + Math.random() * 11, aci: Math.random() * 6.3, don: (Math.random() - 0.5) * 1.6,
    })
  }
  let no = 0
  let t = 0
  let once = 0
  let borc = 0
  let borcYan = 0
  let kareNo = 0
  const bitir = () => {
    gok.remove()
    yan?.remove()
  }
  const kare = (z: number) => {
    const dt = Math.min((z - (once || z)) / 1000, 0.05)
    once = z
    t += dt
    // Okulun "Animasyonlar" ayarı sonradan yüklenebilir: kapalıysa yağış kesilir, örtü birikmiş gelir
    const kes = sakinMi()
    const p = kes ? 1 : yum(0.3, BITIS - 1.5, t)
    ilerle(p)
    if (t > 3) yagdi()
    const guc = yum(0, 1, t) * (1 - yum(YAGIS - 1.4, YAGIS, t))
    for (borc += (W / 8) * guc * dt; borc > 1; borc--) dogur(false)
    if (yg) for (borcYan += (PW / 9) * guc * dt; borcYan > 1; borcYan--) dogur(true)
    const ruzgar = 20 * Math.sin(t * 0.7) + 12 * Math.sin(t * 1.9 + 1) + 14
    const kutular = [...ortuler.values()].map((o) => ({ o, r: o.el.getBoundingClientRect() }))
    g?.clearRect(0, 0, W, H)
    yg?.clearRect(0, 0, PW, PH)
    for (let i = ucanlar.length; i--; ) {
      const u = ucanlar[i]!
      const eski = u.y
      u.y += u.v * dt
      u.x += (ruzgar * u.k.ruzgar + Math.cos(t * u.hiz + u.f) * u.genlik) * dt
      const konan = !u.koyu && u.k !== acikK[0] && kutular.find(({ o, r }) => u.x > r.left + 6 && u.x < r.right - 6 && eski < r.top - 6 && u.y >= r.top - 6 - o.tavan * p * 0.5)
      if (konan) konan.o.kon(u.x - konan.r.left, u.k === acikK[2] ? 1.5 : 0.9)
      if (konan || u.y > (u.koyu ? PH : H) + 12) {
        ucanlar.splice(i, 1)
        continue
      }
      const c = u.koyu ? yg : g
      if (!c) continue
      c.save()
      c.globalAlpha = u.k.alfa
      c.translate(u.x, u.y)
      c.rotate(u.aci + u.don * t)
      c.drawImage(u.t.c, -u.t.b / 2, -u.t.b / 2, u.t.b, u.t.b)
      c.restore()
    }
    const son = kes || (t >= BITIS && !ucanlar.length)
    if (son || ++kareNo % 4 === 0) for (const { o, r } of kutular) if (son || (p < 1 && r.top < H + 40 && r.bottom > 0)) o.ciz(p)
    if (son) bitir()
    else no = requestAnimationFrame(kare)
  }
  no = requestAnimationFrame(kare)
  return () => {
    cancelAnimationFrame(no)
    bitir()
  }
}
