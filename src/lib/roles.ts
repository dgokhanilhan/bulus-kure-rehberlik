import type { Profile, Role } from './types'

// Veritabanındaki valid_branches() ile aynı liste (0008).
export const BRANS = [
  'Sınıf Öğretmeni', 'Okul Öncesi', 'Türkçe', 'Türk Dili ve Edebiyatı', 'Matematik', 'Fen Bilimleri', 'Fizik', 'Kimya',
  'Biyoloji', 'Sosyal Bilgiler', 'T.C. İnkılap Tarihi', 'Tarih', 'Coğrafya', 'Felsefe', 'Din Kültürü', 'İngilizce', 'Almanca',
  'Beden Eğitimi', 'Müzik', 'Görsel Sanatlar', 'Bilişim Teknolojileri', 'Rehberlik',
] as const
export type Level = 'ilkokul' | 'ortaokul' | 'lise'
export const LEVEL_TR: Record<Level, string> = { ilkokul: 'İlkokul', ortaokul: 'Ortaokul', lise: 'Lise' }
export const LEVELS: Level[] = ['ilkokul', 'ortaokul', 'lise']
/** LGS deneme analizi yalnız 8. sınıflar içindir. */
export const DENEME_GRADE = 8
/** YKS yalnız 12. sınıflar içindir (YKS veri kaynağı henüz yok: ekranda hiçbir YKS verisi gösterilmez). */
export const YKS_GRADE = 12
export type ExamTrack = 'lgs' | 'yks' | null
/** Sınıf seviyesine göre sınav izi: 8 → LGS, 12 → YKS, diğerleri → yok. Sınıf adından değil classes.grade'den. */
export const examTrack = (grade: number | null | undefined): ExamTrack => (grade === DENEME_GRADE ? 'lgs' : grade === YKS_GRADE ? 'yks' : null)
export const YAKINLIK = ['Anne', 'Baba', 'Vasi', 'Diğer'] as const

export function roleOf(p: Pick<Profile, 'role' | 'branch'>): Role {
  if (p.role === 'ogretmen') return p.branch === 'Rehberlik' ? 'rehber' : 'brans'
  return p.role
}

/** Kişinin bütün rolleri (0020 profile_roles). Liste yüklenmemişse ana rol. */
export const rolesOf = (p: { role: string; roles?: string[] | null }) => (p.roles?.length ? p.roles : [p.role])
/** Öğretmen listelerinde görünür mü: yönetici ya da öğretmen rolü olan (ana rolü veli olsa da). */
export const isTeacherP = (p: { role: string; roles?: string[] | null }) => rolesOf(p).includes('admin') || rolesOf(p).includes('ogretmen')
export const isParentP = (p: { role: string; roles?: string[] | null }) => rolesOf(p).includes('veli')
/** Tek hesapta geçiş yapılabilen roller; yönetici de ek rol olabilir. */
export type SwitchRole = 'admin' | 'ogretmen' | 'veli' | 'ogrenci'
export const SWITCH_TR: Record<SwitchRole, string> = { admin: 'Yönetici', ogretmen: 'Öğretmen', veli: 'Veli', ogrenci: 'Öğrenci' }

export const ROLE_TR: Record<Role, string> = {
  admin: 'Yönetici',
  rehber: 'Rehber öğretmen',
  brans: 'Branş öğretmeni',
  veli: 'Veli',
  ogrenci: 'Öğrenci',
}

export const isFullAccess = (r: Role) => r === 'admin' || r === 'rehber'

export type PageId =
  | 'bugun' | 'ogrenciler' | 'odevler' | 'takvim' | 'bildirimler' | 'denemeler' | 'siniflar' | 'onaylar' | 'yonetim'
  | 'nobet-takip' | 'panel' | 'ozet' | 'okul' | 'duyurular' | 'iletisim' | 'gorevler' | 'raporlar' | 'gorusmeler' | 'galeri'
  | 'gozetmen' | 'etut' | 'ogretmenler-odasi' | 'hedefim' | 'bbts' | 'servis' | 'quizler' | 'haftalik-program' | 'yoklama'

