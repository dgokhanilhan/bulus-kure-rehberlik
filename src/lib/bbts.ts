// Branş Başarı Takip Sistemi (BBTS, 0110): Hız Yayınları denemelerinde kademe kademe, ders ders okul ortalaması ve değişimi.
// Saf hesaplar ve kurum / okul karnesi okuyucu burada (birim testli); veri çekme lib/bbtsData.ts'te.
// Ders ortalamaları deneme sonuçlarından hesaplanır; karne yalnız Türkiye karşılaştırmasını ekler. Karnede sayı olarak
// yazmayan bilgi (ör. grafikteki ders bazında Türkiye ortalaması) alınmaz: veri uydurma yok.

export type Seri = 'kurumsal' | 'tg'
export const SERI_TR: Record<Seri, string> = { kurumsal: 'Kurumsal', tg: 'Türkiye geneli' }

/** Ders anahtarları (deneme şablonundaki bölüm anahtarı) → görünen ad. */
export const DERS_AD: Record<string, string> = {
  TUR: 'Türkçe',
  TDE: 'Türk Dili ve Edebiyatı',
  SOS: 'Sosyal Bilgiler',
  INK: 'T.C. İnkılap Tarihi',
  TAR: 'Tarih',
  COG: 'Coğrafya',
  FEL: 'Felsefe',
  FEL2: 'Felsefe-2',
  DIN: 'Din Kültürü',
  ING: 'İngilizce',
  MAT: 'Matematik',
  FEN: 'Fen Bilimleri',
  FIZ: 'Fizik',
  KIM: 'Kimya',
  BIY: 'Biyoloji',
}
const DERS_SIRA = ['TUR', 'TDE', 'SOS', 'INK', 'TAR', 'COG', 'FEL', 'FEL2', 'DIN', 'ING', 'MAT', 'FEN', 'FIZ', 'KIM', 'BIY']
export const dersSirasi = (a: string, b: string) => {
  const i = (k: string) => (DERS_SIRA.indexOf(k) + 1 || 99)
  return i(a) - i(b) || a.localeCompare(b)
}

/** Şablonsuz eski LGS denemelerinin soru sayıları. */
export const LGS_SORU: Record<string, number> = { TUR: 20, INK: 10, DIN: 10, ING: 10, MAT: 20, FEN: 20 }

/** Dersi okutan öğretmeni bulmak için ders adı kalıbı (Yönetim → Dersler'deki ad). */
const DERS_KALIP: Record<string, RegExp> = {
  TUR: /türkçe|türk dili/,
  TDE: /türk dili|türkçe/,
  SOS: /sosyal bilgiler/,
  INK: /inkılap/,
  TAR: /^tarih/,
  COG: /coğrafya/,
  FEL: /felsefe/,
  FEL2: /felsefe/,
  DIN: /din kültürü/,
  ING: /ingilizce/,
  MAT: /matematik|geometri/,
  FEN: /^fen bilimleri/,
  FIZ: /fizik/,
  KIM: /kimya/,
  BIY: /biyoloji/,
}
export const dersOgretmenKalibi = (kod: string, dersAdi: string) => !!DERS_KALIP[kod]?.test(dersAdi.toLocaleLowerCase('tr-TR'))

const buyuk = (s: string) => s.toLocaleUpperCase('tr-TR')
/** Ad karşılaştırması için sadeleştirme: büyük harf, yalnız harf / rakam, tek boşluk. */
export const adSade = (s: string) =>
  buyuk(s)
    .replace(/[^0-9A-ZÇĞİÖŞÜ]+/g, ' ')
    .trim()

/** Yayını Hız Yayınları mı (Denemeler'de seçilen yayın ya da deneme adında "Hız"). */
export const hizMi = (e: { name: string; publisher: string | null }) => /\bHIZ\b/.test(adSade(e.publisher ?? '')) || /\bHIZ\b/.test(adSade(e.name))

/** Seri: adında TG / Türkiye geneli geçen deneme Türkiye geneli, diğerleri kurumsal (yönetici değiştirebilir). */
export const seriTahmin = (name: string): Seri => (/\bTG\b|TÜRKİYE GENEL/.test(adSade(name)) ? 'tg' : 'kurumsal')

