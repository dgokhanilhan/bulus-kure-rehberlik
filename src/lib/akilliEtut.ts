// Akıllı Etüt hesap motoru (kural tabanlı, tekrarlanabilir; yapay zekâ yok). Rapor: akilli-etut-oneri-raporu-2026-12-04.
// 1) Soruları topla: kapsamdaki her denemede öğrencinin kendi kitapçığındaki, konu eşleşmesi güvenilir sorular.
//    Okunamayan soru hiçbir zaman yanlış ya da boş sayılmaz. Girmediği deneme 0 sayılmaz.
// 2) Üniteye bağla (etutUnite.ts). 3) İhtiyaç = (yanlış + boş) ÷ soru; son deneme daha ağır (1,0 · 0,8 · 0,6).
// 4) Ünite puanı = eşiği geçen öğrenci sayısı (eşitlikte tekrar eden, sonra soru sayısı). 5) Ders ders en yüksek puanlı
// üniteden başlayıp en çok zorlananları en çok 15 kişilik gruplara al; öğrenci bir derste bir gruba girer.
// 6) Küçük kalan iki ünite aynı derste "karma grup" olur. Sonuç ve kazanım ayrıdır: D/Y/B/net hesabına dokunulmaz.
import { yaziliCalismasiMi } from './yaziliCalisma'
import { RELIABLE, questionsFor, indexResults, type Dataset, type Subject } from './analiz'
import { pdfTopicKey } from './pdfTopics'
import type { Saat } from './etut'

export interface AkilliAyar {
  /** Zorlanma eşiği: (yanlış + boş) ÷ soru bu orandan büyük ya da eşitse "zorlanıyor". */
  esik: number
  /** Boş bırakılan soru zorlanma sayılır mı (kapalıysa yalnız yanlış). */
  bosZorlanma: boolean
  /** Son deneme daha ağır sayılır (1,0 · 0,8 · 0,6); kapalıysa eşit. */
  agirlik: boolean
  /** Öğrencinin o ünitede en az bu kadar sorusu olmalı; ünitenin kapsamda en az bu kadar sorusu olmalı. */
  enAzSoru: number
  grupMin: number
  grupMax: number
  dersBasinaGrup: number
  ogrenciBasinaEtut: number
  karma: boolean
  /** Yalnız ≥ 2 denemede yanlış/boş yapanlar (tek denemede otomatik kapalı). */
  yalnizTekrar: boolean
}

export const VARSAYILAN_AYAR: AkilliAyar = {
  esik: 0.5,
  bosZorlanma: true,
  agirlik: true,
  enAzSoru: 2,
  grupMin: 6,
  grupMax: 16,
  dersBasinaGrup: 3,
  ogrenciBasinaEtut: 3,
  karma: true,
  yalnizTekrar: false,
}

/** Akıllı Etüt'ün açık olduğu sınıf düzeyleri (5–12; 8 LGS, 12 YKS dahil). */
export const AKILLI_SINIFLAR = [5, 6, 7, 8, 9, 10, 11, 12] as const

export interface OgrenciUnite {
  sid: string
  soru: number
  yanlis: number
  bos: number
  /** Ağırlıklı (yanlış + boş) ÷ ağırlıklı soru, 0–1. */
  ihtiyac: number
  /** Yanlış/boş yaptığı deneme sayısı. */
  zorDeneme: number
  deneme: number
}

export interface UniteSatir {
  ders: Subject
  unite: string
  /** Kapsamdaki farklı soru sayısı (deneme × soru). */
  soru: number
  ogrenciler: OgrenciUnite[]
  /** Eşiği geçen ve yeterli sorusu olanlar, ihtiyaca göre azalan. */
  zorlanan: OgrenciUnite[]
  tekrarEden: number
  /** Verisi olan öğrencilerin yarısından fazlası zorlanıyor: etüt değil ders içi tekrar ihtiyacı. */
  kademeGeneli: boolean
  azSoru: boolean
}

export interface IhtiyacTablosu {
  satirlar: UniteSatir[]
  /** Okunamayan ya da eşleşmesi güvenilir olmayan soru sayısı (hesaba katılmadı). */
  disarida: number
  /** Kapsamdaki denemelerin hiçbirine girmemiş öğrenciler. */
  veriYok: string[]
  denemeSayisi: number
}

type Isaret = 'd' | 'y' | 'b'

/** Bir sorunun öğrencideki işareti (okunamadıysa null). analiz.konuStatus ile aynı kural. */
function isaret(ch: string | undefined, dogru: string | null, durumBicimi: boolean): Isaret | null {
  if (durumBicimi) {
    if (ch === '_' || ch === ' ') return 'b'
    if (ch === '?' || (ch && /^[A-Z]$/.test(ch))) return 'd'
    if (ch && /^[a-z]$/.test(ch)) return 'y'
    return null
  }
  if (ch === undefined || ch === '?' || !dogru) return null
  if (ch === '_' || ch === ' ') return 'b'
  return ch === dogru ? 'd' : 'y'
}

/**
 * Öğrenci × ünite ihtiyaç tablosu. `uniteBul(ders, kazanımKodu)` kazanım koduna (veri setindeki Outcome.code) ünite adı verir;
 * null dönerse soru hesaba katılmaz.
 */
