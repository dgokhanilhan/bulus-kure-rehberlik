// 7. sınıf Hedefim: "Bu yıl LGS'ye girseydin" provası. Örnek duraklar, okul ekleme, net ekleyince yolda ilerleme, yüzdelik yalnız belgeden,
// veli "siz" dili, öğretmen Hedef sekmesi; 375 px'te taşma yok. Ağırlıklı hesap src/lib/hedefYolu.test.ts'te.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, login, logout, openStudent, service, shot } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const YIL = 2094
const stamp = Date.now() % 100000
const OGR = { email: `e2e-7ogr-${stamp}@ornek.com`, pass: 'Yedihedef123!', id: '' }
const VELI = { email: `e2e-7veli-${stamp}@ornek.com`, pass: 'Yedihedef123!', id: '' }
const sil = { s: '', c: '', e: [] as string[] }
const OKUL = [
  ['E2E Yol Madencilik Mesleki ve Teknik Anadolu Lisesi', 310.97, 31.59],
  ['E2E Yol Lisesi', 373.29, 15.24],
  ['E2E Yol Şerife Bacı Kız Anadolu İmam Hatip Lisesi', 396.88, 10.63],
  ['E2E Yol Fen Lisesi', 432.95, 5.05],
] as const

async function uye(u: typeof OGR, role: 'ogrenci' | 'veli', sinif: string) {
  const { data, error } = await svc.auth.admin.createUser({
    email: u.email, password: u.pass, email_confirm: true,
    user_metadata: { school: 'bulus-kure', consent_version: 'v1', acik_riza_version: 'ACIK-RIZA-1.0', full_name: role === 'veli' ? 'Yol Velisi' : 'Duru Yolcu', role, declared: role === 'veli' ? { childName: 'Duru', childClass: sinif, relation: 'Anne' } : { className: sinif, schoolNo: '997' } },
  })
  if (error) throw error
  u.id = data.user.id
  const r = await svc.from('profiles').update({ status: 'approved', ...(role === 'ogrenci' ? { student_id: sil.s } : {}) }).eq('id', u.id)
  if (r.error) throw r.error
  if (role === 'veli') await svc.from('parent_links').insert({ parent_id: u.id, student_id: sil.s, relation: 'Anne' })
}
const ders = (net: number) => ({ d: Math.ceil(net), y: 0, b: 0, net })
async function deneme(tarih: string, score: number, mat: number, fen: number, tr: number | null, il: number | null) {
  const t = (await svc.from('exam_templates').select('id').eq('grade', 7).limit(1).maybeSingle()).data ?? (await svc.from('exam_templates').select('id').eq('grade', 8).eq('builtin', true).limit(1).single()).data!
  const e = await svc.from('exams').insert({ school_id: SCHOOL, name: `E2E 7 ${tarih}`, exam_date: tarih, grade: 7, exam_type: 'GENEL', exam_template_id: t.id, status: 'yayinda', published_at: new Date().toISOString() }).select('id').single()
  if (e.error) throw e.error
  sil.e.push(e.data.id)
  const r = await svc.from('exam_results').insert({
    exam_id: e.data.id, student_id: sil.s, score, answers: {}, total_net: 54, success_pct: 60,
    subjects: { TUR: ders(12), MAT: ders(mat), FEN: ders(fen), SOS: ders(6.33), DIN: ders(7.33), ING: ders(6.67) },
    derece: tr === null ? null : { tr: { s: null, k: null, y: tr }, il: il === null ? null : { s: null, k: null, y: il }, tek: il === null },
  })
  if (r.error) throw r.error
}
const tasma = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
const axe = async (page: Page) => {
  // Kartların açılış geçişi bitsin; yarı saydam yazı yanlış kontrast verir
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).length)).toBe(0)
  const a = await new AxeBuilder({ page }).include('[data-testid="hedefim"]').withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(a.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
}

