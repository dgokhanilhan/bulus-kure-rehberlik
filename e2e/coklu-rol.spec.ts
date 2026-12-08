// Çoklu rol (0020): yönetici öğretmene veli rolü ekler; iki rollü hesap girişte rolünü seçer, çıkış yapmadan rol değiştirir.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { DEMO, expectNotification, login, loginAdmin, logout, menu, resetAdminMfa, service, shot } from './helpers'

async function axe(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([])
}
const svc = service()
const stamp = Date.now() % 100000
const T = { name: `Deniz Çiftrol ${stamp}`, email: `e2e-ciftrol-${stamp}@ornek.com`, pass: 'Ciftrol123!', id: '' }
const TEACHER_MENU = ['Ana sayfa', 'Öğrenciler', /^Öğretmenler Odası/, 'Ödevler', 'Takvim', 'Nöbet Takip', 'Raporlar', 'Sınıflar', 'Etüt', 'Duyurular', /^İletişim/]
const FAMILY_MENU = ['Ana sayfa', 'LGS özeti', 'Ödevler', 'Okul', 'Raporlar', 'Takvim', 'Etüt', 'Duyurular', /^İletişim/]
const role = (page: Page) => page.getByRole('button', { name: /^Profil:/ })

test.describe.serial('Çoklu rol', () => {
  test.setTimeout(120_000)
  test.beforeAll(async () => {
    await resetAdminMfa()
    const { data, error } = await svc.auth.admin.createUser({
      email: T.email, password: T.pass, email_confirm: true,
      user_metadata: { school: 'bulus-kure', consent_version: 'v1', acik_riza_version: 'ACIK-RIZA-1.0', full_name: T.name, role: 'ogretmen', branch: 'Fizik' },
    })
    if (error) throw error
    T.id = data.user.id
    await svc.from('profiles').update({ status: 'approved' }).eq('id', T.id)
  })
  test.afterAll(async () => {
    await svc.from('calendar_events').delete().eq('created_by', T.id)
    if (T.id) await svc.auth.admin.deleteUser(T.id)
  })

  test('yönetici öğretmene veli rolü ekler (öğrenci + yakınlık)', async ({ page }) => {
    await loginAdmin(page)
    await page.goto('/yonetim?sekme=ogretmenler')
    await page.getByRole('button', { name: `${T.name} düzenle` }).click()
    const dlg = page.getByRole('dialog', { name: /bilgilerini düzenle/ })
    const roles = dlg.getByRole('region', { name: 'Roller' })
    await expect(roles).toContainText('✓ Öğretmen')
    await roles.getByRole('button', { name: 'Veli rolü ekle' }).click()
    const add = page.getByRole('dialog', { name: 'Veli rolü ekle' })
    await add.getByLabel('1. öğrenci', { exact: true }).selectOption({ label: 'Kerem Aydın · 8/B' })
    await add.getByLabel('1. öğrenci yakınlık').selectOption('Baba')
    await axe(page, 'rol ekle')
    await shot(page, 'r1-rol-ekle')
    await add.getByRole('button', { name: 'Rolü ekle' }).click()
    await expect(page.getByText(`${T.name}: Veli rolü eklendi`)).toBeVisible()
    await expect(roles).toContainText('✓ Veli')
    await expect(roles).toContainText('Kerem Aydın · 8/B · Baba')
    // Bağlantı varken veli rolü kaldırılamaz: açık uyarı
    await roles.getByRole('button', { name: 'Veli rolünü kaldır' }).click()
    await expect(roles.getByRole('alert')).toContainText('önce 1 öğrenciyle veli bağlantısını kaldır')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('teacher-row').filter({ hasText: T.name })).toContainText('+ Veli')
    await logout(page)
  })

  test('iki rollü hesap: girişte rol seçimi, rol değiştirme, yenileme ve çıkış', async ({ page }) => {
    await login(page, T.email, T.pass)
    await expect(page.getByRole('heading', { name: 'Nasıl devam etmek istersiniz?' })).toBeVisible()
    await axe(page, 'rol seçimi')
    await shot(page, 'r2-rol-secimi')
    await page.getByRole('button', { name: 'Öğretmen olarak devam et' }).click()
    await expect(menu(page)).toHaveText(TEACHER_MENU)
    await expect(role(page)).toContainText('Branş öğretmeni')
    await svc.from('notifications').insert({user_id:T.id,type:'nobet',text:'Çift rol nöbet hatırlatması',link:{page:'nobet-takip'}})
    await page.reload()
    await expectNotification(page,'Çift rol nöbet hatırlatması')
    await page.getByRole('button',{name:/^Bildirimler/}).click()
    await page.getByRole('dialog',{name:'Bildirimler'}).getByText('Çift rol nöbet hatırlatması').click()
    await expect(page.getByRole('heading',{name:'Nöbet Takip',exact:true})).toBeVisible()

    const cls = (await svc.from('classes').select('id,name').in('name',['8/A','8/B'])).data!
    const school = (await svc.from('profiles').select('school_id').eq('id',T.id).single()).data!.school_id
    const day = new Date(Date.now()+3*3600_000).toISOString().slice(0,10)
    const inserted = await svc.from('calendar_events').insert(cls.map(c => ({school_id:school,created_by:T.id,title:`Rol denemesi ${c.name}`,type:'deneme',target:'sinif',class_id:c.id,class_ids:[c.id],audience:['veli','ogrenci'],starts_on:day,ends_on:day}))).select('id,title')
    expect(inserted.error).toBeNull()
    await page.goto('/takvim')
    await expect(page.getByTestId('upcoming').filter({hasText:'Rol denemesi 8/A'})).toBeVisible()
    await expect(page.getByTestId('upcoming').filter({hasText:'Rol denemesi 8/B'})).toBeVisible()

    // Yenileme: seçim korunur
    await page.reload()
    await expect(menu(page)).toHaveText(TEACHER_MENU)

    // Çıkış yapmadan veliye geç
    await role(page).click()
    await shot(page, 'r3-rol-degistir-menu')
    await page.getByRole('menuitem', { name: 'Rol değiştir: Veli olarak devam et' }).click()
    await expect(menu(page)).toHaveText(FAMILY_MENU)
    await expect(role(page)).toContainText('Veli')
    await expect(page).toHaveURL(/\/panel$/)
    await page.getByRole('button',{name:/^Bildirimler/}).click()
    await expect(page.getByRole('dialog',{name:'Bildirimler'}).getByText('Çift rol nöbet hatırlatması')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.goto('/takvim')
    await expect(page.getByTestId('upcoming').filter({hasText:'Rol denemesi 8/B'})).toBeVisible()
    await expect(page.getByTestId('upcoming').filter({hasText:'Rol denemesi 8/A'})).toHaveCount(0)
    const forbidden = inserted.data!.find(e => e.title === 'Rol denemesi 8/A')!
    await page.goto(`/takvim?etkinlik=${forbidden.id}`)
    await expect(page.getByRole('dialog',{name:'Rol denemesi 8/A',exact:true})).toHaveCount(0)
    // Takvim görünmeyen etkinliğin bağlantısını temizleyene kadar bekle; yoksa temizlik Okul geçişini geri alır
    await expect(page).toHaveURL(/\/takvim$/)
    await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Okul', exact: true }).click()
    await expect(page.getByRole('heading', { name: "Kerem'in okul günü" })).toBeVisible() // yalnız kendi çocuğu
    await page.reload()
    await expect(menu(page)).toHaveText(FAMILY_MENU)

    // Veliden öğretmene geri
    await role(page).click()
    await page.getByRole('menuitem', { name: 'Rol değiştir: Öğretmen olarak devam et' }).click()
    await expect(menu(page)).toHaveText(TEACHER_MENU)

    // Çıkış seçimi temizler: yeni girişte yine sorulur
    await expectNotification(page,'Çift rol nöbet hatırlatması')
    await logout(page)
    await login(page, T.email, T.pass)
    await expect(page.getByRole('heading', { name: 'Nasıl devam etmek istersiniz?' })).toBeVisible()
    await page.getByRole('button', { name: 'Veli olarak devam et' }).click()
    await expect(menu(page)).toHaveText(FAMILY_MENU)
    await logout(page)
  })

  test('tarayıcıdaki rol kaydı değiştirilerek rol kazanılamaz', async ({ page }) => {
    // Tek rollü veli kendine "öğretmen" seçimi yazsa da veli ekranında kalır
    await login(page, ...DEMO.veli)
    await expect(menu(page)).toHaveText(FAMILY_MENU)
    const uid = (await svc.from('profiles').select('id').eq('email', DEMO.veli[0]).single()).data!.id
    await page.evaluate((u) => localStorage.setItem('bk.rol', JSON.stringify({ uid: u, role: 'ogretmen' })), uid)
    await page.reload()
    await expect(menu(page)).toHaveText(FAMILY_MENU)
    await expect(page.getByRole('menuitem', { name: /Rol değiştir/ })).toHaveCount(0)
    await page.goto('/ogrenciler')
    await expect(page).toHaveURL(/\/panel$/)
    await logout(page)
  })
})
