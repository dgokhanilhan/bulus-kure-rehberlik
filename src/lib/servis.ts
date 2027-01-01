// Servis yoklaması (0124): saf mantık. Durum etiketleri, günün özeti, içe aktarma metni ve ad eşleştirme.
// Sabah: Bindi / Binmedi / Diğer (ailesi getirecek, başka servise bindi, izinli-raporlu). Çıkış: Teslim edildi / Ailesi aldı /
// Diğer (başka servisle döndü, okulda kaldı, izinli-raporlu). Öğrenci eve kadar teslim edilmez; serviste iner.

export type ServisTur = 'sabah' | 'aksam'
export type SabahDurum = 'bindi' | 'binmedi' | 'ailesi_getirecek' | 'baska_servis' | 'izinli'
export type AksamDurum = 'teslim' | 'ailesi_aldi' | 'baska_servis' | 'okulda_kaldi' | 'izinli'
export type ServisDurum = SabahDurum | AksamDurum

export const TUR_TR: Record<ServisTur, string> = { sabah: 'Sabah', aksam: 'Okul çıkışı' }
/** Ana iki düğme (sırayla); geri kalanı "Diğer" menüsünde */
export const ANA: Record<ServisTur, [ServisDurum, ServisDurum]> = { sabah: ['bindi', 'binmedi'], aksam: ['teslim', 'ailesi_aldi'] }
export const DIGER: Record<ServisTur, ServisDurum[]> = {
  sabah: ['ailesi_getirecek', 'baska_servis', 'izinli'],
  aksam: ['baska_servis', 'okulda_kaldi', 'izinli'],
}
export const DURUM_TR: Record<ServisTur, Partial<Record<ServisDurum, string>>> = {
  sabah: { bindi: 'Bindi', binmedi: 'Binmedi', ailesi_getirecek: 'Ailesi getirecek', baska_servis: 'Başka servise bindi', izinli: 'İzinli / raporlu' },
  aksam: { teslim: 'Teslim edildi', ailesi_aldi: 'Ailesi aldı', baska_servis: 'Başka servisle döndü', okulda_kaldi: 'Okulda kaldı', izinli: 'İzinli / raporlu' },
}
/** Durumun anlamı: iyi (bindi/teslim/ailesi), dikkat (binmedi), bilgi (diğer) */
export function durumTonu(tur: ServisTur, d: ServisDurum): 'ok' | 'no' | 'bilgi' {
  if (tur === 'sabah') return d === 'bindi' ? 'ok' : d === 'binmedi' ? 'no' : 'bilgi'
  return d === 'teslim' || d === 'ailesi_aldi' ? 'ok' : 'bilgi'
}
export const VELI_DURUM_TR = { binmeyecek: 'Servise binmeyecek', ailesi_alacak: 'Ailesi alacak', baska_servis: 'Başka servisle yolculuk edecek' } as const
export const VELI_TUR_TR = { sabah: 'Sabah', aksam: 'Okul çıkışı', ikisi: 'Sabah ve okul çıkışı' } as const
export type VeliDurum = keyof typeof VELI_DURUM_TR
export type VeliTur = keyof typeof VELI_TUR_TR

/** Saate göre varsayılan yoklama: 12:00'den önce sabah */
export const varsayilanTur = (saat = new Date()): ServisTur => (Number(new Intl.DateTimeFormat('tr-TR', { hour: 'numeric', hour12: false, timeZone: 'Europe/Istanbul' }).format(saat)) < 12 ? 'sabah' : 'aksam')

export interface ServisOgr {
  id: string
  ad: string
  sinif: string | null
  durak: string | null
}
export interface ServisYk {
  student_id: string
  ad: string
  sinif: string | null
  tur: ServisTur
  durum: ServisDurum
  servis_id: string
  servis: string
  not: string | null
  at: string
  kim: string | null
  bildirildi: boolean
}
export interface ServisGun {
  id: string
  ad: string
  sira: number
  rehberler: { id: string; ad: string }[]
  ogrenciler: ServisOgr[]
  yoklama: ServisYk[]
  gonderim: { tur: ServisTur; at: string; kim: string | null }[]
  veli: { id: string; student_id: string; tur: VeliTur; durum: VeliDurum; not: string | null }[]
}

export interface ListeSatiri {
  id: string
  ad: string
  sinif: string | null
  durak: string | null
  misafir: boolean
  /** Bu servisteki kayıt (misafir dahil) */
  yk: ServisYk | null
  /** Ev öğrencisi başka serviste işaretlendi */
  baskaServiste: string | null
  veli: ServisGun['veli']
}
/** Rehberin listesi: ev öğrencileri (sırayla) + bu servise bugün binen misafirler */
export function servisListesi(s: ServisGun, tur: ServisTur): ListeSatiri[] {
  const yk = s.yoklama.filter((y) => y.tur === tur)
  const ev = new Set(s.ogrenciler.map((o) => o.id))
  const veliIcin = (id: string) => s.veli.filter((v) => v.student_id === id && (v.tur === tur || v.tur === 'ikisi'))
  const satirlar: ListeSatiri[] = s.ogrenciler.map((o) => {
    const y = yk.find((x) => x.student_id === o.id) ?? null
    const baska = y && y.servis_id !== s.id ? y.servis : null
    return { ...o, misafir: false, yk: baska ? null : y, baskaServiste: baska, veli: veliIcin(o.id) }
  })
  for (const y of yk) if (!ev.has(y.student_id) && y.servis_id === s.id) satirlar.push({ id: y.student_id, ad: y.ad, sinif: y.sinif, durak: null, misafir: true, yk: y, baskaServiste: null, veli: [] })
  return satirlar
}