export function ihtiyacTablosu(
  ds: Dataset,
  examIds: string[],
  studentIds: string[],
  uniteBul: (ders: Subject, kod: string) => string | null,
  ayar: AkilliAyar = VARSAYILAN_AYAR,
  /** Kapanan "öğrenci|ders|ünite" → etüt tarihi (islenenler). O tarihe kadarki denemeler bu üçlüde sayılmaz;
   *  yalnız etütten sonraki denemedeki yanlış/boş yeni eksik olur. */
  kapanis?: ReadonlyMap<string, string>,
): IhtiyacTablosu {
  const idx = indexResults(ds.results)
  const kazanimDers = new Map(ds.outcomes.map((o) => [o.code, o.subject]))
  // Denemeler tarihe göre: en yeni 1,0 · bir önceki 0,8 · daha öncekiler 0,6
  const sirali = ds.exams.filter((e) => examIds.includes(e.id)).sort((a, b) => b.exam_date.localeCompare(a.exam_date))
  const agirlik = new Map(sirali.map((e, i) => [e.id, ayar.agirlik ? (i === 0 ? 1 : i === 1 ? 0.8 : 0.6) : 1]))
  const denemeTarihi = new Map(sirali.map((e) => [e.id, e.exam_date]))
  type Top = { soru: number; y: number; b: number; ws: number; wz: number; zorDen: Set<string>; den: Set<string> }
  const tablo = new Map<string, { ders: Subject; unite: string; sorular: Set<string>; ogr: Map<string, Top> }>()
  let disarida = 0
  const veriVar = new Set<string>()
  const ekle = (ders: Subject, unite: string, soruKey: string, sid: string, examId: string, m: Isaret, adet = 1, yAdet = 0, bAdet = 0) => {
    const kapandi = kapanis?.get(`${sid}|${ders}|${unite}`)
    if (kapandi && (denemeTarihi.get(examId) ?? '') <= kapandi) return
    const key = `${ders}|${unite}`
    let t = tablo.get(key)
    if (!t) tablo.set(key, (t = { ders, unite, sorular: new Set(), ogr: new Map() }))
    for (let k = 0; k < adet; k++) t.sorular.add(`${soruKey}|${k}`) // konu/kazanım grubunda her soru ayrı sayılır
    let o = t.ogr.get(sid)
    if (!o) t.ogr.set(sid, (o = { soru: 0, y: 0, b: 0, ws: 0, wz: 0, zorDen: new Set(), den: new Set() }))
    const w = agirlik.get(examId) ?? 1
    const y = m === 'y' ? adet : yAdet
    const b = m === 'b' ? adet : bAdet
    const z = y + (ayar.bosZorlanma ? b : 0)
    o.soru += adet
    o.y += y
    o.b += b
    o.ws += w * adet
    o.wz += w * z
    o.den.add(examId)
    if (z > 0) o.zorDen.add(examId)
  }

  for (const examId of sirali.map((e) => e.id))
    for (const sid of studentIds) {
      const r = idx.get(`${examId}|${sid}`)
      if (!r) continue
      veriVar.add(sid)
      // PDF konu analizi (yayınevi konusu)
      for (const t of r.topics ?? []) {
        const kod = pdfTopicKey(t)
        const u = uniteBul(t.section, kod)
        if (!u || !t.n) continue
        ekle(t.section, u, `${examId}|${kod}`, sid, examId, 'd', t.n, t.y, t.b)
      }
      // Gruplu kazanım (LGS biçimi): g[kod] = [soru, d, y, b]
      if (r.kazanim)
        for (const [kod, g] of Object.entries(r.kazanim.g)) {
          const ders = kazanimDers.get(kod)
          if (!ders || !r.kazanim.subjects.includes(ders)) continue
          const u = uniteBul(ders, kod)
          if (!u || !g[0]) continue
          ekle(ders, u, `${examId}|${kod}`, sid, examId, 'd', g[0], g[2], g[3])
        }
      // Soru bazlı (genel denemeler)
      if (!r.outcomes_ok) continue
      for (const q of questionsFor(ds, r)) {
        if (!q.outcome_code || q.outcome_code.startsWith('pdf-topic:')) continue
        if (!RELIABLE.includes(q.match)) {
          disarida++
          continue
        }
        const m = isaret(r.answers?.[q.subject]?.[q.q_no - 1], q.correct_answer, r.answer_format === 'status')
        if (!m) {
          disarida++
          continue
        }
        const u = uniteBul(q.subject, q.outcome_code)
        if (!u) {
          disarida++
          continue
        }
        ekle(q.subject, u, `${examId}|${q.subject}|${q.q_no}`, sid, examId, m)
      }
    }

  const tekDeneme = sirali.length < 2
  const satirlar: UniteSatir[] = [...tablo.values()].map((t) => {
    const ogrenciler: OgrenciUnite[] = [...t.ogr.entries()].map(([sid, o]) => ({
      sid,
      soru: o.soru,
      yanlis: o.y,
      bos: o.b,
      ihtiyac: o.ws ? o.wz / o.ws : 0,
      zorDeneme: o.zorDen.size,
      deneme: o.den.size,
    }))
    const zorlanan = ogrenciler
      .filter((o) => o.soru >= ayar.enAzSoru && o.ihtiyac >= ayar.esik - 1e-9 && (!ayar.yalnizTekrar || tekDeneme || o.zorDeneme >= 2))
      .sort((a, b) => b.ihtiyac - a.ihtiyac || b.soru - a.soru || a.sid.localeCompare(b.sid))
    const verili = ogrenciler.filter((o) => o.soru >= ayar.enAzSoru).length
    return {
      ders: t.ders,
      unite: t.unite,
      soru: t.sorular.size,
      ogrenciler,
      zorlanan,
      tekrarEden: zorlanan.filter((o) => o.zorDeneme >= 2).length,
      kademeGeneli: verili >= 4 && zorlanan.length * 2 > verili,
      azSoru: t.sorular.size < ayar.enAzSoru,
    }
  })
  satirlar.sort((a, b) => a.ders.localeCompare(b.ders) || b.zorlanan.length - a.zorlanan.length || b.tekrarEden - a.tekrarEden || b.soru - a.soru || a.unite.localeCompare(b.unite, 'tr'))
  return { satirlar, disarida, veriYok: studentIds.filter((s) => !veriVar.has(s)), denemeSayisi: sirali.length }
}

// ── Gruplar ─────────────────────────────────────────────────────────────────

export interface PlanOgrenci {
  id: string
  kaynak: 'oneri' | 'elle'
  /** Plan anındaki ihtiyaç (0–1); etki takibinde "önce" değeri. Elle eklenende o ünitedeki değer (yoksa null). */
  once: number | null
}

