// Etüt sınıfı (0120): boş saati olan öğrenciler seçilen sınıfa yazılır, o saatte boş havuz öğretmeni atanır; elle çıkarılan
// öğrenci yazılmaz; Akıllı Etüt / gruba etüt aynı saate öğrenci ya da öğretmen yazınca etüt sınıfından alınır.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
// Diğer testlerle çakışmasın: 7. Cumartesi
const TARIH = (() => {
  const d = new Date(Date.now() + 3 * 3600_000)
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) + 6 * 7)
  return d.toISOString().slice(0, 10)
})()

async function temizle() {
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('etut_sinifi_haric').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('etut_sinifi').delete().eq('school_id', SCHOOL).eq('kademe', 'ortaokul')
}
test.afterAll(temizle)

test('etüt sınıfı: ayar, otomatik öğrenci ve öğretmen, kayıt, elle çıkarma', async ({ page }) => {
  test.setTimeout(150_000)
  await temizle()
  const t = async (email: string) => (await svc.from('profiles').select('id, full_name').eq('email', email).single()).data!
  const murat = await t('matematik@buluskure.k12.tr')
  const esra = await t('fen@buluskure.k12.tr')
  const hakan = await t('turkce@buluskure.k12.tr')
  const ogr = (await svc.from('students').select('id, full_name, class_name, classes!inner(grade)').eq('school_id', SCHOOL).is('archived_at', null).gte('classes.grade', 5).lte('classes.grade', 8).order('full_name').limit(3)).data!
  expect(ogr.length).toBe(3)
  const saatler = [['09:00', '09:40'], ['09:50', '10:30'], ['10:40', '11:20'], ['11:30', '12:10'], ['12:20', '13:00']].map(([bas, bit]) => ({ bas, bit }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', saatler }).select('id').single()).data!
  const hucre = async (tp: { id: string; full_name: string }, ders: number, kim: number[], tur = 'etut') => {
    const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders, teacher_id: tp.id, teacher_name: tp.full_name, tur, konu: tur === 'etut' ? 'Konu tekrarı' : null, aciklama: tur === 'etut' ? null : 'İzinli' }).select('id').single()).data!
    if (kim.length) {
      const r = await svc.from('etut_ogrenciler').insert(kim.map((i) => ({ hucre_id: h.id, gun_id: gun.id, school_id: SCHOOL, ders, student_id: ogr[i]!.id, student_name: ogr[i]!.full_name, class_name: ogr[i]!.class_name })))
      if (r.error) throw r.error
    }
  }
  // ogr[1]: ilk etüdü 3. saatte → 1. ve 2. saatte etüt sınıfında; ogr[0], ogr[2]: yalnız 1. saat (sonrası yazılmaz)
  await hucre(murat, 1, [0])
  await hucre(murat, 3, [1])
  await hucre(esra, 1, [2])
  await hucre(hakan, 2, [], 'mesgul')

  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByLabel('Cumartesi').first().selectOption(TARIH)
  await expect(page.getByRole('button', { name: `${murat.full_name} 3. ders` })).toContainText('Konu tekrarı')
  await expect(page.getByTestId('es-satir')).toHaveCount(0)

  // Ayar: sınıf 11-A, havuz Esra + Hakan
  await page.getByTestId('es-ayar').click()
  await page.getByLabel('Etüt sınıfı', { exact: true }).fill('11-A')
  await page.getByRole('button', { name: esra.full_name, exact: true }).click()
  await page.getByRole('button', { name: hakan.full_name, exact: true }).click()
  await page.getByTestId('es-ayar-kaydet').click()

  const satir = page.getByTestId('es-satir')
  await expect(satir.getByRole('button', { name: 'Etüt sınıfı 1. ders' })).toContainText('1 öğrenci')
  // 1. saatte Esra'nın etüdü var → Hakan; 2. saatte Hakan izinli → Esra
  await expect(satir.getByRole('button', { name: 'Etüt sınıfı 1. ders' })).toContainText(hakan.full_name)
  await expect(satir.getByRole('button', { name: 'Etüt sınıfı 2. ders' })).toContainText(esra.full_name)
  await expect(satir.getByRole('button', { name: 'Etüt sınıfı 3. ders' })).toContainText('Boş öğrenci yok')
  await expect(page.getByRole('button', { name: `${hakan.full_name} 1. ders` })).toContainText('Etüt sınıfı · 11-A')
  await page.screenshot({ path: 'test-results/etut-sinifi.png', fullPage: true })

  await page.getByRole('button', { name: 'Kaydet' }).click()
  await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
  const es = async () =>
    (await svc.from('etut_hucreler').select('ders, teacher_name, salon, aciklama, etut_ogrenciler(student_id)').eq('gun_id', gun.id).like('aciklama', 'Etüt sınıfı (%').order('ders')).data!
  await expect.poll(async () => (await es()).map((h) => `${h.ders}|${h.teacher_name}|${h.salon}|${h.etut_ogrenciler.map((o) => o.student_id).join()}`)).toEqual([
    `1|${hakan.full_name}|11-A|${ogr[1]!.id}`,
    `2|${esra.full_name}|11-A|${ogr[1]!.id}`,
  ])
  // Kaydedilen hâliyle yeniden hesap aynı: kaydedilmemiş değişiklik görünmez
  await expect(page.getByRole('button', { name: 'Kaydet' })).toBeDisabled()

  // Saat ayrıntısı: öğrenciyi 1. saatten çıkar → yazılmaz, kayıtta hücre kalkar; 2. saat yerinde
  await satir.getByRole('button', { name: 'Etüt sınıfı 1. ders' }).click()
  await page.getByRole('button', { name: `${ogr[1]!.full_name} etüt sınıfından çıkar` }).click()
  await expect(page.getByText('Çıkarılanlar · 1')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(satir.getByRole('button', { name: 'Etüt sınıfı 1. ders' })).toContainText('Boş öğrenci yok')
  await page.getByRole('button', { name: 'Kaydet' }).click()
  await expect.poll(async () => (await es()).map((h) => h.ders)).toEqual([2])
})