export interface Ozet {
  toplam: number
  isaretli: number
  ok: number
  no: number
  bilgi: number
  gonderildi: boolean
}
export function servisOzeti(s: ServisGun, tur: ServisTur): Ozet {
  const l = servisListesi(s, tur)
  const o: Ozet = { toplam: l.length, isaretli: 0, ok: 0, no: 0, bilgi: 0, gonderildi: s.gonderim.some((g) => g.tur === tur) }
  for (const x of l) {
    if (x.baskaServiste) {
      o.isaretli++
      o.bilgi++
      continue
    }
    if (!x.yk) continue
    o.isaretli++
    o[durumTonu(tur, x.yk.durum)]++
  }
  return o
}

/** Dikkat isteyenler (idare panosu): sabah binmedi; çıkışta işaretlenmemiş öğrenci tur bittikten sonra */
export function dikkatListesi(servisler: ServisGun[], tur: ServisTur) {
  const out: { servis: string; ad: string; sinif: string | null; neden: string }[] = []
  for (const s of servisler) {
    const bitti = s.gonderim.some((g) => g.tur === tur)
    for (const x of servisListesi(s, tur)) {
      if (x.yk?.durum === 'binmedi') out.push({ servis: s.ad, ad: x.ad, sinif: x.sinif, neden: x.veli.length ? 'Binmedi (veli önceden bildirdi)' : 'Servise binmedi' })
      else if (x.misafir && x.yk) out.push({ servis: s.ad, ad: x.ad, sinif: x.sinif, neden: `Misafir: ${DURUM_TR[tur][x.yk.durum] ?? x.yk.durum}` })
      else if (bitti && !x.yk && !x.baskaServiste) out.push({ servis: s.ad, ad: x.ad, sinif: x.sinif, neden: 'Gönderildi ama işaretlenmedi' })
    }
  }
  return out
}

// ---------------- Ad eşleştirme ----------------
/** Türkçe harfleri sadeleştirip küçük harfe çevirir; fazla boşluk tek boşluk */
export function adAnahtar(s: string): string {
  return s
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
export interface AdEslesme<T> {
  tur: 'tam' | 'kismi' | 'yok' | 'belirsiz'
  kayit: T | null
}
/** Tam ad; yoksa tek aday varsa kelime kapsaması ("Masal Yaren" → "Masal Yaren Örnek", "Ali Denemeci" → "Ali Rıfkı Denemeci") */
export function adEslestir<T extends { ad: string }>(ad: string, havuz: T[]): AdEslesme<T> {
  const k = adAnahtar(ad)
  if (!k) return { tur: 'yok', kayit: null }
  const tam = havuz.filter((h) => adAnahtar(h.ad) === k)
  if (tam.length === 1) return { tur: 'tam', kayit: tam[0]! }
  if (tam.length > 1) return { tur: 'belirsiz', kayit: null }
  const kw = k.split(' ')
  const aday = havuz.filter((h) => {
    const hw = adAnahtar(h.ad).split(' ')
    // Listedeki her kelime kayıtta (sıra korunarak ilk ve son kelime aynı) ya da tersi
    const kapsar = (a: string[], b: string[]) => a.every((w) => b.includes(w)) && a[0] === b[0]
    return kw.length >= 2 && hw.length >= 2 && (kapsar(kw, hw) || kapsar(hw, kw))
  })
  if (aday.length === 1) return { tur: 'kismi', kayit: aday[0]! }
  return { tur: aday.length > 1 ? 'belirsiz' : 'yok', kayit: null }
}

// ---------------- İçe aktarma metni ----------------
// Biçim (Excel'den kopyalanabilir):
//   # 6 MERKEZ                     → yeni servis (güzergâh adı)
//   Rehber: İpek Çiçekçi, Derya Örnek
//   Çınar Örnektaş | Çarşı durağı  (ya da sekmeyle: Öğrenci<TAB>Durak)
export interface AktarServis {
  ad: string
  rehberler: string[]
  ogrenciler: { ad: string; durak: string | null }[]
}
export function aktarmaMetniOku(metin: string): AktarServis[] {
  const out: AktarServis[] = []
  let cur: AktarServis | null = null
  for (const ham of metin.split(/\r?\n/)) {
    const satir = ham.trim()
    if (!satir) continue
    const baslik = /^#\s*(.+)$/.exec(satir)
    if (baslik) {
      cur = { ad: baslik[1]!.trim().slice(0, 60), rehberler: [], ogrenciler: [] }
      out.push(cur)
      continue
    }
    if (!cur) continue
    const r = /^(servis\s+)?rehber(ler)?i?\s*:\s*(.+)$/i.exec(satir)
    if (r) {
      cur.rehberler.push(...r[3]!.split(/[,;]/).map((x) => x.trim()).filter(Boolean))
      continue
    }
    const [ad, durak] = satir.split(/\s*[|\t]\s*/)
    if (ad && ad.trim().length >= 3) cur.ogrenciler.push({ ad: ad.trim(), durak: durak?.trim() ? durak.trim().slice(0, 120) : null })
  }
  return out
}
