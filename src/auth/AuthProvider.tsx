import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ACIK_RIZA_VERSION } from '@/lib/kvkk'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PW_FLAG, SCHOOL_SLUG, supabase } from '@/lib/supabase'
import { kurumUyusmazligi, type KurumMarka } from '@/lib/kurumMarka'
import type { Profile, Role } from '@/lib/types'
import { roleOf, type SwitchRole } from '@/lib/roles'
import type { DbRole } from '@/lib/types'
import { guvenSil } from '@/lib/guvenilirCihaz'
import { cikistaKapat } from '@/lib/webBildirim'

// Seçili rol (yalnız ekran bağlamı; yetki veritabanında has_role ile). Yenilemede korunur, çıkışta ve yeni girişte silinir.
const ROLE_KEY = 'bk.rol'
function readChoice(uid: string): SwitchRole | null {
  try {
    const v = JSON.parse(localStorage.getItem(ROLE_KEY) ?? 'null') as { uid?: string; role?: string } | null
    return v?.uid === uid && (v.role === 'admin' || v.role === 'ogretmen' || v.role === 'veli' || v.role === 'ogrenci') ? v.role : null
  } catch {
    return null
  }
}
// Aktif öğrenci (çok çocuklu veli): yalnız ekran bağlamı. Saklanan kimlik velinin gerçek çocuk listesinde (parent_links, RLS) yoksa yok sayılır.
const CHILD_KEY = 'bk.cocuk'
function readChild(uid: string): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHILD_KEY) ?? 'null') as { uid?: string; sid?: string } | null
    return v?.uid === uid && typeof v.sid === 'string' ? v.sid : null
  } catch {
    return null
  }
}
export interface Child {
  id: string
  full_name: string
  class_name: string
  grade: number | null
}

/** Çıkışta ve yeni girişte: seçili rol ve aktif öğrenci silinir (önceki kullanıcının seçimi kullanılmaz). */
export function clearRoleChoice() {
  try {
    localStorage.removeItem(CHILD_KEY)
    localStorage.removeItem(ROLE_KEY)
  } catch {
    /* yok say */
  }
}

