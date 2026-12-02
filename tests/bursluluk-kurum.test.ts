// Bursluluk 3.0 (0111): düzenleyen kurum + ayrı başvuru adresi + önek, tanıtım rızası, kaynak sorusu, bekleme listesi,
// sınav günü girişi, salon dağıtımı, sonuç/barem ve sonucun takip koduyla gösterilmesi, kayıt takibi, otomatik silme.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { anon, service, signIn, signInAdminAal2 } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const SLUG = 'bulus-kure'
const PAGE = 'kurum-deneme'
const svc = service()
let admin: SupabaseClient
const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)
const plus = (n: number) => new Date(Date.parse(today) + n * 86400_000).toISOString().slice(0, 10)
let exam = ''
let ses = ''
let phoneNo = 100
const phone = () => `0544 200 ${String(phoneNo++).padStart(4, '0').replace(/(\d{2})(\d{2})/, '$1 $2')}`
type Done = { tracking_code: string; status: string; waitlist_position: number | null }
const apply = (p: Record<string, unknown>) =>
  anon().rpc('apply_scholarship', { p_slug: SLUG, p: { exam_id: exam, grade: 9, session_id: ses, parent_name: 'Veli Kurum', phone: phone(), consent_version: 'v1', ...p } })
const track = async (code: string) => {
  const { data, error } = await anon().rpc('track_scholarship', { p_slug: SLUG, p_code: code })
  return { data: data as Record<string, any> | null, error }
}
const row = async (code: string) => (await svc.from('scholarship_applications').select('*').eq('tracking_code', code).single()).data!

beforeAll(async () => {
  admin = await signInAdminAal2()
  await svc.from('scholarship_exams').delete().like('name', 'Kurum %')
  await admin.rpc('set_settings', { p: { 'modul.bursluluk': true } })
  const { data, error } = await admin.from('scholarship_exams').insert({
    school_id: SCHOOL, name: 'Kurum 2027 Bursluluk', exam_date: plus(30), grades: [9, 10], apply_from: today, apply_until: plus(20),
    self_edit: true, edit_until: plus(25), org_name: 'Deneme Öğretim Kursu', org_address: 'Deneme Mah. 1', org_phone: '0378 000 00 00',
    page_slug: PAGE, code_prefix: 'KK', marketing_consent: true, ask_source: true, waitlist: true,
    rules: 'Kimlik kartını getir.', base_rate: 20, barem: [{ min: 300, rate: 50 }, { min: 400, rate: 100 }],
  }).select('id').single()
  expect(error).toBeNull()
  exam = data!.id
  const s = await admin.from('scholarship_sessions').insert({ exam_id: exam, school_id: SCHOOL, name: 'Cumartesi', session_date: plus(30), starts_at: '10:00', ends_at: '12:00',
    halls: [{ name: 'A Salonu', capacity: 2, proctor: 'Gözetmen 1' }, { name: 'B Salonu', capacity: 2 }] }).select('id').single()
  ses = s.data!.id
  expect((await admin.from('scholarship_session_quotas').insert([
    { session_id: ses, grade: 9, capacity: 1, enabled: true }, { session_id: ses, grade: 10, capacity: 10, enabled: true },
  ])).error).toBeNull()
})
beforeEach(async () => {
  await svc.from('scholarship_rate').delete().neq('k', '')
})
afterAll(async () => {
  await svc.from('scholarship_exams').delete().like('name', 'Kurum %')
  await svc.from('school_settings').delete().or('key.eq.modul.bursluluk,key.like.bursluluk.%')
  await svc.from('scholarship_rate').delete().neq('k', '')
})

