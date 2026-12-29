// 12. ve 11. sınıf ailesi: Hedefim'de üniversite bölümleri puana ve yüzdeliğe göre; TYT puanı "Sayısal" diye görünmez;
// yalnız AYT denemesi olan 11. sınıfta Özet AYT sekmesiyle açılır.
import { test, expect, type Page } from '@playwright/test'
import { login, service } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const stamp = Date.now() % 100000
const V12 = { email: `e2e-yks12-${stamp}@ornek.com`, pass: 'Ykshedef123!', id: '' }
const V11 = { email: `e2e-yks11-${stamp}@ornek.com`, pass: 'Ykshedef123!', id: '' }
const sil: { s: string[]; c: string[]; e: string[] } = { s: [], c: [], e: [] }

async function aile(u: typeof V12, grade: number) {
  const c = (await svc.from('classes').insert({ school_id: SCHOOL, grade, section: 'Y', track: 'SAY' }).select('id, name').single()).data!
  const s = (await svc.from('students').insert({ school_id: SCHOOL, full_name: `Deniz Hedef${grade === 12 ? 'li' : 'ci'}`, class_id: c.id, class_name: c.name }).select('id').single()).data!
  sil.c.push(c.id)
  sil.s.push(s.id)
  const { data, error } = await svc.auth.admin.createUser({
    email: u.email, password: u.pass, email_confirm: true,
    user_metadata: { school: 'bulus-kure', consent_version: 'v1', acik_riza_version: 'ACIK-RIZA-1.0', full_name: 'Yks Velisi', role: 'veli', declared: { childName: 'Deniz', childClass: c.name, relation: 'Anne' } },
  })
  if (error) throw error
  u.id = data.user.id
  await svc.from('profiles').update({ status: 'approved' }).eq('id', u.id)
  await svc.from('parent_links').insert({ parent_id: u.id, student_id: s.id, relation: 'Anne' })
  return s.id
}
async function deneme(sid: string, grade: number, part: 'TYT' | 'AYT', tarih: string, score: number | null, scores: object, y: number, pt?: string) {
  // 11. sınıfın yerleşik AYT şablonu yok (120 soruluk şablon yalnız TYT); burada bölüm dağılımı önemsiz
  const sablon = () => svc.from('exam_templates').select('id').eq('grade', grade).eq('builtin', true)
  const t = (await sablon().contains('exam_types', [part]).limit(1).maybeSingle()).data ?? (await sablon().limit(1).single()).data!
  const e = await svc.from('exams').insert({ school_id: SCHOOL, name: `E2E ${part} ${tarih}`, exam_date: tarih, grade, exam_type: grade === 12 ? 'YKS' : part, yks_part: grade === 12 ? part : null, exam_template_id: t.id, status: 'yayinda', published_at: new Date().toISOString() }).select('id').single()
  if (e.error) throw e.error
  sil.e.push(e.data.id)
  const r = await svc.from('exam_results').insert({ exam_id: e.data.id, student_id: sid, score, subjects: { MAT: { d: 20, y: 4, b: 6, net: 19 } }, answers: {}, total_net: 19, success_pct: 60, source: { scores }, derece: { tr: { s: null, k: null, y }, il: null, tek: true, ...(pt ? { pt } : {}) } })
  if (r.error) throw r.error
}
const hedefim = async (page: Page, u: typeof V12) => {
  await login(page, u.email, u.pass)
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
}

test.describe.serial('YKS hedefleri', () => {
  test.beforeAll(async () => {
    const s12 = await aile(V12, 12)
    const s11 = await aile(V11, 11)
    await deneme(s12, 12, 'TYT', '2026-10-05', 300, { SAY: 300 }, 30)
    await deneme(s12, 12, 'AYT', '2026-10-20', null, { SAY: 320, EA: 280 }, 22, 'SAY')
    await deneme(s11, 11, 'AYT', '2026-10-06', null, { SAY: 250, EA: 240 }, 40, 'SAY')
  })
  test.afterAll(async () => {
    for (const u of [V12, V11]) if (u.id) await svc.auth.admin.deleteUser(u.id)
    await svc.from('exams').delete().in('id', sil.e)
    await svc.from('students').delete().in('id', sil.s)
    await svc.from('classes').delete().in('id', sil.c)
  })

  test('12. sınıf: TYT ve AYT puanı ayrı; bölümler puana ve yüzdeliğe göre; bölüm eklenir', async ({ page }) => {
    await hedefim(page, V12)
    await page.goto('/hedefim')
    const ozet = page.getByTestId('hedefim-ozet')
    await expect(ozet).toContainText('TYT deneme puanı')
    await expect(ozet).toContainText('300,00')
    await expect(ozet).toContainText('AYT sayısal puanı')
    await expect(ozet).toContainText('320,00')
    const k = page.getByTestId('aile-hedefler')
    await expect(k.getByRole('heading', { name: 'Hedef bölümler' })).toBeVisible()
    await k.getByTestId('okul-ekle-ac').click()
    const ekle = k.getByTestId('okul-ekle')
    await ekle.getByLabel('İl').selectOption('Bartın')
    await expect(ekle.getByTestId('okul-kapsam')).toContainText('sayısal bölümü · 2026')
    await expect(ekle).not.toContainText('KKTC Uyruklu')
    await ekle.getByRole('button', { name: /Orman Mühendisliği.*hedeflere ekle/ }).click()
    const h = k.getByTestId('aile-hedef')
    await expect(h).toContainText('2026 tabanı')
    await expect(h).toContainText('puan üstünde')
    await page.getByRole('button', { name: 'Yüzdeliğe göre' }).click()
    await expect(h).toContainText('başarı sırası')
    await expect(h).toContainText('dilim önde')
    await expect(page.getByTestId('hedefim')).toContainText('İlk %22')
    // Ön lisans: TYT puanıyla karşılaştırılır
    await page.getByLabel('Puan türü').selectOption('TYT')
    await expect(page.getByTestId('hedefim')).toContainText('İlk %30')
  })

  test('12. sınıf Özet: TYT puanı TYT adıyla görünür', async ({ page }) => {
    await hedefim(page, V12)
    await page.goto('/ozet')
    const g = page.getByTestId('genel-denemeler')
    await expect(g).toContainText('Temel Yeterlilik')
    await expect(g).not.toContainText('Sayısal')
  })

  test('11. sınıf: yalnız AYT denemesi varsa Özet AYT ile açılır', async ({ page }) => {
    await hedefim(page, V11)
    await page.goto('/ozet')
    const g = page.getByTestId('genel-denemeler')
    await expect(g).toContainText('E2E AYT 2026-10-06')
    await expect(g).not.toContainText('Henüz yayınlanmış')
    await page.goto('/okul')
    await expect(page.getByRole('heading', { name: "Deniz'in okul günü" })).toBeVisible()
  })
})