export interface BbtsSecim {
  exam_id: string
  dahil: boolean
  seri: Seri | null
  karne: Karne | null
  karne_dosya: string | null
  karne_at: string | null
}

/** Takipte mi: yöneticinin seçimi varsa o; yoksa yayını Hız olan deneme. */
export const takipte = (e: { name: string; publisher: string | null }, s?: Pick<BbtsSecim, 'dahil'> | null) => (s ? s.dahil : hizMi(e))

// ---------------------------------------------------------------- ortalamalar

export interface BolumSonuc {
  d?: number
  y?: number
  b?: number
  net?: number
  na?: boolean
}
export interface DersOrt {
  kod: string
  n: number
  soru: number | null
  d: number
  y: number
  b: number
  net: number
  /** net / soru × 100 (soru sayısı bilinmiyorsa null) */
  basari: number | null
}
const yuvarla = (x: number, h = 2) => Math.round(x * 10 ** h) / 10 ** h
const sayi = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)

/** Denemenin ders ders okul ortalaması. "Uygulanmadı" (na) ya da okunamayan bölüm ortalamaya girmez. */
export function dersOrtalamalari(sonuclar: { subjects: Record<string, BolumSonuc> | null }[], soruSayisi: Record<string, number>): DersOrt[] {
  const top = new Map<string, { n: number; d: number; y: number; b: number; net: number }>()
  for (const r of sonuclar) {
    for (const [kod, s] of Object.entries(r.subjects ?? {})) {
      if (!s || typeof s !== 'object' || s.na) continue
      const d = sayi(s.d), y = sayi(s.y), b = sayi(s.b), net = sayi(s.net)
      if (![d, y, b, net].every(Number.isFinite)) continue
      const t = top.get(kod) ?? { n: 0, d: 0, y: 0, b: 0, net: 0 }
      t.n++; t.d += d; t.y += y; t.b += b; t.net += net
      top.set(kod, t)
    }
  }
  return [...top.entries()]
    .map(([kod, t]) => {
      const soru = soruSayisi[kod] ?? null
      const net = t.net / t.n
      return { kod, n: t.n, soru, d: yuvarla(t.d / t.n), y: yuvarla(t.y / t.n), b: yuvarla(t.b / t.n), net: yuvarla(net), basari: soru ? yuvarla((net / soru) * 100, 1) : null }
    })
    .sort((a, b) => dersSirasi(a.kod, b.kod))
}

export interface Degisim {
  /** 'net': iki denemede soru sayısı aynı, fark net olarak; 'yuzde': soru sayısı farklı, fark başarı yüzdesi puanı olarak */
  tur: 'net' | 'yuzde'
  fark: number
}
/** Bir önceki denemeye göre değişim. Soru sayısı farklıysa netler karşılaştırılamaz: başarı yüzdesi farkı verilir. */
export function degisim(onceki: DersOrt | undefined, simdiki: DersOrt | undefined): Degisim | null {
  if (!onceki || !simdiki) return null
  if (onceki.soru != null && onceki.soru === simdiki.soru) return { tur: 'net', fark: yuvarla(simdiki.net - onceki.net) }
  if (onceki.basari == null || simdiki.basari == null) return null
  return { tur: 'yuzde', fark: yuvarla(simdiki.basari - onceki.basari, 1) }
}