describe('Düzenleyen kurum ve başvuru adresi', () => {
  it('kurum sınavı yalnız kendi adresinde listelenir; kurum bilgisi döner', async () => {
    const genel = (await anon().rpc('public_scholarship_exams', { p_slug: SLUG })).data as { id: string }[]
    expect(genel.map((e) => e.id)).not.toContain(exam)
    const kurum = (await anon().rpc('public_scholarship_exams', { p_slug: SLUG, p_page: PAGE })).data as Record<string, any>[]
    expect(kurum.map((e) => e.id)).toEqual([exam])
    expect(kurum[0]!.org).toMatchObject({ name: 'Deneme Öğretim Kursu', address: 'Deneme Mah. 1', phone: '0378 000 00 00' })
    expect(kurum[0]).toMatchObject({ marketing_consent: true, ask_source: true, waitlist: true })
    expect(((await anon().rpc('public_scholarship_page', { p_slug: SLUG, p_page: PAGE })).data as { name: string }).name).toBe('Deneme Öğretim Kursu')
    expect((await anon().rpc('public_scholarship_page', { p_slug: SLUG, p_page: 'olmayan' })).data).toBeNull()
  })

  it('adres ve önek biçimi denetlenir; aynı adres iki sınava verilemez', async () => {
    const base = { school_id: SCHOOL, name: 'Kurum Hatalı', exam_date: plus(30), grades: [9], apply_from: today, apply_until: plus(20) }
    expect((await admin.from('scholarship_exams').insert({ ...base, page_slug: 'Büyük Harf' })).error).not.toBeNull()
    expect((await admin.from('scholarship_exams').insert({ ...base, code_prefix: 'k1' })).error).not.toBeNull()
    expect((await admin.from('scholarship_exams').insert({ ...base, page_slug: PAGE })).error?.code).toBe('23505')
    expect((await admin.from('scholarship_exams').insert({ ...base, org_logo: 'javascript:alert(1)' })).error).not.toBeNull()
  })
})

