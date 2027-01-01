// Ders programı şablonunun verisi: sınıf ve öğretmen programı girdileri (saf işlevler, test edilir).
import { adSoyad } from './format'
import { degiskenMi, type ProgramGirdisi, type ProgramHucresi, type ProgramNotu, type ZilSaati } from './dersProgramiCizim'

/**
 * Okulda değişken saatler: o saatte kimi öğretmenin dersi, kiminin kulübü ya da seçmeli dersi olur, kimi boştur.
 * Ortaokulda Pazartesi 9–10 Kulüp Saati, Perşembe 6–7 Seçmeli Ders; lisede yalnız Salı 7–8 Kulüp Saati.
 * Öğretmen şablonunda dersi olmayan her öğretmenin bu hücrelerine sol altta kademesiyle küçük not düşülür
 * ("Ortaokul - Kulüp Saati"); sınıf şablonunda "Seçmeli / Kulüp" dersi bu saatlerde `ders` adıyla yazılır.
 */
export const DEGISKEN_SAATLER: { weekday: number; periods: number[]; ders: string; not: string }[] = [
  { weekday: 1, periods: [9, 10], ders: 'Kulüp Saati', not: 'Ortaokul - Kulüp Saati' },
  { weekday: 2, periods: [7, 8], ders: 'Kulüp Saati', not: 'Lise - Kulüp Saati' },
  { weekday: 4, periods: [6, 7], ders: 'Seçmeli Ders', not: 'Ortaokul - Seçmeli Ders' },
]

export interface ProgramSatiri {
  class_id: string
  weekday: number
  period: number
  subject: string
  teacher_id: string | null
}

const slotMetni = (weekday: number, period: number) => DEGISKEN_SAATLER.find((d) => d.weekday === weekday && d.periods.includes(period))?.ders

/** "Seçmeli / Kulüp" dersi değişken saatte o saatin adıyla yazılır; diğer dersler olduğu gibi. */
export function dersAdi(subject: string, weekday: number, period: number) {
  return degiskenMi(subject) ? (slotMetni(weekday, period) ?? subject) : subject
}

const sirala = <T extends { weekday: number; period: number }>(a: T[]) => [...a].sort((x, y) => x.weekday - y.weekday || x.period - y.period)
const benzersiz = (a: string[]) => [...new Set(a.filter(Boolean))]

interface Ortak {
  okul: string
  zil: ZilSaati[]
  tarih: string
  rozet: boolean
}

export function sinifGirdisi(o: Ortak & { sinif: { name: string; label?: string | null }; dersler: ProgramSatiri[]; ogretmenAdi: (id: string) => string | undefined }): ProgramGirdisi {
  const slot = new Map<string, ProgramSatiri[]>()
  for (const d of o.dersler) slot.set(`${d.weekday}-${d.period}`, [...(slot.get(`${d.weekday}-${d.period}`) ?? []), d])
  const hucreler: ProgramHucresi[] = sirala([...slot.values()].map((ds) => ({ weekday: ds[0]!.weekday, period: ds[0]!.period, ds }))).map(({ weekday, period, ds }) => ({
    weekday,
    period,
    ders: benzersiz(ds.map((d) => dersAdi(d.subject, weekday, period))).join(' / '),
    alt: benzersiz(ds.map((d) => (d.teacher_id ? adSoyad(o.ogretmenAdi(d.teacher_id) ?? '') : ''))).join(', '),
  }))
  return { okul: o.okul, tur: 'sinif', baslik: o.sinif.name, ek: o.sinif.label ?? undefined, zil: o.zil, hucreler, tarih: o.tarih, rozet: o.rozet }
}

export function ogretmenGirdisi(o: Ortak & { ad: string; dersler: ProgramSatiri[]; sinifAdi: (id: string) => string | undefined }): ProgramGirdisi {
  const slot = new Map<string, ProgramSatiri[]>()
  for (const d of o.dersler) slot.set(`${d.weekday}-${d.period}`, [...(slot.get(`${d.weekday}-${d.period}`) ?? []), d])
  // Birleşik derste (aynı saatte iki sınıf) sınıflar yan yana yazılır.
  const hucreler: ProgramHucresi[] = sirala([...slot.values()].map((ds) => ({ weekday: ds[0]!.weekday, period: ds[0]!.period, ds }))).map(({ weekday, period, ds }) => ({
    weekday,
    period,
    ders: benzersiz(ds.map((d) => dersAdi(d.subject, weekday, period))).join(' / '),
    alt: benzersiz(ds.map((d) => o.sinifAdi(d.class_id) ?? '')).sort((a, b) => a.localeCompare(b, 'tr-TR', { numeric: true })).join(', '),
  }))
  const dolu = new Set(hucreler.map((h) => `${h.weekday}-${h.period}`))
  const notlar: ProgramNotu[] = DEGISKEN_SAATLER.flatMap((d) => d.periods.map((period) => ({ weekday: d.weekday, period, metin: d.not }))).filter((n) => !dolu.has(`${n.weekday}-${n.period}`))
  return { okul: o.okul, tur: 'ogretmen', baslik: adSoyad(o.ad), zil: o.zil, hucreler, notlar, tarih: o.tarih, rozet: o.rozet }
}

/** Uzantısız dosya adı: "Ders-Programi_7-A", "Ders-Programi_Arzu-Denemeci". */
export function programDosyaAdi(baslik: string) {
  const temiz = baslik
    .replace(/[·/\\]+/g, '-')
    .replace(/[<>:"|?*]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return `Ders-Programi_${temiz}`
}