export interface NavItem {
  id: PageId
  label: string
  /** Telefondaki alt çubukta sığmayan adın kısası */
  kisa?: string
  icon: 'sun' | 'users' | 'doc' | 'grid' | 'shield' | 'home' | 'task' | 'cal' | 'pen' | 'chat' | 'book' | 'spark' | 'mega' | 'image' | 'search' | 'flag' | 'cup' | 'target' | 'rapor' | 'bus'
}

const STAFF: NavItem[] = [
  { id: 'bugun', label: 'Bugün', icon: 'sun' },
  { id: 'ogrenciler', label: 'Öğrenciler', icon: 'users' },
  { id: 'odevler', label: 'Ödevler', icon: 'book' },
  { id: 'takvim', label: 'Takvim', icon: 'cal' },
  { id: 'denemeler', label: 'Denemeler', icon: 'doc' },
  { id: 'siniflar', label: 'Sınıflar', icon: 'grid' },
]
/** Raporlar (öğretmen tarafı): yönetici / rehber hazırlar ve gönderir; branş öğretmeni gönderilmiş raporları yalnız okur (0106). */
const RAPORLAR: NavItem = { id: 'raporlar', label: 'Raporlar', icon: 'rapor' }
/** Cumartesi etütleri (0051): rehber/yönetici planlar, öğretmen talep eder ve yoklama alır, veli/öğrenci kendi etüdünü görür. */
const ETUT: NavItem = { id: 'etut', label: 'Etüt', icon: 'flag' }
/** Quizler (0131): öğretmen kendi sınıf ve dersinin quiz sonucunu girer, veliye gönderir; veli ve öğrenci kendi sonucunu görür. */
const QUIZ: NavItem = { id: 'quizler', label: 'Quizler', icon: 'task' }
/** Servis yoklaması (0124): bütün öğretmenler (servis rehberi değilse uyarı görür), rehber öğretmen / yönetici pano; veli çocuğunun servisini görür. */
const SERVIS: NavItem = { id: 'servis', label: 'Servis', icon: 'bus' }
// Duyurular ve iletişim (mesajlaşma) ayrı sayfalar; eski /iletisim?sekme=duyurular bağlantıları /duyurular'a yönlenir.
const DUYURULAR: NavItem = { id: 'duyurular', label: 'Duyurular', icon: 'mega' }
const ILETISIM: NavItem = { id: 'iletisim', label: 'İletişim', icon: 'chat' }
const PANEL: NavItem = { id: 'panel', label: 'Ana sayfa', icon: 'home' }
const FAMILY: NavItem[] = [
  PANEL,
  { id: 'ozet', label: 'LGS özeti', icon: 'spark' },
  { id: 'okul', label: 'Okul', icon: 'grid' },
  { id: 'odevler', label: 'Ödevler', icon: 'book' },
  /** Hedefim: hedef okullar / bölümler (8., 11., 12. sınıf); eskiden Özet'in altındaydı. Telefonda alt çubuktaki ilk dört sayfa değişmesin diye Ödevler'den sonra. */
  { id: 'hedefim', label: 'Hedefim', icon: 'target' },
  { id: 'takvim', label: 'Takvim', icon: 'cal' },
  DUYURULAR,
  ILETISIM,
  /** Haftalık çalışma programı (0141): rehber hazırlar, öğrenci işaretler, veli izler. Menüde Ödevler'in alt sekmesi. */
  { id: 'haftalik-program', label: 'Haftalık program', kisa: 'Program', icon: 'cal' },
  { id: 'gorevler', label: 'Görevler', icon: 'task' },
  { id: 'raporlar', label: 'Raporlar', icon: 'doc' },
  { id: 'gorusmeler', label: 'Görüşmeler', icon: 'cal' },
]

/** Gözetmen Bul (bağımsız modül, 0048): yalnız yönetici. Kaldırmak için bu satırı ve aşağıdaki kullanımını sil. */
const GOZETMEN: NavItem = { id: 'gozetmen', label: 'Gözetmen Bul', icon: 'search' }
/** Öğretmenler Odası (0068): yönetici ve bütün öğretmenler; Öğrenciler'in hemen altında. Veli/öğrenci görmez (RLS de kapalı). */
const ODA: NavItem = { id: 'ogretmenler-odasi', label: 'Öğretmenler Odası', kisa: 'Oda', icon: 'cup' }
/** Branş Başarı Takip Sistemi (0110): yalnız yönetici; Denemeler'in hemen altında. Veri RLS ile de yalnız yöneticiye açık. */
const BBTS: NavItem = { id: 'bbts', label: 'BBTS', icon: 'spark' }

