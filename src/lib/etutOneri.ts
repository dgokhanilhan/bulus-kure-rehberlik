// Etüt → Program → "Boş saati olan öğrenciler": o cumartesi hiç ya da az (1–2) etüdü olan öğrencilere boş saatleri için
// öneri. Saf mantık; arayüz taslağı yalnız "Ekle" / "Etüt aç" ile değiştirir, kayıt yine "Kaydet"le olur.
//
// Kurallar:
//  - Var olan etüt: aynı saatte, etüt türünde, öğrencinin sınıf düzeyindeki (içindekilerin çoğunluğu) ve grupMax'ı aşmayan
//    hücre. Öğrencinin o gün zaten aldığı derse ikinci etüt önerilmez. Branşsız / Rehberlik hücreleri önerilmez.
//  - Etüt aç: o gün okulda etüdü olan, öğrencinin sınıfının dersine giren (ders programı), o saatte boş öğretmen.
//  - Sıra: Akıllı Etüt'e göre zorlandığı dersin etüdü önce; sonra var olan etüt (sınıf arkadaşı çok olan önce); sonra yeni etüt.
//  - Her boş saate en çok bir öneri; aynı ders iki saate önerilmez.
//  - Deneme yoklaması hücresi (denemedeki sınıfın listesi) ve birebir etüt öneriye girmez; öğrenci eklenmez.
import { DERSLER, gorevKutusuMu, type Hucre } from './etut'
import { bransUyar } from './etutGrup'
import { DN_YOKLAMA } from './denemeYoklama'

export interface OneriOgrenci {
  id: string
  full_name: string
  class_name: string
  class_id?: string | null
  grade?: number | null
}
export interface OneriOgretmen {
  id: string
  name: string
  branch: string | null
}
export interface Zorlanma {
  dersAd: string
  unite: string
}
export interface Oneri {
  ders: number
  tur: 'var' | 'ac'
  teacher_id: string | null
  teacher_name: string
  brans: string
  /** Var olan etüdün konusu; yeni etütte önerilen konu. */
  konu: string
  /** Var olan etütteki öğrenci sayısı (yeni etütte 0). */
  kisi: number
  sinifArkadasi: number
  neden: string | null
  puan: number
}
export interface OneriSatir {
  ogrenci: OneriOgrenci
  /** Ders saati başına o saatteki etüdün dersi (öğretmenin branşı; branşsızsa "Etüt"), boşsa null. */
  dolu: (string | null)[]
  etutSayisi: number
  oneriler: Oneri[]
}

const norm = (s: string | null | undefined) => (s ?? '').trim().toLocaleLowerCase('tr')
const ayniAd = (a: string, b: string) => norm(a) === norm(b)
export const akademikBrans = (b: string | null | undefined) => !!b && !!b.trim() && !norm(b).startsWith('rehber')

/** Öğrenci eklenemeyen etüt: deneme yoklaması (yalnız denemedeki sınıf) ve birebir (konu ya da not "Birebir" ile başlar). */
export const oneriyeKapali = (h: Pick<Hucre, 'konu' | 'aciklama'>) =>
  (h.aciklama ?? '').startsWith(DN_YOKLAMA) || norm(h.konu).startsWith('birebir') || norm(h.aciklama).startsWith('birebir')

/** Şeritte gösterilen kısa ders adı ("Matematik" → "Mat", "Türk Dili ve Edebiyatı" → "TDE"). */
export function kisaDers(brans: string | null | undefined): string {
  const b = (brans ?? '').trim()
  if (!b) return 'Etüt'
  const kelime = b.split(/\s+/).filter((w) => !['ve', 'T.C.'].includes(w))
  if (kelime.length >= 3) return kelime.map((w) => w[0]!.toLocaleUpperCase('tr-TR')).join('').slice(0, 3)
  return b.slice(0, 3)
}

function cogunluk(degerler: (number | null | undefined)[]): number | null {
  const say = new Map<number, number>()
  for (const d of degerler) if (typeof d === 'number') say.set(d, (say.get(d) ?? 0) + 1)
  let en: number | null = null
  let n = 0
  for (const [d, c] of say) if (c > n) [en, n] = [d, c]
  return en
}

