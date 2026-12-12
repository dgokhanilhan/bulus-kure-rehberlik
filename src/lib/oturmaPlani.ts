// Deneme oturma planı (saf; birim testlenir). Sıralar tekli; öğrenciler sütun sütun dizilir, yerleri rastgeledir.
// Kitapçık dama tahtası gibi dağıtılır: yan yana ve arka arkaya oturan iki öğrenci aynı kitapçığı almaz.
// Veritabanına yazılmaz; plan ekranda oluşur, görsel / PDF olarak indirilir.

export type Kitapcik = 'A' | 'B'
export interface Koltuk {
  id: string
  ad: string
  soyad: string
  kitapcik: Kitapcik | null
}
export interface OturmaPlani {
  sinif: string
  sutun: number
  satir: number
  /** [satır][sütun]; satır 0 tahtaya en yakın, sütun 0 tahtaya bakarken en solda. Boş yer null. */
  koltuklar: (Koltuk | null)[][]
}

/** Öğrenci sayısına göre sütun sayısı (11 kişi → 3 sütun: 4-4-3). */
export function sutunSayisi(n: number): number {
  if (n <= 12) return 3
  if (n <= 20) return 4
  if (n <= 30) return 5
  return 6
}

/** "Ayşe Nur Yılmaz" → ad "Ayşe Nur", soyad "Yılmaz". Tek kelimelik adda soyad boş. */
export function adSoyad(full: string): { ad: string; soyad: string } {
  const p = full.trim().split(/\s+/).filter(Boolean)
  if (p.length <= 1) return { ad: p[0] ?? '', soyad: '' }
  return { ad: p.slice(0, -1).join(' '), soyad: p[p.length - 1]! }
}

/** Yan yana ve arka arkaya farklı: (satır + sütun) çiftse A, tekse B. */
export const kitapcikOf = (satir: number, sutun: number): Kitapcik => ((satir + sutun) % 2 === 0 ? 'A' : 'B')

export function karistir<T>(a: readonly T[], rnd: () => number = Math.random): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

export function oturmaPlaniOlustur(
  sinif: string,
  ogrenciler: readonly { id: string; full_name: string }[],
  o: { sutun?: number; kitapcik?: boolean; rnd?: () => number } = {},
): OturmaPlani {
  const n = ogrenciler.length
  const sutun = Math.max(1, Math.min(o.sutun || sutunSayisi(n), Math.max(1, n)))
  const satir = Math.ceil(n / sutun)
  const sira = karistir(ogrenciler, o.rnd)
  const koltuklar: (Koltuk | null)[][] = []
  let i = 0
  for (let r = 0; r < satir; r++) {
    const row: (Koltuk | null)[] = []
    for (let c = 0; c < sutun; c++) {
      const s = i < n ? sira[i++]! : null
      row.push(s ? { id: s.id, ...adSoyad(s.full_name), kitapcik: o.kitapcik === false ? null : kitapcikOf(r, c) } : null)
    }
    koltuklar.push(row)
  }
  return { sinif, sutun, satir, koltuklar }
}

/** Alfabetik öğrenci listesi (çıktının yan listesi). */
export function alfabetik(p: OturmaPlani): Koltuk[] {
  return p.koltuklar
    .flat()
    .filter((k): k is Koltuk => !!k)
    .sort((a, b) => `${a.ad} ${a.soyad}`.localeCompare(`${b.ad} ${b.soyad}`, 'tr'))
}
