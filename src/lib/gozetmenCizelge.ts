// Gözetmen çizelgesi çıktısının verisi (bağımsız modül, 0048): PDF ve paylaşılabilir görsel aynı veriden çizilir.
// Saf fonksiyon; ekrandaki plan ya da kayıtlı sınavdan üretilir. Öğretmen adları gösterim için biçimlenir (veri değişmez).
import { adSoyad } from './format'
import { TYPE_TR, duration, gorevAraligi, toMin, type ExamType, type Gorev, type Oturum } from './gozetmen'

export interface CizelgeParca {
  ad: string
  /** Oturumun yalnız bir bölümünü kapsıyorsa "SS:DD–SS:DD" ve süresi; bütün oturumda boş. */
  saat: string | null
  dk: number
}
export interface CizelgeOturum {
  /** "1. Oturum · Sözel" → üst: "1. Oturum", ad: "Sözel"; ayraç yoksa üst boş. */
  ust: string
  ad: string
  saat: string
  dk: number
}
export interface CizelgeOgretmen {
  ad: string
  /** Oturum başına görevleri (sınıf adı ya da "Dinlendirici"; saat yalnız bölünen görevde). */
  gorevler: { yer: string; saat: string | null }[][]
  dk: number
}
export interface Cizelge {
  school: string
  title: string
  date: string
  type: string
  oturumlar: CizelgeOturum[]
  rows: { sinif: string; salon: string; cells: CizelgeParca[][] }[]
  dinlendirici: CizelgeParca[][] // oturum başına
  ogretmenler: CizelgeOgretmen[]
  note: string
  printed: string
  logo?: boolean
}

export function cizelgeVerisi(d: {
  school: string
  title: string
  type: ExamType
  date: string
  note: string
  oturumlar: Oturum[]
  siniflar: {
    class_id: string | null
    class_name: string
    room?: string | null
  }[]
  gorevler: Gorev[]
  printed?: Date
}): Cizelge {
  const sorted = [...d.siniflar].sort((a, b) => a.class_name.localeCompare(b.class_name, 'tr', { numeric: true }))
  const parca = (g: Gorev, o: Oturum): CizelgeParca => {
    const [a, b] = gorevAraligi(g, o)
    const tam = a === toMin(o.starts) && b === toMin(o.ends)
    return {
      ad: adSoyad(g.teacher_name),
      saat: tam ? null : `${fmt(a)}–${fmt(b)}`,
      dk: b - a,
    }
  }
  const gorevleri = (o: Oturum, f: (g: Gorev) => boolean) =>
    d.gorevler
      .filter((g) => g.oturum_key === o.key && f(g))
      .sort((a, b) => gorevAraligi(a, o)[0] - gorevAraligi(b, o)[0])
      .map((g) => parca(g, o))

  const per = new Map<string, CizelgeOgretmen>()
  d.oturumlar.forEach((o, i) => {
    for (const g of d.gorevler.filter((x) => x.oturum_key === o.key)) {
      const p = parca(g, o)
      const t = per.get(p.ad) ?? {
        ad: p.ad,
        gorevler: d.oturumlar.map(() => []),
        dk: 0,
      }
      t.gorevler[i]!.push({
        yer: g.role === 'gozetmen' ? (g.class_name ?? '') : 'Dinlendirici',
        saat: p.saat,
      })
      t.dk += p.dk
      per.set(p.ad, t)
    }
  })
  for (const t of per.values())
    for (const gs of t.gorevler) gs.sort((a, b) => (a.saat ?? '').localeCompare(b.saat ?? '') || a.yer.localeCompare(b.yer, 'tr', { numeric: true }))

  return {
    school: d.school,
    title: d.title,
    type: TYPE_TR[d.type],
    date: new Date(`${d.date}T12:00:00Z`).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long',
      timeZone: 'UTC',
    }),
    note: d.note,
    printed: (d.printed ?? new Date()).toLocaleString('tr-TR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }),
    oturumlar: d.oturumlar.map((o) => {
      const i = o.name.indexOf(' · ')
      return {
        ust: i > 0 ? o.name.slice(0, i) : '',
        ad: i > 0 ? o.name.slice(i + 3) : o.name,
        saat: `${o.starts}–${o.ends}`,
        dk: duration(o),
      }
    }),
    rows: sorted.map((c) => ({
      sinif: c.class_name,
      salon: c.room ?? '',
      cells: d.oturumlar.map((o) => gorevleri(o, (g) => g.role === 'gozetmen' && g.class_name === c.class_name)),
    })),
    dinlendirici: d.oturumlar.map((o) => gorevleri(o, (g) => g.role === 'dinlendirici')),
    ogretmenler: [...per.values()].sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
  }
}

const fmt = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

/** Tarihi "30 Kasım 2026" ve "Pazartesi" olarak ikiye ayırır (başlıkta iki satır). */
export function tarihParcala(date: string): [string, string] {
  const m = date.match(/^(.*\d{4})\s+(\S+)$/)
  return m ? [m[1]!, m[2]!] : [date, '']
}

/** Metni verilen genişliğe kelime kelime sarar (tek kelime sığmıyorsa harf harf böler); hiçbir şey kesilmez. */
export function sar(measure: (t: string) => number, text: string, w: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word
    if (measure(next) <= w) {
      cur = next
      continue
    }
    if (cur) out.push(cur)
    cur = word
    while (measure(cur) > w && cur.length > 1) {
      let k = cur.length - 1
      while (k > 1 && measure(cur.slice(0, k)) > w) k--
      out.push(cur.slice(0, k))
      cur = cur.slice(k)
    }
  }
  if (cur || !out.length) out.push(cur)
  return out
}