export interface PlanGrup {
  id: string
  ad: string
  ders: Subject
  /** Görev/etüt için ders kodu (FEL2 → FEL). */
  ders_kodu: string
  unite: string
  uniteler: string[]
  karma: boolean
  teacher_id: string | null
  ders_saati: number | null
  salon: string
  isinma_soru: number
  ogrenciler: PlanOgrenci[]
  /** Eşiği geçen ama gruba sığmayanlar (en çok zorlanandan). */
  yedek: PlanOgrenci[]
  /** Aynı ünitede zorlanıp gruba girmeyenler (etki takibinde karşılaştırma). */
  karsi: PlanOgrenci[]
  neden: string
  hucre_id?: string | null
  /** Birebir önerisinden kurulan küçük grup (2 kişi ve üstü); kartta ayrı görünür. */
  kucuk?: boolean
}

export interface GrupOnerisi {
  gruplar: PlanGrup[]
  /** Grup kurulamayan küçük ihtiyaçlar: birebir / küçük grup önerisi. */
  kucuk: { ders: Subject; unite: string; ogrenciler: OgrenciUnite[] }[]
  /** Öğrenci başına etüt sınırı yüzünden yedeğe düşenler. */
  sinirAsan: string[]
  /** Ders başına grup sınırı dolduğu için bu hafta grup kurulamayan üniteler (sonraki haftaya kalır). */
  acikta: { ders: Subject; unite: string; ogrenciler: OgrenciUnite[] }[]
}

const HARF = 'ABCDEFGH'
const yuzde = (x: number) => Math.round(x * 100)

export function grupOner(tablo: IhtiyacTablosu, ayar: AkilliAyar, ders: (code: Subject) => { kisa: string; kod: string }): GrupOnerisi {
  const gruplar: PlanGrup[] = []
  const kucuk: GrupOnerisi['kucuk'] = []
  const acikta: GrupOnerisi['acikta'] = []
  const dersler = [...new Set(tablo.satirlar.map((s) => s.ders))]
  for (const d of dersler) {
    const atanan = new Set<string>()
    const bekleyen: { satir: UniteSatir; aday: OgrenciUnite[] }[] = []
    let sayi = 0
    const yeni = (unite: string, uniteler: string[], uyeler: OgrenciUnite[], yedek: OgrenciUnite[], karsi: OgrenciUnite[], neden: string): PlanGrup => {
      const dd = ders(d)
      const g: PlanGrup = {
        id: `${d}-${sayi}`,
        ad: `${dd.kisa}-${HARF[sayi] ?? sayi + 1}`,
        ders: d,
        ders_kodu: dd.kod,
        unite,
        uniteler,
        karma: uniteler.length > 1,
        teacher_id: null,
        ders_saati: null,
        salon: '',
        isinma_soru: 0,
        ogrenciler: uyeler.map((o) => ({ id: o.sid, kaynak: 'oneri', once: o.ihtiyac })),
        yedek: yedek.map((o) => ({ id: o.sid, kaynak: 'oneri', once: o.ihtiyac })),
        karsi: karsi.map((o) => ({ id: o.sid, kaynak: 'oneri', once: o.ihtiyac })),
        neden,
      }
      sayi++
      return g
    }
    for (const s of tablo.satirlar.filter((x) => x.ders === d && !x.azSoru)) {
      const aday = s.zorlanan.filter((o) => !atanan.has(o.sid))
      if (sayi >= ayar.dersBasinaGrup) {
        if (aday.length >= ayar.grupMin) acikta.push({ ders: d, unite: s.unite, ogrenciler: aday })
        else if (aday.length) bekleyen.push({ satir: s, aday })
        continue
      }
      if (aday.length < ayar.grupMin) {
        if (aday.length) bekleyen.push({ satir: s, aday })
        continue
      }
      // Her grup en az grupMin kişi: 20 → 10 + 10; 3 kişi (en çok 2, en az 2) → tek grup + 1 yedek
      const grupSayisi = Math.max(1, Math.min(Math.ceil(aday.length / ayar.grupMax), Math.floor(aday.length / ayar.grupMin), ayar.dersBasinaGrup - sayi))
      const alinan = aday.slice(0, grupSayisi * ayar.grupMax)
      const yedek = aday.slice(alinan.length)
      const boy = Math.ceil(alinan.length / grupSayisi)
      for (let i = 0; i < grupSayisi; i++) {
        const uyeler = alinan.slice(i * boy, (i + 1) * boy)
        uyeler.forEach((o) => atanan.add(o.sid))
        const neden =
          `${s.zorlanan.length} öğrenci bu ünitede zorlanıyor (${s.soru} soru)` +
          (grupSayisi > 1 ? `; ${grupSayisi} gruba bölündü, bu grupta ${uyeler.length} kişi.` : aday.length > uyeler.length ? `; en çok zorlanan ${uyeler.length} kişi.` : '.') +
          (s.kademeGeneli ? ' Kademenin yarısından fazlası zorlanıyor: ders içi tekrar da önerilir.' : '')
        gruplar.push(yeni(s.unite, [s.unite], uyeler, i === grupSayisi - 1 ? yedek : [], s.zorlanan.filter((o) => !uyeler.includes(o) && !yedek.includes(o)).slice(0, 30), neden))
      }
    }
    // Karma grup: aynı dersteki iki küçük ihtiyaç tek grupta (iki ünite × 20 dk); üç ünite birleştirilmez
    const kalan = bekleyen.map((b) => ({ ...b, aday: b.aday.filter((o) => !atanan.has(o.sid)) })).filter((b) => b.aday.length)
    const kullanilan = new Set<number>()
    if (ayar.karma)
      for (let i = 0; i < kalan.length && sayi < ayar.dersBasinaGrup; i++) {
        if (kullanilan.has(i)) continue
        for (let j = i + 1; j < kalan.length; j++) {
          if (kullanilan.has(j)) continue
          const a = kalan[i]!
          const b = kalan[j]!
          const birlesik = new Map<string, OgrenciUnite>()
          for (const o of [...a.aday, ...b.aday]) if (!atanan.has(o.sid) && (!birlesik.has(o.sid) || birlesik.get(o.sid)!.ihtiyac < o.ihtiyac)) birlesik.set(o.sid, o)
          const liste = [...birlesik.values()].sort((x, y) => y.ihtiyac - x.ihtiyac)
          if (liste.length < ayar.grupMin) continue
          const uyeler = liste.slice(0, ayar.grupMax)
          uyeler.forEach((o) => atanan.add(o.sid))
          kullanilan.add(i)
          kullanilan.add(j)
          gruplar.push(
            yeni(`${a.satir.unite} + ${b.satir.unite}`, [a.satir.unite, b.satir.unite], uyeler, liste.slice(ayar.grupMax), [], `Karma grup: iki küçük ihtiyaç tek grupta (iki ünite × 20 dk) · ${uyeler.length} öğrenci.`),
          )
          break
        }
      }
    kalan.forEach((b, i) => {
      if (kullanilan.has(i)) return
      const ogr = b.aday.filter((o) => !atanan.has(o.sid))
      if (ogr.length) kucuk.push({ ders: d, unite: b.satir.unite, ogrenciler: ogr })
    })
  }
  // Öğrenci başına etüt sınırı: aşılırsa en düşük ihtiyaçlı grubundan yedeğe düşer
  const sinirAsan: string[] = []
  const say = new Map<string, PlanGrup[]>()
  for (const g of gruplar) for (const o of g.ogrenciler) say.set(o.id, [...(say.get(o.id) ?? []), g])
  for (const [sid, gs] of say) {
    if (gs.length <= ayar.ogrenciBasinaEtut) continue
    sinirAsan.push(sid)
    const sirali = [...gs].sort((a, b) => (a.ogrenciler.find((o) => o.id === sid)!.once ?? 0) - (b.ogrenciler.find((o) => o.id === sid)!.once ?? 0))
    for (const g of sirali.slice(0, gs.length - ayar.ogrenciBasinaEtut)) {
      const o = g.ogrenciler.find((x) => x.id === sid)!
      g.ogrenciler = g.ogrenciler.filter((x) => x.id !== sid)
      g.yedek = [o, ...g.yedek]
    }
  }
  return { gruplar, kucuk, sinirAsan, acikta }
}

