// Quiz sonuçları (0131): saf mantık. Öğretmen yalnız yanlış ve boşu girer; doğru = soru − yanlış − boş.
// Girilmemiş öğrenci sıfır sayılmaz: "girilmedi" ile "girmedi" (quize katılmadı) ayrı durumlardır.

export interface QuizOgr {
  id: string
  ad: string
  /** Onaylı veli hesabı sayısı */
  veli: number
  girildi: boolean
  yanlis: number | null
  bos: number | null
  girmedi: boolean
  not: string | null
}
export interface QuizDetay {
  id: string
  class_id: string
  course_id: string
  konu: string
  soru: number
  tarih: string
  ortak_not: string | null
  gonderildi: string | null
  yaz: boolean
  sinif: string
  ders: string
  ogretmen: string | null
  veli_sayisi: number
  ogrenciler: QuizOgr[]
}
export interface QuizOzet {
  id: string
  class_id: string
  sinif: string
  ders: string
  konu: string
  soru: number
  tarih: string
  gonderildi: string | null
  ogretmen: string | null
  benim: boolean
  girilen: number
  toplam: number
}
export interface AileQuiz {
  id: string
  ders: string
  konu: string
  tarih: string
  soru: number
  girmedi: boolean
  dogru: number | null
  yanlis: number | null
  bos: number | null
  ortak_not: string | null
  not: string | null
}

/** Ekrandaki satır: kutular metin tutar (boş kutu ≠ 0) */
export interface Satir {
  y: string
  b: string
  g: boolean
  n: string
}
export const satirOf = (o: QuizOgr): Satir => ({ y: o.yanlis === null ? '' : String(o.yanlis), b: o.bos === null ? '' : String(o.bos), g: o.girmedi, n: o.not ?? '' })

export type SatirDurum = 'yok' | 'eksik' | 'fazla' | 'girmedi' | 'tamam'
export function satirDurum(s: Satir, soru: number): SatirDurum {
  if (s.g) return 'girmedi'
  if (s.y === '' && s.b === '') return 'yok'
  if (s.y === '' || s.b === '') return 'eksik'
  return Number(s.y) + Number(s.b) > soru ? 'fazla' : 'tamam'
}
export const dogruSay = (s: Satir, soru: number): number | null => (satirDurum(s, soru) === 'tamam' ? soru - Number(s.y) - Number(s.b) : null)

/** Kutuya yazılan: yalnız rakam, en fazla üç hane, baştaki sıfırlar atılır */
export const rakam = (v: string) => v.replace(/\D/g, '').slice(0, 3).replace(/^0+(?=\d)/, '')

/** − / + düğmesi. İlk dokunuşta öteki kutu 0 olur; toplam soru sayısını geçmez. */
export function adimla(s: Satir, alan: 'y' | 'b', yon: 1 | -1, soru: number): Satir {
  const y = Number(s.y || 0)
  const b = Number(s.b || 0)
  const oteki = alan === 'y' ? b : y
  const yeni = Math.min(Math.max((alan === 'y' ? y : b) + yon, 0), Math.max(soru - oteki, 0))
  return { ...s, g: false, y: String(alan === 'y' ? yeni : y), b: String(alan === 'b' ? yeni : b) }
}

export type SonucKaydi = { student_id: string; sil: true } | { student_id: string; yanlis: number | null; bos: number | null; girmedi: boolean; not: string | null }
/** Sunucuya gidecek kayıt. Boş ya da yarım satır taslakta silinir (ekranda olmayan sonuç sunucuda kalmaz); hatalı toplam gönderilmez (null). */
export function kayitOf(id: string, s: Satir, soru: number): SonucKaydi | null {
  const d = satirDurum(s, soru)
  if (d === 'fazla') return null
  if (d === 'yok' || d === 'eksik') return { student_id: id, sil: true }
  return { student_id: id, yanlis: s.g ? null : Number(s.y), bos: s.g ? null : Number(s.b), girmedi: s.g, not: s.n.trim() || null }
}

/** Gönderilmiş quizde kaydedilince velisine bildirim gidecek satır: sonucu yeni girilen ya da değişen (quiz_bildir ile aynı kural). Yalnız not değişince ve ilk kez "Girmedi" denince gitmez. */
export function bildirilir(o: QuizOgr, s: Satir): boolean {
  if (!o.girildi) return !s.g
  return s.g !== o.girmedi || (!s.g && (Number(s.y) !== o.yanlis || Number(s.b) !== o.bos))
}

/** Veliye giden bildirimin metni; veritabanındaki quiz_bildir ile aynı (test kilitler). */
export const quizMesaji = (ad: string, ders: string, soru: number, yanlis: number, bos: number, konu: string) =>
  `${ad}, ${ders} quizi: ${soru} soruda ${soru - yanlis - bos} doğru, ${yanlis} yanlış, ${bos} boş. Konu: ${konu.replace(/[. ]+$/, '')}.`

