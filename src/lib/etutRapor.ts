// Cumartesi etüt günü raporu (saf; birim testlenir). Etüt → Rapor / Analiz sekmesi, görsel ve PDF bunu kullanır.
// Kaynak: o günün etüt programı (etut_hucreler + etut_ogrenciler yoklaması), kademedeki öğrenciler, etüt talepleri.
// Veri uydurulmaz: yoklaması alınmayan kayıt "yoklama yok" kalır, katılıma girmez.

import { mesgulMetni } from './denemeYoklama'
import type { Kademe, Saat } from './etut'

export type EtutTuru = 'akilli' | 'grup' | 'eksik' | 'birebir' | 'talep' | 'konu' | 'sinif' | 'deneme'
export const TUR_AD: Record<EtutTuru, string> = {
  akilli: 'Akıllı Etüt (pekiştirme)',
  grup: 'Sınıf grup dersleri',
  eksik: 'Eksik tamamlama',
  birebir: 'Birebir ve küçük grup',
  talep: 'Talep üzerine',
  konu: 'Konu ve soru çözümü',
  sinif: 'Etüt sınıfı (ders çalışma)',
  deneme: 'Deneme sınavı',
}
export const TUR_ACIKLAMA: Record<EtutTuru, string> = {
  akilli: 'Deneme analizinden çıkan ortak eksik üniteler',
  grup: 'Sabit grup dersleri (ör. 8 - 1. Grup)',
  eksik: 'MEB kitabı, devamsızlık eksikleri',
  birebir: 'Seçilen öğrencilerle 1–4 kişilik etüt',
  talep: 'Veli, öğrenci ya da öğretmen talebi',
  konu: 'Öğretmenin konu tekrarı ve soru çözümü',
  sinif: 'Boş saati olan öğrenciler, gözetimli ders çalışma',
  deneme: 'Cumartesi denemesi; yoklamayı gözetmenler alır',
}
export const TUR_SIRA: EtutTuru[] = ['akilli', 'grup', 'eksik', 'birebir', 'talep', 'konu', 'sinif', 'deneme']

export interface RaporOgrenciKaydi {
  student_id: string
  student_name: string
  class_name: string | null
  yoklama: 'geldi' | 'gelmedi' | null
}
export interface RaporHucre {
  id: string
  ders: number
  teacher_id: string | null
  teacher_name: string
  tur: 'etut' | 'mesgul'
  konu: string | null
  salon: string | null
  aciklama: string | null
  talep_id: string | null
  etut_ogrenciler: RaporOgrenciKaydi[]
}
export interface RaporGirdi {
  tarih: string
  kademe: Kademe
  saatler: Saat[]
  hucreler: RaporHucre[]
  /** Kademedeki öğrenciler (yazılmayanları bulmak için). */
  ogrenciler: { id: string; full_name: string; class_name: string; grade?: number | null }[]
  /** Bekleyen etüt talebi sayısı (bilgi). */
  bekleyenTalep?: number
}

export interface RaporEtut {
  id: string
  ders: number
  saat: string
  ogretmen: string
  konu: string
  salon: string
  tur: EtutTuru
  duzey: number | null
  yazilan: number
  geldi: number
  gelmedi: number
  yoklamaYok: number
}
export interface Sayim {
  yazilan: number
  geldi: number
  gelmedi: number
  yoklamaYok: number
}
export interface Rapor {
  tarih: string
  kademe: Kademe
  ozet: Sayim & {
    etut: number
    ogretmen: number
    ogrenci: number
    /** geldi / (geldi + gelmedi); yoklama yoksa null */
    katilim: number | null
    gelenOgrenci: number
    hicGelmeyen: number
    yazilmayan: number
    bekleyenTalep: number
  }
  turler: (Sayim & { tur: EtutTuru; etut: number; ogrenci: number })[]
  duzeyler: (Sayim & { duzey: number; toplam: number; ogrenci: number; katilim: number | null })[]
  uniteler: { duzey: number | null; unite: string; ogretmen: string; yazilan: number; geldi: number; gelmedi: number }[]
  gelmeyenler: { ad: string; sinif: string; kacirilan: number; toplam: number; konular: string[] }[]
  ogretmenler: (Sayim & { ad: string; etut: number; katilim: number | null })[]
  etutler: RaporEtut[]
  mesgul: { ogretmen: string; dersler: number[]; not: string }[]
  yazilmayanlar: { ad: string; sinif: string }[]
  /** Yoklaması hiç alınmamış etütler (öğretmen · saat). */
  yoklamasiz: string[]
}

const kucuk = (t: string | null | undefined) => (t ?? '').toLocaleLowerCase('tr')
const GRUP_RE = /^\s*\d{1,2}\s*[-–/]\s*\d{1,2}\s*\.?\s*grup/i

