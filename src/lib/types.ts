export type DbRole = 'admin' | 'ogretmen' | 'veli' | 'ogrenci'
export type Status = 'pending' | 'approved' | 'rejected'
/** Arayüz rolü: öğretmen, branşına göre rehber ya da branş öğretmenidir. */
export type Role = 'admin' | 'rehber' | 'brans' | 'veli' | 'ogrenci'

export interface Declared {
  childName?: string
  childClass?: string
  relation?: string
  className?: string
  schoolNo?: string
  /** Veli davet koduyla gelen kaydın öğrencisi (0103) */
  davetStudent?: string
  /** Öğrenci davet koduyla gelen kaydın öğrencisi (0127) */
  davetOgrenci?: string
}

export interface Profile {
  id: string
  school_id: string
  full_name: string
  role: DbRole
  branch: string | null
  status: Status
  student_id: string | null
  declared: Declared
  email: string | null
  created_at: string
  invited_at?: string | null
  consent_version?: string | null
  acik_riza_version?: string | null
  phone?: string | null
  /** Görünüm teması (0065); boş = Buluş Küre. */
  tema?: string | null
  /** Hazır avatar kimliği (0083); boş = baş harfler. */
  avatar?: string | null
  /** Uygulama rolleri (profile_roles, 0020); yoksa yalnız ana rol. */
  roles?: DbRole[]
}

export interface Student {
  id: string
  full_name: string
  class_name: string
  class_id?: string | null
  school_no: string | null
  target_score?: number | null
  /** Sınıf seviyesi (classes.grade); sınıfı yoksa null. LGS/YKS uygunluğu buna göre (examTrack). */
  grade?: number | null
}

export interface ClassRow {
  track?: 'SAY' | 'EA' | 'SOZ' | 'DIL' | null
  id: string
  name: string
  grade: number
  section: string
  level: 'ilkokul' | 'ortaokul' | 'lise'
  homeroom_teacher_id: string | null
  /** 0024: pasif sınıf kayıt formunda ve yeni atamalarda seçilemez; kayıtları korunur. */
  active?: boolean
  /** 0107: yöneticinin sınıfa taktığı serbest ad (ör. "Bestem Hoca"); sınıf adı değişmez. */
  label?: string | null
}

export interface Notification {
  id: string
  text: string
  link: {
    page?: string
    sid?: string
    tab?: string
    report?: string
    meeting?: string
    conversation?: string
    announcement?: string
    homework?: string
    quiz?: string
    event?: string
    kind?: string
    album?: string
    kanal?: string
  }
  read_at: string | null
  created_at: string
  type?: string | null
}
