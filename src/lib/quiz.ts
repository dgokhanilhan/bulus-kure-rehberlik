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

/** Veliye giden bildirimin metni; veritabanındaki quiz_bildir ile aynı (test kilitler). */
export const quizMesaji = (ad: string, ders: string, soru: number, yanlis: number, bos: number, konu: string) =>
  `${ad}, ${ders} quizi: ${soru} soruda ${soru - yanlis - bos} doğru, ${yanlis} yanlış, ${bos} boş. Konu: ${konu.replace(/[. ]+$/, '')}.`

/** Sınıf ortalaması (doğru sayısı); yalnız öğretmen ekranında. Kimse girilmediyse null. */
export function sinifOrtalamasi(d: Pick<QuizDetay, 'soru' | 'ogrenciler'>): { ort: number; n: number } | null {
  const l = d.ogrenciler.filter((o) => o.girildi && !o.girmedi)
  if (!l.length) return null
  return { ort: l.reduce((t, o) => t + d.soru - o.yanlis! - o.bos!, 0) / l.length, n: l.length }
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