/** Rol bazlı menü — prototipteki navItems() ile aynı. Yetki ayrıca veritabanında (RLS) zorlanır. */
function navFor(r: Role): NavItem[] {
  const staff = [...STAFF.slice(0, 2), ODA, ...STAFF.slice(2, 5), RAPORLAR, ...STAFF.slice(5)]
  const quizli = (l: NavItem[]) => l.flatMap((n) => (n.id === 'odevler' ? [n, QUIZ] : [n])) // Ödevler'in hemen altında
  if (r === 'admin') return quizli([...staff.slice(0, 6), BBTS, ...staff.slice(6), ETUT, SERVIS, DUYURULAR, ILETISIM, { id: 'yonetim', label: 'Yönetim', icon: 'pen' }, GOZETMEN, { id: 'onaylar', label: 'Onaylar', icon: 'shield' }])
  if (r === 'rehber') return quizli([...staff, ETUT, SERVIS, DUYURULAR, ILETISIM])
  // Branş öğretmeni Sınıflar'da yalnız derse girdiği şubeleri ve kendi dersini görür (SiniflarPage; öğrenci verisi RLS 0023)
  if (r === 'brans') return quizli([PANEL, STAFF[1]!, ODA, STAFF[2]!, STAFF[3]!, RAPORLAR, STAFF[5]!, ETUT, SERVIS, DUYURULAR, ILETISIM])
  const fam = [...FAMILY.slice(0, 5), QUIZ, ETUT, SERVIS, ...FAMILY.slice(5)] // Ödevler ve Hedefim'den sonra; Servis menüde Okul'un alt sekmesi
  if (r === 'ogrenci') return fam.filter((n) => n.id !== 'iletisim') // öğrenci mesajlaşmaz; duyuruları görür
  return fam
}

/** Modüller (Yönetim → Modüller). Kapalı modülün sayfası menüden kalkar; veri erişimi veritabanında da kapanır (0011). */
export type ModuleId = 'lgs' | 'yoklama' | 'ders_programi' | 'yemek' | 'duyuru' | 'mesaj' | 'odev' | 'takvim' | 'bursluluk' | 'galeri' | 'etut' | 'oda' | 'servis' | 'quiz'
export type Modules = Record<ModuleId, boolean>
export const MODULE_DEFAULTS: Modules = { lgs: true, yoklama: true, ders_programi: true, yemek: true, duyuru: true, mesaj: true, odev: true, takvim: true, bursluluk: false, galeri: false, etut: true, oda: true, servis: false, quiz: false }

/** Sayfanın bağlı olduğu modüller: hepsi kapalıysa sayfa menüden kalkar. */
const PAGE_MODULES: Partial<Record<PageId, ModuleId[]>> = {
  denemeler: ['lgs'],
  bbts: ['lgs'],
  siniflar: ['lgs'],
  odevler: ['odev'],
  galeri: ['galeri'],
  takvim: ['takvim'],
  raporlar: ['lgs'],
  okul: ['yoklama', 'ders_programi', 'yemek'],
  duyurular: ['duyuru'],
  iletisim: ['mesaj'],
  etut: ['etut'],
  'ogretmenler-odasi': ['oda'],
  servis: ['servis'],
  quizler: ['quiz'],
  hedefim: ['lgs'],
}

/** Galeri (0022): herkes için, Takvim'den sonra; modül kapalıyken menüde yok. */
const GALERI: NavItem = { id: 'galeri', label: 'Galeri', icon: 'image' }
function withGallery(list: NavItem[]): NavItem[] {
  const i = list.findIndex((n) => n.id === 'takvim')
  return i < 0 ? [...list, GALERI] : [...list.slice(0, i + 1), GALERI, ...list.slice(i + 1)]
}

