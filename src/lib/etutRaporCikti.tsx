// Etüt günü raporu çıktısı: A4 dikey sayfalar canvas'a çizilir. Görsel = 1. sayfa (özet), PDF = bütün sayfalar.
// Yalnız "Görsel indir" / "PDF indir"e basılınca yüklenir. Veri: etutRapor.ts.
import { Document, Image, Page, pdf } from '@react-pdf/renderer'
import logo from '@/assets/okul-logo.jpg?url'
import { KADEME_TR } from './etut'
import { TUR_AD, yuzde, type EtutTuru, type Rapor } from './etutRapor'

export interface RaporBilgi {
  okul: string
  logo?: boolean
  yayinda?: boolean
}

const W = 794 // A4 dikey, CSS px
const H = 1123
const K = 2
const M = 44 // kenar boşluğu
const ALT = H - 50
const C = {
  ink: '#1b2a2f',
  ink2: '#3b4a50',
  muted: '#56636a',
  line: '#e3ddd0',
  sunken: '#f1ece2',
  primary: '#1f5f5b',
  primarySoft: '#e1eeeb',
  signal: '#b5541a',
  signalSoft: '#fbe9da',
  gold: '#e7c57a',
}
const TUR_RENK: Record<EtutTuru, string> = { akilli: C.primary, grup: '#6b5ca5', eksik: C.signal, birebir: '#2f7d9a', talep: '#a3712b', konu: C.muted, sinif: '#8a6d12', deneme: '#7c4dff' }
const SANS = '"IBM Plex Sans", system-ui, sans-serif'
const SERIF = 'Fraunces, Georgia, serif'
const f = (px: number, w = 400, aile = SANS) => `${w} ${px}px ${aile}`

const tarihUzun = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })

let logoImg: Promise<HTMLImageElement | null> | null = null
const logoYukle = () =>
  (logoImg ??= new Promise((res) => {
    const i = new window.Image()
    i.onload = () => res(i)
    i.onerror = () => res(null)
    i.src = logo
  }))

function kisalt(g: CanvasRenderingContext2D, t: string, maxW: number): string {
  if (g.measureText(t).width <= maxW) return t
  let k = t
  while (k.length > 1 && g.measureText(`${k}…`).width > maxW) k = k.slice(0, -1)
  return `${k}…`
}
/** Yazıyı satırlara böler (en çok `enCok` satır; fazlası "…"). */
function satirla(g: CanvasRenderingContext2D, t: string, maxW: number, enCok = 3): string[] {
  const out: string[] = []
  let s = ''
  for (const w of t.split(/\s+/)) {
    const d = s ? `${s} ${w}` : w
    if (g.measureText(d).width <= maxW || !s) s = d
    else {
      out.push(s)
      s = w
    }
  }
  if (s) out.push(s)
  if (out.length > enCok) {
    const k = out.slice(0, enCok)
    k[enCok - 1] = kisalt(g, `${k[enCok - 1]} ${out.slice(enCok).join(' ')}`, maxW)
    return k
  }
  return out.map((x) => kisalt(g, x, maxW))
}

interface Kolon {
  b: string
  w: number // oran
  sag?: boolean
}

