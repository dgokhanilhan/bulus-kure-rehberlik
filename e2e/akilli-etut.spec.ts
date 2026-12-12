// Akıllı Etüt (0113): kademe denemelerinden ortak eksik → grup önerisi → öğretmen/saat → programa aktarım (+ ısınma ödevi).
// Branş öğretmeni yalnız "Ortak eksikler"i salt okunur görür. Veri: geçici 7/Q sınıfı, 14 örnek öğrenci, PDF konu analizli 2 deneme.
import { test, expect } from '@playwright/test'
import { DEMO, login, menu, service } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
const ids = { cls: '', exams: [] as string[], students: [] as string[] }

test.beforeAll(async () => {
  const eski = (await svc.from('classes').select('id').eq('school_id', SCHOOL).eq('grade', 7).eq('section', 'Q').maybeSingle()).data
  if (eski) {
    await svc.from('students').delete().eq('class_id', eski.id)
    await svc.from('classes').delete().eq('id', eski.id)
  }
  await svc.from('exams').delete().like('name', 'AKE2E %')
  ids.cls = (await svc.from('classes').insert({ school_id: SCHOOL, grade: 7, section: 'Q' }).select('id').single()).data!.id
  for (const [i, tarih] of ['2026-11-01', '2026-11-22'].entries()) {
    const e = await svc.from('exams').insert({ school_id: SCHOOL, name: `AKE2E Deneme ${i + 1}`, exam_type: 'GENEL', grade: 7, exam_date: tarih, status: 'yayinda', published_at: new Date().toISOString() }).select('id').single()
    if (e.error) throw e.error
    ids.exams.push(e.data.id)
  }
  for (let i = 1; i <= 14; i++) {
    const s = await svc.from('students').insert({ school_id: SCHOOL, full_name: `Etüt Örnek ${i}`, class_name: '7/Q', school_no: `E${i}` }).select('id').single()
    if (s.error) throw s.error
    ids.students.push(s.data.id)
    // 1–6: Üslü ifadelerde zorlanır (6/14 → grup); 8–14: Hücrede zorlanır (7/14 → grup)
    const t = [
      { section: 'MAT', title: 'Üslü ifadeler', n: 4, ...(i <= 6 ? { d: 1, y: 2, b: 1 } : { d: 4, y: 0, b: 0 }) },
      { section: 'MAT', title: 'Cebirsel ifadeler', n: 3, d: 3, y: 0, b: 0 },
      { section: 'FEN', title: 'Hücre ve bölünmeler', n: 4, ...(i >= 8 ? { d: 1, y: 3, b: 0 } : { d: 4, y: 0, b: 0 }) },
    ]
    const sub: Record<string, { d: number; y: number; b: number; net: number }> = {}
    for (const x of t) {
      const o = (sub[x.section] ??= { d: 0, y: 0, b: 0, net: 0 })
      o.d += x.d; o.y += x.y; o.b += x.b; o.net = o.d - o.y / 3
    }
    const r = await svc.from('exam_results').insert(ids.exams.map((exam_id) => ({ exam_id, student_id: s.data.id, score: 300, total_net: 5, success_pct: 50, subjects: sub, outcomes_ok: false, source: { topics: t } })))
    if (r.error) throw r.error
  }
})

test.afterAll(async () => {
  const planlar = (await svc.from('etut_planlari').select('id, tarih, gruplar').eq('grade', 7)).data ?? []
  const hucre = planlar.flatMap((p) => (p.gruplar as { hucre_id?: string }[]).map((g) => g.hucre_id).filter(Boolean)) as string[]
  if (hucre.length) await svc.from('etut_hucreler').delete().in('id', hucre)
  await svc.from('etut_planlari').delete().eq('grade', 7)
  await svc.from('tasks').delete().in('student_id', ids.students)
  if (ids.exams.length) await svc.from('exams').delete().in('id', ids.exams)
  if (ids.students.length) await svc.from('students').delete().in('id', ids.students)
  if (ids.cls) await svc.from('classes').delete().eq('id', ids.cls)
})

