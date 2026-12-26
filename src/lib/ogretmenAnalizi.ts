// Öğretmen Analizi (iki sayfalık PDF) içeriği: sınıf analizinden kuralla üretilir, yapay zekâ çağrısı yoktur.
// Yalnız öğretmen ve yönetici içindir: öğrenci adı ve sıralama içerir (CLAUDE.md kural 3).
import { fmt, type Dataset, type SubjectDef } from './analiz'
import { denemeKisaAd } from './denemeAd'
import { birOndalik, konuEtiketi, ortalamayaGore, type KonuSatiri, type SinifAnalizi } from './sinifAnalizi'

/** Ders değişimi bu kadar netten azsa öne çıkarılmaz. */
const DERS_ESIK = 1.5
const KONU_SAYISI = 10
const GRAFIK_DENEME = 8
export const TAKIP_NET = 5
export const TAKIP_DEVAMSIZ = 5

export interface OgretmenAnalizi {
  sinif: string
  okul: string
  logo: boolean
  tarih: string
  /** Branş öğretmeninin analizi tek dersi kapsar; başlıkta yazar */
  ders: string | null
  sonDeneme: string
  sonuc: string
  aciklama: string
  gostergeler: { deger: string; ad: string }[]
  ogrenciler: { sira: string; ad: string; ort: string; son: string | null; katilim: string; tam: boolean; seyir: (number | null)[]; zayif: { ad: string; pct: number } | null }[]
  /** Sınıfın deneme deneme net ortalaması (en çok son 8) */
  seyir: { ad: string; net: number }[]
  seyirKisaldi: boolean
  /** Tek dersli analizde boş */
  dersler: { ad: string; fark: number }[]
  konular: { ders: string; satirlar: { ad: string; kod: string | null; yanlis: number; toplam: number }[] }[]
  konuNotu: string
  takip: { ad: string; kisiler: string }[]
}

export const eksi = (n: number) => (birOndalik(n) > 0 ? '+' : birOndalik(n) < 0 ? '−' : '') + fmt(Math.abs(n))
const dersAdi = (d: SubjectDef) => d.ad.replace(/^T\.C\. /, '').replace(/^(TYT|AYT) /, '').replace(/^(Din Kültürü) ve Ahlak Bilgisi$/, '$1')
/** Cümle içinde dersin adı ve "-de" hâli; tanınmayan derste "… dersi / dersinde". */
const DERS_YAZI: [RegExp, string, string][] = [
  [/^fen/i, 'fen', 'fende'],
  [/matematik/i, 'matematik', 'matematikte'],
  [/^türkçe/i, 'Türkçe', 'Türkçede'],
  [/ink[ıi]lap/i, 'inkılap tarihi', 'inkılap tarihinde'],
  [/^din/i, 'din kültürü', 'din kültüründe'],
  [/^ingilizce|^İngilizce/, 'İngilizce', 'İngilizcede'],
  [/^yabancı dil/i, 'yabancı dil', 'yabancı dilde'],
  [/^sosyal bilgiler/i, 'sosyal bilgiler', 'sosyal bilgilerde'],
  [/^sosyal bilimler/i, 'sosyal bilimler', 'sosyal bilimlerde'],
]
const dersYazi = (ad: string) => {
  const x = DERS_YAZI.find(([k]) => k.test(ad))
  return x ? { yalin: x[1], de: x[2] } : { yalin: `${ad} dersi`, de: `${ad} dersinde` }
}
const basHarf = (t: string) => t.slice(0, 1).toLocaleUpperCase('tr') + t.slice(1)
const kisalt = (t: string, n = 100) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')}…`)
const oran = (k: KonuSatiri) => k.yanlis.length / k.soruldu
const konuCumlesi = (k: KonuSatiri, giren: number) => {
  const kim = k.soruldu === giren ? 'son denemeye giren' : 'konu sonucu okunan'
  return `“${kisalt(konuEtiketi(k.outcome).ad)}” konusunda ${kim} ${k.yanlis.length === k.soruldu ? `${k.soruldu} öğrencinin tamamının` : `${k.soruldu} öğrenciden ${k.yanlis.length} öğrencinin`} yanlışı var.`
}

