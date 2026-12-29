// Yazılı çalışması (Program → "Yazılı çalışmaları"): takvimdeki yazılılardan, o Cumartesi için sınıf sınıf hazır etütler.
// Saf mantık (birim testli). Yalnız taslağa öneri üretir; kaydetme ve yayın Program ekranının kendi düğmeleriyledir.
import { bransUyar } from './etutGrup'
import { DERSLER, type Hucre } from './etut'
import { addDays, trDW } from './format'

export interface YzSinif {
  id: string
  ad: string
  grade: number
  ogrenciler: string[]
}
export interface YzOgretmen {
  id: string
  name: string
  branch: string | null
}
export interface YzYazili {
  title: string
  starts_on: string
  /** Takvimde ders seçilmişse adı; yoksa başlıktan okunur */
  ders?: string | null
  /** Yazılının (açık kademedeki) sınıfları */
  class_ids: string[]
}
export interface YaziliCalisma {
  id: string
  sinif: YzSinif
  ders: string
  yazili: string
  tarih: string
  /** true: yazılı etütten sonraki 7 günde; false: ondan sonraki hafta */
  buHafta: boolean
}

const kucuk = (t: string | null | undefined) => (t ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()
const ayniAd = (a: string, b: string) => kucuk(a) === kucuk(b)

/** "Matematik 2. yazılı (ülke geneli)" → "Matematik". Ders okunamazsa null: uydurma ders adı yazılmaz. */
export function yaziliDersi(title: string): string | null {
  const m = /^(.*?)\s*[-–·:]?\s*(?:\d+\s*\.\s*(?:dönem\s*)?)*(?:ortak\s*)?yazılı/i.exec(title)
  const d = m?.[1]?.trim()
  return d ? d : null
}

/** Etüt bir yazılı çalışması mı ("yazılı notu düşük" gibi başka başlıklar değil). */
export const yaziliCalismasiMi = (konu: string | null | undefined) => /yazılı çalışma/.test(kucuk(konu).replace(/yazili calisma/g, 'yazılı çalışma'))
/** Ders adı yazılmamış başlık ("YAZILI ÇALIŞMASI"): veli hangi ders olduğunu göremez. */
export const dersiYazilmamis = (konu: string | null | undefined) => /^yazılı çalışma(sı|ları|lar)?$/.test(kucuk(konu).replace(/^yazili calisma/, 'yazılı çalışma').replace(/si$/, 'sı'))

/** Başlık: "7/A · Matematik yazılı çalışması". Sınıf adındaki " · " kalkar (rapor üçüncü parçayı ünite sanmasın). */
export const calismaKonusu = (c: Pick<YaziliCalisma, 'sinif' | 'ders'>) => `${c.sinif.ad.replace(/\s*·\s*/g, ' ')} · ${c.ders} yazılı çalışması`.slice(0, 120)
export const calismaNotu = (c: Pick<YaziliCalisma, 'yazili' | 'tarih'>) => `${c.yazili}: ${trDW(c.tarih)}`.slice(0, 200)

/** Cumartesiden sonraki iki haftanın yazılıları; tarihi yakın olan önce, sonra sınıf. */
export function yaziliCalismalari(yazililar: YzYazili[], siniflar: YzSinif[], cumartesi: string): YaziliCalisma[] {
  const son = addDays(cumartesi, 14)
  const out = new Map<string, YaziliCalisma>()
  const sinif = new Map(siniflar.map((s) => [s.id, s]))
  for (const y of [...yazililar].sort((a, b) => a.starts_on.localeCompare(b.starts_on))) {
    if (y.starts_on <= cumartesi || y.starts_on > son) continue
    const ders = y.ders?.trim() || yaziliDersi(y.title)
    if (!ders) continue
    for (const cid of y.class_ids) {
      const s = sinif.get(cid)
      if (!s?.ogrenciler.length) continue
      const id = `${cid}|${kucuk(ders)}`
      if (!out.has(id)) out.set(id, { id, sinif: s, ders, yazili: y.title.trim(), tarih: y.starts_on, buHafta: y.starts_on <= addDays(cumartesi, 7) })
    }
  }
  return [...out.values()].sort((a, b) => a.tarih.localeCompare(b.tarih) || a.sinif.ad.localeCompare(b.sinif.ad, 'tr', { numeric: true }) || a.ders.localeCompare(b.ders, 'tr'))
}

export interface OgretmenOnerisi {
  ogretmen: YzOgretmen
  /** sinif: sınıfın bu derse giren öğretmeni; brans: Cumartesi gelen aynı branştan öğretmen */
  neden: 'sinif' | 'brans'
  geliyor: boolean
}
/**
 * Öğretmen sırası: sınıfın kendi öğretmeni (Cumartesi gelen) → Cumartesi gelen aynı branştan → sınıfın gelmeyen öğretmeni.
 * `gelen` boşsa (daha önce program yok) kimin geldiği bilinmez; herkes geliyor sayılır.
 */
export function ogretmenOnerileri(c: Pick<YaziliCalisma, 'sinif' | 'ders'>, ogretmenler: YzOgretmen[], atamalar: { class_id: string; teacher_id: string; ders: string }[], gelen: ReadonlySet<string>): OgretmenOnerisi[] {
  // "Seçmeli Tarih" dersi "Seçmeli / Kulüp" ile eşleşmesin
  const ders = c.ders.replace(/^seçmeli\s+/i, '')
  const geliyor = (id: string) => !gelen.size || gelen.has(id)
  const benim = atamalar.filter((a) => a.class_id === c.sinif.id)
  const tam = benim.filter((a) => ayniAd(a.ders, c.ders) || ayniAd(a.ders, ders))
  const kendi = new Set((tam.length ? tam : benim.filter((a) => bransUyar(ders, a.ders))).map((a) => a.teacher_id))
  return ogretmenler
    .filter((t) => kendi.has(t.id) || (bransUyar(ders, t.branch) && geliyor(t.id)))
    .map((t) => ({ ogretmen: t, neden: kendi.has(t.id) ? ('sinif' as const) : ('brans' as const), geliyor: geliyor(t.id) }))
    .sort((a, b) => Number(b.geliyor) - Number(a.geliyor) || Number(a.neden === 'brans') - Number(b.neden === 'brans') || a.ogretmen.name.localeCompare(b.ogretmen.name, 'tr'))
}

export interface CalismaDurumu {
  /** Bu çalışmanın programdaki hücreleri */
  hucreler: Hucre[]
  /** Henüz bir yazılı çalışmasına yazılmamış öğrenciler */
  kalan: string[]
  durum: 'yok' | 'kismi' | 'ekli'
}
/** Çalışma programda var mı: başlıkta dersin adı, ya da ders yazılmamışsa o sınıfın bu dersine uyan öğretmen. */
export function calismaDurumu(c: YaziliCalisma, hucreler: Hucre[], uygunOgretmen: (teacherId: string | null) => boolean): CalismaDurumu {
  const ids = new Set(c.sinif.ogrenciler)
  const hs = hucreler.filter((h) => {
    if (h.tur !== 'etut' || !yaziliCalismasiMi(h.konu)) return false
    const n = h.ogrenciler.filter((s) => ids.has(s)).length
    if (!n) return false
    if (dersiYazilmamis(h.konu)) return uygunOgretmen(h.teacher_id)
    // "Tarih yazılı çalışması", "Seçmeli Tarih yazılı çalışması" ile karışmasın: dersin adı parçanın başında olmalı
    return kucuk(h.konu).split('·').some((p) => p.trim().startsWith(`${kucuk(c.ders)} yazılı`))
  })
  const ekli = new Set(hs.flatMap((h) => h.ogrenciler))
  const kalan = c.sinif.ogrenciler.filter((s) => !ekli.has(s))
  // Bir iki öğrenci bilerek çıkarılmış olabilir: sınıfın beşte dördü yazılıysa tamam
  return { hucreler: hs, kalan, durum: !hs.length ? 'yok' : kalan.length <= c.sinif.ogrenciler.length * 0.2 ? 'ekli' : 'kismi' }
}

export interface SaatDurumu {
  ders: number
  ogretmenBos: boolean
  /** Bu saatte boş olan (eklenebilecek) öğrenciler */
  bos: string[]
}
export function saatDurumlari(ogrenciler: string[], ogretmen: string, hucreler: Hucre[], mesgulOgr: ReadonlySet<string> = new Set(), ogretmenDolu: (ad: string, ders: number) => boolean = () => false): SaatDurumu[] {
  return DERSLER.map((d) => {
    const hs = hucreler.filter((h) => h.ders === d)
    const dolu = new Set(hs.filter((h) => h.tur === 'etut').flatMap((h) => h.ogrenciler))
    return { ders: d, ogretmenBos: !hs.some((h) => ayniAd(h.teacher_name, ogretmen)) && !ogretmenDolu(ogretmen, d), bos: ogrenciler.filter((s) => !dolu.has(s) && !mesgulOgr.has(`${d}|${s}`)) }
  })
}

export function calismaHucresi(c: YaziliCalisma, t: { id: string | null; name: string }, ders: number, ogrenciler: string[]): Hucre {
  return { ders, teacher_id: t.id, teacher_name: t.name, tur: 'etut', konu: calismaKonusu(c), salon: null, aciklama: calismaNotu(c), talep_id: null, ogrenciler }
}

/** Neden yerleşemediği: kullanıcıya kısa cümle. */
export function yerlesmemeNedeni(adaylar: { ad: string; saatler: SaatDurumu[] }[], n: number): string {
  if (!adaylar.length) return 'Bu dersten Cumartesi gelen öğretmen bulunamadı; öğretmeni listeden sen seç.'
  if (!adaylar[0]!.saatler.some((s) => s.bos.length === n)) return 'Sınıfın hepsinin boş olduğu saat kalmadı.'
  return `Sınıfın boş olduğu saatlerde ${adaylar.map((a) => a.ad).join(', ')} dolu.`
}

interface YerlestirGirdi {
  calismalar: YaziliCalisma[]
  hucreler: Hucre[]
  kalan: (c: YaziliCalisma) => string[]
  adaylar: (c: YaziliCalisma) => YzOgretmen[]
  mesgulOgr?: ReadonlySet<string>
  ogretmenDolu?: (ad: string, ders: number) => boolean
}
/**
 * Akıllı yerleştirme: boş saatlere en çok çalışmayı sığdırır. Yalnız sınıfın (kalanların) tamamı ve öğretmeni boşsa yazar,
 * var olan hücrelere dokunmaz. Çok sayıda sıra denenir; eşitlikte yazılısı yakın olanlar ve sınıfın kendi öğretmeni öne geçer.
 * Aynı girdi hep aynı sonucu verir (tohumu sabit sayı üreteci).
 */
export function hepsiniYerlestir(p: YerlestirGirdi): { eklenen: Hucre[]; sigmayan: { calisma: YaziliCalisma; neden: string }[] } {
  const isler = p.calismalar
    .map((c, sira) => {
      const ogr = p.kalan(c)
      const adaylar = p.adaylar(c)
      const secenek = adaylar.flatMap((t, oncelik) =>
        saatDurumlari(ogr, t.name, p.hucreler, p.mesgulOgr, p.ogretmenDolu)
          .filter((s) => s.ogretmenBos && s.bos.length === ogr.length)
          .map((s) => ({ t, oncelik, ders: s.ders, ogretmenYeri: `${t.id}|${s.ders}`, sinifYeri: `${c.sinif.id}|${s.ders}` })),
      )
      return { c, sira, ogr, secenek }
    })
    .filter((x) => x.ogr.length)
  type Secim = { is: (typeof isler)[number]; o: (typeof isler)[number]['secenek'][number] }
  let tohum = 7
  const rasgele = () => (tohum = (tohum * 16807) % 2147483647) / 2147483647
  const dene = (ilk: boolean): Secim[] => {
    const dolu = new Set<string>()
    const bekleyen = [...isler]
    const out: Secim[] = []
    while (bekleyen.length) {
      // Seçeneği az olan önce; ilk denemede eşitlik yazılı tarihine göre, sonrakilerde rasgele bozulur
      let en = 0
      let enPuan = Infinity
      const acik = bekleyen.map((x) => x.secenek.filter((o) => !dolu.has(o.ogretmenYeri) && !dolu.has(o.sinifYeri)))
      acik.forEach((o, i) => {
        const puan = o.length * 10 + (ilk ? 0 : rasgele() * 25)
        if (puan < enPuan) [en, enPuan] = [i, puan]
      })
      const [x] = bekleyen.splice(en, 1)
      const o = acik[en]!
      if (!o.length) continue
      const sec = ilk || rasgele() < 0.3 ? o[0]! : o[Math.floor(rasgele() * o.length)]!
      dolu.add(sec.ogretmenYeri).add(sec.sinifYeri)
      out.push({ is: x!, o: sec })
    }
    return out
  }
  const puan = (l: Secim[]) => l.reduce((a, x) => a + 1_000_000 + (isler.length - x.is.sira) * 100 - x.o.oncelik * 10, 0)
  let en: Secim[] = []
  let enPuan = -1
  for (let i = 0; i < 1500; i++) {
    const l = dene(i === 0)
    const n = puan(l)
    if (n > enPuan) [en, enPuan] = [l, n]
  }
  const yeri = new Map(en.map((x) => [x.is.c.id, x.o]))
  const eklenen = isler.flatMap((x) => {
    const o = yeri.get(x.c.id)
    return o ? [calismaHucresi(x.c, o.t, o.ders, x.ogr)] : []
  })
  const son = [...p.hucreler, ...eklenen]
  const sigmayan = isler
    .filter((x) => !yeri.has(x.c.id))
    .map((x) => ({ calisma: x.c, neden: yerlesmemeNedeni(p.adaylar(x.c).map((t) => ({ ad: t.name, saatler: saatDurumlari(x.ogr, t.name, son, p.mesgulOgr, p.ogretmenDolu) })), x.ogr.length) }))
  return { eklenen, sigmayan }
}

export interface CozumOnerisi {
  tur: 'birlestir' | 'tasi'
  metin: string
  dugme: string
  /** Taslağa uygular; dayandığı hücre bulunamazsa taslak değişmeden döner */
  uygula: (taslak: Hucre[]) => Hucre[]
}
const hucreAnahtari = (h: Hucre) => `${h.ders}|${kucuk(h.teacher_name)}`
/**
 * Sığmayan çalışma için çözüm: (1) aynı düzeyden başka sınıfın aynı dersteki çalışmasıyla birleştir, (2) sınıfın başka bir yazılı
 * çalışmasını boş saate taşıyıp yer aç (gerekirse sonra birleştir). Kendiliğinden uygulanmaz; yalnız yazılı çalışmaları yer değiştirir.
 */
export function cozumOner(c: YaziliCalisma, p: Omit<YerlestirGirdi, 'calismalar'> & { siniflar: YzSinif[] }): CozumOnerisi | null {
  const ogr = p.kalan(c)
  if (!ogr.length) return null
  const adaylar = p.adaylar(c)
  const sinifi = new Map(p.siniflar.flatMap((s) => s.ogrenciler.map((o) => [o, s] as const)))
  const siniflari = (h: Hucre) => [...new Set(h.ogrenciler.map((o) => sinifi.get(o)))]
  const ortaklar = p.hucreler.filter((h) => {
    if (h.tur !== 'etut' || !yaziliCalismasiMi(h.konu) || !h.ogrenciler.length || !adaylar.some((t) => ayniAd(t.name, h.teacher_name))) return false
    if (!dersiYazilmamis(h.konu) && !kucuk(h.konu).split('·').some((x) => x.trim().startsWith(`${kucuk(c.ders)} yazılı`))) return false
    return siniflari(h).every((s) => s && s.grade === c.sinif.grade && s.id !== c.sinif.id)
  })
  const bosMu = (d: number, hucreler: Hucre[]) => saatDurumlari(ogr, '', hucreler, p.mesgulOgr).find((s) => s.ders === d)!.bos.length === ogr.length
  const birlestir = (taslak: Hucre[], hedef: Hucre) => {
    const adlar = [...siniflari(hedef).map((s) => s!.ad), c.sinif.ad].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })).map((a) => a.replace(/\s*·\s*/g, ' '))
    return taslak.map((h) => (hucreAnahtari(h) === hucreAnahtari(hedef) ? { ...h, konu: `${adlar.join(', ')} · ${c.ders} yazılı çalışması`.slice(0, 120), ogrenciler: [...new Set([...h.ogrenciler, ...ogr])] } : h))
  }
  const ile = (h: Hucre) => siniflari(h).map((s) => s!.ad).join(', ')
  const toplam = (h: Hucre) => h.ogrenciler.length + ogr.length
  const varMi = (taslak: Hucre[], h: Hucre) => taslak.some((x) => hucreAnahtari(x) === hucreAnahtari(h) && x.konu === h.konu)
  for (const h of ortaklar)
    if (bosMu(h.ders, p.hucreler))
      return { tur: 'birlestir', metin: `${h.ders}. derste ${ile(h)} ile birlikte yapılsın (${toplam(h)} öğrenci).`, dugme: `${ile(h)} ile birleştir`, uygula: (t) => (varMi(t, h) ? birlestir(t, h) : t) }
  // Sınıfın başka bir yazılı çalışmasını taşı
  const benim = p.hucreler.filter((h) => h.tur === 'etut' && yaziliCalismasiMi(h.konu) && h.ogrenciler.length > 0 && h.ogrenciler.every((o) => c.sinif.ogrenciler.includes(o)))
  for (const k of benim) {
    const kalan = p.hucreler.filter((h) => h !== k)
    if (!bosMu(k.ders, kalan)) continue
    const ogretmen = adaylar.find((t) => saatDurumlari(ogr, t.name, kalan, p.mesgulOgr, p.ogretmenDolu).find((s) => s.ders === k.ders)!.ogretmenBos)
    const ortak = ortaklar.find((h) => h.ders === k.ders)
    if (!ogretmen && !ortak) continue
    const yeni = saatDurumlari(k.ogrenciler, k.teacher_name, kalan, p.mesgulOgr, p.ogretmenDolu).find((s) => s.ders !== k.ders && s.ogretmenBos && s.bos.length === k.ogrenciler.length)
    if (!yeni) continue
    const tasi = (t: Hucre[]) => t.map((h) => (hucreAnahtari(h) === hucreAnahtari(k) ? { ...h, ders: yeni.ders } : h))
    const ne = `${c.sinif.ad} sınıfının ${k.teacher_name} ile ${k.ders}. dersteki çalışması ${yeni.ders}. derse alınsın`
    if (ogretmen)
      return { tur: 'tasi', metin: `${ne}; ${c.ders} ${k.ders}. derste ${ogretmen.name} ile yapılsın.`, dugme: 'Taşı ve ekle', uygula: (t) => (varMi(t, k) ? [...tasi(t), calismaHucresi(c, ogretmen, k.ders, ogr)] : t) }
    return { tur: 'tasi', metin: `${ne}; ${c.ders} ${k.ders}. derste ${ile(ortak!)} ile birlikte yapılsın (${toplam(ortak!)} öğrenci).`, dugme: 'Taşı ve birleştir', uygula: (t) => (varMi(t, k) && varMi(t, ortak!) ? birlestir(tasi(t), ortak!) : t) }
  }
  return null
}