/**
 * fam.lgs: veli/öğrenci için LGS'ye uygun (8. sınıf) çocuk var mı. Yoksa ya da LGS modülü kapalıysa sayfa "Özet" adını alır
 * ve LGS bölümü gösterilmez; görevler, görüşmeler, raporlar, öğretmen notları ve etütler herkes için kalır.
 */
/** fam.hedef: hedef seçimi olan (7., 8., 11., 12. sınıf) çocuk var mı; verilmezse fam.lgs. */
export function navItems(r: Role, mods: Modules = MODULE_DEFAULTS, fam: { lgs: boolean; hedef?: boolean } = { lgs: true }): NavItem[] {
  const base = navFor(r)
  if (r === 'brans' || r === 'rehber') base.splice(base.findIndex(n => n.id === 'takvim') + 1, 0, { id: 'nobet-takip', label: 'Nöbet Takip', icon: 'cal' })
  return withGallery(base)
    .filter((n) => !PAGE_MODULES[n.id] || PAGE_MODULES[n.id]!.some((m) => mods[m]))
    .filter((n) => n.id !== 'hedefim' || (fam.hedef ?? fam.lgs))
    .map((n) => (n.id === 'ozet' && !(fam.lgs && mods.lgs) ? { ...n, label: 'Özet' } : n))
}

/**
 * Veli / öğrenci menüsü (S44): yan menüde grubun ilk sayfası, grubun öteki sayfaları sayfanın üstünde alt sekme olarak.
 * Raporlar, Takvim ve Etüt kendi başına menüde (doğrudan erişim). Telefonda alt çubuktaki ilk dört sayfa (Ana sayfa, Özet,
 * Ödevler, Okul) değişmesin diye Okul'dan sonra gelir. Erişim değişmez: navItems hâlâ bütün sayfaları verir.
 */
const AILE_GRUPLARI: PageId[][] = [['panel'], ['ozet', 'hedefim'], ['odevler', 'quizler', 'haftalik-program', 'gorevler'], ['okul', 'galeri', 'servis'], ['raporlar'], ['takvim'], ['etut'], ['duyurular'], ['iletisim', 'gorusmeler']]
export interface MenuGrubu {
  bas: NavItem
  uyeler: NavItem[]
}
export function menuGruplari(items: NavItem[], r: Role): MenuGrubu[] {
  if (r !== 'veli' && r !== 'ogrenci') return items.map((i) => ({ bas: i, uyeler: [i] }))
  const byId = new Map(items.map((i) => [i.id, i]))
  const kullanilan = new Set<PageId>()
  const gruplar: MenuGrubu[] = []
  for (const g of AILE_GRUPLARI) {
    const uyeler = g.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
    if (!uyeler.length) continue
    uyeler.forEach((u) => kullanilan.add(u.id))
    gruplar.push({ bas: uyeler[0]!, uyeler })
  }
  // Gruba girmeyen sayfa (ileride eklenen) kendi başına kalır; kaybolmaz
  for (const i of items) if (!kullanilan.has(i.id)) gruplar.push({ bas: i, uyeler: [i] })
  return gruplar
}

/**
 * Yoklama (0142): Yönetim → Yoklama ayarları'nda seçilen yöneticinin menüsünde ikinci sırada; diğerleri Yönetim'den girer.
 * Menü ad/gizle/sıra ayarlarından sonra eklenir (kişiye özel). Yalnız menü görünümü, yetki değişmez.
 */
export const YOKLAMA: NavItem = { id: 'yoklama', label: 'Yoklama', icon: 'task' }
export const yoklamaEkle = (items: NavItem[], r: Role, mods: Modules, secili: boolean): NavItem[] =>
  r === 'admin' && mods.yoklama && secili ? [...items.slice(0, 1), YOKLAMA, ...items.slice(1)] : items

export const ROLE_HINT: Record<Role, string> = {
  admin: 'Tam yetki: okul yönetimi ve kayıt onayları.',
  rehber: 'Tam yetki: görev, görüşme, rapor.',
  brans: 'Öğrencileri görüntüleyebilir ve not ekleyebilirsin.',
  veli: 'Yalnızca çocuğunuzun bilgilerini görürsünüz.',
  ogrenci: 'Yalnızca kendi bilgilerini görürsün.',
}
