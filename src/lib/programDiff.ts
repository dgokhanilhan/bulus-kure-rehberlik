// Görselden ders programı güncelleme: okunan program ile mevcut program hücre hücre karşılaştırılır.
// Öğretmen sessizce değişmez: ders aynıysa öğretmen aynen kalır; yer değiştiren ders öğretmenini eski yerinden
// getirir; karar verilemezse öğretmen seçilmesi istenir. Okunamayan hücre boş sayılmaz (çağıran onları göndermez).

export interface OkunanHucre {
  weekday: number
  period: number
  /** Eşleşen dersin id'si; yeni oluşturulacak ders için 'new:KISALTMA'; görselde boş hücre için null. */
  ders: string | null
}
export interface MevcutDers {
  weekday: number
  period: number
  course_id?: string | null
  teacher_id: string | null
}
export interface Atama {
  class_id: string
  course_id: string
  teacher_id: string
}
export type FarkTuru = 'ayni' | 'degisti' | 'yeni' | 'bosaldi'
/** Öğretmenin nereden geldiği: aynı ders, taşınan dersin eski yeri, sınıfın programı, ders ataması, seçim gerekli, öğretmensiz. */
export type OgretmenKaynak = 'ayni' | 'tasinan' | 'program' | 'atama' | 'secim' | 'yok'
export interface FarkSatiri {
  weekday: number
  period: number
  tur: FarkTuru
  eski?: MevcutDers
  ders: string | null
  teacher_id: string | null
  kaynak: OgretmenKaynak
  /** Seçim gerekiyorsa aday öğretmenler (sınıfın programı + ders atamaları). */
  adaylar: string[]
}

const tekil = (ids: (string | null)[]) => [...new Set(ids.map((x) => x ?? ''))]

export function programFarki(okunan: OkunanHucre[], mevcut: MevcutDers[], atamalar: Atama[], classId: string): FarkSatiri[] {
  const eski = (g: number, p: number) => mevcut.find((l) => l.weekday === g && l.period === p)
  const yeniDers = new Map(okunan.map((c) => [`${c.weekday}-${c.period}`, c.ders]))
  const out: FarkSatiri[] = []
  for (const c of okunan) {
    const e = eski(c.weekday, c.period)
    if (!c.ders) {
      if (e) out.push({ weekday: c.weekday, period: c.period, tur: 'bosaldi', eski: e, ders: null, teacher_id: null, kaynak: 'yok', adaylar: [] })
      continue
    }
    if (e && e.course_id === c.ders) {
      out.push({ weekday: c.weekday, period: c.period, tur: 'ayni', eski: e, ders: c.ders, teacher_id: e.teacher_id, kaynak: 'ayni', adaylar: [] })
      continue
    }
    const tur: FarkTuru = e ? 'degisti' : 'yeni'
    const satir = (teacher_id: string | null, kaynak: OgretmenKaynak, adaylar: string[] = []): FarkSatiri => ({ weekday: c.weekday, period: c.period, tur, eski: e, ders: c.ders, teacher_id, kaynak, adaylar })
    if (c.ders.startsWith('new:')) {
      out.push(satir(null, 'yok'))
      continue
    }
    // 1) Taşınan ders: bu dersin eskiden olduğu ve artık başka ders (ya da boş) olan saatler
    const tasinan = mevcut.filter((l) => l.course_id === c.ders && yeniDers.has(`${l.weekday}-${l.period}`) && yeniDers.get(`${l.weekday}-${l.period}`) !== c.ders)
    const t1 = tekil(tasinan.map((l) => l.teacher_id))
    if (t1.length === 1) {
      out.push(satir(t1[0] || null, 'tasinan'))
      continue
    }
    // 2) Sınıfın programında bu dersi veren öğretmen(ler)
    const programda = tekil(mevcut.filter((l) => l.course_id === c.ders).map((l) => l.teacher_id))
    if (programda.length === 1 && !t1.length) {
      out.push(satir(programda[0] || null, 'program'))
      continue
    }
    // 3) Ders ataması
    const atanan = tekil(atamalar.filter((a) => a.class_id === classId && a.course_id === c.ders).map((a) => a.teacher_id))
    const adaylar = [...new Set([...t1, ...programda, ...atanan].filter(Boolean))]
    if (!t1.length && !programda.length && atanan.length === 1) {
      out.push(satir(atanan[0]!, 'atama'))
      continue
    }
    out.push(adaylar.length ? satir(null, 'secim', adaylar) : satir(null, 'yok'))
  }
  return out
}

export interface CakismaDers {
  class_id: string
  weekday: number
  period: number
  teacher_id: string | null
}
/** Öğretmen aynı saatte başka bir sınıfta da dersteyse (birleşik dersler olabileceği için yalnız uyarı). */
export function ogretmenCakismalari(satirlar: { weekday: number; period: number; teacher_id: string | null }[], digerSiniflar: CakismaDers[]) {
  return satirlar.flatMap((s) =>
    s.teacher_id ? digerSiniflar.filter((d) => d.teacher_id === s.teacher_id && d.weekday === s.weekday && d.period === s.period).map((d) => ({ ...s, class_id: d.class_id })) : [],
  )
}