/** Öğrencinin bir ünitedeki durumu için tek cümle (öğretmen ekranı; etiketsiz). */
export function ogrenciCumlesi(o: OgrenciUnite, bosZorlanma = true): string {
  const z = o.yanlis + (bosZorlanma ? o.bos : 0)
  return `${o.deneme} denemede ${o.soru} sorudan ${z} tanesi ${bosZorlanma ? 'yanlış/boş' : 'yanlış'} (%${yuzde(o.ihtiyac)})`
}

// ── Ders saati ataması ──────────────────────────────────────────────────────

export interface SaatDoluluk {
  /** O Cumartesi programda zaten dersi olan öğretmenler: öğretmen → ders saatleri */
  ogretmen?: Map<string, Set<number>>
  /** O Cumartesi zaten bir etütte olan öğrenciler: öğrenci → ders saatleri */
  ogrenci?: Map<string, Set<number>>
  /** Uyarı metni için: "öğretmen|saat" → nerede dolu ("programda", "5. sınıf taslağında") */
  neden?: Map<string, string>
}

/** Dolu bir zaman dilimi: programdaki bir etüt ya da başka sınıfın taslağındaki bir grup. */
export interface DoluKayit {
  saat: Saat
  teacher_id: string | null
  ogrenciler: string[]
  nerede: string
}

/**
 * Dolu kayıtları bu kademenin ders saatlerine çevirir. Kademelerin saatleri farklı olabilir (ortaokul 09:00, lise 09:20):
 * bir kayıt zamanı örtüşen her ders saatini doldurur. Saatler "SS:DD" biçiminde olduğu için metin karşılaştırması yeterli.
 */
export function dolulukHesapla(kayitlar: DoluKayit[], saatler: Saat[]): SaatDoluluk {
  const ogretmen = new Map<string, Set<number>>()
  const ogrenci = new Map<string, Set<number>>()
  const neden = new Map<string, string>()
  const ekle = (m: Map<string, Set<number>>, k: string, h: number) => m.set(k, (m.get(k) ?? new Set()).add(h))
  for (const k of kayitlar)
    saatler.forEach((s, i) => {
      if (!(k.saat.bas < s.bit && s.bas < k.saat.bit)) return
      const h = i + 1
      if (k.teacher_id) {
        ekle(ogretmen, k.teacher_id, h)
        if (!neden.has(`${k.teacher_id}|${h}`)) neden.set(`${k.teacher_id}|${h}`, k.nerede)
      }
      for (const o of k.ogrenciler) ekle(ogrenci, o, h)
    })
  return { ogretmen, ogrenci, neden }
}

/**
 * Öğretmen önerisi: her grup için aday sırası (1. ana öğretmen, yedekler, sonra branşı uyanlar). Sıradaki öğretmenin o
 * Cumartesi boş saati kalmadıysa (programdaki dolu saatleri + bu plandaki grupları) bir sonrakine geçilir.
 */
export function ogretmenAta(gruplar: PlanGrup[], adaylar: (g: PlanGrup) => string[], saatSayisi = 5, dolu: SaatDoluluk = {}): PlanGrup[] {
  const yuk = new Map<string, number>()
  const kapasite = (t: string) => saatSayisi - (dolu.ogretmen?.get(t)?.size ?? 0)
  return gruplar.map((g) => {
    if (!g.ogrenciler.length) return { ...g }
    const a = adaylar(g)
    if (!a.length) return { ...g, teacher_id: null }
    const t = a.find((x) => (yuk.get(x) ?? 0) < kapasite(x)) ?? a[0]!
    yuk.set(t, (yuk.get(t) ?? 0) + 1)
    return { ...g, teacher_id: t }
  })
}