interface AuthState {
  ready: boolean
  session: Session | null
  /** Seçili role göre görünen profil: iki rollü hesapta role alanı seçili roldür (ekran kararları için). */
  profile: Profile | null
  role: Role | null
  /** Hesabın bütün rolleri (profile_roles). */
  roles: DbRole[]
  /** Öğretmen + veli birlikteyse geçiş yapılabilen roller; tek rolde boş. */
  switchable: SwitchRole[]
  /** İki rollü hesapta henüz rol seçilmedi (giriş sonrası seçim ekranı). */
  needRole: boolean
  switchRole: (r: SwitchRole) => void
  /** Veli modunda bağlı çocuklar (parent_links); veli değilse boş. */
  children: Child[]
  /** Veli modunda aktif öğrenci: tek çocukta o; çok çocukta seçilen (seçilmemişse null). */
  activeStudent: Child | null
  /** Çok çocuklu veli henüz öğrenci seçmedi (seçim ekranı). */
  needStudent: boolean
  switchStudent: (id: string) => void
  /** Oturumun mevcut güvence seviyesi: aal2 = TOTP doğrulandı. */
  aal: 'aal1' | 'aal2' | null
  nextAal?: 'aal1' | 'aal2'
  /** Bu oturumdaki son kod (TOTP) doğrulamasının zamanı (ms); doğrulama yoksa null */
  mfaAt: number | null
  /** Okul ayarıyla öğretmene de iki adımlı doğrulama zorunlu (yöneticide her zaman) */
  mfaRequired?: boolean
  /** Hesap başka bir kurumun hesabı (ör. kurs hesabıyla kolej adresinden giriş): uyarı ekranı, hiçbir ekran açılmaz. */
  yanlisKurum: { slug: string; marka: KurumMarka | null } | null
  /** Davet/sıfırlama bağlantısıyla gelindi: önce şifre belirlenir. */
  needPassword: boolean
  passwordSet: () => void
  /** Varsayılan: yalnız bu cihazdan çık. 'global': tüm cihazlardaki oturumlar kapanır (kayıp telefon). */
  signOut: (scope?: 'local' | 'global') => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth, AuthProvider içinde kullanılmalı')
  return v
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [needPassword, setNeedPassword] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      // Saklı oturum sunucuda iptal edilmiş olabilir (hesap silindi, oturum kapatıldı): doğrula.
      if (data.session) {
        const { error } = await supabase.auth.getUser()
        if (error && (error.status === 401 || error.status === 403 || /session/i.test(error.message))) {
          await supabase.auth.signOut({ scope: 'local' })
          setSession(null)
          setLoaded(true)
          return
        }
      }
      // getUser beklenirken oturum değişmiş olabilir (ör. güven süresi dolduğu için bu cihazda çıkış yapıldı):
      // eski oturumu geri yazmamak için güncel oturum yeniden okunur.
      const { data: guncel } = await supabase.auth.getSession()
      try {
        const expected = sessionStorage.getItem(PW_FLAG)
        if (expected && guncel.session?.user.id === expected) setNeedPassword(true)
        else sessionStorage.removeItem(PW_FLAG)
      } catch {
        /* depolama kapalı */
      }
      setSession(guncel.session)
      setLoaded(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setNeedPassword(true)
      // Supabase önerisi: oturum olayının içinden başka Supabase isteği başlatma (oturum işlemi bitmeden istekler beklemeye
      // girebilir). Sorgu tazeleme olay bittikten sonraya ertelenir.
      setTimeout(() => sonra(event), 0)
    })
    const sonra = (event: string) => {
      if (event === 'SIGNED_OUT') {
        setNeedPassword(false)
        try {
          sessionStorage.removeItem(PW_FLAG)
        } catch {
          /* depolama kapalı */
        }
        clearRoleChoice()
        // Çıkış yapılan cihazın 30 günlük güveni biter; yeni girişte yeniden sorulur
        guvenSil()
        qc.clear()
      }
      if (event === 'MFA_CHALLENGE_VERIFIED' || event === 'USER_UPDATED') {
        // MFA öncesinde boş dönen okul/öğrenci sorguları yeni yetkiyle yeniden alınır.
        qc.invalidateQueries()
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        qc.invalidateQueries({ queryKey: ['me'] })
      }
    }
    return () => sub.subscription.unsubscribe()
  }, [qc])

  const uid = session?.user.id
  const me = useQuery({
    queryKey: ['me', uid],
    enabled: !!uid,
    staleTime: 30_000,
    queryFn: async () => {
      const [{ data: profile, error }, { data: aal }, { data: roles }, { data: mfa }, { data: okul }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid!).maybeSingle<Profile>(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.from('profile_roles').select('role').eq('profile_id', uid!),
        // Öğretmenlere iki adımlı doğrulama zorunlu mu (okul ayarı guvenlik.ogretmen_mfa; veritabanı da aynı kuralı uygular)
        supabase.rpc('requires_mfa'),
        // Hesabın kurumu: onaylı ve (gerekiyorsa) iki adımlı doğrulamalı hesapta okunur (RLS, my_school); öncesinde boş döner
        supabase.from('schools').select('slug').maybeSingle<{ slug: string }>(),
      ])
      if (error) throw error
      const list = (roles ?? []).map((r) => r.role as DbRole)
      // Oturumun JWT'sindeki son TOTP doğrulama zamanı (amr): yönetici oturum süresi buradan sayılır
      const totp = (aal?.currentAuthenticationMethods ?? []).flatMap((m) =>
        typeof m === 'object' && (m.method === 'totp' || m.method === 'mfa/totp') ? [m.timestamp] : [],
      )
      const mfaAt = totp.length ? Math.max(...totp) * 1000 : null
      // Okul satırı henüz okunamıyorsa (onay/doğrulama öncesi) kayıtta yazılan kurum (user_metadata.school) kullanılır.
      // Yalnız ekran kararı: kişi kendi metadata'sını değiştirse de veri yetkisi veritabanında kalır.
      const meta = session?.user.user_metadata?.school
      const kurum = okul?.slug ?? (typeof meta === 'string' ? meta : null)
      return {
        yanlisKurum: kurumUyusmazligi(kurum, SCHOOL_SLUG),
        profile: profile ? { ...profile, roles: list.length ? list : [profile.role] } : null,
        nextAal: aal?.nextLevel === 'aal2' ? ('aal2' as const) : ('aal1' as const),
        aal: (aal?.currentLevel ?? 'aal1') as 'aal1' | 'aal2',
        mfaRequired: mfa === true,
        mfaAt,
      }
    },
  })

  const base = me.data?.profile ?? null
  const roles = base?.roles ?? []
  const available = (['admin', 'ogretmen', 'veli', 'ogrenci'] as SwitchRole[]).filter((r) => roles.includes(r))
  const switchable: SwitchRole[] = available.length > 1 ? available : []
  const [picked, setPicked] = useState<{ uid: string; role: SwitchRole } | null>(null)
  const choice = uid ? (picked?.uid === uid ? picked.role : readChoice(uid)) : null
  const active = switchable.length && choice && switchable.includes(choice) ? choice : null
  const profile = base ? { ...base, role: active ?? (roles.includes('admin') ? ('admin' as const) : base.role) } : null
  // Veli modunda bağlı çocuklar: yetki parent_links + RLS'te; burada yalnız seçim ekranı ve doğrulama için okunur
  const asParent = profile?.role === 'veli' && profile.status === 'approved'
  const kids = useQuery({
    queryKey: ['my-children', uid],
    enabled: !!uid && asParent,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('parent_links')
        .select('student_id, students!inner(id, full_name, class_name, archived_at, classes(grade))')
        .eq('parent_id', uid!)
      if (error) throw error
      type Row = { students: { id: string; full_name: string; class_name: string; archived_at: string | null; classes: { grade: number } | null } }
      return ((data ?? []) as unknown as Row[])
        .map((r) => r.students)
        .filter((x) => x && !x.archived_at)
        .map((x) => ({ id: x.id, full_name: x.full_name, class_name: x.class_name, grade: x.classes?.grade ?? null }))
        .sort((a, b) => a.class_name.localeCompare(b.class_name, 'tr') || a.full_name.localeCompare(b.full_name, 'tr'))
    },
  })
  const kidList = asParent ? (kids.data ?? []) : []
  const [pickedChild, setPickedChild] = useState<{ uid: string; sid: string } | null>(null)
  const childChoice = uid ? (pickedChild?.uid === uid ? pickedChild.sid : readChild(uid)) : null
  const activeStudent = kidList.length === 1 ? kidList[0]! : (kidList.find((c) => c.id === childChoice) ?? null)

  const value: AuthState = {
    ready: loaded && (!uid || me.data !== undefined || me.isError) && (!asParent || kids.data !== undefined || kids.isError),
    children: kidList,
    activeStudent,
    needStudent: asParent && kidList.length > 1 && !activeStudent,
    switchStudent: (id) => {
      if (!uid || !kidList.some((c) => c.id === id)) return // bağlı olmayan öğrenci seçilemez
      try {
        localStorage.setItem(CHILD_KEY, JSON.stringify({ uid, sid: id }))
      } catch {
        /* yalnız bu oturum için geçerli olur */
      }
      // Önceki öğrencinin verisi ekranda kalmasın
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'my-children' })
      setPickedChild({ uid, sid: id })
    },
    session,
    profile,
    role: profile ? roleOf(profile) : null,
    roles,
    switchable,
    needRole: switchable.length > 0 && !active,
    switchRole: (r) => {
      if (!uid || !switchable.includes(r)) return
      try {
        localStorage.setItem(ROLE_KEY, JSON.stringify({ uid, role: r }))
      } catch {
        /* yalnız bu oturum için geçerli olur */
      }
      // Önceki rolün ekran verisi karışmasın: oturum dışındaki önbelleği sıfırla
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'my-children' })
      setPicked({ uid, role: r })
    },
    yanlisKurum: me.data?.yanlisKurum ?? null,
    aal: me.data?.aal ?? null,
    nextAal: me.data?.nextAal ?? 'aal1',
    mfaAt: me.data?.mfaAt ?? null,
    mfaRequired: me.data?.mfaRequired ?? false,
    needPassword,
    passwordSet: () => {
      try {
        sessionStorage.removeItem(PW_FLAG)
      } catch {
        /* yok say */
      }
      setNeedPassword(false)
      qc.invalidateQueries({ queryKey: ['me'] })
    },
    signOut: async (scope = 'local') => {
      // Bu tarayıcıya artık bu kişinin bildirimi gelmesin (ortak bilgisayar); oturum kapanmadan önce silinir
      await cikistaKapat().catch(() => {})
      clearRoleChoice()
      guvenSil()
      // Bağlantısız kayıt kuyruğu bu cihazda kalmasın (KVKK); şeritte çıkış yapmadan önce gönderilmesi istenir
      if (uid) {
        try {
          window.localStorage.removeItem(`bk.kuyruk.${uid}`)
        } catch {
          /* yok */
        }
      }
      // Yalnız bu cihazdan çık: tahtada çıkış yapan öğretmenin telefonundaki oturumu kapanmasın
      await supabase.auth.signOut({ scope })
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Oturumun nereye gitmesi gerektiği: tek yerde karar verilir. */
export type Gate = 'loading' | 'login' | 'kurum' | 'password' | 'consent' | 'mfa' | 'pending' | 'rol' | 'cocuk' | 'app'
export function gateOf(a: AuthState): Gate {
  if (!a.ready) return 'loading'
  if (!a.session) return 'login'
  // Başka kurumun hesabı: KVKK onayı, doğrulama ya da veri ekranı bu adreste açılmaz; doğru adrese yönlendirilir
  if (a.yanlisKurum) return 'kurum'
  if (a.needPassword) return 'password'
  if (!a.profile) return 'pending' // profil okunamıyorsa hiçbir veri gösterilmez
  if (a.profile.status !== 'approved') return 'pending'
  // Yöneticinin davetiyle açılan hesap KVKK metnini ilk girişte onaylar (0017)
  if (a.profile.invited_at && !a.profile.consent_version) return 'consent'
  // Açık rıza (0057): güncel sürümü onaylamamış herkes (mevcut hesaplar dahil) ilk girişte bir kez onaylar
  if (a.profile.acik_riza_version !== ACIK_RIZA_VERSION) return 'consent'
  if ((a.profile.role === 'admin' || a.roles.includes('admin') || a.nextAal === 'aal2' || a.mfaRequired) && a.aal !== 'aal2') return 'mfa'
  if (a.needRole) return 'rol'
  if (a.needStudent) return 'cocuk'
  return 'app'
}