test('rehber: ortak eksikler, grup önerisi ve programa aktarım', async ({ page }) => {
  test.setTimeout(150_000)
  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Akıllı Etüt' }).click()
  const ak = page.getByTestId('akilli-etut')
  await ak.getByRole('button', { name: '7. sınıf' }).click()
  const eksik = ak.getByRole('region', { name: 'Ortak eksikler' })
  await expect(eksik).toContainText('Matematik')
  await expect(eksik).toContainText('Fen Bilimleri')
  const hucre = eksik.getByRole('button', { name: /Hücre ve bölünmeler/ })
  await expect(hucre).toContainText('7/14 öğrenci')
  await expect(hucre).toContainText('grup önerilir')
  // Üniteye dokununca zorlanan öğrenciler açılır
  await hucre.click()
  await expect(eksik).toContainText('Etüt Örnek 8')
  await expect(eksik).toContainText(/2 denemede \d+ sorudan \d+ tanesi yanlış\/boş/)
  // Etiketleyici dil ve sıralama yok
  await expect(ak).not.toContainText(/başarısız|yetersiz|sıralama:/i)

  await ak.getByTestId('akilli-oner').click()
  const grup = ak.getByRole('article', { name: /^Mat-A grubu/ })
  await expect(grup).toHaveCount(1)
  await expect(grup).toContainText('6/16')
  await expect(grup.getByLabel('Öğretmen')).not.toHaveValue('') // branşı eşleşen öğretmen önerilir
  // Ders saati öneride otomatik dolu gelir; öğrenci çakışması yok
  for (const a of await ak.getByTestId('akilli-grup').all()) await expect(a.getByLabel('Ders saati')).not.toHaveValue('')
  await expect(ak).not.toContainText(/hem .* hem .* grubunda/)
  await grup.getByLabel('Ders saati').selectOption({ index: 2 })
  await grup.getByLabel('Isınma ödevi').selectOption('10')
  await page.screenshot({ path: 'test-results/akilli-etut-gruplar.png', fullPage: true })
  // Grubu böl: aynı ünite, daha az öğrenciyle iki grup (en çok zorlananlar ilkinde)
  await ak.getByRole('article', { name: /^Fen-A grubu/ }).getByRole('button', { name: 'Grubu böl' }).click()
  await expect(page.getByText(/Fen-A ikiye bölündü: 4 \+ 3 öğrenci/)).toBeVisible()
  await expect(ak.getByRole('article', { name: /^Fen-A grubu/ })).toContainText('4/16')
  await expect(ak.getByRole('article', { name: /^Fen-A-2 grubu/ })).toContainText('3/16')
  await expect(ak.getByRole('article', { name: /^Fen-A-2 grubu/ })).toContainText('Hücre ve bölünmeler')
  // Fen gruplarını kaldır: yalnız matematik aktarılır
  await ak.getByRole('article', { name: /^Fen-A-2 grubu/ }).getByRole('button', { name: 'Grubu kaldır' }).click()
  await ak.getByRole('article', { name: /^Fen-A grubu/ }).getByRole('button', { name: 'Grubu kaldır' }).click()
  await ak.getByLabel('Cumartesi').selectOption({ index: 7 })
  const tarih = await ak.getByLabel('Cumartesi').inputValue()
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', tarih)

  await ak.getByTestId('akilli-aktar').click()
  const dlg = page.getByRole('dialog', { name: 'Programa aktar' })
  await expect(dlg).toContainText('1 grup (6 öğrenci)')
  await dlg.getByRole('button', { name: 'Aktar' }).click()
  await expect(page.getByText(/1 grup, 6 öğrenci .* programına eklendi; 6 ısınma ödevi verildi/)).toBeVisible()

  const plan = (await svc.from('etut_planlari').select('durum, gruplar').eq('grade', 7).eq('durum', 'aktarildi').single()).data!
  const hid = (plan.gruplar as { hucre_id?: string }[]).find((g) => g.hucre_id)!.hucre_id!
  const h = (await svc.from('etut_hucreler').select('konu, ders').eq('id', hid).single()).data!
  expect(h.konu).toBe('7. sınıflar · Pekiştirme · Üslü ifadeler')
  expect(h.ders).toBe(2)
  expect((await svc.from('etut_ogrenciler').select('student_id').eq('hucre_id', hid)).data).toHaveLength(6)
  expect((await svc.from('tasks').select('topic').in('student_id', ids.students).like('topic', 'Isınma%')).data).toHaveLength(6)

  // Geçmiş plan ve etki bölümü görünür (sonraki deneme yok → bekleniyor)
  await expect(ak.getByRole('region', { name: 'Geçmiş planlar ve etki' })).toContainText('sonraki deneme bekleniyor')
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', tarih)
})

