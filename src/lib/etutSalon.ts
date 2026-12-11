// Etüt salonları: hangi sınıfta akıllı tahta var, etüt gruplarını sınıflara otomatik dağıtma ve salon çakışması.
// Ayar "etut.salonlar": virgülle ayrılmış sınıf adları; akıllı tahtalı sınıfın sonuna * konur (ör. "5A*,6A*,11A").
// Kurallar (okulun isteği):
//  - Sabit gruplar ("8-1. Grup", "8-2. Grup" gibi etüt grupları) hep kendi düzeyinin sıradaki akıllı tahtalı sınıfına
//    (8-1 → 8A, 8-2 → 8B).
//  - Kalabalık gruplar (küçük grup sınırının üstü) önce kendi düzeyinin akıllı tahtalı sınıfına, sonra aynı kademenin
//    öbür akıllı tahtalı sınıflarına, sonra öbür kademenin akıllı tahtalı sınıflarına, en son tahtasız sınıflara.
//  - Küçük gruplar (birebir, eksik tamamlama, sınır dahil) önce akıllı tahtası olmayan sınıflara.
//  - Aynı öğretmen, uygunsa bir önceki dersteki sınıfında kalır.
//  - Elle yazılmış salona (hepsi seçilmedikçe) dokunulmaz.

export interface Salon {
  ad: string
  akilli: boolean
  /** Sınıf düzeyi (5A → 5); sınıf adı değilse null */
  duzey: number | null
}

export const KUCUK_GRUP_SINIRI = 5

