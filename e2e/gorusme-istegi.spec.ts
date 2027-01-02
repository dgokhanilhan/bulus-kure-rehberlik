// Veli görüşme isteği (0146): veli yazmadan ister → sınıfın rehberine gider → rehber öğretmenin boş saatini seçer → öğretmene ve veliye bildirim.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { createClient } from '@supabase/supabase-js'
import { DEMO, ELIF, KEREM, expectNotification, login, loginAdmin, logout, resetAdminMfa, service, shot } from './helpers'

const svc = service()
const VELI = '00000000-0000-4000-8003-000000000006'
const OKUL = '00000000-0000-4000-8000-000000000001'
let mat = ''
let rehber = ''
const bugun = new Date().toISOString()

async function temizle() {
  await svc.from('gorusme_istegi').delete().eq('school_id', OKUL)
  await svc.from('meetings').delete().not('teacher_id', 'is', null)
  await svc.from('meetings').delete().like('note', 'Rehberlik servisi%')
  await svc.from('rehber_sinif').delete().eq('school_id', OKUL)
  await svc.from('notifications').delete().gte('created_at', bugun).ilike('text', '%görüşme%')
}
async function denetle(page: Page, ad: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(400)
  // Yüzen alt menü yarı saydam; altındaki karta göre ölçüm değişir. Öteki testlerdeki gibi yalnız sayfa ya da pencere ölçülür.
  const alan = (await page.getByRole('dialog').count()) ? '[role="dialog"]' : 'main'
  const r = await new AxeBuilder({ page }).include(alan).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${ad}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${ad}: yatay taşma`).toBeLessThanOrEqual(0)
  await shot(page, `gorusme-istegi-${ad}`)
}
async function oturum(kim: readonly [string, string]) {
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await c.auth.signInWithPassword({ email: kim[0], password: kim[1] })
  expect(error).toBeNull()
  return c
}
/** Telefonda sayfa alt çubuğun 'Daha' menüsünde; doğrudan açılır. */
async function gorusmeler(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Ana menü' })).toBeVisible()
  await page.goto('/gorusmeler')
}
const iste = (c: Awaited<ReturnType<typeof oturum>>, ek: Record<string, unknown> = {}) =>
  c.rpc('gorusme_iste', { p_student: ELIF, p_teacher: mat, p_konu: 'ders', p_gunler: [2, 4], p_saat: 'sabah', p_nasil: 'okulda', p_not: null, ...ek })

test.describe.serial('Görüşme isteği', () => {
  test.beforeAll(async () => {
    const id = async (e: string) => (await svc.from('profiles').select('id').eq('email', e).single()).data!.id as string
    mat = await id(DEMO.matematik[0])
    rehber = await id(DEMO.rehber[0])
    await temizle()
    await svc.from('rehber_sinif').insert({ school_id: OKUL, grade: 8, profile_id: rehber })
  })
  test.afterAll(temizle)

  test('veli telefonda yazmadan ister; rehber boş saati seçer; öğretmen ve veli görür', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await login(page, ...DEMO.veli)
    await gorusmeler(page)
    await page.getByRole('button', { name: 'Görüşme iste' }).click()
    const f = page.getByRole('dialog', { name: 'Görüşme iste' })
    await f.getByRole('button', { name: 'İsteği gönder' }).click()
    await expect(f.getByRole('alert')).toContainText('Kiminle')
    await f.getByRole('button', { name: /Matematik/ }).click()
    await f.getByRole('button', { name: 'Ders durumu' }).click()
    for (const g of ['Salı', 'Perşembe']) await f.getByRole('button', { name: g }).click()
    await f.getByRole('button', { name: 'Sabah' }).click()
    await denetle(page, 'veli-form')
    await f.getByRole('button', { name: 'İsteği gönder' }).click()
    const istek = page.getByTestId('gorusme-istegi')
    await expect(istek).toContainText('Rehberliğin yanıtı bekleniyor')
    await expect(istek).toContainText('Salı ya da Perşembe · Sabah')
    await denetle(page, 'veli-liste')
    await logout(page)

    // Öğretmene henüz bildirim gitmedi
    expect((await svc.from('notifications').select('id').eq('user_id', mat).gte('created_at', bugun).ilike('text', '%görüşme%')).data).toHaveLength(0)

    await login(page, ...DEMO.rehber)
    await expectNotification(page, /^Görüşme isteği: Elif/)
    const kart = page.getByTestId('gorusme-istek-karti')
    await expect(kart.getByTestId('gorusme-istek-satiri')).toHaveCount(1)
    await denetle(page, 'rehber-kart')
    await kart.getByRole('button', { name: 'Saat seç ve planla' }).click()
    const p = page.getByRole('dialog', { name: 'Saat seç' })
    // Matematik: Salı 1-2. ders, Perşembe 2-3. ders dolu (seed). Salı 08:30 önerilmez, Perşembe 08:30 önerilir.
    await expect(p.getByRole('button', { name: /Perşembe 08:30$/ }).first()).toBeVisible()
    await expect(p.getByRole('button', { name: /Salı 08:30$/ })).toHaveCount(0)
    await expect(p.getByRole('button', { name: /Salı 10:10$/ }).first()).toBeVisible()
    await p.getByRole('button', { name: /Perşembe 08:30$/ }).first().click()
    await denetle(page, 'rehber-planla')
    await p.getByRole('button', { name: 'Planla ve bildir' }).click()
    await expect(page.getByTestId('gorusme-istek-karti')).toHaveCount(0)
    await logout(page)

    await login(page, ...DEMO.matematik)
    await expectNotification(page, /^Veli görüşmen planlandı: Elif/)
    const og = page.getByTestId('ogretmen-gorusmeleri')
    await expect(og).toContainText('Perşembe 08:30')
    await expect(og).toContainText('Ders durumu')
    await denetle(page, 'ogretmen')
    await logout(page)

    await login(page, ...DEMO.veli)
    await expectNotification(page, /^Görüşme planlandı: .*08:30/)
    await gorusmeler(page)
    await expect(page.getByTestId('gorusme-istegi')).toHaveCount(0)
    const satir = page.getByTestId('gorusme-yaklasan').getByTestId('meeting-row').filter({ hasText: 'Ders durumu · Okulda' })
    await satir.getByRole('button', { name: 'Başka zaman' }).click()
    await expect(satir).toContainText('Başka zaman istendi')
    await logout(page)
    expect((await svc.from('notifications').select('text').eq('user_id', mat).ilike('text', 'Veli başka bir zaman istedi%').gte('created_at', bugun)).data).toHaveLength(1)
  })

  test('yetki: istek yalnız kendi çocuğu ve onun öğretmeni için; öğretmen isteği okuyamaz; planlama yalnız rehberlikte', async () => {
    const veli = await oturum(DEMO.veli)
    const ogretmen = await oturum(DEMO.matematik)
    const ogrenci = await oturum(DEMO.ogrenci)
    expect((await iste(veli, { p_student: KEREM })).error).not.toBeNull()
    expect((await iste(veli, { p_teacher: VELI })).error?.message).toContain('dersine girmiyor')
    expect((await iste(veli, { p_gunler: [6] })).error).not.toBeNull()
    expect((await iste(ogrenci)).error).not.toBeNull()
    const a = await iste(veli, { p_not: 'gizli not' })
    expect(a.error).toBeNull()
    expect((await iste(veli)).error?.message).toContain('bekleyen')
    // Öğretmen ve öğrenci isteği okuyamaz; kimse doğrudan yazamaz
    expect((await ogretmen.from('gorusme_istegi').select('id')).data ?? []).toHaveLength(0)
    expect((await ogrenci.from('gorusme_istegi').select('id')).data ?? []).toHaveLength(0)
    expect((await veli.from('gorusme_istegi').update({ durum: 'planlandi' }).eq('id', a.data)).error).not.toBeNull()
    const saat = new Date(Date.now() + 5 * 86400000).toISOString()
    for (const c of [veli, ogretmen]) expect((await c.rpc('gorusme_istegi_planla', { p_id: a.data, p_starts: saat, p_note: 'x' })).error).not.toBeNull()
    expect((await veli.from('rehber_sinif').insert({ school_id: OKUL, grade: 7, profile_id: rehber })).error).not.toBeNull()
    // Rehber planlar; veli görüşmenin öğretmenini değiştiremez; aynı saate ikinci görüşme konmaz
    const r = await oturum(DEMO.rehber)
    const m = await r.rpc('gorusme_istegi_planla', { p_id: a.data, p_starts: saat, p_note: 'Ders durumu' })
    expect(m.error).toBeNull()
    expect((await veli.from('meetings').update({ teacher_id: null }).eq('id', m.data)).error).not.toBeNull()
    expect((await ogretmen.from('meetings').select('id, note').eq('id', m.data)).data).toEqual([{ id: m.data, note: 'Ders durumu' }])
    const b = await iste(veli)
    expect((await r.rpc('gorusme_istegi_planla', { p_id: b.data, p_starts: saat, p_note: 'x' })).error?.message).toContain('başka bir görüşmesi')
    // Planlamadan yanıt veliye gider; geri çekilemez
    expect((await r.rpc('gorusme_istegi_kapat', { p_id: b.data, p_yanit: 'Sizi arayacağız.' })).error).toBeNull()
    expect((await veli.rpc('gorusme_istegi_geri_cek', { p_id: b.data })).error).not.toBeNull()
    const c = await iste(veli, { p_teacher: null })
    expect((await veli.rpc('gorusme_istegi_geri_cek', { p_id: c.data })).error).toBeNull()
    expect((await svc.from('notifications').select('id').eq('user_id', VELI).ilike('text', '%Sizi arayacağız.').gte('created_at', bugun)).data).toHaveLength(1)
  })

  test('yönetici rehber öğretmenin sınıfını seçer ve kaldırır', async ({ page }) => {
    await resetAdminMfa()
    await loginAdmin(page)
    await page.goto('/yonetim?sekme=siniflar')
    const kutu = page.getByTestId('rehber-sinif')
    const sec = kutu.getByLabel('7. sınıf')
    await sec.selectOption(rehber)
    await expect(page.getByText('7. sınıf kaydedildi')).toBeVisible()
    await expect.poll(async () => (await svc.from('rehber_sinif').select('profile_id').eq('school_id', OKUL).eq('grade', 7)).data).toEqual([{ profile_id: rehber }])
    await expect(sec).toBeEnabled()
    await sec.selectOption('')
    await expect.poll(async () => (await svc.from('rehber_sinif').select('profile_id').eq('school_id', OKUL).eq('grade', 7)).data).toEqual([])
  })
})