test('sunucu yerleştirmesi etüt sınıfını engel saymaz: öğrenci ve öğretmen etüt sınıfından alınır', async () => {
  // Gruba etüt (Akıllı Etüt aktarımı da bunu kullanır): rehber oturumuyla
  const { createClient } = await import('@supabase/supabase-js')
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const giris = await c.auth.signInWithPassword({ email: DEMO.rehber[0], password: DEMO.rehber[1] })
  expect(giris.error).toBeNull()
  const gun = (await svc.from('etut_gunler').select('id, saatler').eq('school_id', SCHOOL).eq('tarih', TARIH).eq('kademe', 'ortaokul').single()).data!
  const es2 = (await svc.from('etut_hucreler').select('id, teacher_id, etut_ogrenciler(student_id)').eq('gun_id', gun.id).eq('ders', 2).like('aciklama', 'Etüt sınıfı (%').single()).data!
  const sid = es2.etut_ogrenciler[0]!.student_id
  const murat = (await svc.from('profiles').select('id').eq('email', 'matematik@buluskure.k12.tr').single()).data!
  // Öğrenci 2. saatte Murat Kaya'nın grubuna: etüt sınıfından çıkar, "çakışan" sayılmaz
  const r1 = await c.rpc('etut_grup_ekle', { p: { tarih: TARIH, kademe: 'ortaokul', ders: 2, teacher_id: murat.id, konu: 'Kesirler', saatler: gun.saatler, ogrenciler: [sid] } })
  expect(r1.error).toBeNull()
  expect(r1.data).toMatchObject({ eklenen: 1, cakisan: [] })
  const kalan = (await svc.from('etut_hucreler').select('id').eq('gun_id', gun.id).eq('ders', 2).like('aciklama', 'Etüt sınıfı (%')).data!
  expect(kalan).toEqual([]) // tek öğrencisi gidince boş hücre silindi
  // Öğretmen etüt sınıfındayken ona grup yazılırsa etüt sınıfı hücresi kalkar, grup ayrı hücrede açılır
  const ogr2 = (await svc.from('students').select('id').eq('school_id', SCHOOL).is('archived_at', null).neq('id', sid).limit(1).single()).data!
  const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders: 4, teacher_id: es2.teacher_id, teacher_name: 'Esra Demir', tur: 'etut', konu: 'Etüt sınıfı · Ders çalışma saati', aciklama: 'Etüt sınıfı (otomatik)', salon: '11-A' }).select('id').single()).data!
  await svc.from('etut_ogrenciler').insert({ hucre_id: h.id, gun_id: gun.id, school_id: SCHOOL, ders: 4, student_id: sid, student_name: 'x', class_name: null })
  const r2 = await c.rpc('etut_grup_ekle', { p: { tarih: TARIH, kademe: 'ortaokul', ders: 4, teacher_id: es2.teacher_id, konu: 'Kuvvet', saatler: gun.saatler, ogrenciler: [ogr2.id] } })
  expect(r2.error).toBeNull()
  expect(r2.data).toMatchObject({ eklenen: 1, birlesti: false })
  const d4 = (await svc.from('etut_hucreler').select('konu, aciklama, etut_ogrenciler(student_id)').eq('gun_id', gun.id).eq('ders', 4)).data!
  expect(d4).toEqual([{ konu: 'Kuvvet', aciklama: null, etut_ogrenciler: [{ student_id: ogr2.id }] }])
})
