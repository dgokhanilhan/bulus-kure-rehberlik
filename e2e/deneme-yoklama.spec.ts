// Cumartesi programında deneme (0121): takvimdeki deneme önerilir, programa eklenir; denemedeki öğrenciler çakışan etütlerden
// çıkar, 1. oturumun gözetmenine yoklama listesi yazılır; gözetmen değişince alınan yoklama korunur; takvimde tarih değişince uyarı.
// 0123: yoklamayı sınıfın bütün gözetmenleri alır (2. oturumun gözetmeni de listeyi görür), gözetmen olmayan öğretmen alamaz.
import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { DEMO, login, menu, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
// Diğer testlerle çakışmasın: 8. Cumartesi
const TARIH = (() => {
  const d = new Date(Date.now() + 3 * 3600_000)
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) + 7 * 7)
  return d.toISOString().slice(0, 10)
})()
/** PDF metni (MuPDF), boşluklar tek boşluğa indirilmiş */
async function pdfMetni(path: string) {
  // @ts-expect-error — saf JS
  const { default: mupdf } = await import('../public/engine/mupdf/mupdf.js')
  const doc = mupdf.Document.openDocument(new Uint8Array(readFileSync(path)), 'application/pdf')
  let t = ''
  for (let i = 0; i < doc.countPages(); i++) t += doc.loadPage(i).toStructuredText().asText() + '\n'
  return t.replace(/\s+/g, ' ')
}
const BASLIK = 'DNE2E Deneme LGS'
// Seçenek metni "Ad — dolu (…)" olabilir: ada göre seç
const sec = async (sel: import('@playwright/test').Locator, ad: string) => {
  await sel.selectOption((await sel.locator('option', { hasText: ad }).getAttribute('value'))!)
}