test('işlenen konu sıradan düşer; sabit dersler düğmeyle programa eklenir, saatler kayar, dönen ders boş saate oturur', async ({ page }) => {
  test.setTimeout(150_000)
  const ogretmen = (await svc.from('profiles').select('id').eq('email', DEMO.matematik[0]).single()).data!
  // Son denemeden (22 Kasım) sonra Üslü ifadeler etüdü yazılmış: 1–6 bu ünitede işlendi sayılır (gelip gelmediğine bakılmaz)
  const gecmis = '2026-12-05'
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', gecmis).eq('kademe', 'ortaokul')
  const saatler = [['09:00', '09:40'], ['09:50', '10:30'], ['10:40', '11:20'], ['11:30', '12:10'], ['12:20', '13:00']].map(([bas, bit]) => ({ bas, bit }))
  const gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: gecmis, kademe: 'ortaokul', saatler }).select('id').single()).data!
  const hucre = (await svc.from('etut_hucreler').insert({ gun_id: gun.id, school_id: SCHOOL, ders: 2, teacher_id: ogretmen.id, teacher_name: 'E2E Öğretmen', tur: 'etut', konu: '7. sınıflar · Pekiştirme · Üslü ifadeler' }).select('id').single()).data!
  const ogrenciler = ids.students.slice(0, 6).map((id) => ({ id, kaynak: 'oneri', once: 0.75 }))
  // Programdaki etüdün öğrencileri (biri gelmedi: yine işlendi sayılır)
  const ogrAd = (await svc.from('students').select('id, full_name').in('id', ids.students.slice(0, 6))).data!
  const yaz = await svc.from('etut_ogrenciler').insert(
    ogrAd.map((o, i) => ({ hucre_id: hucre.id, gun_id: gun.id, school_id: SCHOOL, ders: 2, student_id: o.id, student_name: o.full_name, yoklama: i ? 'geldi' : 'gelmedi' })),
  )
  if (yaz.error) throw yaz.error
  // Önceki testte aktarılan plan (durum yalnız aktarımla "aktarıldı" olur) bu geçmiş etüde taşınır.
  // Program yeniden kaydedilmiş gibi plandaki hücre kimliği eski: etüt aynı gün, öğretmen ve konudan bulunur.
  const pl = (await svc.from('etut_planlari').select('id').eq('grade', 7).eq('durum', 'aktarildi').single()).data!
  const g = { id: 'MAT-0', ad: 'Mat-A', ders: 'MAT', ders_kodu: 'MAT', unite: 'Üslü ifadeler', uniteler: ['Üslü ifadeler'], karma: false, teacher_id: ogretmen.id, ders_saati: 2, salon: '', isinma_soru: 0, ogrenciler, yedek: [], karsi: [], neden: '', hucre_id: '00000000-0000-4000-8000-000000000001' }
  const up = await svc.from('etut_planlari').update({ tarih: gecmis, gruplar: [g] }).eq('id', pl.id)
  if (up.error) throw up.error
  const grp = (await svc.from('etut_gruplari').insert({ school_id: SCHOOL, kademe: 'ortaokul', ad: 'AKE2E Grup', ogrenciler: ids.students.slice(7, 10) }).select('id').single()).data!

  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Akıllı Etüt' }).click()
  const ak = page.getByTestId('akilli-etut')
  await ak.getByRole('button', { name: '7. sınıf' }).click()
  await ak.getByTestId('akilli-oner').click()
  await expect(ak.getByTestId('islenen-not')).toContainText('işlenen 1 ünitedeki')
  await expect(ak.getByTestId('islenen-not')).toContainText('kapanan eksik geri gelmez')
  await expect(ak.getByRole('article', { name: /^Mat-/ })).toHaveCount(0)
  await expect(ak.getByRole('article', { name: /^Fen-A grubu/ })).toHaveCount(1)

  // Sabit ders: AKE2E Grup'a her hafta 3. derste Türkçe
  const sabit = ak.getByTestId('sabit-dersler')
  await sabit.locator('summary').click()
  await sabit.getByRole('button', { name: 'Sabit ders ekle' }).click()
  await sabit.getByLabel('Sabit ders adı').fill('Türkçe')
  await sabit.getByLabel('Kimlere').selectOption({ label: 'AKE2E Grup (3 öğrenci)' })
  await sabit.getByLabel('Sabit ders öğretmeni').selectOption(ogretmen.id)
  await sabit.getByLabel('Sabit ders saati').selectOption('3')
  await sabit.getByRole('button', { name: 'Kaydet' }).click()
  await expect(page.getByText('Sabit ders kaydedildi')).toBeVisible()
  await expect(sabit).toContainText('3. ders · Türkçe')
  // Haftalık sırayla dönen ders (Din / İngilizce gibi): bu hafta AKE2E Grup'a; 3. ders dolu olduğu için boş saate geçer
  const tur = (await svc.from('etut_sabit_dersler').select('baslangic').eq('school_id', SCHOOL).eq('ad', 'Türkçe').eq('grade', 7).single()).data!
  const grp2 = (await svc.from('etut_gruplari').insert({ school_id: SCHOOL, kademe: 'ortaokul', ad: 'AKE2E Grup 2', ogrenciler: ids.students.slice(10, 12) }).select('id').single()).data!
  const s = await svc.from('etut_sabit_dersler').insert({ school_id: SCHOOL, kademe: 'ortaokul', grade: 7, ad: 'İngilizce', hedef: 'grup', grup_ids: [grp.id, grp2.id], teacher_ids: [ogretmen.id], ders_saati: 3, baslangic: tur.baslangic })
  if (s.error) throw s.error
  await page.reload()
  await page.getByRole('button', { name: 'Akıllı Etüt' }).click()
  await ak.getByRole('button', { name: '7. sınıf' }).click()
  await ak.getByLabel('Cumartesi').selectOption({ index: 6 })
  const tarih = await ak.getByLabel('Cumartesi').inputValue()
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', tarih)
  const kart = ak.getByTestId('sabit-program')
  // 6 hafta sonra saatler 1 ders kaymış gelir (her hafta aynı saat olmasın); okla geri alınabilir
  await expect(kart).toContainText('Saatler 1 ders kaydırıldı')
  await kart.getByRole('button', { name: 'Saatleri bir ders öne al' }).click()
  await expect(kart).toContainText('Saatler ilk haftadaki gibi')
  await kart.getByTestId('sabit-ekle').click()
  await expect(page.getByText(/2 sabit ders .* programına eklendi/)).toBeVisible()
  const h = (await svc.from('etut_hucreler').select('id, konu, ders, aciklama, etut_gunler!inner(tarih)').eq('etut_gunler.tarih', tarih).not('sabit_id', 'is', null).order('ders')).data!
  expect(h.map((x) => [x.konu, x.ders, x.aciklama])).toEqual([
    ['AKE2E Grup · Türkçe', 3, 'Sabit ders'],
    ['AKE2E Grup · İngilizce', 4, 'Sabit ders'],
  ])
  expect((await svc.from('etut_ogrenciler').select('student_id').eq('hucre_id', h[0]!.id)).data).toHaveLength(3)
  await expect(kart).toContainText('programda')
  await expect(kart.getByTestId('sabit-ekle')).toBeDisabled()
  await expect(ak.getByTestId('sabit-dersler')).toContainText('bu Cumartesi programda')
  await page.screenshot({ path: 'test-results/akilli-etut-sabit.png', fullPage: true })
  // Program silinirse sabit dersler yeniden eklenebilir
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', tarih)
  await page.reload()
  await page.getByRole('button', { name: 'Akıllı Etüt' }).click()
  await ak.getByRole('button', { name: '7. sınıf' }).click()
  await ak.getByLabel('Cumartesi').selectOption(tarih)
  await expect(ak.getByTestId('sabit-program').getByTestId('sabit-ekle')).toBeEnabled()

  await svc.from('etut_sabit_dersler').delete().eq('school_id', SCHOOL).eq('grade', 7)
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', tarih)
  await svc.from('etut_gunler').delete().eq('id', gun.id)
  await svc.from('etut_gruplari').delete().in('id', [grp.id, grp2.id])
})