class Sayfalar {
  sayfalar: HTMLCanvasElement[] = []
  g!: CanvasRenderingContext2D
  y = 0
  constructor(
    private r: Rapor,
    private b: RaporBilgi,
    private logo: HTMLImageElement | null,
  ) {}
  yeni() {
    const cv = document.createElement('canvas')
    cv.width = W * K
    cv.height = H * K
    const g = cv.getContext('2d')!
    g.scale(K, K)
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, W, H)
    this.sayfalar.push(cv)
    this.g = g
    const ilk = this.sayfalar.length === 1
    if (ilk) this.basBuyuk()
    else this.basKucuk()
    this.alt()
  }
  private basBuyuk() {
    const g = this.g
    g.fillStyle = C.primary
    g.fillRect(0, 0, W, 132)
    g.fillStyle = C.gold
    g.fillRect(0, 132, W, 4)
    let x = M
    if (this.b.logo !== false && this.logo) {
      g.save()
      g.beginPath()
      g.arc(M + 32, 66, 32, 0, Math.PI * 2)
      g.fillStyle = '#fff'
      g.fill()
      g.clip()
      g.drawImage(this.logo, M + 4, 38, 56, 56)
      g.restore()
      x = M + 80
    }
    g.fillStyle = 'rgba(255,255,255,.78)'
    g.font = f(12, 600)
    g.letterSpacing = '1.5px'
    g.fillText(kisalt(g, this.b.okul.toLocaleUpperCase('tr'), W - x - M), x, 46)
    g.letterSpacing = '0px'
    g.fillStyle = '#fff'
    g.font = f(28, 600, SERIF)
    g.fillText(`Etüt Günü Raporu · ${KADEME_TR[this.r.kademe]}`, x, 82)
    g.font = f(15, 400)
    g.fillStyle = 'rgba(255,255,255,.88)'
    g.fillText(tarihUzun(this.r.tarih) + (this.b.yayinda === false ? ' · taslak program' : ''), x, 108)
    this.y = 162
  }
  private basKucuk() {
    const g = this.g
    g.fillStyle = C.primary
    g.fillRect(0, 0, W, 6)
    g.font = f(12, 600)
    g.fillStyle = C.muted
    g.fillText(`Etüt Günü Raporu · ${KADEME_TR[this.r.kademe]} · ${tarihUzun(this.r.tarih)}`, M, 34)
    g.strokeStyle = C.line
    g.beginPath()
    g.moveTo(M, 46)
    g.lineTo(W - M, 46)
    g.stroke()
    this.y = 70
  }
  private alt() {
    const g = this.g
    g.font = f(10.5, 400)
    g.fillStyle = C.muted
    g.fillText('Yoklaması alınmayan kayıt katılıma girmez. Akıllı Etüt pekiştirmesine yazılan öğrencinin ünitesi gelip gelmediğine bakılmadan kapanır.', M, H - 26)
    g.textAlign = 'right'
    g.fillText(String(this.sayfalar.length), W - M, H - 26)
    g.textAlign = 'left'
  }
  yer(h: number) {
    if (this.y + h > ALT) this.yeni()
  }
  baslik(t: string, alt?: string) {
    this.yer(70)
    const g = this.g
    g.fillStyle = C.ink
    g.font = f(18, 600, SERIF)
    g.fillText(t, M, this.y + 18)
    this.y += 26
    if (alt) {
      g.font = f(11.5, 400)
      g.fillStyle = C.muted
      for (const s of satirla(g, alt, W - 2 * M, 2)) {
        g.fillText(s, M, this.y + 12)
        this.y += 15
      }
    }
    this.y += 8
  }
  kpi(kartlar: { b: string; s: string; a: string; vurgu?: boolean }[]) {
    const g = this.g
    const n = kartlar.length
    const gap = 10
    const w = (W - 2 * M - gap * (n - 1)) / n
    const h = 98
    this.yer(h + 16)
    kartlar.forEach((k, i) => {
      const x = M + i * (w + gap)
      g.beginPath()
      g.roundRect(x, this.y, w, h, 12)
      g.fillStyle = k.vurgu ? C.primarySoft : C.sunken
      g.fill()
      g.fillStyle = k.vurgu ? C.primary : C.ink
      g.font = f(30, 600, SERIF)
      g.fillText(kisalt(g, k.b, w - 24), x + 12, this.y + 38)
      g.fillStyle = C.ink2
      g.font = f(12, 600)
      let yy = this.y + 58
      for (const s of satirla(g, k.s, w - 24, 2)) {
        g.fillText(s, x + 12, yy)
        yy += 14
      }
      g.fillStyle = C.muted
      g.font = f(10.5, 400)
      g.fillText(kisalt(g, k.a, w - 24), x + 12, this.y + h - 10)
    })
    this.y += h + 18
  }
  bar(x: number, y: number, w: number, deger: number | null) {
    const g = this.g
    g.beginPath()
    g.roundRect(x, y, w, 7, 4)
    g.fillStyle = '#e9e3d6'
    g.fill()
    if (deger) {
      g.beginPath()
      g.roundRect(x, y, Math.max(4, w * deger), 7, 4)
      g.fillStyle = C.primary
      g.fill()
    }
  }
  turler() {
    const g = this.g
    const r = this.r
    const h = 40
    for (const t of r.turler) {
      this.yer(h + 6)
      const k = t.geldi + t.gelmedi ? t.geldi / (t.geldi + t.gelmedi) : null
      g.fillStyle = C.sunken
      g.beginPath()
      g.roundRect(M, this.y, W - 2 * M, h, 8)
      g.fill()
      g.fillStyle = TUR_RENK[t.tur]
      g.fillRect(M, this.y, 5, h)
      g.fillStyle = C.ink
      g.font = f(13.5, 600)
      g.fillText(TUR_AD[t.tur], M + 16, this.y + 25)
      g.font = f(12.5, 500)
      g.fillStyle = C.ink2
      g.fillText(`${t.etut} etüt · ${t.ogrenci} öğrenci`, M + 300, this.y + 25)
      this.bar(M + 480, this.y + 18, 120, k)
      g.fillStyle = C.ink2
      g.fillText(`${yuzde(k)} katılım`, M + 612, this.y + 25)
      this.y += h + 6
    }
    this.y += 10
  }
  tablo(kolonlar: Kolon[], satirlar: (string | { t: string; renk?: string; kalin?: boolean; bar?: number | null })[][], enCokSatir = 2) {
    const tw = W - 2 * M
    const top = kolonlar.reduce((a, k) => a + k.w, 0)
    const ws = kolonlar.map((k) => (k.w / top) * tw)
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0))
    const bas = () => {
      this.g.font = f(10.5, 600)
      this.g.fillStyle = C.muted
      kolonlar.forEach((k, i) => {
        this.g.textAlign = k.sag ? 'right' : 'left'
        this.g.fillText(k.b.toLocaleUpperCase('tr'), k.sag ? xs[i]! + ws[i]! - 6 : xs[i]! + 6, this.y + 12)
      })
      this.g.textAlign = 'left'
      this.g.strokeStyle = '#cfc6b4'
      this.g.beginPath()
      this.g.moveTo(M, this.y + 19)
      this.g.lineTo(W - M, this.y + 19)
      this.g.stroke()
      this.y += 24
    }
    this.yer(60)
    bas()
    satirlar.forEach((s, si) => {
      const hucre = s.map((c) => (typeof c === 'string' ? { t: c } : c))
      this.g.font = f(12, 400)
      const parca = hucre.map((c, i) => (c.bar !== undefined ? [c.t] : satirla(this.g, c.t, ws[i]! - 12, enCokSatir)))
      const h = Math.max(...parca.map((p) => p.length)) * 15 + 10
      if (this.y + h > ALT) {
        this.yeni()
        bas()
      }
      const gg = this.g
      if (si % 2 === 1) {
        gg.fillStyle = '#faf8f3'
        gg.fillRect(M, this.y - 2, tw, h)
      }
      hucre.forEach((c, i) => {
        const k = kolonlar[i]!
        gg.fillStyle = c.renk ?? C.ink
        gg.font = f(12, c.kalin ? 600 : 400)
        if (c.bar !== undefined) {
          const bw = Math.min(80, ws[i]! - 56)
          this.bar(xs[i]! + 6, this.y + 6, bw, c.bar)
          gg.fillStyle = C.ink2
          gg.fillText(c.t, xs[i]! + 14 + bw, this.y + 13)
          return
        }
        gg.textAlign = k.sag ? 'right' : 'left'
        parca[i]!.forEach((p, j) => gg.fillText(p, k.sag ? xs[i]! + ws[i]! - 6 : xs[i]! + 6, this.y + 13 + j * 15))
        gg.textAlign = 'left'
      })
      this.y += h
    })
    this.y += 14
  }
  metin(t: string, renk = C.ink2, px = 12) {
    const g = this.g
    g.font = f(px, 400)
    for (const s of satirla(g, t, W - 2 * M, 40)) {
      this.yer(16)
      this.g.font = f(px, 400)
      this.g.fillStyle = renk
      this.g.fillText(s, M, this.y + 12)
      this.y += 16
    }
    this.y += 8
  }
}