/** Saat dağıtımından sonra hâlâ öğretmeni çakışan grup varsa o saatte boş olan sıradaki adaya verilir. */
export function ogretmenCakismaGider(gruplar: PlanGrup[], adaylar: (g: PlanGrup) => string[], dolu: SaatDoluluk = {}): PlanGrup[] {
  const out = gruplar.map((g) => ({ ...g }))
  const mesgul = (t: string, h: number, haric: PlanGrup) =>
    !!dolu.ogretmen?.get(t)?.has(h) || out.some((x) => x !== haric && x.ogrenciler.length > 0 && x.teacher_id === t && x.ders_saati === h)
  for (const g of out) {
    if (!g.ogrenciler.length || !g.teacher_id || !g.ders_saati) continue
    if (!mesgul(g.teacher_id, g.ders_saati, g)) continue
    const h = g.ders_saati
    const alt = adaylar(g).find((t) => t !== g.teacher_id && !mesgul(t, h, g))
    if (alt) g.teacher_id = alt
  }
  return out
}

/** Tek bir grup için (diğerlerinin saatine dokunmadan) en az çakışan ders saati. */
export function tekSaatSec(g: PlanGrup, digerleri: PlanGrup[], saatSayisi = 5, dolu: SaatDoluluk = {}): number {
  const sabit = digerleri.filter((x) => x.id !== g.id && x.ogrenciler.length && x.ders_saati)
  let enIyi = 1
  let enAz = Infinity
  for (let h = 1; h <= saatSayisi; h++) {
    const m = saatMaliyeti([...sabit, g], [...sabit.map((x) => x.ders_saati!), h], dolu) * 100 + sabit.filter((x) => x.ders_saati === h).length
    if (m < enAz) {
      enAz = m
      enIyi = h
    }
  }
  return enIyi
}

/** Birebir önerisindeki 2+ öğrenciyi küçük bir grupta toplar (diğer gruplar gibi düzenlenebilir kart). */
export function kucukGrupKur(k: { ders: Subject; unite: string; ogrenciler: OgrenciUnite[] }, ders: { kisa: string; kod: string }, varolan: PlanGrup[], grupMax = VARSAYILAN_AYAR.grupMax): PlanGrup {
  const uye = k.ogrenciler.slice(0, grupMax)
  let n = 1
  while (varolan.some((g) => g.id === `${k.ders}-K${n}`)) n++
  return {
    id: `${k.ders}-K${n}`,
    ad: `${ders.kisa}-K${n}`,
    ders: k.ders,
    ders_kodu: ders.kod,
    unite: k.unite,
    uniteler: [k.unite],
    karma: false,
    teacher_id: null,
    ders_saati: null,
    salon: '',
    isinma_soru: 0,
    ogrenciler: uye.map((o) => ({ id: o.sid, kaynak: 'oneri', once: o.ihtiyac })),
    yedek: k.ogrenciler.slice(grupMax).map((o) => ({ id: o.sid, kaynak: 'oneri', once: o.ihtiyac })),
    karsi: [],
    neden: `Küçük grup: bu ünitede zorlanan ${uye.length} öğrenci birlikte çalışır.`,
    kucuk: true,
  }
}

/**
 * Grubu ikiye böler (aynı ünite, daha az öğrenci): en çok zorlananlar ilk grupta kalır, diğerleri yeni gruba geçer.
 * Yeni grubun öğretmeni ve saati sayfada seçilir (boşta kalan öğretmen, mümkünse aynı saat). En az 4 öğrenci gerekir.
 */
export function grupBol(g: PlanGrup, varolan: PlanGrup[]): [PlanGrup, PlanGrup] | null {
  if (g.ogrenciler.length < 4) return null
  const sirali = [...g.ogrenciler].sort((a, b) => (b.once ?? -1) - (a.once ?? -1))
  const yari = Math.ceil(sirali.length / 2)
  let n = 2
  while (varolan.some((x) => x.id === `${g.id}-${n}` || x.ad === `${g.ad}-${n}`)) n++
  const a: PlanGrup = { ...g, ogrenciler: sirali.slice(0, yari), neden: `Bölünen grup: bu ünitede en çok zorlanan ${yari} öğrenci.` }
  const b: PlanGrup = {
    ...g,
    id: `${g.id}-${n}`,
    ad: `${g.ad}-${n}`,
    ogrenciler: sirali.slice(yari),
    yedek: [],
    hucre_id: null,
    neden: `Bölünen grup: ${g.ad} ile aynı ünite, ${sirali.length - yari} öğrenciyle.`,
  }
  return [a, b]
}

const OGRETMEN_CEZA = 10_000 // aynı öğretmen aynı saatte iki yerde olamaz (veritabanı da reddeder)

/** Bir saat düzeninin maliyeti: öğretmen çakışması çok ağır, öğrenci çakışması öğrenci başına 1. */
function saatMaliyeti(gruplar: PlanGrup[], saat: number[], dolu: SaatDoluluk): number {
  let m = 0
  for (let i = 0; i < gruplar.length; i++) {
    const a = gruplar[i]!
    if (a.teacher_id && dolu.ogretmen?.get(a.teacher_id)?.has(saat[i]!)) m += OGRETMEN_CEZA
    for (const o of a.ogrenciler) if (dolu.ogrenci?.get(o.id)?.has(saat[i]!)) m += 1
    for (let j = i + 1; j < gruplar.length; j++) {
      if (saat[i] !== saat[j]) continue
      const b = gruplar[j]!
      if (a.teacher_id && a.teacher_id === b.teacher_id) m += OGRETMEN_CEZA
      const ids = new Set(a.ogrenciler.map((o) => o.id))
      for (const o of b.ogrenciler) if (ids.has(o.id)) m += 1
    }
  }
  return m
}

/**
 * Gruplara ders saati (1..saatSayisi) verir: önce öğretmen çakışmasını, sonra öğrenci çakışmasını en aza indirir.
 * Açgözlü yerleştirme (en çok komşusu olan önce) + yerel iyileştirme; aynı girdide hep aynı sonucu verir.
 * Boş (öğrencisiz) gruplar saat almaz. Sonuç yeni dizi; girdi değişmez.
 */