test('branş öğretmeni: ortak eksikleri öğrenci adlarıyla görür, etüt talep eder; grup kuramaz', async ({ page }) => {
  test.setTimeout(120_000)
  const ogretmen = (await svc.from('profiles').select('id').eq('email', DEMO.matematik[0]).single()).data!
  await svc.from('etut_talepler').delete().eq('teacher_id', ogretmen.id).like('konu', 'Pekiştirme · %')
  await login(page, ...DEMO.matematik)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Ortak eksikler' }).click()
  const ak = page.getByTestId('akilli-etut')
  await expect(ak).toContainText('salt okunur')
  await expect(page.getByTestId('akilli-oner')).toHaveCount(0)
  await expect(page.getByTestId('akilli-aktar')).toHaveCount(0)
  // 8. sınıf (LGS) artık var; yalnız kendi dersi (Matematik)
  const eksik = ak.getByRole('region', { name: 'Ortak eksikler' })
  await expect(eksik.locator('.ak-ders-kart header h3')).toHaveText(['Matematik'])
  const unite = eksik.locator('.ak-unite:not([disabled])').first()
  await unite.click()
  await eksik.getByRole('button', { name: 'Etüt talep et' }).click()
  const dlg = page.getByRole('dialog', { name: 'Etüt talep et' })
  await expect(dlg.getByRole('checkbox').first()).toBeChecked()
  await dlg.getByRole('button', { name: 'Talep gönder' }).click()
  await expect(page.getByText('Etüt talebin rehber öğretmene iletildi')).toBeVisible()
  const t = (await svc.from('etut_talepler').select('id, konu, ogrenciler').eq('teacher_id', ogretmen.id).like('konu', 'Pekiştirme · %')).data!
  expect(t).toHaveLength(1)
  expect((t[0]!.ogrenciler as string[]).length).toBeGreaterThan(0)
  await svc.from('etut_talepler').delete().eq('id', t[0]!.id)
})

test('telefonda Akıllı Etüt yatay taşmaz', async ({ page }) => {
  await login(page, ...DEMO.rehber)
  await menu(page).filter({ hasText: 'Etüt' }).click()
  await page.getByRole('button', { name: 'Akıllı Etüt' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  const ak = page.getByTestId('akilli-etut')
  await ak.getByRole('button', { name: '7. sınıf' }).click()
  await ak.getByTestId('akilli-oner').click()
  await expect(ak.getByTestId('akilli-grup').first()).toBeVisible()
  const tasan = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(tasan).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/akilli-etut-telefon.png', fullPage: true })
})
