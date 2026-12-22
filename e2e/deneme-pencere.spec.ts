// Öğrenci/veli Özet: genel deneme grafiğinde noktaya dokununca deneme ayrıntısı pencerede açılır (sayfa yerinde kalır).
import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { DEMO, login, service } from './helpers'

const svc = service()
const school = '00000000-0000-4000-8000-000000000001'
const stamp = Date.now()
const pass = 'PencereDeneme123!'
let sid = ''
let cls = ''
let uid = ''
const eids: string[] = []

test.beforeAll(async () => {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.VITE_SUPABASE_URL!)) throw new Error('Yalnız yerel test')
  const c = await svc.from('classes').insert({ school_id: school, grade: 7, section: 'P' }).select('id').single()
  if (c.error) throw c.error
  cls = c.data.id
  const s = await svc.from('students').insert({ school_id: school, class_id: cls, full_name: 'Deniz Pencere', school_no: `PN-${stamp}` }).select('id').single()
  if (s.error) throw s.error
  sid = s.data.id
  const u = await svc.auth.admin.createUser({
    email: `e2e-pencere-${stamp}@ornek.com`,
    password: pass,
    email_confirm: true,
    user_metadata: { school: 'bulus-kure', consent_version: 'v1', acik_riza_version: 'ACIK-RIZA-1.0', full_name: 'Deniz Pencere', role: 'ogrenci', declared: { childName: 'Deniz Pencere', childClass: '7/P', className: '7/P' } },
  })
  if (u.error) throw u.error
  uid = u.data.user.id
  const p = await svc.from('profiles').update({ status: 'approved', student_id: sid }).eq('id', uid)
  if (p.error) throw p.error
  const tpl = await svc.from('exam_templates').select('id').eq('builtin', true).eq('grade', 7).limit(1).single()
  if (tpl.error) throw tpl.error
  const client = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  const auth = await client.auth.signInWithPassword({ email: DEMO.rehber[0], password: DEMO.rehber[1] })
  if (auth.error) throw auth.error
  for (const [i, d] of [
    [1, 8],
    [2, 14],
  ] as const) {
    const r = await client.rpc('import_exam', {
      p: {
        name: `Pencere Denemesi ${i}`,
        grade: 7,
        exam_type: 'GENEL',
        exam_date: `2026-10-${10 + i}`,
        template_id: tpl.data.id,
        status: 'yayinda',
        notify: false,
        items: Array.from({ length: 20 }, (_, q) => ({ section_key: 'MAT', q_no: q + 1, correct_answer: 'A', raw_code: null, raw_text: null })),
        results: [{ student_id: sid, score: null, sections: { MAT: { d, y: 20 - d, b: 0, net: d - (20 - d) / 3 } }, answers: { MAT: 'A'.repeat(d) + 'B'.repeat(20 - d) } }],
      },
    })
    if (r.error) throw r.error
    eids.push(r.data.exam_id)
  }
})
test.afterAll(async () => {
  if (uid) await svc.auth.admin.deleteUser(uid)
  for (const e of eids) await svc.from('exams').delete().eq('id', e)
  if (sid) await svc.from('students').delete().eq('id', sid)
  if (cls) await svc.from('classes').delete().eq('id', cls)
})

test('grafikteki deneme noktası pencere açar', async ({ page }) => {
  await login(page, `e2e-pencere-${stamp}@ornek.com`, pass)
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await page.goto('/ozet')
  const bolum = page.getByTestId('genel-denemeler')
  await expect(bolum).toBeVisible()
  await bolum.getByRole('button', { name: /Pencere Denemesi 1 detayı/ }).click()
  const pencere = page.getByRole('dialog', { name: /Pencere Denemesi 1/ })
  await expect(pencere).toBeVisible()
  await expect(pencere.getByTestId('bolum-satiri').filter({ hasText: 'Matematik' })).toContainText('8')
  await page.keyboard.press('Escape')
  await expect(pencere).toHaveCount(0)
})