async function temizle() {
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('etut_denemeler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('calendar_events').delete().eq('school_id', SCHOOL).eq('title', BASLIK)
}
test.afterAll(temizle)

test('deneme: takvimden ekle, gözetmen, çakışan etüt, yoklama korunur, tarih değişikliği', async ({ page }) => {
  test.setTimeout(180_000)
  await temizle()
  const t = async (email: string) => (await svc.from('profiles').select('id, full_name').eq('email', email).single()).data!
  const murat = await t('matematik@buluskure.k12.tr')
  const esra = await t('fen@buluskure.k12.tr')
  const hakan = await t('turkce@buluskure.k12.tr')
  const sinif = (await svc.from('classes').select('id, name').eq('school_id', SCHOOL).eq('name', '8/A').single()).data!
  const ogr = (await svc.from('students').select('id, full_name, class_name').eq('class_id', sinif.id).is('archived_at', null).order('full_name')).data!
  expect(ogr.length).toBeGreaterThan(1)
  const baska = (await svc.from('students').select('id, full_name, class_name, classes!inner(name)').eq('school_id', SCHOOL).is('archived_at', null).eq('classes.name', '8/B').limit(1)).data!
  expect(baska.length).toBe(1)

  // Program: Murat 2. ders 8/A'dan iki öğrenci + 8/B'den biri; Esra 3. ders yalnız 8/A'dan biri (deneme saatinde → kalkar); Esra 5. ders 8/A (kalır)
  const saatler = [['09:00', '09:40'], ['09:50', '10:30'], ['10:40', '11:20'], ['11:30', '12:10'], ['12:20', '13:00']].map(([bas, bit]) => ({ bas, bit }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', saatler }).select('id').single()).data!
  const hucre = async (tp: { id: string; full_name: string }, ders: number, kim: { id: string; full_name: string; class_name: string | null }[], konu: string) => {
    const h = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders, teacher_id: tp.id, teacher_name: tp.full_name, tur: 'etut', konu }).select('id').single()).data!
    const r = await svc.from('etut_ogrenciler').insert(kim.map((s) => ({ hucre_id: h.id, gun_id: gun.id, school_id: SCHOOL, ders, student_id: s.id, student_name: s.full_name, class_name: s.class_name })))
    if (r.error) throw r.error
  }
  await hucre(murat, 2, [ogr[0]!, ogr[1]!, baska[0]!], 'Karma etüt')
  await hucre(esra, 3, [ogr[0]!], 'Tek kişilik')
  await hucre(esra, 5, [ogr[1]!], 'Öğleden sonra')
  const ev = (
    await svc
      .from('calendar_events')
      .insert({ school_id: SCHOOL, title: BASLIK, type: 'deneme', starts_on: TARIH, ends_on: TARIH, target: 'sinif', class_id: sinif.id, class_ids: [sinif.id] })
      .select('id')
      .single()
  ).data!

  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByLabel('Cumartesi').first().selectOption(TARIH)
  await expect(page.getByRole('button', { name: `${esra.full_name} 3. ders` })).toContainText('Tek kişilik')

  // Takvim önerisi → pencere ön dolu (ad, 8/A, LGS şablonu)
  const oneri = page.getByTestId('deneme-takvim')
  await expect(oneri).toContainText(BASLIK)
  await oneri.getByRole('button', { name: 'Programa ekle' }).click()
  await expect(page.getByLabel('Deneme adı')).toHaveValue(BASLIK)
  await expect(page.getByLabel('1. oturum adı')).toHaveValue('Sözel')
  await expect(page.getByLabel('2. oturum adı')).toHaveValue('Sayısal')
  // Okulun LGS düzeni: Sözel 09:30 · 75 dk, 30 dk ara, Sayısal 11:15 · 80 dk; bitiş süreden
  await expect(page.getByLabel('1. oturum başlangıç')).toHaveValue('09:30')
  await expect(page.getByLabel('1. oturum süresi (dakika)')).toHaveValue('75')
  await expect(page.getByLabel('2. oturum başlangıç')).toHaveValue('11:15')
  await expect(page.getByLabel('2. oturum süresi (dakika)')).toHaveValue('80')
  await expect(page.getByTestId('deneme-bitis-1')).toContainText('10:45')
  await expect(page.getByTestId('deneme-bitis-2')).toContainText('12:35')
  // Başlangıç 09:00: 2. oturum da 30 dk kayar (10:45–12:05) → Sözel 1–2, Sayısal 3–4. ders; 5. ders boş
  await page.getByLabel('1. oturum başlangıç').fill('09:00')
  await expect(page.getByLabel('2. oturum başlangıç')).toHaveValue('10:45')
  await expect(page.getByTestId('deneme-bitis-1')).toContainText('10:15')
  await expect(page.getByTestId('deneme-bitis-2')).toContainText('12:05')
  await expect(page.getByTestId('deneme-oturum-2')).toContainText('3–4. ders ile çakışır')
  // Esra'nın 3. ders etüdü denemeyle kalkacağı için gözetmen olabilir; Murat'ın 2. ders etüdü de kısmen kalkar ama hâlâ 8/B öğrencisi var → dolu
  const gz1 = page.getByLabel('1. oturum 8/A gözetmeni')
  await expect(gz1.locator('option', { hasText: murat.full_name })).toContainText('dolu')
  await sec(gz1, hakan.full_name)
  await sec(page.getByLabel('2. oturum 8/A gözetmeni'), esra.full_name)
  await page.getByTestId('deneme-kaydet').click()

  const satir = page.getByTestId('deneme-satir')
  await expect(satir).toContainText(BASLIK)
  await expect(satir).toContainText(`8/A → ${hakan.full_name}`)
  await expect(page.getByTestId('deneme-takvim')).toHaveCount(0)
  const ykKutu = page.getByRole('button', { name: `${hakan.full_name} 1. ders` })
  await expect(ykKutu).toContainText('GÖZETMEN · Sözel (09:00–10:15) · 8/A')
  await expect(ykKutu).toContainText(`Yoklama · ${ogr.length} öğrenci`)
  await expect(ykKutu).not.toContainText('Deneme yoklaması')
  await expect(page.getByRole('button', { name: `${esra.full_name} 3. ders` })).toContainText('GÖZETMEN · Sayısal (10:45–12:05) · 8/A')
  await expect(page.getByRole('button', { name: `${murat.full_name} 2. ders` })).toContainText('1 öğrenci')
  await expect(page.getByText(/Denemeyle çakışan 2 etütten/)).toBeVisible()
  await page.screenshot({ path: 'test-results/deneme-yoklama.png', fullPage: true })

  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
  const hucreler = async () =>
    (await svc.from('etut_hucreler').select('id, ders, tur, teacher_name, konu, salon, aciklama, etut_ogrenciler(student_id, yoklama)').eq('gun_id', gun.id).order('ders')).data!
  await expect
    .poll(async () => (await hucreler()).map((h) => `${h.ders}|${h.tur}|${h.teacher_name}|${h.aciklama ?? h.konu}|${h.etut_ogrenciler.length}`).sort())
    .toEqual([
      `1|etut|${hakan.full_name}|Deneme yoklaması (09:00–12:05)|${ogr.length}`,
      `2|etut|${murat.full_name}|Karma etüt|1`,
      `2|mesgul|${hakan.full_name}|GÖZETMEN · Sözel (09:00–10:15)|0`,
      `3|mesgul|${esra.full_name}|GÖZETMEN · Sayısal (10:45–12:05)|0`,
      `4|mesgul|${esra.full_name}|GÖZETMEN · Sayısal (10:45–12:05)|0`,
      `5|etut|${esra.full_name}|Öğleden sonra|1`,
    ])
  await expect(page.getByRole('button', { name: 'Kaydet', exact: true })).toBeDisabled()
  // Dört PDF biçiminde de gözetmenin gireceği sınıf yazar (Sözel ve Sayısal)
  for (const [ad, ek] of [
    ['Klasik tablo', 'klasik'],
    ['Büyük yazılı tablo', 'tablo'],
    ['Özet ve öğretmen sayfaları', 'ogretmen'],
    ['Telefon sayfaları', 'telefon'],
  ] as const) {
    await page.getByRole('button', { name: 'PDF indir / yazdır' }).click()
    const pencere = page.getByRole('dialog', { name: 'PDF indir' })
    const dl = page.waitForEvent('download')
    await pencere.getByRole('button', { name: new RegExp(`^${ad}`) }).click()
    const yol = `test-results/deneme-gozetmen-${ek}.pdf`
    await (await dl).saveAs(yol)
    await expect(pencere).toBeHidden()
    const metin = await pdfMetni(yol)
    expect(metin, ad).toContain('GÖZETMEN · Sözel (09:00–10:15) · 8/A')
    expect(metin, ad).toContain('GÖZETMEN · Sayısal (10:45–12:05) · 8/A')
  }
  const dn = (await svc.from('etut_denemeler').select('takvim_id, class_ids, oturumlar').eq('tarih', TARIH).single()).data!
  expect(dn.takvim_id).toBe(ev.id)
  expect(dn.class_ids).toEqual([sinif.id])

  // 0123: yoklamayı bütün gözetmenler alır. Program yayında: 2. oturumun gözetmeni (Esra) listeyi okur ve yetkisi var
  // (gün gelmediği için tarih kuralına takılır); gözetmen olmayan Murat yetki hatası alır ve öğrencileri göremez.
  const yk = (await hucreler()).find((h) => h.ders === 1)!
  await svc.from('etut_gunler').update({ durum: 'yayinda' }).eq('id', gun.id)
  const oturum = async (email: string, sifre: string) => {
    const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
    const r = await c.auth.signInWithPassword({ email, password: sifre })
    if (r.error) throw r.error
    return c
  }
  const esraC = await oturum('fen@buluskure.k12.tr', 'Fen12345!')
  const muratC = await oturum(...DEMO.matematik)
  const ids = async (c: typeof esraC) => ((await c.rpc('etut_deneme_gozetmen_hucreleri')).data as string[]) ?? []
  expect(await ids(esraC)).toContain(yk.id)
  expect(await ids(muratC)).not.toContain(yk.id)
  const ogrSayisi = async (c: typeof esraC) => (await c.from('etut_ogrenciler').select('student_id').eq('hucre_id', yk.id)).data?.length ?? 0
  expect(await ogrSayisi(esraC)).toBe(ogr.length)
  const yoklaHata = async (c: typeof esraC) => (await c.rpc('etut_yoklama', { p_hucre: yk.id, p_ogrenci: ogr[0]!.id, p_durum: 'geldi' })).error?.message ?? ''
  expect(await yoklaHata(esraC)).toContain('etüt günü')
  expect(await yoklaHata(muratC)).toContain('denemenin gözetmeni')
  await svc.from('etut_gunler').update({ durum: 'taslak' }).eq('id', gun.id)

  // Yoklama alındı (gözetmen) → gözetmen değişir → yoklama korunur
  await svc.from('etut_ogrenciler').update({ yoklama: 'gelmedi' }).eq('hucre_id', yk.id).eq('student_id', ogr[0]!.id)
  await satir.getByRole('button', { name: `Deneme ${BASLIK} Sözel` }).click()
  await sec(page.getByLabel('1. oturum 8/A gözetmeni'), murat.full_name)
  await expect(page.getByText(/Gözetmenlik yazılamaz/)).toBeVisible()
  await sec(page.getByLabel('1. oturum 8/A gözetmeni'), esra.full_name)
  await page.getByTestId('deneme-kaydet').click()
  await expect(page.getByRole('button', { name: `${esra.full_name} 1. ders` })).toContainText('GÖZETMEN · Sözel (09:00–10:15) · 8/A')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect
    .poll(async () => {
      const h = (await hucreler()).find((x) => x.ders === 1 && x.tur === 'etut')!
      return `${h.teacher_name}|${h.etut_ogrenciler.find((o) => o.student_id === ogr[0]!.id)?.yoklama}`
    })
    .toBe(`${esra.full_name}|gelmedi`)

  // Takvimde tarih değişti → uyarı; "Burada kalsın" bağı koparır
  const sonraki = new Date(`${TARIH}T12:00:00Z`)
  sonraki.setUTCDate(sonraki.getUTCDate() + 7)
  const yeni = sonraki.toISOString().slice(0, 10)
  await svc.from('calendar_events').update({ starts_on: yeni, ends_on: yeni }).eq('id', ev.id)
  await page.reload()
  await page.getByLabel('Cumartesi').first().selectOption(TARIH)
  const tasindi = page.getByTestId('deneme-tasindi')
  await expect(tasindi).toContainText('taşındı')
  await tasindi.getByRole('button', { name: 'Burada kalsın' }).click()
  await expect(tasindi).toHaveCount(0)
  expect((await svc.from('etut_denemeler').select('takvim_id').eq('tarih', TARIH).single()).data!.takvim_id).toBeNull()

  // Elle kaldır → "Kaydet"te deneme hücreleri kalkar
  await page.getByTestId('deneme-satir').getByRole('button', { name: `Deneme ${BASLIK} Sözel` }).click()
  await page.getByRole('button', { name: 'Denemeyi kaldır' }).click()
  await page.getByRole('button', { name: 'Evet, denemeyi kaldır' }).click()
  await expect(page.getByTestId('deneme-satir')).toHaveCount(0)
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect.poll(async () => (await hucreler()).filter((h) => (h.aciklama ?? '').startsWith('Deneme') || (h.konu ?? '').startsWith('Deneme')).length).toBe(0)
})