/** Etüdün türü: konu ve açıklamadan (veri alanı yok; öğretmenin yazdığı başlık esas). */
export function etutTuru(h: Pick<RaporHucre, 'konu' | 'aciklama' | 'talep_id'>, ogrenciSayisi: number): EtutTuru {
  const k = kucuk(h.konu)
  const a = kucuk(h.aciklama)
  if (a.startsWith('deneme yoklaması')) return 'deneme'
  if (a.startsWith('etüt sınıfı (') || k.startsWith('etüt sınıfı')) return 'sinif'
  if (h.talep_id || /tale[pb]|veli isteği|veli istegi/.test(`${k} ${a}`)) return 'talep'
  if (k.includes('pekiştirme') || a.startsWith('akıllı etüt')) return 'akilli'
  if (GRUP_RE.test(h.konu ?? '') || a === 'sabit ders') return 'grup'
  if (/eksik tamamlama|eksik konu|meb kitab|devamsızlık/.test(k)) return 'eksik'
  if (k.includes('birebir') || k.includes('bire bir') || (ogrenciSayisi > 0 && ogrenciSayisi <= 4)) return 'birebir'
  return 'konu'
}

/** "7. sınıflar · Pekiştirme · Kesirler + Oran" → "Kesirler + Oran"; ünite yazılmamışsa null. */
export function uniteOf(konu: string | null): string | null {
  if (!konu) return null
  const p = konu.split('·').map((x) => x.trim())
  return p.length >= 3 && p[p.length - 1] ? p[p.length - 1]! : null
}

/** "7/A" → 7; "11/A·SAY" → 11; "7. sınıflar…" → 7 */
export const duzeyOf = (t: string | null | undefined): number | null => {
  const m = /^\s*(\d{1,2})/.exec(t ?? '')
  return m ? Number(m[1]) : null
}

const say = (ks: RaporOgrenciKaydi[]): Sayim => ({
  yazilan: ks.length,
  geldi: ks.filter((k) => k.yoklama === 'geldi').length,
  gelmedi: ks.filter((k) => k.yoklama === 'gelmedi').length,
  yoklamaYok: ks.filter((k) => !k.yoklama).length,
})
export const katilimOf = (s: Pick<Sayim, 'geldi' | 'gelmedi'>) => (s.geldi + s.gelmedi ? s.geldi / (s.geldi + s.gelmedi) : null)
const trSira = (a: string, b: string) => a.localeCompare(b, 'tr')

/** Etüt konusunun kısa adı (gelmeyen listesinde): Akıllı Etüt'te ünite, öbürlerinde konu. */
const kisaKonu = (h: RaporHucre) => uniteOf(h.konu) ?? (h.konu?.trim() || 'Etüt')

