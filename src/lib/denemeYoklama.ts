// Cumartesi programında deneme (0121). Rehber bir Cumartesiye deneme ekler: giren sınıflar, oturumlar (ör. Sözel 1–2. ders,
// Sayısal 3–4. ders) ve her oturumda salon (sınıf) başına gözetmen. Saf mantık; Program ekranı her çizimde çalıştırır:
//   * Denemedeki öğrenciler deneme saatlerinde meşgul: başka etütten çıkarılır (öğrencisi kalmayan hücre kalkar), etüt
//     sınıfına yazılmaz.
//   * 1. oturumun gözetmenine, oturumun ilk dersinde o sınıfın listesiyle sıradan bir etüt hücresi yazılır
//     ("Deneme yoklaması (…)"): yoklamayı o alır; Etütlerim, veli programı, PDF ve rapor olduğu gibi çalışır.
//   * Gözetmenin diğer deneme saatleri "GÖZETMEN · <oturum>" meşgul hücresidir.
import { DERSLER, type Hucre, type Saat } from './etut'
import type { DigerHucre } from './etutSinifi'
import { esMi } from './etutSinifi'

export interface DenemeOturum {
  ad: string
  bas: number
  bit: number
  /** class_id → gözetmen profil kimliği */
  gozetmen: Record<string, string>
}
export interface EtutDeneme {
  id: string
  tarih: string
  kademe: 'ortaokul' | 'lise'
  ad: string
  takvim_id: string | null
  class_ids: string[]
  oturumlar: DenemeOturum[]
}

export const DN_YOKLAMA = 'Deneme yoklaması'
export const DN_GOZETMEN = 'Deneme gözetmeni'
/** Programın türettiği deneme hücresi mi (elle düzenlenmez, her çizimde yeniden kurulur) */
export const denemeHucresiMi = (h: { tur: string; konu?: string | null; aciklama?: string | null }) =>
  (h.tur === 'etut' && (h.aciklama ?? '').startsWith(DN_YOKLAMA)) || (h.tur === 'mesgul' && (h.konu ?? '').startsWith(DN_GOZETMEN))
export const denemeYoklamaMi = (h: { tur: string; aciklama?: string | null }) => h.tur === 'etut' && (h.aciklama ?? '').startsWith(DN_YOKLAMA)

const aralik = (bas: number, bit: number) => (bas === bit ? `${bas}. ders` : `${bas}–${bit}. ders`)
/** Deneme yoklaması hücresindeki ders aralığı ("Deneme yoklaması (1–4. ders)") */
export function denemeAraligi(aciklama: string | null | undefined): { bas: number; bit: number } | null {
  const m = /^Deneme yoklaması \((\d)(?:–(\d))?\. ders\)/.exec(aciklama ?? '')
  if (!m) return null
  const bas = Number(m[1])
  return { bas, bit: m[2] ? Number(m[2]) : bas }
}
export const denemeDersleri = (d: Pick<EtutDeneme, 'oturumlar'>) => {
  const s = new Set<number>()
  for (const o of d.oturumlar) for (let i = o.bas; i <= o.bit; i++) s.add(i)
  return s
}

/** Hazır oturum düzenleri */
export const DN_SABLON: Record<'lgs' | 'tek', Omit<DenemeOturum, 'gozetmen'>[]> = {
  lgs: [
    { ad: 'Sözel', bas: 1, bit: 2 },
    { ad: 'Sayısal', bas: 3, bit: 4 },
  ],
  tek: [{ ad: 'Deneme', bas: 1, bit: 4 }],
}

const ad = (s: string) => s.trim().toLocaleLowerCase('tr')
const kes = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…')