export function saatAta(gruplar: PlanGrup[], saatSayisi = 5, dolu: SaatDoluluk = {}): PlanGrup[] {
  const dolu_ = gruplar.filter((g) => g.ogrenciler.length)
  if (!dolu_.length || saatSayisi < 1) return gruplar.map((g) => ({ ...g }))
  const n = dolu_.length
  const ortak = (a: PlanGrup, b: PlanGrup) => {
    const ids = new Set(a.ogrenciler.map((o) => o.id))
    return b.ogrenciler.filter((o) => ids.has(o.id)).length + (a.teacher_id && a.teacher_id === b.teacher_id ? 100 : 0)
  }
  const komsu = dolu_.map((a, i) => dolu_.reduce((t, b, j) => t + (i === j ? 0 : ortak(a, b)), 0))
  const sira = [...dolu_.keys()].sort((i, j) => komsu[j]! - komsu[i]! || i - j)
  const saat: number[] = new Array(n).fill(1)
  const yerli: boolean[] = new Array(n).fill(false)
  const yuk = new Array(saatSayisi + 1).fill(0) // eşitlikte saatlere dengeli dağıt
  for (const i of sira) {
    let enIyi = 1
    let enAz = Infinity
    for (let h = 1; h <= saatSayisi; h++) {
      saat[i] = h
      yerli[i] = true
      const alt = dolu_.filter((_, k) => yerli[k])
      const m = saatMaliyeti(alt, dolu_.map((_, k) => saat[k]!).filter((_, k) => yerli[k]), dolu) * 100 + yuk[h]
      if (m < enAz) {
        enAz = m
        enIyi = h
      }
    }
    saat[i] = enIyi
    yuk[enIyi]++
  }
  // Yerel iyileştirme: bir grubu başka saate taşımak ya da iki grubun saatini değiştirmek maliyeti düşürüyorsa yap
  let m0 = saatMaliyeti(dolu_, saat, dolu)
  for (let tur = 0; tur < 50 && m0 > 0; tur++) {
    let iyi = false
    for (let i = 0; i < n && m0 > 0; i++) {
      for (let h = 1; h <= saatSayisi; h++) {
        if (h === saat[i]) continue
        const eski = saat[i]!
        saat[i] = h
        const m = saatMaliyeti(dolu_, saat, dolu)
        if (m < m0) {
          m0 = m
          iyi = true
        } else saat[i] = eski
      }
      for (let j = i + 1; j < n; j++) {
        if (saat[i] === saat[j]) continue
        ;[saat[i], saat[j]] = [saat[j]!, saat[i]!]
        const m = saatMaliyeti(dolu_, saat, dolu)
        if (m < m0) {
          m0 = m
          iyi = true
        } else [saat[i], saat[j]] = [saat[j]!, saat[i]!]
      }
    }
    if (!iyi) break
  }
  const ata = new Map(dolu_.map((g, i) => [g.id, saat[i]!]))
  return gruplar.map((g) => ({ ...g, ders_saati: ata.get(g.id) ?? g.ders_saati }))
}

export interface CakismaKarari {
  sid: string
  saat: number
  /** Öğrencinin kaldığı (ihtiyacı en yüksek) grup */
  kalan: string
  kalanIhtiyac: number | null
  /** Öğrencinin çıkarılıp yedeğe alındığı gruplar */
  cikan: { grup: string; ihtiyac: number | null }[]
}

/**
 * Aynı saatte iki gruba düşen öğrenciyi ihtiyacı en yüksek olan grupta bırakır, diğerlerinde yedeğe alır.
 * Elle eklenen öğrenci (kaynak 'elle') yerinden oynatılmaz; yalnız öneriyle gelenler taşınır.
 */
export function cakismaCoz(gruplar: PlanGrup[]): { gruplar: PlanGrup[]; kararlar: CakismaKarari[] } {
  const out = gruplar.map((g) => ({ ...g, ogrenciler: [...g.ogrenciler], yedek: [...g.yedek] }))
  const kararlar: CakismaKarari[] = []
  const yer = new Map<string, PlanGrup[]>()
  for (const g of out) {
    if (!g.ders_saati) continue
    for (const o of g.ogrenciler) {
      const k = `${o.id}|${g.ders_saati}`
      yer.set(k, [...(yer.get(k) ?? []), g])
    }
  }
  for (const [k, gs] of yer) {
    if (gs.length < 2) continue
    const [sid, h] = k.split('|') as [string, string]
    const pay = (g: PlanGrup) => g.ogrenciler.find((o) => o.id === sid)!
    const sirali = [...gs].sort((a, b) => Number(pay(b).kaynak === 'elle') - Number(pay(a).kaynak === 'elle') || (pay(b).once ?? -1) - (pay(a).once ?? -1))
    const kalan = sirali[0]!
    const cikan = sirali.slice(1).filter((g) => pay(g).kaynak !== 'elle')
    if (!cikan.length) continue
    kararlar.push({ sid, saat: Number(h), kalan: kalan.id, kalanIhtiyac: pay(kalan).once, cikan: cikan.map((g) => ({ grup: g.id, ihtiyac: pay(g).once })) })
    for (const g of cikan) {
      const o = pay(g)
      g.ogrenciler = g.ogrenciler.filter((x) => x.id !== sid)
      g.yedek = [o, ...g.yedek.filter((x) => x.id !== sid)]
    }
  }
  return { gruplar: out, kararlar }
}

// ── Etki takibi ─────────────────────────────────────────────────────────────

export interface GrupEtki {
  grupId: string
  /** Grubun plan anındaki ortalama ihtiyacı ve sonraki denemelerdeki ortalaması (yalnız iki değeri de olanlar). */
  once: number | null
  sonra: number | null
  olculen: number
  /** Gruba girmeyen benzer öğrencilerin değişimi (karşılaştırma). */
  karsiOnce: number | null
  karsiSonra: number | null
  karsiOlculen: number
  /** Ölçüm tek denemeye dayanıyor: "ilk işaret". */
  ilkIsaret: boolean
}