test.describe.serial('7. sınıf LGS provası', () => {
  test.beforeAll(async () => {
    const c = await svc.from('classes').insert({ school_id: SCHOOL, grade: 7, section: 'Y' }).select('id, name').single()
    if (c.error) throw c.error
    sil.c = c.data.id
    const s = await svc.from('students').insert({ school_id: SCHOOL, full_name: 'Duru Yolcu', class_id: c.data.id, class_name: c.data.name }).select('id').single()
    if (s.error) throw s.error
    sil.s = s.data.id
    await uye(OGR, 'ogrenci', c.data.name)
    await uye(VELI, 'veli', c.data.name)
    await deneme('2026-10-17', 350, 8, 10, 22, null)
    await deneme('2026-11-14', 365, 8, 12, 18.1, 20.3)
    await deneme('2026-12-05', 388.2, 12, 13, 16, 18.8)
    await deneme('2026-12-25', 361.3, 7, 14, 15.1, null)
    const p = await svc.from('hedef_programlar').insert(OKUL.map(([kurum, taban_puan, yuzdelik], i) => ({ school_id: SCHOOL, sinav: 'LGS', yil: YIL, kod: `E2E-YOL-${i}`, kurum, il: 'Bartın', ilce: 'Merkez', birim: 'Anadolu Lisesi', program: 'FEN BİLİMLERİ ALANI (FEN LİS.) / İngilizce', taban_puan, yuzdelik })))
    if (p.error) throw p.error
  })
  test.afterAll(async () => {
    for (const u of [OGR, VELI]) if (u.id) await svc.auth.admin.deleteUser(u.id)
    await svc.from('exams').delete().in('id', sil.e)
    if (sil.s) await svc.from('students').delete().eq('id', sil.s)
    if (sil.c) await svc.from('classes').delete().eq('id', sil.c)
    await svc.from('hedef_programlar').delete().eq('yil', YIL)
  })

  test('öğrenci: örnek duraklar, okul ekler, net ekledikçe ilerler; yüzdelik netle değişmez', async ({ page }) => {
    test.setTimeout(120_000)
    await login(page, OGR.email, OGR.pass)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.goto('/hedefim')
    await expect(page.getByRole('heading', { name: "Bu yıl LGS'ye girseydin", level: 1 })).toBeVisible()
    await expect(page.getByText('Bu bir prova. Senin sınavın')).toBeVisible()
    const yol = page.getByTestId('hedef-yolu')
    // Hedef yokken ildeki okullar örnek durak; ortalama (365 + 388,2 + 361,3) / 3 = 371,5
    await expect(yol.getByTestId('hy-ornek')).toContainText('örnek duraklar')
    await expect(yol.getByTestId('hy-durak')).toHaveCount(4)
    await expect(yol.getByTestId('hy-prova')).toHaveText('371,5')
    await expect(yol.getByTestId('hy-sira')).toHaveText('Sıradaki durak: E2E Yol Lisesi')
    await expect(yol).toContainText('resmî LGS puanı değildir')
    await shot(page, 'hedef7-ornek')

    const ekle = page.getByTestId('aile-hedefler')
    await ekle.getByTestId('okul-ekle-ac').click()
    for (const o of ['E2E Yol Madencilik Mesleki ve Teknik Anadolu Lisesi', 'E2E Yol Şerife Bacı Kız Anadolu İmam Hatip Lisesi', 'E2E Yol Fen Lisesi']) {
      await ekle.getByRole('button', { name: `${o} · FEN BİLİMLERİ ALANI (FEN LİS.) / İngilizce hedeflere ekle` }).click()
      await expect(ekle.getByTestId('aile-hedef').filter({ hasText: o })).toBeVisible()
    }
    await expect(yol.getByTestId('hy-ornek')).toHaveCount(0)
    await expect(yol.getByTestId('hy-durak')).toHaveCount(3)
    await expect(yol.locator('[data-ulasti="true"]')).toHaveCount(1)

    // Hazır yol durağa ulaştırır, sonraki durağın yolu açılır
    await yol.getByRole('button', { name: /^Dengeli yol/ }).click()
    await expect(yol.getByTestId('hy-prova')).toContainText('398,6')
    await expect(yol.locator('[data-ulasti="true"]')).toHaveCount(2)
    await yol.getByTestId('hy-sonraki').click()
    await expect(yol.getByText('E2E Yol Fen Lisesi için bir yol:')).toBeVisible()

    // Tek tek net; en çok soru sayısına kadar
    await yol.getByRole('button', { name: 'Başa dön' }).click()
    await expect(yol.getByTestId('hy-prova')).toHaveText('371,5')
    const ing = yol.getByTestId('hy-ders-ING')
    await expect(ing.getByRole('button', { name: 'İngilizce bir net azalt' })).toBeDisabled()
    for (let i = 0; i < 3; i++) await ing.getByRole('button', { name: 'İngilizce bir net ekle' }).click()
    await expect(ing).toContainText('↑ 3 net')
    await expect(ing.getByRole('button', { name: 'İngilizce bir net ekle' })).toBeDisabled()
    await expect(yol.getByTestId('hy-prova')).toContainText('374,9')
    await expect(yol.getByTestId('hy-rekor')).toContainText('388,2')
    await expect(yol.getByTestId('hy-rekor')).toContainText('Fen Bilimleri')
    await axe(page)
    await shot(page, 'hedef7-puan')

    // Yüzdelik: Türkiye ve il birlikte, belgede yoksa "—"; net düğmesi yok
    await page.getByRole('button', { name: 'Yüzdeliğe göre' }).click()
    const yz = yol.getByTestId('hy-yuzdelik')
    await expect(yz).toContainText('İlk %16,4')
    await expect(yz).toContainText('Bartın')
    // Her kutu kendi denemelerini yazar; il yüzdeliği olmayan deneme il kutusunda sayılmaz
    await expect(yz.locator('.yz-tr')).toContainText('14 Kasım, 5 Aralık, 25 Aralık ortalaması')
    await expect(yz.locator('.yz-il')).toContainText('14 Kasım, 5 Aralık ortalaması')
    await expect(yz.getByRole('row').nth(1)).toContainText('—')
    await expect(yol.getByTestId('hy-ben')).toContainText('%16,4')
    await expect(yol.getByRole('button', { name: /bir net ekle/ })).toHaveCount(0)
    await axe(page)
    await shot(page, 'hedef7-yuzdelik')

    await page.setViewportSize({ width: 375, height: 800 })
    await tasma(page)
    // Öğrencinin etiketi dar ekranda da kartın içinde kalır
    await expect.poll(async () => (await yol.getByTestId('hy-ben').boundingBox())!.x - (await yol.locator('.hy-yol').boundingBox())!.x).toBeGreaterThan(0)
    // Okul adları dar ekranda birbirine binmez
    const k = (await yol.locator('.hy-okul').evaluateAll((l) => l.map((x) => x.getBoundingClientRect()).map((r) => [r.top, r.bottom] as const))).sort((a, b) => a[0] - b[0])
    for (let i = 1; i < k.length; i++) expect(k[i]![0]).toBeGreaterThanOrEqual(k[i - 1]![1])
    await shot(page, 'hedef7-tel-yuzdelik')
    await page.getByRole('button', { name: 'Puana göre' }).click()
    await tasma(page)
    await shot(page, 'hedef7-tel-puan')
    await page.getByTestId('hy-ders-FEN').scrollIntoViewIfNeeded()
    await shot(page, 'hedef7-tel-serit', false)
    await page.goto('/ozet')
    await expect(page.getByTestId('hedefim-baglanti')).toContainText('3 hedef okul · LGS provası')
  })

  test('veli "siz" diliyle görür; öğretmen Hedef sekmesinde aynı yolu görür', async ({ page }) => {
    test.setTimeout(120_000)
    await login(page, VELI.email, VELI.pass)
    await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
    await page.goto('/hedefim')
    await expect(page.getByRole('heading', { name: "Duru bu yıl LGS'ye girseydi", level: 1 })).toBeVisible()
    await expect(page.getByTestId('hy-durak')).toHaveCount(3)
    await expect(page.getByTestId('hedefim')).not.toContainText(/ulaşıyorsun|Prova puanın|en iyi netin|Hedef yolun/)
    await logout(page)
    await login(page, ...DEMO.rehber)
    await openStudent(page, sil.s, 'hedef')
    const sek = page.getByTestId('hedef-sekme')
    await expect(sek).toContainText('7. sınıf deneme puanı')
    await expect(sek.getByTestId('hy-durak')).toHaveCount(3)
    await expect(sek.getByTestId('hedef-simulator')).toHaveCount(0)
    await expect(sek.getByTestId('hedef-oneri').first()).toBeVisible()
    await shot(page, 'hedef7-ogretmen')
  })
})