export interface DnSinif {
  ad: string
  ogrenciler: string[]
}
export interface DnGirdi {
  hucreler: Hucre[]
  denemeler: EtutDeneme[]
  sinif: (classId: string) => DnSinif | null
  ogretmen: (id: string) => { id: string; name: string } | null
}
export interface DnSonuc {
  hucreler: Hucre[]
  /** "ders|student_id": deneme saatinde meşgul */
  mesgulOgr: Set<string>
  /** Denemeyle çakışıp çıkarılan etüt kayıtları (hücre kalktıysa silindi) */
  cikarilan: { ders: number; teacher_name: string; konu: string | null; ogrenci: number; silindi: boolean }[]
  uyarilar: string[]
}

export function denemeUygula(g: DnGirdi): DnSonuc {
  const mesgulOgr = new Set<string>()
  for (const d of g.denemeler) {
    const ds = denemeDersleri(d)
    for (const cid of d.class_ids) for (const sid of g.sinif(cid)?.ogrenciler ?? []) for (const x of ds) mesgulOgr.add(`${x}|${sid}`)
  }

  // Çakışmalar: deneme saatindeki öğrenci başka etütten çıkar
  const cikarilan: DnSonuc['cikarilan'] = []
  const temel: Hucre[] = []
  for (const h of g.hucreler) {
    if (denemeHucresiMi(h)) continue
    if (h.tur !== 'etut' || !h.ogrenciler.length) {
      temel.push(h)
      continue
    }
    const kalan = h.ogrenciler.filter((s) => !mesgulOgr.has(`${h.ders}|${s}`))
    if (kalan.length === h.ogrenciler.length) {
      temel.push(h)
      continue
    }
    if (!esMi(h)) cikarilan.push({ ders: h.ders, teacher_name: h.teacher_name, konu: h.konu ?? null, ogrenci: h.ogrenciler.length - kalan.length, silindi: !kalan.length })
    if (kalan.length) temel.push({ ...h, ogrenciler: kalan })
  }

  // Öğretmen doluluğu (etüt sınıfı yeniden hesaplanır, engel sayılmaz)
  const dolu = new Map<string, Set<number>>()
  const isaret = (n: string, d: number) => {
    if (!dolu.has(ad(n))) dolu.set(ad(n), new Set())
    dolu.get(ad(n))!.add(d)
  }
  for (const h of temel) if (!esMi(h)) isaret(h.teacher_name, h.ders)
  const sonuc = temel.filter((h) => !esMi(h))
  const es = temel.filter(esMi)
  const uyarilar: string[] = []
  const yeni: Hucre[] = []

  for (const d of g.denemeler) {
    const ds = [...denemeDersleri(d)]
    const minD = Math.min(...ds)
    const maxD = Math.max(...ds)
    d.oturumlar.forEach((o, oi) => {
      for (const cid of d.class_ids) {
        const s = g.sinif(cid)
        if (!s) continue
        const tid = o.gozetmen[cid]
        const t = tid ? g.ogretmen(tid) : null
        if (!t) {
          uyarilar.push(
            oi === 0
              ? `${d.ad} · ${o.ad} · ${s.ad}: gözetmen seçilmedi, yoklama listesi kimseye gitmez.`
              : `${d.ad} · ${o.ad} · ${s.ad}: gözetmen seçilmedi.`,
          )
          continue
        }
        for (let x = o.bas; x <= o.bit; x++) {
          const yoklama = oi === 0 && x === o.bas
          if (dolu.get(ad(t.name))?.has(x)) {
            uyarilar.push(`${t.name} ${x}. derste başka bir işte; ${d.ad} · ${s.ad} gözetmenliği${yoklama ? ' ve yoklaması' : ''} yazılamadı.`)
            continue
          }
          isaret(t.name, x)
          yeni.push(
            yoklama
              ? {
                  ders: x,
                  teacher_id: t.id,
                  teacher_name: t.name,
                  tur: 'etut',
                  konu: kes(`Deneme · ${d.ad} · ${o.ad}`, 120),
                  salon: kes(s.ad, 40),
                  aciklama: `${DN_YOKLAMA} (${aralik(minD, maxD)})`,
                  talep_id: null,
                  ogrenciler: s.ogrenciler,
                }
              : {
                  ders: x,
                  teacher_id: t.id,
                  teacher_name: t.name,
                  tur: 'mesgul',
                  konu: kes(`${DN_GOZETMEN} · ${s.ad}`, 120),
                  salon: null,
                  aciklama: kes(`GÖZETMEN · ${o.ad}`, 200),
                  talep_id: null,
                  ogrenciler: [],
                },
          )
        }
      }
    })
  }
  // Etüt sınıfı hücreleri olduğu gibi geçer; etüt sınıfı hesabı gözetmeni dolu sayıp yeniden kurar
  return { hucreler: [...sonuc, ...es, ...yeni], mesgulOgr, cikarilan, uyarilar }
}