let codeA = ''
let codeB = ''
describe('Başvuru: önek, rıza, kaynak, bekleme listesi', () => {
  it('takip kodu kurumun önekiyle; tanıtım rızası ve kaynak kaydedilir', async () => {
    const { data, error } = await apply({ student_name: 'Ada Kurum', marketing_consent: true, marketing_consent_version: 'TANITIM-1.0', heard_from: 'instagram' })
    expect(error).toBeNull()
    const d = data as Done
    expect(d.tracking_code).toMatch(/^KK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(d.status).toBe('bekliyor')
    codeA = d.tracking_code
    const r = await row(codeA)
    expect(r).toMatchObject({ marketing_consent: true, marketing_consent_version: 'TANITIM-1.0', heard_from: 'instagram' })
    expect(r.marketing_consent_at).not.toBeNull()
  })

  it('rıza sürümsüz gelirse kaydedilmez; listede olmayan kaynak boş kalır', async () => {
    const d = (await apply({ student_name: 'Can Kurum', grade: 10, marketing_consent: true, heard_from: 'uydurma' })).data as Done
    expect(await row(d.tracking_code)).toMatchObject({ marketing_consent: false, marketing_consent_at: null, heard_from: null })
  })

  it('kontenjan dolunca yedek listeye alınır; sırası döner; yer açılınca kendiliğinden ilerler', async () => {
    const { data, error } = await apply({ student_name: 'Bora Kurum' })
    expect(error).toBeNull()
    const d = data as Done
    expect(d).toMatchObject({ status: 'yedek', waitlist_position: 1 })
    codeB = d.tracking_code
    const second = (await apply({ student_name: 'Deniz Kurum' })).data as Done
    expect(second).toMatchObject({ status: 'yedek', waitlist_position: 2 })
    expect((await track(codeB)).data).toMatchObject({ status: 'yedek', waitlist_position: 1, can_edit: true, edit_fields: [] })
    // Yedek yalnız iptal edebilir
    expect((await anon().rpc('edit_scholarship', { p_slug: SLUG, p_code: codeB, p: { student_name: 'Bora Yeni' } })).error?.message).toMatch(/yalnız iptal/)
    // Ada iptal eder → Bora "bekliyor"a geçer, Deniz sıranın başına
    await anon().rpc('edit_scholarship', { p_slug: SLUG, p_code: codeA, p: { cancel: true } })
    expect((await row(codeB)).status).toBe('bekliyor')
    expect((await track(second.tracking_code)).data).toMatchObject({ status: 'yedek', waitlist_position: 1 })
    // Kontenjan artırılınca Deniz de alınır
    await admin.from('scholarship_session_quotas').update({ capacity: 2 }).eq('session_id', ses).eq('grade', 9)
    expect((await row(second.tracking_code)).status).toBe('bekliyor')
  })

  it('kod öneksiz ve küçük harfle de bulunur', async () => {
    const bare = codeB.slice(3).replace('-', '').toLowerCase()
    expect((await track(bare)).data?.tracking_code).toBe(codeB)
    expect((await track(codeB.replace(/-/g, ' '))).data?.tracking_code).toBe(codeB)
  })

  it('takip ekranında kurum, kurallar görünür; sonuç yayımlanmadan sonuç yok', async () => {
    const v = (await track(codeB)).data!
    expect(v.org).toMatchObject({ name: 'Deneme Öğretim Kursu' })
    expect(v.rules).toBe('Kimlik kartını getir.')
    expect(v.result).toBeNull()
  })
})

describe('Sınav günü: salon ve giriş', () => {
  it('salon dağıtımını yalnız yönetici yapar', async () => {
    const b = await row(codeB)
    const rehber = await signIn('rehber')
    expect((await rehber.rpc('sch_assign_halls', { p_session: ses, p_rows: [{ id: b.id, hall: 'A Salonu' }] })).error?.code).toBe('42501')
    expect((await admin.rpc('sch_assign_halls', { p_session: ses, p_rows: [{ id: b.id, hall: 'A Salonu' }] })).data).toBe(1)
    expect((await row(codeB)).hall).toBe('A Salonu')
  })

  it('görevli kodla giriş yapar; anonim yapamaz; yedek/iptal için uyarı döner', async () => {
    expect((await anon().rpc('sch_checkin', { p_code: codeB })).error).not.toBeNull()
    const rehber = await signIn('rehber')
    const r = (await rehber.rpc('sch_checkin', { p_code: codeB.toLowerCase() })).data as Record<string, any>
    expect(r).toMatchObject({ student_name: 'Bora Kurum', hall: 'A Salonu' })
    expect(r.checked_in_at).not.toBeNull()
    const first = r.checked_in_at
    // İkinci okutma ilk zamanı değiştirmez
    expect(((await rehber.rpc('sch_checkin', { p_code: codeB })).data as Record<string, any>).checked_in_at).toBe(first)
    expect(((await rehber.rpc('sch_checkin', { p_code: codeA })).data as Record<string, any>).error).toMatch(/iptal/)
    expect(((await rehber.rpc('sch_checkin', { p_code: 'KK-XXXX-XXXX' })).data as Record<string, any>).error).toBe('Başvuru bulunamadı.')
    // Geri alma yalnız yöneticide
    expect((await rehber.rpc('sch_checkin', { p_code: codeB, p_undo: true })).error?.code).toBe('42501')
  })
})

describe('Sonuç ve burs baremi', () => {
  it('oran baremden; sınava giren en az taban oranı alır; elle girilen oran korunur', async () => {
    const b = await row(codeB)
    const c = (await svc.from('scholarship_applications').select('id, tracking_code').eq('exam_id', exam).eq('student_name', 'Can Kurum').single()).data!
    const d = (await svc.from('scholarship_applications').select('id').eq('exam_id', exam).eq('student_name', 'Deniz Kurum').single()).data!
    const rehber = await signIn('rehber')
    expect((await rehber.rpc('sch_save_results', { p_exam: exam, p_rows: [] })).error?.code).toBe('42501')
    const { data, error } = await admin.rpc('sch_save_results', { p_exam: exam, p_rows: [
      { id: b.id, score: 412.5, correct: 70, wrong: 5, blank: 5 },
      { id: c.id, score: 250 },
      { id: d.id, score: 310, rate: 75, rate_manual: true },
    ] })
    expect(error).toBeNull()
    expect(data).toBe(3)
    expect((await row(codeB))).toMatchObject({ rate: 100, followup: 'aranacak' })
    expect((await row(c.tracking_code)).rate).toBe(20)
    expect((await svc.from('scholarship_applications').select('rate').eq('id', d.id).single()).data!.rate).toBe(75)
    // Barem değişince elle girilmeyenler yeniden hesaplanır
    await admin.from('scholarship_exams').update({ barem: [{ min: 200, rate: 40 }] }).eq('id', exam)
    expect((await row(codeB)).rate).toBe(40)
    expect((await row(c.tracking_code)).rate).toBe(40)
    expect((await svc.from('scholarship_applications').select('rate').eq('id', d.id).single()).data!.rate).toBe(75)
  })

  it('sonuç yalnız yayımlanınca ve sonuç tarihi gelince görünür', async () => {
    await admin.from('scholarship_exams').update({ results_published: true, result_date: plus(31) }).eq('id', exam)
    expect((await track(codeB)).data!.result).toBeNull()
    await admin.from('scholarship_exams').update({ result_date: null, enroll_until: plus(45) }).eq('id', exam)
    expect((await track(codeB)).data!.result).toMatchObject({ score: 412.5, correct: 70, rate: 40, attended: true, enroll_until: plus(45) })
  })
})

describe('Kayıt takibi ve otomatik silme', () => {
  it('takip durumu değişince zamanı yazılır; geçersiz durum reddedilir', async () => {
    const b = await row(codeB)
    expect((await admin.from('scholarship_applications').update({ followup: 'uydurma' }).eq('id', b.id)).error).not.toBeNull()
    expect((await admin.from('scholarship_applications').update({ followup: 'kayit', followup_note: 'Kayıt oldu' }).eq('id', b.id)).error).toBeNull()
    expect((await row(codeB)).followup_at).not.toBeNull()
  })

  it('süresi dolan sınavın kayıt yaptırmayan başvuruları ve denetim kayıtları silinir', async () => {
    const old = (await svc.from('scholarship_exams').insert({
      school_id: SCHOOL, name: 'Kurum Eski Sınav', exam_date: plus(-400), grades: [9], apply_from: plus(-420), apply_until: plus(-401), retention_months: 6,
    }).select('id').single()).data!
    const base = { exam_id: old.id, school_id: SCHOOL, grade: 9, parent_name: 'Eski Veli', phone: '0555 000 00 00', consent_version: 'v1' }
    const ins = (await svc.from('scholarship_applications').insert([
      { ...base, student_name: 'Silinecek Öğrenci' }, { ...base, student_name: 'Kayıtlı Öğrenci', followup: 'kayit' },
    ]).select('id, student_name')).data!
    const gone = ins.find((x) => x.student_name === 'Silinecek Öğrenci')!.id
    await svc.from('scholarship_applications').update({ note: 'iz' }).eq('id', gone) // denetim kaydı oluşsun
    expect(((await svc.from('audit_log').select('id').eq('entity_id', gone)).data ?? []).length).toBeGreaterThan(0)
    // Fonksiyon dışarıdan çağrılamaz
    expect((await admin.rpc('sch_purge')).error).not.toBeNull()
    const n = (await svc.rpc('sch_purge')).data as number
    expect(n).toBeGreaterThanOrEqual(1)
    const left = (await svc.from('scholarship_applications').select('student_name').eq('exam_id', old.id)).data!.map((x) => x.student_name)
    expect(left).toEqual(['Kayıtlı Öğrenci'])
    expect((await svc.from('audit_log').select('id').eq('entity_id', gone)).data).toEqual([])
    // Güncel sınavın başvuruları yerinde
    expect((await row(codeB)).id).toBeTruthy()
  })

  it('yöneticinin sildiği başvurunun denetim kopyası 30 gün sonra, eski bursluluk bildirimleri 90 gün sonra silinir', async () => {
    const tmp = (await svc.from('scholarship_applications').insert({ exam_id: exam, school_id: SCHOOL, grade: 10, session_id: ses, student_name: 'Silinen Kurum', parent_name: 'Veli', phone: '0555 000 11 22', consent_version: 'v1' }).select('id').single()).data!
    await svc.from('scholarship_applications').delete().eq('id', tmp.id)
    const kopya = (await svc.from('audit_log').select('id').eq('entity_id', tmp.id)).data!
    expect(kopya.length).toBeGreaterThan(0)
    const me = (await admin.auth.getUser()).data.user!.id
    const n = (await svc.from('notifications').insert([
      { user_id: me, text: 'Bursluluk başvurusu: Eski Ad (9. sınıf) · X', link: { page: 'yonetim', tab: 'bursluluk' }, created_at: new Date(Date.now() - 100 * 86400_000).toISOString() },
      { user_id: me, text: 'Bursluluk başvurusu: Yeni Ad (9. sınıf) · X', link: { page: 'yonetim', tab: 'bursluluk' }, created_at: new Date().toISOString() },
    ]).select('id, text')).data!
    // Henüz 30 gün dolmadı: kopya duruyor; 100 günlük bildirim gidiyor, yenisi kalıyor
    await svc.rpc('sch_purge')
    expect((await svc.from('audit_log').select('id').eq('entity_id', tmp.id)).data!.length).toBe(kopya.length)
    const kalan = (await svc.from('notifications').select('text').in('id', n.map((x) => x.id))).data!.map((x) => x.text)
    expect(kalan).toEqual(['Bursluluk başvurusu: Yeni Ad (9. sınıf) · X'])
    await svc.from('audit_log').update({ created_at: new Date(Date.now() - 31 * 86400_000).toISOString() }).eq('entity_id', tmp.id)
    await svc.rpc('sch_purge')
    expect((await svc.from('audit_log').select('id').eq('entity_id', tmp.id)).data).toEqual([])
    await svc.from('notifications').delete().in('id', n.map((x) => x.id))
  })
})

describe('Biçim ve aralık denetimleri', () => {
  it('logo yalnız PNG/JPEG/WebP veri adresi; SVG reddedilir', async () => {
    const svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')
    expect((await admin.from('scholarship_exams').update({ org_logo: svg }).eq('id', exam)).error).not.toBeNull()
    expect((await admin.from('scholarship_exams').update({ org_logo: 'data:image/png;base64,iVBORw0KGgo=' }).eq('id', exam)).error).toBeNull()
    expect((await admin.from('scholarship_exams').update({ org_logo: 'data:image/png;base64,"><img onerror=x>' }).eq('id', exam)).error).not.toBeNull()
  })

  it('barem ve salon listesi biçimi denetlenir', async () => {
    for (const barem of [[{ min: 300, rate: 150 }], [{ min: -1, rate: 50 }], [{ min: 300, rate: 50.5 }], [{ min: '300', rate: 50 }], ['x']])
      expect((await admin.from('scholarship_exams').update({ barem }).eq('id', exam)).error, JSON.stringify(barem)).not.toBeNull()
    for (const halls of [[{ name: '', capacity: 5 }], [{ name: 'A', capacity: 9999 }], [{ name: 'A', capacity: 5 }, { name: 'A', capacity: 3 }], [{ name: 'A', capacity: 5, note: 'x'.repeat(121) }]])
      expect((await admin.from('scholarship_sessions').update({ halls }).eq('id', ses)).error, JSON.stringify(halls)).not.toBeNull()
    expect((await admin.from('scholarship_sessions').update({ halls: [{ name: 'A Salonu', capacity: 2, proctor: 'Gözetmen 1', note: '2. kat' }, { name: 'B Salonu', capacity: 2 }] }).eq('id', ses)).error).toBeNull()
  })

  it('sonuç girişinde aralık dışı değer anlaşılır hatayla reddedilir', async () => {
    const b = await row(codeB)
    const r = await admin.rpc('sch_save_results', { p_exam: exam, p_rows: [{ id: b.id, score: 1500 }] })
    expect(r.error?.message).toMatch(/aralık dışında/)
    const r2 = await admin.rpc('sch_save_results', { p_exam: exam, p_rows: [{ id: 'kimlik-degil', score: 10 }] })
    expect(r2.error?.message).toMatch(/Geçersiz başvuru/)
  })

  it('salonun yön tarifi takip ekranında görünür', async () => {
    const b = await row(codeB)
    await admin.rpc('sch_assign_halls', { p_session: ses, p_rows: [{ id: b.id, hall: 'A Salonu' }] })
    expect((await track(codeB)).data).toMatchObject({ hall: 'A Salonu', hall_note: '2. kat' })
  })
})