test('gözetmen denemenin ilk dersinde başka sınıftaysa yoklama listesi sonraki boş dersine yazılır ve onu görür', async ({ page }) => {
  await temizle()
  const fen = (await svc.from('profiles').select('id, full_name').eq('email', 'fen@buluskure.k12.tr').single()).data!
  const siniflar = (await svc.from('classes').select('id, name').eq('school_id', SCHOOL).in('name', ['8/A', '8/B'])).data!
  const [a, b] = ['8/A', '8/B'].map((n) => siniflar.find((c) => c.name === n)!)
  const ogrA = (await svc.from('students').select('id').eq('class_id', a!.id).is('archived_at', null)).data!
  const ogrB = (await svc.from('students').select('id, full_name, class_name').eq('class_id', b!.id).is('archived_at', null).limit(1)).data![0]!
  const saatler = [['09:20', '10:00'], ['10:10', '10:50'], ['11:00', '11:40'], ['11:50', '12:30'], ['12:40', '13:20']].map(([bas, bit]) => ({ bas, bit }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', saatler }).select('id').single()).data!
  const h2 = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders: 2, teacher_id: fen.id, teacher_name: fen.full_name, tur: 'etut', konu: 'Yazılı Çalışması' }).select('id').single()).data!
  await svc.from('etut_ogrenciler').insert({ hucre_id: h2.id, gun_id: gun.id, school_id: SCHOOL, ders: 2, student_id: ogrB.id, student_name: ogrB.full_name, class_name: ogrB.class_name })
  const dn = await svc.from('etut_denemeler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', ad: BASLIK, class_ids: [a!.id], oturumlar: [{ ad: 'TYT', bas: '10:15', sure: 165, gozetmen: { [a!.id]: fen.id } }] })
  expect(dn.error).toBeNull()

  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByLabel('Cumartesi').first().selectOption(TARIH)
  await expect(page.getByRole('button', { name: `${fen.full_name} 2. ders` })).toContainText('Yazılı Çalışması')
  const liste = page.getByRole('button', { name: `${fen.full_name} 3. ders` })
  await expect(liste).toContainText('GÖZETMEN · TYT (10:15–13:00) · 8/A')
  await expect(liste).toContainText(`Yoklama · ${ogrA.length} öğrenci`)
  await page.screenshot({ path: 'test-results/deneme-liste-3.png' })
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByText('Taslak kaydedildi')).toBeVisible()
  await svc.from('etut_gunler').update({ durum: 'yayinda' }).eq('id', gun.id)

  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  await c.auth.signInWithPassword({ email: 'fen@buluskure.k12.tr', password: 'Fen12345!' })
  const yk = (await c.from('etut_hucreler').select('id, ders, etut_ogrenciler(student_id)').eq('gun_id', gun.id).like('aciklama', 'Deneme yoklaması%')).data!
  expect(yk.map((x) => [x.ders, x.etut_ogrenciler.length])).toEqual([[3, ogrA.length]])
  // Yetkisi var; yalnız gün gelmediği için reddedilir
  expect((await c.rpc('etut_yoklama', { p_hucre: yk[0]!.id, p_ogrenci: ogrA[0]!.id, p_durum: 'geldi' })).error?.message).toContain('etüt günü')
})