/** Plan sonrası denemelerden (yalnız plan tarihinden sonraki) grup ve karşılaştırma öğrencilerinin aynı ünitelerdeki değişimi. */
export function etkiHesapla(gruplar: PlanGrup[], sonraki: IhtiyacTablosu): GrupEtki[] {
  const deger = new Map<string, number>()
  for (const s of sonraki.satirlar) for (const o of s.ogrenciler) if (o.soru > 0) deger.set(`${s.ders}|${s.unite}|${o.sid}`, o.ihtiyac)
  const olc = (g: PlanGrup, liste: PlanOgrenci[]) => {
    let o1 = 0
    let o2 = 0
    let n = 0
    for (const p of liste) {
      if (p.once == null) continue
      const vs = g.uniteler.map((u) => deger.get(`${g.ders}|${u}|${p.id}`)).filter((v): v is number => v != null)
      if (!vs.length) continue
      o1 += p.once
      o2 += vs.reduce((a, b) => a + b, 0) / vs.length
      n++
    }
    return n ? { once: o1 / n, sonra: o2 / n, n } : { once: null, sonra: null, n: 0 }
  }
  return gruplar.map((g) => {
    const a = olc(g, g.ogrenciler)
    const k = olc(g, [...g.karsi, ...g.yedek])
    return { grupId: g.id, once: a.once, sonra: a.sonra, olculen: a.n, karsiOnce: k.once, karsiSonra: k.sonra, karsiOlculen: k.n, ilkIsaret: sonraki.denemeSayisi < 2 }
  })
}

// ── İşlenen konular, sınıf etüdü, sabit dersler (0116) ───────────────────────

/** Etüt programında duran bir etüt (işlenen konuları bulmak için). */
export interface ProgramHucresi {
  id: string
  tarih: string
  ders: number
  teacher_id: string | null
  konu: string | null
  ogrenciler: string[]
}

const kucult = (t: string) => t.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()

/** Plan grubunun o gün programda yapılan karşılığı: önce kendi hücresi; program yeniden kaydedilince hücre kimliği
 *  değiştiği için aynı gün, aynı öğretmen ve konusunda grubun ünitesi (hepsi) geçen etütler de sayılır (saat değişmiş
 *  olabilir). Konudaki sınıf düzeyi ("7. sınıflar · …") planınkinden farklıysa sayılmaz. Ünitesi yazmayan etüt sayılmaz. */
export function grupHucreleri(g: PlanGrup, tarih: string, hucreler: readonly ProgramHucresi[], grade?: number): ProgramHucresi[] {
  const uniteler = (g.uniteler.length ? g.uniteler : [g.unite]).map(kucult).filter(Boolean)
  return hucreler.filter((h) => {
    // Yazılı çalışması okul yazılısına hazırlıktır: öğrencinin deneme eksiğini kapatmaz (aynı öğretmen ve konu yazılsa da)
    if (yaziliCalismasiMi(h.konu)) return false
    if (g.hucre_id && h.id === g.hucre_id) return true
    if (h.tarih !== tarih || !g.teacher_id || h.teacher_id !== g.teacher_id || !h.konu || !uniteler.length) return false
    const dz = /^\s*(\d{1,2})\s*\./.exec(h.konu)
    if (grade && dz && Number(dz[1]) !== grade) return false
    // Aktarım biçimindeki başlıkta ünite adları tam eşleşmeli ("Kuvvet" ≠ "Kuvvet ve enerji"); elle yazılmışsa içinde geçmesi yeter
    const pk = pekistirmeKonusu(h.konu)
    if (pk) return uniteler.every((u) => pk.parcalar.includes(u) || (u.includes(' + ') && pk.tam.includes(u)))
    const k = kucult(h.konu)
    return uniteler.every((u) => k.includes(u))
  })
}

/** "7. sınıflar · Pekiştirme · A + B" → { grade: 7, parcalar: ['a', 'b'], kesik } (küçük harf). Aktarımın yazdığı başlık;
 *  120 karakterde kesildiyse son parça yarım kalmış olabilir. */
export function pekistirmeKonusu(konu: string | null): { grade: number; parcalar: string[]; tam: string; kesik: boolean } | null {
  if (!konu) return null
  const m = /^(\d{1,2})\s*\.\s*sınıf(?:lar)?\s*·\s*pekiştirme\s*·\s*(.+)$/.exec(kucult(konu))
  if (!m) return null
  const tam = m[2]!.trim()
  return { grade: Number(m[1]), parcalar: tam.split(' + ').map((x) => x.trim()).filter(Boolean), tam, kesik: konu.length >= 120 }
}

/** Kapanan "öğrenci|ders|ünite" → kapandığı Cumartesi (en geç). Esas olan o Cumartesi programda EN SON duran etüttür:
 *  program kaç kez silinip yeniden kurulsa da yalnız son hali sayılır; öğrenciler o etüde yazılı olanlardır (sonradan
 *  eklenen / çıkarılan doğru sayılır), yoklamaya bakılmaz. İki yoldan bulunur:
 *  1) Etüt başlığı "N. sınıflar · Pekiştirme · Ünite (+ Ünite)" ise (aktarımın yazdığı biçim) başlıktaki üniteler;
 *  2) Aktarılmış plan grubunun programdaki karşılığı (grupHucreleri) — başlık elle değiştirilmiş olsa da hücre aynıysa.
 *  `oncesi`: hazırlanan Cumartesi; bu tarih ve sonrası sayılmaz. Yeni deneme kapananı açmaz: ihtiyacTablosu kapanış
 *  tarihine kadarki denemeleri o üçlüde saymaz, yalnız sonraki denemelerdeki yeni yanlış/boş yeni eksik olur. */