/** Bir cümlelik ana sonuç ve 1-2 cümlelik açıklama. */
export function anaSonuc(A: SinifAnalizi, ds: Dataset, dersler: { ad: string; fark: number }[], konular: KonuSatiri[]): { sonuc: string; aciklama: string } {
  const tek = ds.subjects.length === 1 ? dersYazi(dersAdi(ds.subjects[0]!)) : null
  const D = A.ozet.netDegisim ? birOndalik(A.ozet.netDegisim.fark) : null
  const dusen = dersler.filter((d) => d.fark < 0).sort((a, b) => a.fark - b.fark)
  const artan = dersler.filter((d) => d.fark > 0).sort((a, b) => b.fark - a.fark)
  // En çok öğrencide en zayıf çıkan ders
  const say = new Map<string, number>()
  for (const r of A.satirlar) if (r.zayifDers) say.set(r.zayifDers.code, (say.get(r.zayifDers.code) ?? 0) + 1)
  const [zKod, zSay] = [...say].sort((a, b) => b[1] - a[1])[0] ?? []
  const zDers = zKod && !tek ? ds.subjects.find((x) => x.code === zKod) : undefined
  const zayif = zDers ? dersYazi(dersAdi(zDers)).yalin : null
  const girenler = A.satirlar.filter((r) => r.zayifDers).length

  let sonuc: string
  let odak: string | null = null
  const cumle: string[] = []
  const degisim = (l: { ad: string; fark: number }[]) => l.map((d) => `${dersYazi(d.ad).yalin} ${fmt(Math.abs(d.fark))} net`).join(', ')
  if (D === null) sonuc = tek ? `${basHarf(tek.yalin)} için karşılaştırılacak önceki deneme yok.` : zayif ? `Karşılaştırılacak önceki deneme yok, öncelik ${zayif}.` : 'Karşılaştırılacak önceki deneme yok.'
  else if (D <= -1) {
    const [a, b] = dusen
    if (tek) sonuc = `${basHarf(tek.de)} son denemede düşüş var.`
    else if (a && b && b.fark <= -3 && b.fark <= a.fark * 0.6) sonuc = `${basHarf(dersYazi(a.ad).yalin)} ve ${dersYazi(b.ad).yalin} birlikte geriledi${artan[0] ? `, ${dersYazi(artan[0].ad).yalin} yükseldi` : ''}.`
    else sonuc = a ? `Son denemede düşüş var, en büyük kayıp ${dersYazi(a.ad).de}.` : 'Son denemede düşüş var.'
    odak = a?.ad ?? null
  } else if (D >= 1) {
    sonuc = tek ? `${basHarf(tek.de)} son denemede yükseliş var.` : artan[0] ? `Son denemede yükseliş var, en büyük artış ${dersYazi(artan[0].ad).de}.` : 'Son denemede yükseliş var.'
    odak = dusen[0]?.ad ?? null
  } else {
    sonuc = tek ? `${basHarf(tek.de)} netler önceki denemeye yakın.` : `Netler önceki denemeye yakın${zayif ? `, ortak ihtiyaç ${zayif}` : ''}.`
    odak = zDers ? dersAdi(zDers) : null
  }
  if (!tek && (dusen.length || artan.length)) {
    const p = [dusen.length ? `${degisim(dusen.slice(0, 2))} geriledi` : '', artan.length ? `${degisim(artan.slice(0, 2))} yükseldi` : ''].filter(Boolean)
    cumle.push(`Ders ortalamalarında ${p.join('; ')}.`)
  } else if (zayif && zSay) cumle.push(`Sonucu olan ${girenler} öğrenciden ${zSay} öğrencide en zayıf ders ${zayif}.`)
  const konu = konular.find((k) => odak && dersAdi(ds.subjects.find((x) => x.code === k.outcome.subject) ?? { code: '', ad: '', short: '', q: 0 }) === odak) ?? konular[0]
  if (konu) cumle.push(konuCumlesi(konu, A.ozet.sonGiren))
  return { sonuc, aciklama: cumle.join(' ') }
}