/** Ayar listesinden salonlar ("5A*" → akıllı tahtalı 5A) */
export function salonlariOku(liste: string[]): Salon[] {
  const out: Salon[] = []
  for (const ham of liste) {
    const akilli = /\*\s*$/.test(ham)
    const ad = ham.replace(/\*+\s*$/, '').trim()
    if (!ad || out.some((s) => s.ad.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'))) continue
    const m = /^(\d{1,2})(?!\d)/.exec(ad)
    out.push({ ad, akilli, duzey: m ? Number(m[1]) : null })
  }
  return out
}

/** Ayar değeri → salon adları (yıldızsız); hücre penceresindeki öneri listesi */
export const salonAdlari = (liste: string[]) => salonlariOku(liste).map((s) => s.ad)

const kademeOf = (d: number | null) => (d == null ? null : d >= 9 ? 'lise' : 'ortaokul')
const anahtar = (s: string) => s.trim().toLocaleLowerCase('tr')

export interface DagitimHucre {
  ders: number
  teacher_name: string
  tur: 'etut' | 'mesgul' | string
  salon?: string | null
  ogrenciler: string[]
}

export interface DagitimSonuc {
  /** Hücrelerle aynı sırada yeni salon (değişmeyenler dahil) */
  salonlar: (string | null)[]
  /** Salonu değişen hücre sayısı */
  degisen: number
  /** Sınıf kalmadığı için salonsuz kalan etütler */
  atanamayan: { ders: number; teacher_name: string }[]
}

export function salonDagit(
  hucreler: DagitimHucre[],
  salonlar: Salon[],
  duzeyOf: (studentId: string) => number | null | undefined,
  gruplar: { ad: string; ogrenciler: string[] }[] = [],
  secenek: { hepsi?: boolean; kucukSinir?: number } = {},
): DagitimSonuc {
  const kucukSinir = secenek.kucukSinir ?? KUCUK_GRUP_SINIRI
  const sonuc: (string | null)[] = hucreler.map((h) => (h.tur === 'etut' ? (h.salon?.trim() ? h.salon.trim() : null) : (h.salon ?? null)))
  const atanamayan: DagitimSonuc['atanamayan'] = []

  // Sabit gruplar: "8-1. Grup" → düzey 8, sıra 1
  const sabit = gruplar
    .map((g) => {
      const m = /^\s*(\d{1,2})\s*[-–/]\s*(\d{1,2})/.exec(g.ad)
      return m && g.ogrenciler.length ? { duzey: Number(m[1]), sira: Number(m[2]), uye: new Set(g.ogrenciler) } : null
    })
    .filter((x): x is { duzey: number; sira: number; uye: Set<string> } => !!x)
  const sabitDuzeyler = new Set(sabit.map((s) => s.duzey))
  const akilliDuzey = (d: number) => salonlar.filter((s) => s.akilli && s.duzey === d)

  const grupDuzeyi = (ogr: string[]): number | null => {
    const say = new Map<number, number>()
    for (const id of ogr) {
      const d = duzeyOf(id)
      if (d) say.set(d, (say.get(d) ?? 0) + 1)
    }
    let best: number | null = null
    for (const [d, n] of say) if (best == null || n > (say.get(best) ?? 0)) best = d
    return best
  }

  const oncekiSalon = new Map<string, string>() // öğretmen → son ders salonu
  const dersler = [...new Set(hucreler.map((h) => h.ders))].sort((a, b) => a - b)
  for (const d of dersler) {
    const idx = hucreler.map((h, i) => (h.ders === d && h.tur === 'etut' ? i : -1)).filter((i) => i >= 0)
    const dolu = new Set<string>()
    const bekleyen: number[] = []
    for (const i of idx) {
      const h = hucreler[i]!
      if (!secenek.hepsi && sonuc[i]) dolu.add(anahtar(sonuc[i]!))
      else if (h.ogrenciler.length) bekleyen.push(i)
      else if (secenek.hepsi) sonuc[i] = h.salon?.trim() || null // öğrencisiz etüt: olduğu gibi
    }
    // hepsi modunda öğrencisiz etütlerin salonları da doluluk sayılır
    if (secenek.hepsi) for (const i of idx) if (!hucreler[i]!.ogrenciler.length && sonuc[i]) dolu.add(anahtar(sonuc[i]!))

    const bilgi = bekleyen.map((i) => {
      const h = hucreler[i]!
      const duzey = grupDuzeyi(h.ogrenciler)
      // Sabit grup: öğrencilerin en az %60'ı grubun üyesi
      const sg = sabit.find((s) => s.duzey === duzey && h.ogrenciler.filter((x) => s.uye.has(x)).length >= Math.ceil(h.ogrenciler.length * 0.6))
      return { i, h, n: h.ogrenciler.length, duzey, sabit: sg ?? null }
    })
    const sira = [
      ...bilgi.filter((b) => b.sabit).sort((a, b) => a.sabit!.sira - b.sabit!.sira),
      ...bilgi.filter((b) => !b.sabit && b.n > kucukSinir).sort((a, b) => b.n - a.n),
      ...bilgi.filter((b) => !b.sabit && b.n <= kucukSinir).sort((a, b) => b.n - a.n),
    ]
    // 1. tur: kalabalık gruplar (büyükten küçüğe) önce kendi düzeyinin akıllı tahtalı sınıfını alır
    const ilkTur = new Map<number, Salon>()
    for (const b of sira) {
      if (b.sabit || b.n <= kucukSinir || b.duzey == null) continue
      const onceki = oncekiSalon.get(anahtar(b.h.teacher_name))
      const aday = akilliDuzey(b.duzey).filter((s) => !dolu.has(anahtar(s.ad)))
      const s = aday.find((x) => onceki && anahtar(onceki) === anahtar(x.ad)) ?? aday[0]
      if (s) {
        ilkTur.set(b.i, s)
        dolu.add(anahtar(s.ad))
      }
    }
    for (const b of sira) {
      const bos = salonlar.filter((s) => !dolu.has(anahtar(s.ad)))
      let sec: Salon | undefined = ilkTur.get(b.i)
      if (!sec && b.sabit) {
        const hedef = akilliDuzey(b.sabit.duzey)[b.sabit.sira - 1]
        if (hedef && !dolu.has(anahtar(hedef.ad))) sec = hedef
      }
      if (!sec) {
        const kad = kademeOf(b.duzey)
        const buyuk = b.n > kucukSinir
        const kat = (s: Salon): number => {
          const sabitSinif = s.duzey != null && sabitDuzeyler.has(s.duzey) && s.duzey !== b.duzey
          if (buyuk) {
            if (!s.akilli) return 4
            if (s.duzey === b.duzey) return 0
            if (sabitSinif) return 3
            if (kad && kademeOf(s.duzey) === kad) return 1
            return 2
          }
          if (!s.akilli) return 0
          if (sabitSinif) return 4
          if (s.duzey === b.duzey) return 3
          if (kad && kademeOf(s.duzey) === kad) return 2
          return 1
        }
        const onceki = oncekiSalon.get(anahtar(b.h.teacher_name))
        const puan = (s: Salon) => kat(s) * 2 + (onceki && anahtar(onceki) === anahtar(s.ad) ? 0 : 1)
        sec = bos.map((s, k) => ({ s, p: puan(s), k })).sort((x, y) => x.p - y.p || x.k - y.k)[0]?.s
      }
      if (sec) {
        sonuc[b.i] = sec.ad
        dolu.add(anahtar(sec.ad))
      } else {
        sonuc[b.i] = null
        atanamayan.push({ ders: d, teacher_name: b.h.teacher_name })
      }
    }
    for (const i of idx) if (sonuc[i]) oncekiSalon.set(anahtar(hucreler[i]!.teacher_name), sonuc[i]!)
  }
  const degisen = hucreler.filter((h, i) => (h.salon?.trim() || null) !== (sonuc[i] ?? null)).length
  return { salonlar: sonuc, degisen, atanamayan }
}

/** Aynı derste aynı salona yazılmış etütler */
export function salonCakismalari(hucreler: DagitimHucre[]): { ders: number; salon: string; ogretmenler: string[] }[] {
  const out: { ders: number; salon: string; ogretmenler: string[] }[] = []
  const map = new Map<string, { ders: number; salon: string; ogretmenler: string[] }>()
  for (const h of hucreler) {
    if (h.tur !== 'etut' || !h.salon?.trim()) continue
    const k = `${h.ders}|${anahtar(h.salon)}`
    const x = map.get(k) ?? { ders: h.ders, salon: h.salon.trim(), ogretmenler: [] }
    x.ogretmenler.push(h.teacher_name)
    map.set(k, x)
  }
  for (const x of map.values()) if (x.ogretmenler.length > 1) out.push(x)
  return out.sort((a, b) => a.ders - b.ders || a.salon.localeCompare(b.salon, 'tr'))
}