export interface OneriGirdi {
  hucreler: Hucre[]
  ogrenciler: OneriOgrenci[]
  ogretmenler: OneriOgretmen[]
  /** class_id → o sınıfın dersine giren öğretmenler (ders programı). */
  sinifOgretmen: Map<string, Set<string>>
  /** student_id → Akıllı Etüt'te zorlandığı üniteler. */
  zorlanma?: Map<string, Zorlanma[]>
  grupMax?: number
  /** Bu sayıda ya da daha az etüdü olan öğrenciler listelenir. */
  enFazlaEtut?: number
  /** Verilirse yalnız bu öğrenciler hesaplanır (toplu eklemede hız için). */
  hedef?: Set<string>
}

export function bosSaatOnerileri(g: OneriGirdi): OneriSatir[] {
  const grupMax = g.grupMax ?? 16
  const enFazla = g.enFazlaEtut ?? 2
  const ogr = new Map(g.ogrenciler.map((s) => [s.id, s]))
  const ogrById = new Map(g.ogretmenler.map((t) => [t.id, t]))
  const bransOf = (h: Pick<Hucre, 'teacher_id' | 'teacher_name'>) =>
    (h.teacher_id ? ogrById.get(h.teacher_id)?.branch : g.ogretmenler.find((t) => ayniAd(t.name, h.teacher_name))?.branch) ?? null
  const etutler = g.hucreler.filter((h) => h.tur === 'etut' && !gorevKutusuMu(h))
  // O gün okulda olan öğretmenler: en az bir etüdü olanlar
  const okulda = g.ogretmenler.filter((t) => etutler.some((h) => h.teacher_id === t.id || ayniAd(h.teacher_name, t.name)))
  const hucreDuzey = new Map(etutler.map((h) => [h, cogunluk(h.ogrenciler.map((id) => ogr.get(id)?.grade))]))

  const out: OneriSatir[] = []
  for (const s of g.ogrenciler) {
    if (g.hedef && !g.hedef.has(s.id)) continue
    const benim = etutler.filter((h) => h.ogrenciler.includes(s.id))
    const saatler = new Set(benim.map((h) => h.ders))
    if (saatler.size > enFazla) continue
    const dolu = DERSLER.map((d) => {
      const h = benim.find((x) => x.ders === d)
      return h ? bransOf(h)?.trim() || 'Etüt' : null
    })
    const aldigi = new Set(benim.map((h) => norm(bransOf(h))).filter(Boolean))
    const zor = g.zorlanma?.get(s.id) ?? []
    const sinifOgr = s.class_id ? g.sinifOgretmen.get(s.class_id) : undefined
    const neden = (brans: string, konu: string): { puan: number; neden: string | null } => {
      const z = zor.find((x) => bransUyar(x.dersAd, brans))
      if (!z) return { puan: 0, neden: null }
      return { puan: 100 + (norm(konu).includes(norm(z.unite)) ? 50 : 0), neden: `Akıllı Etüt: ${z.dersAd} dersinde “${z.unite}” ünitesinde zorlanıyor` }
    }

    const adaylar: Oneri[] = []
    for (const d of DERSLER) {
      if (saatler.has(d)) continue
      for (const h of etutler) {
        if (h.ders !== d || h.ogrenciler.length >= grupMax || oneriyeKapali(h)) continue
        const brans = bransOf(h)
        if (!akademikBrans(brans) || aldigi.has(norm(brans))) continue
        const duzey = hucreDuzey.get(h)
        if (duzey == null ? !(h.teacher_id && sinifOgr?.has(h.teacher_id)) : duzey !== s.grade) continue
        const arkadas = h.ogrenciler.filter((id) => ogr.get(id)?.class_name === s.class_name).length
        const n = neden(brans!, h.konu ?? '')
        adaylar.push({
          ders: d,
          tur: 'var',
          teacher_id: h.teacher_id,
          teacher_name: h.teacher_name,
          brans: brans!,
          konu: (h.konu ?? '').trim(),
          kisi: h.ogrenciler.length,
          sinifArkadasi: arkadas,
          neden: n.neden,
          puan: n.puan + 30 + Math.min(arkadas, 10) * 2,
        })
      }
      for (const t of okulda) {
        if (!sinifOgr?.has(t.id) || !akademikBrans(t.branch) || aldigi.has(norm(t.branch))) continue
        if (g.hucreler.some((h) => h.ders === d && (h.teacher_id === t.id || ayniAd(h.teacher_name, t.name)))) continue
        const z = zor.find((x) => bransUyar(x.dersAd, t.branch))
        const n = neden(t.branch!, z?.unite ?? '')
        adaylar.push({
          ders: d,
          tur: 'ac',
          teacher_id: t.id,
          teacher_name: t.name,
          brans: t.branch!,
          konu: z?.unite ?? t.branch!.trim(),
          kisi: 0,
          sinifArkadasi: 0,
          neden: n.neden,
          puan: n.puan,
        })
      }
    }
    // Açgözlü seçim: en yüksek puandan; her saate bir öneri, her derse bir öneri
    adaylar.sort((a, b) => b.puan - a.puan || a.ders - b.ders || a.teacher_name.localeCompare(b.teacher_name, 'tr'))
    const secilen: Oneri[] = []
    const kullanilanSaat = new Set<number>()
    const kullanilanBrans = new Set<string>()
    for (const a of adaylar) {
      if (kullanilanSaat.has(a.ders) || kullanilanBrans.has(norm(a.brans))) continue
      secilen.push(a)
      kullanilanSaat.add(a.ders)
      kullanilanBrans.add(norm(a.brans))
    }
    secilen.sort((a, b) => a.ders - b.ders)
    out.push({ ogrenci: s, dolu, etutSayisi: saatler.size, oneriler: secilen })
  }
  return out.sort(satirSirasi)
}