export function ogretmenAnalizi(A: SinifAnalizi, ds: Dataset, b: { sinif: string; okul: string; logo: boolean; tarih: string; ders?: string | null }): OgretmenAnalizi {
  const tekDers = ds.subjects.length === 1
  const ad = (code: string) => dersAdi(ds.subjects.find((x) => x.code === code) ?? { code, ad: code, short: code, q: 0 })
  const son = A.denemeler.at(-1)
  const o = A.ozet
  const dersler = tekDers
    ? []
    : o.dersOrt
        .flatMap((d) => (d.son === null || d.onceki === null ? [] : [{ ad: ad(d.code), fark: birOndalik(d.son - d.onceki) }]))
        .filter((d) => Math.abs(d.fark) >= DERS_ESIK)
        .sort((x, y) => Number(y.fark > 0) - Number(x.fark > 0) || Math.abs(y.fark) - Math.abs(x.fark))

  // Ortak konu: en az 3 öğrencinin sonucu okunmuş ve en az yarısının yanlışı var
  const ortak = A.tumKonular.filter((k) => k.soruldu >= 3 && oran(k) >= 0.5).slice(0, KONU_SAYISI)
  const grup = new Map<string, KonuSatiri[]>()
  for (const k of ortak) grup.set(k.outcome.subject, [...(grup.get(k.outcome.subject) ?? []), k])
  const konular = [...grup]
    .sort(([, x], [, y]) => y.length - x.length || oran(y[0]!) - oran(x[0]!))
    .map(([code, l]) => ({ ders: ad(code), satirlar: l.map((k) => ({ ...konuEtiketi(k.outcome), yanlis: k.yanlis.length, toplam: k.soruldu })) }))

  const satirlar = ortalamayaGore(A.satirlar)
  const kisi = (f: (r: (typeof satirlar)[number]) => string | null) => satirlar.flatMap((r) => { const e = f(r); return e === null ? [] : [r.student.full_name + (e && ` (${e})`)] }).join(', ')
  const fark = (r: (typeof satirlar)[number]) => (r.sonDeneme?.net != null && r.ortalamaNet !== null ? birOndalik(birOndalik(r.sonDeneme.net) - birOndalik(r.ortalamaNet)) : null)
  const takip = [
    { ad: `Ortalamasının ${TAKIP_NET}+ net üstünde`, kisiler: kisi((r) => { const f = fark(r); return f !== null && f >= TAKIP_NET ? eksi(f) : null }) },
    { ad: `Ortalamasının ${TAKIP_NET}+ net altında`, kisiler: kisi((r) => { const f = fark(r); return f !== null && f <= -TAKIP_NET ? eksi(f) : null }) },
    { ad: 'Girdiği son 2 denemede düşen', kisiler: kisi((r) => (r.isaretler.includes('iki_dusus') ? '' : null)) },
    { ad: 'Son denemeye girmeyen', kisiler: kisi((r) => (r.sonDeneme ? null : '')) },
    { ad: 'Gecikmiş görevi olan', kisiler: kisi((r) => (r.gecikenGorev ? String(r.gecikenGorev) : null)) },
    { ad: `Devamsızlık kaydı ${TAKIP_DEVAMSIZ} ve üzeri`, kisiler: kisi((r) => (r.devamsiz >= TAKIP_DEVAMSIZ ? String(r.devamsiz) : null)) },
  ].filter((t) => t.kisiler)

  const tumSeyir = A.denemeler.flatMap((e, i) => {
    const n = A.satirlar.flatMap((r) => (r.hucreler[i]?.net == null ? [] : [r.hucreler[i]!.net!]))
    return n.length ? [{ ad: denemeKisaAd(e), net: n.reduce((x, y) => x + y, 0) / n.length }] : []
  })
  return {
    sinif: b.sinif,
    okul: b.okul,
    logo: b.logo,
    tarih: b.tarih,
    ders: b.ders || null,
    sonDeneme: son?.name ?? '—',
    ...anaSonuc(A, ds, dersler, ortak),
    gostergeler: [
      { deger: o.sonOrtNet === null ? '—' : fmt(o.sonOrtNet), ad: 'Son denemede sınıf net ortalaması' },
      o.netDegisim ? { deger: eksi(o.netDegisim.fark), ad: `Net değişimi, son iki denemeye de giren ${o.netDegisim.kisi} öğrenci` } : { deger: '—', ad: 'Net değişimi, son iki denemeye de giren öğrenci yok' },
      { deger: `${o.sonGiren}/${o.ogrenci}`, ad: 'Son denemeye giren öğrenci' },
      { deger: o.katilim === null ? '—' : `%${Math.round(o.katilim * 100)}`, ad: `${o.deneme} denemede genel katılım` },
    ],
    ogrenciler: satirlar.map((r) => ({
      sira: r.sira === null ? '—' : String(r.sira),
      ad: r.student.full_name,
      ort: r.ortalamaNet === null ? '—' : fmt(r.ortalamaNet),
      son: r.sonDeneme?.net != null ? fmt(r.sonDeneme.net) : null,
      katilim: `${r.katildigi}/${o.deneme}`,
      tam: r.katildigi === o.deneme,
      seyir: r.hucreler.map((h) => h.net),
      zayif: r.zayifDers ? { ad: ad(r.zayifDers.code), pct: Math.round(r.zayifDers.pct) } : null,
    })),
    seyir: tumSeyir.slice(-GRAFIK_DENEME),
    seyirKisaldi: tumSeyir.length > GRAFIK_DENEME,
    dersler,
    konular,
    konuNotu: ortak.every((k) => k.soruldu === o.sonGiren)
      ? 'Son denemede konuda yanlışı olan öğrenci / denemeye giren öğrenci.'
      : 'Son denemede konuda yanlışı olan öğrenci / konu sonucu okunan öğrenci.',
    takip,
  }
}

/** En yaygın n konuyu bırakır (ikinci sayfa taşarsa azaltılır); branş sırası korunur */
export function konuAzalt(k: OgretmenAnalizi['konular'], n: number): OgretmenAnalizi['konular'] {
  const kalan = new Set(k.flatMap((g) => g.satirlar).sort((a, b) => b.yanlis / b.toplam - a.yanlis / a.toplam).slice(0, n))
  return k.map((g) => ({ ...g, satirlar: g.satirlar.filter((x) => kalan.has(x)) })).filter((g) => g.satirlar.length)
}

/** "7/B" → "7-B Sinif Analizi.pdf" */
export const ogretmenAnaliziDosyaAdi = (sinif: string) => `${sinif.replace(/[^\p{L}\p{N}]+/gu, '-')} Sinif Analizi.pdf`
