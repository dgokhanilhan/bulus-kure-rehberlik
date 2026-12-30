// Cumartesi programında deneme (0121, 0122). Rehber bir Cumartesiye deneme ekler: giren sınıflar, oturumlar (başlangıç saati
// + süre; ör. Sözel 09:30 · 75 dk, Sayısal 11:15 · 80 dk) ve her oturumda salon (sınıf) başına gözetmen. Oturumun örtüştüğü
// program dersleri meşgul sayılır. Saf mantık; Program ekranı her çizimde çalıştırır:
//   * Denemedeki öğrenciler deneme saatlerinde meşgul: başka etütten çıkarılır (öğrencisi kalmayan hücre kalkar), etüt
//     sınıfına yazılmaz.
//   * 1. oturumun gözetmenine, oturumun örtüştüğü ve kendisinin boş olduğu ilk derste o sınıfın listesiyle sıradan bir etüt hücresi yazılır
//     ("Deneme yoklaması (…)"); Etütlerim, veli programı, PDF ve rapor olduğu gibi çalışır. Yoklamayı o sınıfın bütün
//     oturum gözetmenleri alır (0123: etut_deneme_gozetmeni); liste tek hücrede, yoklama tek kayıt. Program'da gözetmen kutusu
//     gibi görünür.
//   * Gözetmenin diğer deneme saatleri "GÖZETMEN · <oturum>" meşgul hücresidir.
import { DERSLER, type Hucre, type Saat } from './etut'
import type { DigerHucre } from './etutSinifi'
import { esMi } from './etutSinifi'
import { PRESETS, addMin, toMin } from './gozetmen'