async function ciz(r: Rapor, b: RaporBilgi, yalnizOzet: boolean): Promise<HTMLCanvasElement[]> {
  await Promise.all([f(16, 400), f(16, 500), f(16, 600), f(16, 600, SERIF)].map((x) => document.fonts?.load(x, 'ÇĞİÖŞÜçğıöşü Aa0').catch(() => null))).catch(() => null)
  const s = new Sayfalar(r, b, b.logo === false ? null : await logoYukle())
  s.yeni()
  const o = r.ozet
  s.kpi([
    { b: String(o.etut), s: 'etüt', a: `${o.ogretmen} öğretmen` },
    { b: String(o.ogrenci), s: 'öğrenci yazıldı', a: `${o.yazilan} etüt kaydı` },
    { b: yuzde(o.katilim), s: 'katılım', a: `${o.geldi} geldi · ${o.gelmedi} gelmedi`, vurgu: true },
    { b: String(o.gelenOgrenci), s: 'öğrenci en az bir etüde geldi', a: `${o.hicGelmeyen} öğrenci hiç gelmedi` },
    { b: String(o.yazilmayan), s: 'öğrenciye etüt yazılmadı', a: KADEME_TR[r.kademe] + ' genelinde' },
  ])
  if (o.yoklamaYok || r.yoklamasiz.length)
    s.metin(`${o.yoklamaYok} kaydın yoklaması alınmadı${r.yoklamasiz.length ? ` (yoklamasız ${r.yoklamasiz.length} etüt: ${r.yoklamasiz.join(', ')})` : ''}.`, C.signal, 11.5)
  s.baslik('Etüt türleri')
  s.turler()
  s.baslik('Sınıf düzeyleri')
  s.tablo(
    [{ b: 'Sınıf', w: 1.2 }, { b: 'Etüt alan', w: 1.3, sag: true }, { b: 'Geldi', w: 1, sag: true }, { b: 'Gelmedi', w: 1, sag: true }, { b: 'Yoklama yok', w: 1.3, sag: true }, { b: 'Katılım', w: 2 }],
    r.duzeyler.map((d) => [{ t: `${d.duzey}. sınıf`, kalin: true }, `${d.ogrenci} / ${d.toplam}`, String(d.geldi), String(d.gelmedi), String(d.yoklamaYok), { t: yuzde(d.katilim), bar: d.katilim }]),
  )
  if (r.uniteler.length) {
    s.baslik('Deneme eksiklerinden işlenen üniteler', 'Yazılan öğrenciler için ünite kapandı; sonraki Akıllı Etüt önerisine girmez. Yeni denemede yeni yanlış olursa yeniden çıkar.')
    s.tablo(
      [{ b: 'Sınıf', w: 0.6 }, { b: 'Ünite', w: 3.2 }, { b: 'Öğretmen', w: 2 }, { b: 'Yazılan', w: 0.9, sag: true }, { b: 'Geldi', w: 0.8, sag: true }, { b: 'Gelmedi', w: 0.9, sag: true }],
      r.uniteler.map((u) => [u.duzey ? `${u.duzey}.` : '—', { t: u.unite, kalin: true }, u.ogretmen, String(u.yazilan), String(u.geldi), String(u.gelmedi)]),
    )
  }
  if (yalnizOzet) return s.sayfalar.slice(0, 1)

  s.baslik('Öğretmenler')
  s.tablo(
    [{ b: 'Öğretmen', w: 3 }, { b: 'Etüt', w: 0.8, sag: true }, { b: 'Yazılan', w: 1, sag: true }, { b: 'Geldi', w: 0.9, sag: true }, { b: 'Gelmedi', w: 1, sag: true }, { b: 'Katılım', w: 2 }],
    r.ogretmenler.map((t) => [{ t: t.ad, kalin: true }, String(t.etut), String(t.yazilan), String(t.geldi), String(t.gelmedi), { t: yuzde(t.katilim), bar: t.katilim }]),
  )
  if (r.mesgul.length) s.metin(`Etüt dışı: ${r.mesgul.map((m) => `${m.ogretmen} (${m.not}, ${m.dersler.join('-')}. ders)`).join(' · ')}`, C.muted, 11)
  s.baslik('Saat saat etütler')
  s.tablo(
    [{ b: 'Saat', w: 1.2 }, { b: 'Öğretmen', w: 1.9 }, { b: 'Konu', w: 3.3 }, { b: 'Tür', w: 1.5 }, { b: 'Salon', w: 1 }, { b: 'Geldi/Yazılan', w: 1.3, sag: true }],
    r.etutler.map((e) => [
      `${e.ders}. ders ${e.saat.split('–')[0] ?? ''}`,
      e.ogretmen,
      e.konu,
      { t: TUR_AD[e.tur].replace(/ \(.*\)$/, ''), renk: TUR_RENK[e.tur] },
      e.salon || '—',
      e.yoklamaYok === e.yazilan ? `yoklama yok / ${e.yazilan}` : `${e.geldi} / ${e.yazilan}`,
    ]),
  )
  s.baslik('Gelmeyen öğrenciler', r.gelmeyenler.length ? 'Önce hiçbir etüde gelmeyenler; kaçırdığı konular telafi için.' : undefined)
  if (r.gelmeyenler.length)
    s.tablo(
      [{ b: 'Öğrenci', w: 2.4 }, { b: 'Sınıf', w: 1 }, { b: 'Gelmediği', w: 1.1, sag: true }, { b: 'Kaçırdığı konular', w: 4.5 }],
      r.gelmeyenler.map((x) => [{ t: x.ad + (x.kacirilan === x.toplam ? ' · hiç gelmedi' : ''), kalin: x.kacirilan === x.toplam }, x.sinif, `${x.kacirilan} / ${x.toplam}`, x.konular.join(' · ')]),
      3,
    )
  else s.metin('Yoklaması alınan etütlerin hepsine gelindi.')
  if (r.yazilmayanlar.length) {
    s.baslik(`Etüt yazılmayan öğrenciler (${r.yazilmayanlar.length})`)
    s.metin(r.yazilmayanlar.map((y) => `${y.ad} (${y.sinif})`).join(' · '), C.ink2, 11.5)
  }
  return s.sayfalar
}

export async function raporPng(r: Rapor, b: RaporBilgi): Promise<Blob> {
  const [cv] = await ciz(r, b, true)
  return new Promise((res, rej) => cv!.toBlob((x) => (x ? res(x) : rej(new Error('Görsel üretilemedi'))), 'image/png'))
}

export async function raporPdf(r: Rapor, b: RaporBilgi): Promise<Blob> {
  const sayfalar = (await ciz(r, b, false)).map((c) => c.toDataURL('image/jpeg', 0.92))
  return pdf(
    <Document title={`Etüt günü raporu · ${KADEME_TR[r.kademe]} · ${r.tarih}`} author={b.okul} language="tr">
      {sayfalar.map((src, i) => (
        <Page key={i} size="A4" style={{ padding: 0 }} wrap={false}>
          <Image src={src} style={{ width: 595.28, height: 841.89 }} />
        </Page>
      ))}
    </Document>,
  ).toBlob()
}