export function etutRaporu(g: RaporGirdi): Rapor {
  const saat = (d: number) => {
    const s = g.saatler[d - 1]
    return s ? `${s.bas}–${s.bit}` : `${d}. ders`
  }
  // Öğrencisi olan etütler sayılır; öğrencisiz etüt hücresi (ör. "DERSHANE", "OKUL") öğretmenin o saatteki durumu sayılır
  const etutH = g.hucreler.filter((h) => h.tur === 'etut' && h.etut_ogrenciler.length > 0)
  const mesgulH = g.hucreler.filter((h) => h.tur === 'mesgul' || h.etut_ogrenciler.length === 0)

  const etutler: RaporEtut[] = etutH
    .map((h) => {
      const s = say(h.etut_ogrenciler)
      const dz = duzeyOf(h.konu)
      const sinifDz = h.etut_ogrenciler.map((o) => duzeyOf(o.class_name)).filter((x): x is number => x !== null)
      const enCok = sinifDz.length ? [...new Set(sinifDz)].sort((a, b) => sinifDz.filter((x) => x === b).length - sinifDz.filter((x) => x === a).length)[0]! : null
      return {
        id: h.id,
        ders: h.ders,
        saat: saat(h.ders),
        ogretmen: h.teacher_name,
        konu: h.konu?.trim() || 'Etüt',
        salon: h.salon?.trim() ?? '',
        tur: etutTuru(h, h.etut_ogrenciler.length),
        duzey: dz && dz >= 5 && dz <= 12 ? dz : enCok,
        ...s,
      }
    })
    .sort((a, b) => a.ders - b.ders || trSira(a.ogretmen, b.ogretmen))

  const kayitlar = etutH.flatMap((h) => h.etut_ogrenciler.map((o) => ({ ...o, h })))
  const ogrMap = new Map<string, { ad: string; sinif: string; ks: typeof kayitlar }>()
  for (const k of kayitlar) {
    const o = ogrMap.get(k.student_id) ?? { ad: k.student_name, sinif: k.class_name ?? '', ks: [] }
    o.ks.push(k)
    ogrMap.set(k.student_id, o)
  }
  const hepsi = say(kayitlar)
  const ogretmenSet = new Set(etutH.map((h) => h.teacher_id ?? h.teacher_name))
  const gelenOgrenci = [...ogrMap.values()].filter((o) => o.ks.some((k) => k.yoklama === 'geldi')).length
  const hicGelmeyen = [...ogrMap.values()].filter((o) => o.ks.every((k) => k.yoklama === 'gelmedi')).length

  const turler = TUR_SIRA.map((tur) => {
    const es = etutler.filter((e) => e.tur === tur)
    const ids = new Set(es.map((e) => e.id))
    const ks = kayitlar.filter((k) => ids.has(k.h.id))
    return { tur, etut: es.length, ogrenci: new Set(ks.map((k) => k.student_id)).size, ...say(ks) }
  }).filter((t) => t.etut > 0)

  const kademeDz = g.kademe === 'lise' ? [9, 10, 11, 12] : [5, 6, 7, 8]
  const dzOgr = (o: { class_name: string; grade?: number | null }) => o.grade ?? duzeyOf(o.class_name)
  const duzeyler = kademeDz
    .map((duzey) => {
      const ks = kayitlar.filter((k) => duzeyOf(k.class_name) === duzey)
      const s = say(ks)
      return {
        duzey,
        toplam: g.ogrenciler.filter((o) => dzOgr(o) === duzey).length,
        ogrenci: new Set(ks.map((k) => k.student_id)).size,
        ...s,
        katilim: katilimOf(s),
      }
    })
    .filter((d) => d.toplam > 0 || d.yazilan > 0)

  const uniteler = etutler
    .filter((e) => e.tur === 'akilli')
    .map((e) => ({ duzey: e.duzey, unite: uniteOf(e.konu) ?? 'Pekiştirme (ünite yazılmamış)', ogretmen: e.ogretmen, yazilan: e.yazilan, geldi: e.geldi, gelmedi: e.gelmedi }))
    .sort((a, b) => (a.duzey ?? 99) - (b.duzey ?? 99) || trSira(a.unite, b.unite))

  const gelmeyenler = [...ogrMap.values()]
    .filter((o) => o.ks.some((k) => k.yoklama === 'gelmedi'))
    .map((o) => ({
      ad: o.ad,
      sinif: o.sinif,
      kacirilan: o.ks.filter((k) => k.yoklama === 'gelmedi').length,
      toplam: o.ks.length,
      konular: [...new Set(o.ks.filter((k) => k.yoklama === 'gelmedi').sort((a, b) => a.h.ders - b.h.ders).map((k) => kisaKonu(k.h)))],
    }))
    .sort((a, b) => Number(b.kacirilan === b.toplam) - Number(a.kacirilan === a.toplam) || trSira(a.sinif, b.sinif) || trSira(a.ad, b.ad))

  const ogrtMap = new Map<string, { ad: string; hs: RaporHucre[] }>()
  for (const h of etutH) {
    const k = h.teacher_id ?? h.teacher_name
    const o = ogrtMap.get(k) ?? { ad: h.teacher_name, hs: [] }
    o.hs.push(h)
    ogrtMap.set(k, o)
  }
  const ogretmenler = [...ogrtMap.values()]
    .map((o) => {
      const s = say(o.hs.flatMap((h) => h.etut_ogrenciler))
      return { ad: o.ad, etut: o.hs.length, ...s, katilim: katilimOf(s) }
    })
    .sort((a, b) => b.etut - a.etut || trSira(a.ad, b.ad))

  const mMap = new Map<string, { ogretmen: string; dersler: number[]; not: string }>()
  for (const h of mesgulH) {
    const not = h.tur === 'mesgul' ? mesgulMetni(h) : h.konu?.trim() || 'Öğrenci yazılmadı'
    const k = `${h.teacher_id ?? h.teacher_name}|${not}`
    const o = mMap.get(k) ?? { ogretmen: h.teacher_name, dersler: [], not }
    o.dersler.push(h.ders)
    mMap.set(k, o)
  }
  const mesgul = [...mMap.values()].map((m) => ({ ...m, dersler: [...new Set(m.dersler)].sort() })).sort((a, b) => trSira(a.not, b.not) || trSira(a.ogretmen, b.ogretmen))

  const yazilmayanlar = g.ogrenciler
    .filter((o) => !ogrMap.has(o.id))
    .map((o) => ({ ad: o.full_name, sinif: o.class_name }))
    .sort((a, b) => trSira(a.sinif, b.sinif) || trSira(a.ad, b.ad))

  const yoklamasiz = etutler.filter((e) => e.yoklamaYok === e.yazilan).map((e) => `${e.ogretmen} · ${e.ders}. ders`)

  return {
    tarih: g.tarih,
    kademe: g.kademe,
    ozet: {
      etut: etutler.length,
      ogretmen: ogretmenSet.size,
      ogrenci: ogrMap.size,
      ...hepsi,
      katilim: katilimOf(hepsi),
      gelenOgrenci,
      hicGelmeyen,
      yazilmayan: yazilmayanlar.length,
      bekleyenTalep: g.bekleyenTalep ?? 0,
    },
    turler,
    duzeyler,
    uniteler,
    gelmeyenler,
    ogretmenler,
    etutler,
    mesgul,
    yazilmayanlar,
    yoklamasiz,
  }
}

export const yuzde = (x: number | null) => (x === null ? '—' : `%${Math.round(x * 100)}`)