export interface DenemeOturum {
  ad: string
  /** Başlangıç "SS:DD" */
  bas: string
  /** Süre (dakika); bitiş = bas + sure */
  sure: number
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
/** Gözetmenin sınav sabahı kendi açtığı liste (0134 etut_gozetmen_liste_ac) */
export const DN_LISTE = 'Gözetmen listesi'
/** Programın türettiği deneme hücresi mi (elle düzenlenmez, her çizimde yeniden kurulur) */
export const denemeHucresiMi = (h: { tur: string; konu?: string | null; aciklama?: string | null }) =>
  (h.tur === 'etut' && (h.aciklama ?? '').startsWith(DN_YOKLAMA)) || (h.tur === 'mesgul' && (h.konu ?? '').startsWith(DN_GOZETMEN))
export const denemeYoklamaMi = (h: { tur: string; aciklama?: string | null }) => h.tur === 'etut' && (h.aciklama ?? '').startsWith(DN_YOKLAMA)
/** Programa yalnız yazı olarak girilmiş gözetmenlik ("Sınav gözetmeni"): tek başına yoklama listesi açmaz */
export const elleGozetmenMi = (h: { tur: string; konu?: string | null; aciklama?: string | null }) =>
  h.tur === 'mesgul' && !denemeHucresiMi(h) && (h.aciklama ?? '').toLocaleLowerCase('tr').includes('gözetmen')
/** Yoklaması alınabilen deneme listesi (veritabanındaki etut_deneme_listesi_mi ile aynı kural) */
export const denemeListesiMi = (h: { tur: string; konu?: string | null; aciklama?: string | null }) =>
  denemeYoklamaMi(h) || (h.tur === 'etut' && ((h.aciklama ?? '') === DN_LISTE || /deneme.*yoklama/i.test(h.konu ?? '')))

/** Meşgul hücresinin görünen metni; deneme gözetmenliğinde girilecek sınıf da yazılır ("GÖZETMEN · Sözel (09:30–10:45) · 8/A") */
export function mesgulMetni(h: { konu?: string | null; aciklama?: string | null }): string {
  const metin = h.aciklama?.trim() || 'Meşgul'
  const onEk = `${DN_GOZETMEN} · `
  const sinif = h.konu?.startsWith(onEk) ? h.konu.slice(onEk.length).trim() : ''
  return sinif ? `${metin} · ${sinif}` : metin
}

export const oturumBitis = (o: Pick<DenemeOturum, 'bas' | 'sure'>) => addMin(o.bas, o.sure)
export const oturumSaati = (o: Pick<DenemeOturum, 'bas' | 'sure'>) => `${o.bas}–${oturumBitis(o)}`
/** Denemenin bütün saati: ilk oturumun başı – son oturumun sonu */
export function denemeSaati(d: Pick<EtutDeneme, 'oturumlar'>): { bas: string; bit: string } | null {
  if (!d.oturumlar.length) return null
  const bas = Math.min(...d.oturumlar.map((o) => toMin(o.bas)))
  const bit = Math.max(...d.oturumlar.map((o) => toMin(o.bas) + o.sure))
  return { bas: addMin('00:00', bas), bit: addMin('00:00', bit) }
}
/** Deneme yoklaması hücresindeki saat aralığı ("Deneme yoklaması (09:30–12:35)") */
export function denemeAraligi(aciklama: string | null | undefined): { bas: string; bit: string } | null {
  const m = /^Deneme yoklaması \((\d{2}:\d{2})–(\d{2}:\d{2})\)/.exec(aciklama ?? '')
  return m ? { bas: m[1]!, bit: m[2]! } : null
}
/** Oturumun örtüştüğü program dersleri (bir dakika bile örtüşse öğrenci o derse giremez) */
export function oturumDersleri(o: Pick<DenemeOturum, 'bas' | 'sure'>, saatler: Saat[]): number[] {
  const a = toMin(o.bas)
  const b = a + o.sure
  return DERSLER.filter((d) => {
    const s = saatler[d - 1]
    return !!s && toMin(s.bas) < b && a < toMin(s.bit)
  })
}
export const denemeDersleri = (d: Pick<EtutDeneme, 'oturumlar'>, saatler: Saat[]) => new Set(d.oturumlar.flatMap((o) => oturumDersleri(o, saatler)))

/** Hazır oturum düzenleri: Gözetmen Bul'daki okul düzeni (LGS: Sözel 75 dk + 30 dk ara + Sayısal 80 dk; TYT 165; AYT 180) */
export type DnSablonAd = 'lgs' | 'tyt' | 'ayt'
export const DN_SABLON_AD: Record<DnSablonAd, string> = { lgs: 'LGS · Sözel 75 + Sayısal 80 dk', tyt: 'TYT · 165 dk', ayt: 'AYT · 180 dk' }
export function dnSablon(ad: DnSablonAd, bas?: string): Omit<DenemeOturum, 'gozetmen'>[] {
  const p = PRESETS[ad === 'lgs' ? 'ortaokul' : ad]
  const ilk = bas ?? p.oturumlar[0]!.starts
  const fark = toMin(ilk) - toMin(p.oturumlar[0]!.starts)
  return p.oturumlar.map((o) => ({ ad: o.name.replace(/^\d+\. Oturum · /, ''), bas: addMin(o.starts, fark), sure: o.minutes }))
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
  /** Programın ders saatleri: oturumun hangi derslerle çakıştığı buradan */
  saatler: Saat[]
  sinif: (classId: string) => DnSinif | null
  ogretmen: (id: string) => { id: string; name: string } | null
  /** Aynı gün diğer kademenin programına eklenmiş denemeler: öğrencileri burada da meşgul sayılır */
  diger?: EtutDeneme[]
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
  for (const d of [...g.denemeler, ...(g.diger ?? [])]) {
    const ds = denemeDersleri(d, g.saatler)
    for (const cid of d.class_ids) for (const sid of g.sinif(cid)?.ogrenciler ?? []) for (const x of ds) mesgulOgr.add(`${x}|${sid}`)
  }

  // Çakışmalar: deneme saatindeki öğrenci başka etütten çıkar
  const cikarilan: DnSonuc['cikarilan'] = []
  const temel: Hucre[] = []
  for (const h of g.hucreler) {
    if (denemeHucresiMi(h)) continue
    // Deneme listesi (elle ya da gözetmenin açtığı) denemenin kendisidir: öğrencileri çıkarılmaz
    if (h.tur !== 'etut' || !h.ogrenciler.length || denemeListesiMi(h)) {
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
  // Elle yazılmış gözetmenlik engel değildir: denemede gözetmen seçilince yerini liste alır
  for (const h of temel) if (!esMi(h) && !elleGozetmenMi(h)) isaret(h.teacher_name, h.ders)
  const sonuc = temel.filter((h) => !esMi(h))
  const es = temel.filter(esMi)
  const uyarilar: string[] = []
  const yeni: Hucre[] = []
  // Deneme gözetmenliğinin kendi işaretleri: art arda iki oturuma giren öğretmen ortak derste bir kez yazılır (uyarı yok)
  const dnIsaret = new Set<string>()
  // Aynı oturumda iki sınıfın gözetmeni aynı öğretmense (sınıflar tek salonda) listeler o öğretmenin tek hücresinde birleşir
  const birlesik = new Map<string, Hucre>()

  for (const d of g.denemeler) {
    const ds = denemeSaati(d)
    d.oturumlar.forEach((o, oi) => {
      const dersler = oturumDersleri(o, g.saatler)
      if (!dersler.length) {
        uyarilar.push(`${d.ad} · ${o.ad} (${oturumSaati(o)}) programın ders saatleriyle örtüşmüyor; ${oi === 0 ? 'yoklama listesi yazılamadı' : 'gözetmenlik yazılamadı'}.`)
        return
      }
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
        const anahtarOf = (x: number) => `${d.id}|${oi}|${ad(t.name)}|${x}`
        // Liste, gözetmenin bu oturumda boş olduğu ilk derse yazılır (ilk derste başka işi varsa sonrakine); hiç boş dersi yoksa yazılamaz
        const listeDers = oi === 0 ? dersler.find((x) => birlesik.has(anahtarOf(x)) || (!dolu.get(ad(t.name))?.has(x) && !dnIsaret.has(`${ad(t.name)}|${x}`))) : undefined
        for (const x of dersler) {
          const yoklama = x === listeDers
          const anahtar = anahtarOf(x)
          const ortak = birlesik.get(anahtar)
          if (ortak) {
            if (yoklama) {
              ortak.salon = kes(`${ortak.salon}, ${s.ad}`, 40)
              ortak.ogrenciler = [...new Set([...ortak.ogrenciler, ...s.ogrenciler])]
            } else ortak.konu = kes(`${ortak.konu}, ${s.ad}`, 120)
            continue
          }
          if (dnIsaret.has(`${ad(t.name)}|${x}`)) continue
          if (dolu.get(ad(t.name))?.has(x)) {
            uyarilar.push(`${t.name} ${x}. derste başka bir işte; ${d.ad} · ${s.ad} gözetmenliği${oi === 0 && !listeDers ? ' ve yoklaması' : ''} yazılamadı${oi === 0 && listeDers && x < listeDers ? `, yoklama listesi ${listeDers}. derse yazıldı` : ''}.`)
            continue
          }
          dnIsaret.add(`${ad(t.name)}|${x}`)
          const hucre: Hucre = yoklama
            ? {
                ders: x,
                teacher_id: t.id,
                teacher_name: t.name,
                tur: 'etut',
                konu: kes(`Deneme · ${d.ad} · ${o.ad}`, 120),
                salon: kes(s.ad, 40),
                aciklama: `${DN_YOKLAMA} (${ds!.bas}–${ds!.bit})`,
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
                aciklama: kes(`GÖZETMEN · ${o.ad} (${oturumSaati(o)})`, 200),
                talep_id: null,
                ogrenciler: [],
              }
          birlesik.set(anahtar, hucre)
          yeni.push(hucre)
        }
      }
    })
  }
  // Etüt sınıfı hücreleri olduğu gibi geçer; etüt sınıfı hesabı gözetmeni dolu sayıp yeniden kurar
  const kalanSonuc = sonuc.filter((h) => !elleGozetmenMi(h) || !dnIsaret.has(`${ad(h.teacher_name)}|${h.ders}`))
  return { hucreler: [...kalanSonuc, ...es, ...yeni], mesgulOgr, cikarilan, uyarilar }
}

/** Gözetmen seçimi: öğretmenin bu derslerde dolu olduğu saatler ve nedeni (bu deneme ve etüt sınıfı hariç) */
export function gozetmenDoluluk(hucreler: Hucre[], diger: DigerHucre[], saatler: Saat[], haricDeneme: (h: Hucre) => boolean) {
  const dolu = new Map<string, Map<number, string>>()
  const isaret = (n: string, d: number, neden: string) => {
    if (!dolu.has(ad(n))) dolu.set(ad(n), new Map())
    if (!dolu.get(ad(n))!.has(d)) dolu.get(ad(n))!.set(d, neden)
  }
  for (const h of hucreler) {
    if (esMi(h) || haricDeneme(h) || elleGozetmenMi(h)) continue
    isaret(h.teacher_name, h.ders, h.tur === 'mesgul' ? h.aciklama || 'meşgul' : denemeYoklamaMi(h) ? 'başka denemede' : `${h.ders}. derste etüdü var`)
  }
  for (const h of diger) {
    if (esMi(h) || elleGozetmenMi(h)) continue
    if (h.tur === 'etut' && h.ogrenciSayisi === 0 && /^\s*(orta\s*)?okul\s*$/i.test(h.konu ?? '')) continue
    for (const d of DERSLER) {
      const s = saatler[d - 1]
      if (s && toMin(s.bas) < toMin(h.saat.bit) && toMin(h.saat.bas) < toMin(s.bit)) isaret(h.teacher_name, d, h.tur === 'mesgul' ? `${h.aciklama || 'meşgul'} (diğer kademe)` : 'diğer kademede etüdü var')
    }
  }
  return dolu
}

/** Gözetmen yazılmış ama yoklama listesi olmayan öğretmenler (iki kademenin denemelerinde de görevi yoksa) */
export function listesizGozetmenler(hucreler: Hucre[], denemeler: Pick<EtutDeneme, 'oturumlar'>[]): { teacher_name: string; teacher_id: string | null; ders: number }[] {
  const gorevli = new Set(denemeler.flatMap((d) => d.oturumlar.flatMap((o) => Object.values(o.gozetmen))))
  const listeli = new Set(hucreler.filter(denemeListesiMi).map((h) => ad(h.teacher_name)))
  const out = new Map<string, { teacher_name: string; teacher_id: string | null; ders: number }>()
  for (const h of [...hucreler].sort((a, b) => a.ders - b.ders)) {
    const k = ad(h.teacher_name)
    if (!elleGozetmenMi(h) || out.has(k) || listeli.has(k) || (h.teacher_id && gorevli.has(h.teacher_id))) continue
    out.set(k, { teacher_name: h.teacher_name, teacher_id: h.teacher_id ?? null, ders: h.ders })
  }
  return [...out.values()]
}

/** Denemeye giren ama hiçbir yoklama listesinde olmayan sınıflar */
export function listesizSiniflar(hucreler: Hucre[], d: Pick<EtutDeneme, 'class_ids'>, sinif: (id: string) => DnSinif | null): string[] {
  const listede = new Set(hucreler.filter(denemeListesiMi).flatMap((h) => h.ogrenciler))
  return d.class_ids.filter((c) => {
    const o = sinif(c)?.ogrenciler ?? []
    return o.length > 0 && !o.some((s) => listede.has(s))
  })
}

/** Tüm hücrelerin karşılaştırma imzası (kaydedilmemiş değişiklik var mı?) */
export function hucreImza(hucreler: Hucre[]): string {
  return hucreler
    .map((h) => [h.ders, ad(h.teacher_name), h.tur, h.konu ?? '', h.salon ?? '', h.aciklama ?? '', h.talep_id ?? '', [...h.ogrenciler].sort().join(',')].join('|'))
    .sort()
    .join(';')
}

/** Görünen saat: deneme yoklaması hücresi bir derste durur ama denemenin gerçek saatini gösterir ("09:30–12:35"). */
export function hucreSaati(saatler: { bas: string; bit: string }[], h: { ders: number; aciklama?: string | null }): { bas: string; bit: string } | null {
  return denemeAraligi(h.aciklama) ?? saatler[h.ders - 1] ?? null
}
/** "3. ders" ya da deneme için "Deneme" */
export function dersEtiketi(h: { ders: number; aciklama?: string | null }) {
  return denemeAraligi(h.aciklama) ? 'Deneme' : `${h.ders}. ders`
}