export function islenenler(p: {
  planlar: readonly { durum: string; tarih: string; grade?: number; gruplar: PlanGrup[] }[]
  hucreler: readonly ProgramHucresi[]
  oncesi: string
  grade: number
  /** Bu sınıfın bilinen üniteleri (ihtiyaç tablosundan): başlıktaki adı dersine bağlamak için. */
  uniteler: readonly { ders: Subject; unite: string }[]
}): Map<string, string> {
  const out = new Map<string, string>()
  const ekle = (sid: string, ders: Subject, unite: string, tarih: string) => {
    const k = `${sid}|${ders}|${unite}`
    if ((out.get(k) ?? '') < tarih) out.set(k, tarih)
  }
  const bilinen = p.uniteler.map((u) => ({ ...u, k: kucult(u.unite) })).filter((u) => u.k)
  for (const h of p.hucreler) {
    if (h.tarih >= p.oncesi || !h.ogrenciler.length) continue
    const pk = pekistirmeKonusu(h.konu)
    if (!pk || pk.grade !== p.grade) continue
    const son = pk.parcalar.at(-1) ?? ''
    for (const u of bilinen) {
      const var_ =
        pk.parcalar.includes(u.k) ||
        (u.k.includes(' + ') && pk.tam.includes(u.k)) ||
        (pk.kesik && son.length >= 8 && u.k.startsWith(son))
      if (var_) for (const sid of h.ogrenciler) ekle(sid, u.ders, u.unite, h.tarih)
    }
  }
  for (const pl of p.planlar) {
    if (pl.durum !== 'aktarildi' || pl.tarih >= p.oncesi || (pl.grade != null && pl.grade !== p.grade)) continue
    for (const g of pl.gruplar) {
      const hs = grupHucreleri(g, pl.tarih, p.hucreler, pl.grade ?? p.grade)
      for (const sid of new Set(hs.flatMap((h) => h.ogrenciler)))
        for (const u of g.uniteler.length ? g.uniteler : [g.unite]) if (u) ekle(sid, g.ders, u, pl.tarih)
    }
  }
  return out
}

/** Kapanışın etkisi: ham tabloda zorlanıp kapanış sonrası düşen kayıtlar ve yeni denemede yine zorlananlar. */
export function kapanisEtkisi(ham: IhtiyacTablosu, kapali: IhtiyacTablosu, kapanis: ReadonlyMap<string, string>) {
  const kalan = new Set(kapali.satirlar.flatMap((s) => s.zorlanan.map((o) => `${o.sid}|${s.ders}|${s.unite}`)))
  let cikan = 0
  const uniteler = new Set<string>()
  for (const s of ham.satirlar)
    for (const o of s.zorlanan) {
      const k = `${o.sid}|${s.ders}|${s.unite}`
      if (kapanis.has(k) && !kalan.has(k)) {
        cikan++
        uniteler.add(`${s.ders}|${s.unite}`)
      }
    }
  const yeniden = [...kalan].filter((k) => kapanis.has(k)).length
  return { cikan, uniteler: uniteler.size, yeniden }
}

export interface SabitDers {
  id: string
  kademe: 'ortaokul' | 'lise'
  grade: number
  ad: string
  hedef: 'sinif' | 'grup'
  grup_ids: string[]
  teacher_ids: string[]
  ders_saati: number
  baslangic: string
  aktif: boolean
}

/** O Cumartesi hangi grup: başlangıç haftası 1. grup, ertesi hafta 2. grup… (sunucudaki etut_sabit_ic ile aynı). */
export function sabitGrup(r: Pick<SabitDers, 'grup_ids' | 'baslangic'>, tarih: string): string | null {
  if (!r.grup_ids.length || tarih < r.baslangic) return null
  const hafta = Math.round((Date.parse(tarih) - Date.parse(r.baslangic)) / (7 * 864e5))
  return r.grup_ids[hafta % r.grup_ids.length] ?? null
}

/** Sabit derslerin saat kaydırması: başlangıç haftası 0, her hafta bir ders sonraya (5'te başa döner). */
export function varsayilanKaydir(satirlar: Pick<SabitDers, 'baslangic' | 'aktif'>[], tarih: string): number {
  const bas = satirlar.filter((r) => r.aktif && r.baslangic <= tarih).map((r) => r.baslangic).sort()[0]
  if (!bas) return 0
  return Math.round((Date.parse(tarih) - Date.parse(bas)) / (7 * 864e5)) % 5
}

export interface SabitYer {
  r: SabitDers
  hedef: string // grup id ya da "sinif:8"
  saat: number | null // null: boş saat yok
}

/**
 * O Cumartesi sabit derslerin saatleri (sunucudaki etut_sabit_ic ile aynı kural): önce her hafta aynı gruba giren dersler,
 * sonra haftalık sırayla dönenler; her ders (ders_saati + kaydır). saatte, grup ya da öğretmen doluysa sıradaki saatte.
 * ogretmenDolu: programda o saatte başka işi olan öğretmen (diğer kademe dahil).
 */
export function sabitPlanla(satirlar: SabitDers[], tarih: string, kaydir: number, ogretmenDolu: (tid: string, saat: number) => boolean = () => false): SabitYer[] {
  const donen = (r: SabitDers) => r.hedef === 'grup' && r.grup_ids.length > 1
  const sirali = satirlar
    .filter((r) => r.aktif && r.baslangic <= tarih)
    .sort((a, b) => Number(donen(a)) - Number(donen(b)) || a.ders_saati - b.ders_saati || a.grade - b.grade || a.ad.localeCompare(b.ad, 'tr'))
  const grupDolu = new Set<string>()
  const ogrDolu = new Set<string>()
  const out: SabitYer[] = []
  for (const r of sirali) {
    const hedef = r.hedef === 'sinif' ? `sinif:${r.grade}` : (sabitGrup(r, tarih) ?? '')
    if (!hedef) continue
    let saat: number | null = null
    for (let k = 0; k < 5; k++) {
      const h = ((((r.ders_saati - 1 + kaydir + k) % 5) + 5) % 5) + 1
      if (grupDolu.has(`${hedef}|${h}`)) continue
      if (r.teacher_ids.some((t) => ogrDolu.has(`${t}|${h}`) || ogretmenDolu(t, h))) continue
      saat = h
      break
    }
    if (saat) {
      grupDolu.add(`${hedef}|${saat}`)
      for (const t of r.teacher_ids) ogrDolu.add(`${t}|${saat}`)
    }
    out.push({ r, hedef, saat })
  }
  return out
}
