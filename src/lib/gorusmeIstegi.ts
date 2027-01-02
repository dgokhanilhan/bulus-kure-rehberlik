// Veli görüşme isteği (0146): seçenek adları ve öğretmenin boş saatleri. Saf fonksiyonlar; veri gorusmeIstegiData'da.
import { addDays, isoDow } from './format'

export type IstekSaat = 'sabah' | 'ogleden_sonra' | 'okul_sonrasi'
export const KONU_TR = { ders: 'Ders durumu', odev: 'Ödevler', deneme: 'Denemeler', uyum: 'Okula uyum', diger: 'Diğer' } as const
export const SAAT_TR: Record<IstekSaat, string> = { sabah: 'Sabah', ogleden_sonra: 'Öğleden sonra', okul_sonrasi: 'Okuldan sonra' }
export const NASIL_TR = { okulda: 'Okulda', telefon: 'Telefonla' } as const
export const GUN_KISA: Record<number, string> = { 1: 'Pzt', 2: 'Sal', 3: 'Çar', 4: 'Per', 5: 'Cum' }
export const GUN_UZUN: Record<number, string> = { 1: 'Pazartesi', 2: 'Salı', 3: 'Çarşamba', 4: 'Perşembe', 5: 'Cuma' }

export interface Istek {
  id: string
  student_id: string
  parent_id: string
  /** null: rehberlik servisi */
  teacher_id: string | null
  konu: keyof typeof KONU_TR
  gunler: number[]
  saat: IstekSaat
  nasil: keyof typeof NASIL_TR
  veli_notu: string | null
  durum: 'bekliyor' | 'planlandi' | 'geri_cekildi' | 'kapatildi'
  yanit: string | null
  created_at: string
}

/** "Salı ya da Perşembe · Öğleden sonra" */
export const uygunMetni = (i: Pick<Istek, 'gunler' | 'saat'>) =>
  `${i.gunler.length === 5 ? 'Hafta içi her gün' : i.gunler.map((g) => GUN_UZUN[g]).join(', ').replace(/, ([^,]*)$/, ' ya da $1')} · ${SAAT_TR[i.saat]}`

export interface Mesguliyet {
  /** Haftalık dersler (timetable) */
  dersler: { weekday: number; period: number }[]
  /** Tarihli etütler ve planlanmış görüşmeler, "HH:MM" */
  tarihli: { tarih: string; bas: string; bit: string; ne: 'etüt' | 'görüşme' }[]
}
export interface Zil {
  period: number
  starts: string
  ends: string
  active?: boolean
}
const hm = (t: string) => t.slice(0, 5)
const dk = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const yaz = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
/** Görüşmenin yaklaşık süresi; çakışma denetiminde kullanılır */
const SURE = 20

/** Öğretmen o gün o saatte ne yapıyor; boşsa null. */
export function cakisma(tarih: string, saat: string, m: Mesguliyet, ziller: readonly Zil[]): 'ders' | 'etüt' | 'görüşme' | null {
  const a = dk(saat)
  const b = a + SURE
  const gun = isoDow(tarih)
  const ders = m.dersler.some((d) => {
    const z = d.weekday === gun ? ziller.find((x) => x.period === d.period) : undefined
    return !!z && dk(z.starts) < b && a < dk(z.ends)
  })
  if (ders) return 'ders'
  return m.tarihli.find((t) => t.tarih === tarih && dk(t.bas) < b && a < dk(t.bit))?.ne ?? null
}

/**
 * Velinin istediği gün ve saat aralığında öğretmenin boş olduğu ders saatleri; yarından başlayarak iki hafta.
 * "Okuldan sonra" seçildiyse son zilin bitişi önerilir. Tatil günleri ve o saatte dersi, etüdü, görüşmesi olan yerler çıkmaz.
 */
export function bosSaatler(
  istek: Pick<Istek, 'gunler' | 'saat'>,
  bugun: string,
  m: Mesguliyet,
  ziller: readonly Zil[],
  tatilMi: (tarih: string) => boolean = () => false,
  enCok = 8,
): { tarih: string; saat: string }[] {
  const acik = ziller.filter((z) => z.active !== false).sort((a, b) => dk(a.starts) - dk(b.starts))
  if (!acik.length) return []
  const adaylar =
    istek.saat === 'okul_sonrasi'
      ? [yaz(Math.max(...acik.map((z) => dk(z.ends))))]
      : acik.map((z) => hm(z.starts)).filter((t) => (istek.saat === 'sabah' ? dk(t) < 720 : dk(t) >= 720))
  const out: { tarih: string; saat: string }[] = []
  for (let i = 1; i <= 14 && out.length < enCok; i++) {
    const tarih = addDays(bugun, i)
    if (!istek.gunler.includes(isoDow(tarih)) || tatilMi(tarih)) continue
    for (const saat of adaylar) if (out.length < enCok && !cakisma(tarih, saat, m, acik)) out.push({ tarih, saat })
  }
  return out
}