/** Sınıf ortalaması (doğru sayısı); yalnız öğretmen ekranında. Kimse girilmediyse null. */
export function sinifOrtalamasi(d: Pick<QuizDetay, 'soru' | 'ogrenciler'>): { ort: number; n: number } | null {
  const l = d.ogrenciler.filter((o) => o.girildi && !o.girmedi)
  if (!l.length) return null
  return { ort: l.reduce((t, o) => t + d.soru - o.yanlis! - o.bos!, 0) / l.length, n: l.length }
}
/** Doğru sayısı dağılımı (beş eşit aralık); yalnız öğretmen ekranında. Çok kısa quizde boş döner. */
export function dagilim(d: Pick<QuizDetay, 'soru' | 'ogrenciler'>): { ad: string; n: number }[] {
  if (d.soru < 5) return []
  const dogrular = d.ogrenciler.filter((o) => o.girildi && !o.girmedi).map((o) => d.soru - o.yanlis! - o.bos!)
  return Array.from({ length: 5 }, (_, i) => {
    const alt = i ? Math.floor((i * d.soru) / 5) + 1 : 0
    const ust = Math.floor(((i + 1) * d.soru) / 5)
    return { ad: alt === ust ? String(alt) : `${alt}–${ust}`, n: dogrular.filter((x) => x >= alt && x <= ust).length }
  })
}
export const ondalik = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

export interface GelisimAdimi {
  id: string
  tarih: string
  dogru: number
  soru: number
  yuzde: number
  /** Aynı dersin bir önceki quizine göre (oran); ilk quizde null */
  yon: 'yukselis' | 'dusus' | 'ayni' | null
}
/** Öğrencinin bir dersteki kendi gelişimi: eskiden yeniye, son `son` quiz. Soru sayıları farklı olabildiği için oran karşılaştırılır. */
export function gelisim(liste: AileQuiz[], ders: string, son = 5): GelisimAdimi[] {
  const l = liste.filter((q) => q.ders === ders && !q.girmedi).reverse()
  return l
    .map((q, i): GelisimAdimi => {
      const once = l[i - 1]
      const fark = once ? q.dogru! * once.soru - once.dogru! * q.soru : null
      return { id: q.id, tarih: q.tarih, dogru: q.dogru!, soru: q.soru, yuzde: (q.dogru! / q.soru) * 100, yon: fark === null ? null : fark > 0 ? 'yukselis' : fark < 0 ? 'dusus' : 'ayni' }
    })
    .slice(-son)
}

/** Aynı dersin bir önceki quizine göre değişim, tek cümle; karşılaştırılacak quiz yoksa null. Soru sayıları farklıysa sayı yazılmaz. */
export function oncekineGore(liste: AileQuiz[], q: AileQuiz): string | null {
  const l = gelisim(liste, q.ders, liste.length)
  const i = l.findIndex((x) => x.id === q.id)
  const [g, once] = [l[i], l[i - 1]]
  if (!g || !once) return null
  if (g.yon === 'ayni') return `Önceki ${q.ders} quiziyle aynı`
  const ok = g.yon === 'yukselis' ? '↑' : '↓'
  if (g.soru !== once.soru) return `Önceki ${q.ders} quizine göre ${g.yon === 'yukselis' ? 'yükseldi' : 'düştü'} ${ok}`
  return `Önceki ${q.ders} quizine göre ${Math.abs(g.dogru - once.dogru)} doğru ${g.yon === 'yukselis' ? 'fazla' : 'az'} ${ok}`
}

/** Quiz açılabilecek sınıf + ders (0132): yalnız sınıfta okutulan dersler. */
export interface QuizSecenek {
  class_id: string
  sinif: string
  course_id: string
  ders: string
  /** Dersi okutan öğretmen(ler) */
  ogretmen: string | null
  /** Giriş yapan öğretmenin kendi dersi */
  benim: boolean
  /** Giriş yapan öğretmenin bu dersteki haftalık saati */
  saat: number
  ogrenci: number
}
export const siniflar = (l: QuizSecenek[]) => [...new Map(l.map((x) => [x.class_id, x])).values()]

const QUIZSIZ = /^(mentörlük|rehberlik|seçmeli)/
/**
 * Seçilen sınıfta öğretmene sunulacak dersler; ilki kendiliğinden seçilir.
 * Kendi dersi varsa yalnız onlar (yönetici hepsini görür, kendi dersi önde). Mentörlük, rehberlik ve kulüp saati,
 * öğretmenin o sınıfta başka dersi varsa sorulmaz. Sıra: en son quiz açtığı ders, sonra haftalık saati çok olan.
 */
export function sinifDersleri(l: QuizSecenek[], sinif: string, hepsi: boolean, sonDers?: string): QuizSecenek[] {
  const s = l.filter((x) => x.class_id === sinif)
  const benim = s.filter((x) => x.benim)
  const asil = benim.filter((x) => !QUIZSIZ.test(x.ders.toLocaleLowerCase('tr')))
  const kendi = (asil.length ? asil : benim).sort((a, b) => Number(b.ders === sonDers) - Number(a.ders === sonDers) || b.saat - a.saat)
  if (hepsi) return [...kendi, ...s.filter((x) => !kendi.includes(x))]
  return kendi.length ? kendi : s
}

/** Öğretmenin bu dersten son quizleri: aynı quizi başka sınıfa açarken konu ve soru sayısı tek dokunuşla gelir. Aynı seviyeden olanlar önde. */
export function sonKonular(l: QuizOzet[], ders: string, sinif: string, adet = 3): { konu: string; soru: number }[] {
  const seviye = (x: string) => x.split('/')[0]
  const burada = new Set(l.filter((x) => x.sinif === sinif && x.ders === ders).map((x) => x.konu))
  const uygun = l.filter((x) => x.benim && x.ders === ders && !burada.has(x.konu))
  const sirali = [...uygun.filter((x) => seviye(x.sinif) === seviye(sinif)), ...uygun.filter((x) => seviye(x.sinif) !== seviye(sinif))]
  return sirali
    .filter((x, i) => sirali.findIndex((y) => y.konu === x.konu) === i)
    .slice(0, adet)
    .map((x) => ({ konu: x.konu, soru: x.soru }))
}