/** Liste sırası: sınıf, sonra ad */
export const satirSirasi = (a: OneriSatir, b: OneriSatir) =>
  a.ogrenci.class_name.localeCompare(b.ogrenci.class_name, 'tr', { numeric: true }) || a.ogrenci.full_name.localeCompare(b.ogrenci.full_name, 'tr')

/** En yüksek puanlı öneri (toplu eklemede kullanılır). */
export function enIyiOneri(s: OneriSatir): Oneri | null {
  return s.oneriler.reduce<Oneri | null>((en, o) => (!en || o.puan > en.puan ? o : en), null)
}

/** Öneriyi taslağa uygular: var olan etüde öğrenciyi ekler ya da öğretmene yeni etüt hücresi açar. */
export function oneriUygula(hucreler: Hucre[], o: Oneri, studentId: string): Hucre[] {
  if (o.tur === 'var') {
    return hucreler.map((h) =>
      h.ders === o.ders && h.tur === 'etut' && !oneriyeKapali(h) && !gorevKutusuMu(h) && ayniAd(h.teacher_name, o.teacher_name) && !h.ogrenciler.includes(studentId)
        ? { ...h, ogrenciler: [...h.ogrenciler, studentId] }
        : h,
    )
  }
  const varolan = hucreler.find((h) => h.ders === o.ders && ayniAd(h.teacher_name, o.teacher_name))
  if (varolan) return varolan.tur === 'etut' && !oneriyeKapali(varolan) ? oneriUygula(hucreler, { ...o, tur: 'var' }, studentId) : hucreler
  return [
    ...hucreler,
    { ders: o.ders, teacher_id: o.teacher_id, teacher_name: o.teacher_name, tur: 'etut', konu: o.konu, salon: null, aciklama: null, talep_id: null, ogrenciler: [studentId] },
  ]
}

/** Listedeki her öğrenciye sırayla en iyi önerisini uygular; her eklemeden sonra öneriler yeniden hesaplanır (doluluk değişir). */
export function enIyileriUygula(g: OneriGirdi, ogrenciIds: string[]): { hucreler: Hucre[]; eklenen: number } {
  let hucreler = g.hucreler
  let eklenen = 0
  const hedef = g.ogrenciler.filter((s) => ogrenciIds.includes(s.id))
  for (const s of hedef) {
    const satir = bosSaatOnerileri({ ...g, hucreler, hedef: new Set([s.id]) })[0]
    const o = satir && enIyiOneri(satir)
    if (!o) continue
    hucreler = oneriUygula(hucreler, o, s.id)
    eklenen++
  }
  return { hucreler, eklenen }
}
