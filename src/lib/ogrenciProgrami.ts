// Öğrenci programı (Etüt → Öğrenci Programı): bir cumartesi programındaki etütleri öğrenci öğrenci çıkarır.
// Görsel (PNG) ve PDF bu veriden üretilir; veli WhatsApp'tan alır. Saf fonksiyonlar: birim testinde doğrudan çalışır.
import type { Saat } from './etut'

export interface ProgramHucre {
  ders: number
  teacher_id: string | null
  teacher_name: string
  tur: 'etut' | 'mesgul'
  konu: string | null
  salon: string | null
  etut_ogrenciler: { student_id: string }[]
}

export interface ProgramSaati {
  ders: number
  bas: string
  bit: string
  /** Öğretmenin branşı (ders adı); branşı yoksa ya da Rehberlik ise "Etüt". */
  brans: string
  /** Yazılan konu; boşsa ya da yalnız ders adıysa "Etüt çalışması". */
  konu: string
  ogretmen: string
  salon: string
}

/** Bir öğrencinin 5 ders saati: etüdü olmayan saat null. */
export type OgrenciProgram = (ProgramSaati | null)[]

const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr-TR')

/** Ders adı: öğretmenin branşı. Rehberlik ya da boş branşta "Etüt". */
export function dersAdi(brans: string | null | undefined): string {
  const b = (brans ?? '').trim()
  return !b || kucuk(b) === 'rehberlik' ? 'Etüt' : b
}

/** Konu metni: ne yazıldıysa o; boşsa ya da ders adının aynısıysa "Etüt çalışması". */
export function konuMetni(konu: string | null | undefined, brans: string): string {
  const k = (konu ?? '').trim().replace(/\s+/g, ' ')
  return !k || kucuk(k) === kucuk(brans) ? 'Etüt çalışması' : k
}

/** Programdaki her öğrencinin 5 saatlik etüt listesi (yalnız etüdü olan öğrenciler). */
export function ogrenciProgramlari(hucreler: ProgramHucre[], saatler: Saat[], branslar: Map<string, string | null>): Map<string, OgrenciProgram> {
  const out = new Map<string, OgrenciProgram>()
  const n = Math.max(5, saatler.length)
  for (const h of hucreler) {
    if (h.tur !== 'etut' || h.ders < 1 || h.ders > n) continue
    const brans = dersAdi(h.teacher_id ? branslar.get(h.teacher_id) : null)
    const saat = saatler[h.ders - 1]
    const slot: ProgramSaati = {
      ders: h.ders,
      bas: saat?.bas ?? '',
      bit: saat?.bit ?? '',
      brans,
      konu: konuMetni(h.konu, brans),
      ogretmen: h.teacher_name,
      salon: (h.salon ?? '').trim(),
    }
    for (const o of h.etut_ogrenciler) {
      const p = out.get(o.student_id) ?? Array.from({ length: n }, () => null)
      // Aynı saatte iki etüt (planlama hatası) olursa ilki kalır
      if (!p[h.ders - 1]) p[h.ders - 1] = slot
      out.set(o.student_id, p)
    }
  }
  return out
}

/** Listede öğrencinin altındaki kısa özet: "3 etüt · Matematik, Fen Bilimleri, Türkçe". */
export function programOzeti(p: OgrenciProgram | undefined): string {
  const dolu = (p ?? []).filter((x): x is ProgramSaati => !!x)
  if (!dolu.length) return 'Bu cumartesi etüdü yok'
  return `${dolu.length} etüt · ${[...new Set(dolu.map((x) => x.brans))].join(', ')}`
}

// Ders renkleri (görsel ve PDF aynı): koyu çizgi/yazı + açık zemin. Bilinmeyen branş addan sabit bir renk alır.
const PALET: [string, string][] = [
  ['#2563eb', '#e6eefe'],
  ['#0f9d58', '#e2f5ea'],
  ['#d9480f', '#fdebe1'],
  ['#7c3aed', '#efe7fd'],
  ['#b7791f', '#fbf1dc'],
  ['#0e7490', '#e0f3f7'],
  ['#be185d', '#fce7f1'],
  ['#4d7c0f', '#ecf5dc'],
]
const SABIT: Record<string, number> = {
  matematik: 0,
  'fen bilimleri': 1,
  fizik: 1,
  kimya: 5,
  biyoloji: 7,
  türkçe: 2,
  'türk dili ve edebiyatı': 2,
  ingilizce: 3,
  almanca: 6,
  'sosyal bilgiler': 4,
  tarih: 4,
  coğrafya: 7,
  'din kültürü': 5,
  'din kültürü ve ahlak bilgisi': 5,
}
export function dersRengi(brans: string): { koyu: string; acik: string } {
  const k = kucuk(brans)
  let i = SABIT[k]
  if (i === undefined) {
    let h = 0
    for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0
    i = h % PALET.length
  }
  const [koyu, acik] = PALET[i]!
  return { koyu, acik }
}

/** Dosya adı: "Etut-Programi_Nil-Acar_2026-12-13.png" (Türkçe harfler sadeleşir). */
export function programDosyaAdi(ad: string, tarih: string, uzanti: 'png' | 'pdf'): string {
  const sade = ad
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]!)
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('-')
  return `Etut-Programi_${sade || 'Ogrenci'}_${tarih}.${uzanti}`
}

/** "13 Aralık 2026 Cumartesi" */
export const uzunTarih = (tarih: string) =>
  new Date(`${tarih}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' })

/** Görsel ve PDF'teki hatırlatma (veliye de gider: kişiye hitap etmez). */
export const PROGRAM_NOTU = 'Etüt saatinden 10 dakika önce okulda olunmalı; kitap, defter ve kalem getirilmeli.'