/** Gözetmen seçimi: öğretmenin bu derslerde dolu olduğu saatler ve nedeni (bu deneme ve etüt sınıfı hariç) */
export function gozetmenDoluluk(hucreler: Hucre[], diger: DigerHucre[], saatler: Saat[], haricDeneme: (h: Hucre) => boolean) {
  const toMin = (t: string) => {
    const [a, b] = t.split(':').map(Number)
    return (a ?? 0) * 60 + (b ?? 0)
  }
  const dolu = new Map<string, Map<number, string>>()
  const isaret = (n: string, d: number, neden: string) => {
    if (!dolu.has(ad(n))) dolu.set(ad(n), new Map())
    if (!dolu.get(ad(n))!.has(d)) dolu.get(ad(n))!.set(d, neden)
  }
  for (const h of hucreler) {
    if (esMi(h) || haricDeneme(h)) continue
    isaret(h.teacher_name, h.ders, h.tur === 'mesgul' ? h.aciklama || 'meşgul' : denemeYoklamaMi(h) ? 'başka denemede' : `${h.ders}. derste etüdü var`)
  }
  for (const h of diger) {
    if (esMi(h)) continue
    if (h.tur === 'etut' && h.ogrenciSayisi === 0 && /^\s*(orta\s*)?okul\s*$/i.test(h.konu ?? '')) continue
    for (const d of DERSLER) {
      const s = saatler[d - 1]
      if (s && toMin(s.bas) < toMin(h.saat.bit) && toMin(h.saat.bas) < toMin(s.bit)) isaret(h.teacher_name, d, h.tur === 'mesgul' ? `${h.aciklama || 'meşgul'} (diğer kademe)` : 'diğer kademede etüdü var')
    }
  }
  return dolu
}

/** Tüm hücrelerin karşılaştırma imzası (kaydedilmemiş değişiklik var mı?) */
export function hucreImza(hucreler: Hucre[]): string {
  return hucreler
    .map((h) => [h.ders, ad(h.teacher_name), h.tur, h.konu ?? '', h.salon ?? '', h.aciklama ?? '', h.talep_id ?? '', [...h.ogrenciler].sort().join(',')].join('|'))
    .sort()
    .join(';')
}

/** Görünen saat: deneme yoklaması hücresi tek derste durur ama denemenin bütün saatlerini kapsar ("09:00–12:10"). */
export function hucreSaati(saatler: { bas: string; bit: string }[], h: { ders: number; aciklama?: string | null }): { bas: string; bit: string } | null {
  const sa = saatler[h.ders - 1]
  if (!sa) return null
  const r = denemeAraligi(h.aciklama)
  const son = r ? saatler[r.bit - 1] : null
  return son ? { bas: sa.bas, bit: son.bit } : sa
}
/** "3. ders" ya da deneme için "1–4. ders" */
export function dersEtiketi(h: { ders: number; aciklama?: string | null }) {
  const r = denemeAraligi(h.aciklama)
  return r && r.bit > r.bas ? `${r.bas}–${r.bit}. ders` : `${h.ders}. ders`
}