const imzali = (x: number, h: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toLocaleString('tr-TR', { minimumFractionDigits: h, maximumFractionDigits: h })}`
export const degisimMetni = (g: Degisim) => (g.tur === 'net' ? `${imzali(g.fark, 2)} net` : `${imzali(g.fark, 1)} puan (%)`)
export const yon = (g: Degisim | null): 'up' | 'down' | 'n' => (!g || Math.abs(g.fark) < 0.005 ? 'n' : g.fark > 0 ? 'up' : 'down')
export const ondalik = (x: number, h = 2) => x.toLocaleString('tr-TR', { minimumFractionDigits: h, maximumFractionDigits: h })

// ---------------------------------------------------------------- karne okuyucu

export interface Siralama {
  sira: number
  katilim: number
  ortalama: number
}
export interface KarneDers {
  kod: string
  ad: string
  soru: number
  d: number
  y: number
  b: number
  net: number
  basari: number
  /** Türkiye genelinde kurumlar arasında ders sırası (yalnız ortaokul karnesinde yazar) */
  genelSira: number | null
}
export interface Karne {
  v: 1
  bicim: 'ortaokul' | 'lise'
  baslik: string
  sinif: number | null
  puan: number | null
  ilce: Siralama | null
  il: Siralama | null
  genel: Siralama | null
  dersler: KarneDers[]
  uyarilar: string[]
}

/** Karnedeki ders başlığı → ders anahtarı. Uzun olan önce denenir ("İNKILAP TARİHİ" "TARİH"ten önce). */
const KARNE_DERS: [string, string][] = (
  [
    ['T.C. İNKILAP TARİHİ', 'INK'],
    ['İNKILAP TARİHİ', 'INK'],
    ['SOSYAL BİLGİLER', 'SOS'],
    ['FEN BİLİMLERİ', 'FEN'],
    ['TÜRK DİLİ VE EDEBİYATI', 'TDE'],
    ['TÜRK DİLİ', 'TDE'],
    ['TÜRKÇE', 'TUR'],
    ['DİN KÜLTÜRÜ', 'DIN'],
    ['DİN KÜLTÜR', 'DIN'],
    ['FELSEFE-1', 'FEL'],
    ['FELSEFE-2', 'FEL2'],
    ['FELSEFE', 'FEL'],
    ['COĞRAFYA', 'COG'],
    ['TARİH', 'TAR'],
    ['İNGİLİZCE', 'ING'],
    ['MATEMATİK', 'MAT'],
    ['FİZİK', 'FIZ'],
    ['KİMYA', 'KIM'],
    ['BİYOLOJİ', 'BIY'],
  ] as [string, string][]
).sort((a, b) => b[0].length - a[0].length)
const kacis = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')
const HARF = 'A-ZÇĞİÖŞÜa-zçğıöşü'
const DERS_RE = `(?<![${HARF}])(${KARNE_DERS.map(([a]) => kacis(a)).join('|')})(?![${HARF}0-9-])`
const kodOf = (ad: string) => KARNE_DERS.find(([a]) => a === ad)?.[1] ?? ''
const S = '(-?\\d+(?:[.,]\\d+)?)'
const num = (s: string) => Number(s.replace(',', '.'))

function siralama(metin: string, etiket: string): Siralama | null {
  const m = metin.match(new RegExp(`(?<![${HARF}])${etiket}\\s+Sıra\\s*:\\s*(\\d+)\\s+Katılım\\s*:\\s*(\\d+)\\s+Ortalama\\s*:\\s*${S}`))
  return m ? { sira: Number(m[1]), katilim: Number(m[2]), ortalama: num(m[3]!) } : null
}

/**
 * Hız Yayınları kurum / okul karnesi (PDF'in sayfa sayfa düz metni) → özet. Okunamayan alan null kalır; ders hiç
 * okunamazsa hata verir. İki biçim: ortaokul (5-8; ders kutuları "D: Y: B: N: %" ve ders ders Türkiye sırası) ve
 * lise (9-12; ders kutularında soru / doğru / yanlış / boş / net).
 */
export function karneOku(sayfalar: string[]): Karne {
  const satirlar = sayfalar.flatMap((s) => s.split(/\r?\n/)).map((s) => s.trim()).filter(Boolean)
  const metin = satirlar.join(' ').replace(/\s+/g, ' ')
  if (!/SONUÇ BELGESİ/.test(metin) || !/KURUM SINAV/.test(metin)) throw new Error('Bu dosya bir kurum / okul karnesine benzemiyor.')
  const bi = satirlar.findIndex((s) => s === 'SONUÇ BELGESİ')
  const baslik = bi >= 0 ? (satirlar[bi + 1] ?? '') : ''
  const sm = baslik.match(/^(\d{1,2})\s*\.?\s*SINIF/i)
  const sinif = sm ? Number(sm[1]) : null
  const pm = metin.match(new RegExp(`PUAN\\s+${S}`))
  const uyarilar: string[] = []
  const dersler: KarneDers[] = []
  const ortaokul = new RegExp(`${DERS_RE}\\s+D:\\s*${S}`).test(metin)

  if (ortaokul) {
    const re = new RegExp(`${DERS_RE}\\s+D:\\s*${S}\\s+Y:\\s*${S}\\s+B:\\s*${S}\\s+N:\\s*${S}\\s*%\\s*${S}`, 'g')
    for (const m of metin.matchAll(re)) {
      const [d, y, b, net, basari] = [m[2], m[3], m[4], m[5], m[6]].map((x) => num(x!)) as [number, number, number, number, number]
      dersler.push({ kod: kodOf(m[1]!), ad: m[1]!, soru: Math.round(d + y + b), d, y, b, net, basari, genelSira: null })
    }
    // Sıralama tablosu: önce ders başlıkları sırayla, sonra her ders için "Genel Sıra: n" aynı sırayla
    const si = metin.indexOf('SIRALAMA')
    if (si >= 0) {
      const kuyruk = metin.slice(si + 8)
      const ilk = kuyruk.search(/İlçe Sıra/)
      const basliklar = [...kuyruk.slice(0, ilk < 0 ? undefined : ilk).matchAll(new RegExp(DERS_RE, 'g'))].map((m) => kodOf(m[1]!))
      const siralar = [...kuyruk.matchAll(/Genel Sıra\s*:\s*(\d+)/g)].map((m) => Number(m[1]))
      if (basliklar.length && basliklar.length === siralar.length) {
        basliklar.forEach((k, i) => {
          const d = dersler.find((x) => x.kod === k)
          if (d) d.genelSira = siralar[i]!
        })
      } else if (basliklar.length || siralar.length) uyarilar.push('Ders sıralaması tablosu okunamadı.')
    }
  } else {
    const re = new RegExp(`${DERS_RE}\\s+(?:Soru Sayısı Doğru Yanlış Boş Net\\s+)?(\\d+)\\s+${S}\\s+${S}\\s+${S}\\s+${S}\\s+Başarı\\s*:\\s*%\\s*(-?\\d+)`, 'g')
    for (const m of metin.matchAll(re)) {
      const soru = Number(m[2])
      const [d, y, b, net] = [m[3], m[4], m[5], m[6]].map((x) => num(x!)) as [number, number, number, number]
      dersler.push({ kod: kodOf(m[1]!), ad: m[1]!, soru, d, y, b, net, basari: yuvarla((net / soru) * 100, 2), genelSira: null })
    }
  }

  // Tutarlılık: lisede doğru + yanlış + boş = soru; her iki biçimde net = doğru − yanlış / k (ortaokul 3, lise 4)
  const k = ortaokul ? 3 : 4
  const tekil = new Map<string, KarneDers>()
  for (const d of dersler) {
    if (tekil.has(d.kod)) continue
    if (Math.abs(d.d + d.y + d.b - d.soru) > 0.06) uyarilar.push(`${d.ad}: doğru + yanlış + boş soru sayısını tutmuyor.`)
    else if (Math.abs(d.d - d.y / k - d.net) > 0.03) uyarilar.push(`${d.ad}: net, doğru ve yanlış sayısıyla tutmuyor.`)
    tekil.set(d.kod, d)
  }
  if (!tekil.size) throw new Error('Karnede ders sonuçları okunamadı.')
  return {
    v: 1,
    bicim: ortaokul ? 'ortaokul' : 'lise',
    baslik,
    sinif,
    puan: pm ? num(pm[1]!) : null,
    ilce: siralama(metin, 'İLÇE'),
    il: siralama(metin, 'İL'),
    genel: siralama(metin, 'GENEL'),
    dersler: [...tekil.values()].sort((a, b) => dersSirasi(a.kod, b.kod)),
    uyarilar,
  }
}

/** Karneyi sistemdeki denemeyle eşleştir: aynı ad (ve biliniyorsa aynı sınıf). Birden çok aday varsa soru sayıları da tutmalı. */
export function karneEslestir<E extends { id: string; name: string; grade: number | null }>(
  k: Pick<Karne, 'baslik' | 'sinif' | 'dersler'>,
  denemeler: E[],
  soruSayisi: (e: E) => Record<string, number>,
): E | null {
  const ad = adSade(k.baslik)
  let aday = denemeler.filter((e) => adSade(e.name) === ad && (k.sinif == null || e.grade === k.sinif))
  if (aday.length > 1) aday = aday.filter((e) => k.dersler.every((d) => soruSayisi(e)[d.kod] === d.soru))
  return aday.length === 1 ? aday[0]! : null
}
