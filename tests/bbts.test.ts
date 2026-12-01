// BBTS (0110): deneme seçimi ve karne özeti yalnız yöneticiye açık; okul ve yazan kişi sunucuda konur.
import { afterAll, beforeAll, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { anon, service, signIn, signInAdminAal2 } from './helpers'

const svc = service()
let admin: SupabaseClient
let exam = ''
let exam2 = ''
const karne = { v: 1, bicim: 'ortaokul', baslik: 'TG-1', sinif: 8, puan: 330.5, ilce: null, il: null, genel: { sira: 40, katilim: 120, ortalama: 310.25 }, dersler: [], uyarilar: [] }

beforeAll(async () => {
  admin = await signInAdminAal2()
  const { data } = await svc.from('exams').select('id, name').in('name', ['TG-1', 'TG-2']).order('name')
  exam = data!.find((e) => e.name === 'TG-1')!.id
  exam2 = data!.find((e) => e.name === 'TG-2')!.id
  await svc.from('bbts_deneme').delete().in('exam_id', [exam, exam2])
})
afterAll(async () => {
  await svc.from('bbts_deneme').delete().in('exam_id', [exam, exam2])
})

it('yönetici seçimi ve karneyi yazar; okul, yazan ve karne zamanı sunucuda konur', async () => {
  const school = (await admin.rpc('my_school')).data
  const uid = (await admin.auth.getUser()).data.user!.id
  const bogus = '00000000-0000-4000-8000-0000000000ff'
  const ins = await admin.from('bbts_deneme').insert({ exam_id: exam, dahil: false, school_id: bogus, updated_by: bogus })
  expect(ins.error).toBeNull()
  let row = (await admin.from('bbts_deneme').select('*').eq('exam_id', exam).single()).data!
  expect([row.school_id, row.updated_by, row.dahil, row.karne_at]).toEqual([school, uid, false, null])

  expect((await admin.from('bbts_deneme').update({ karne, karne_dosya: 'karne.pdf', karne_sha256: 'a'.repeat(64), seri: 'tg' }).eq('exam_id', exam)).error).toBeNull()
  row = (await admin.from('bbts_deneme').select('*').eq('exam_id', exam).single()).data!
  expect(row.karne.genel.sira).toBe(40)
  expect(row.karne_at).not.toBeNull()
  expect(row.seri).toBe('tg')

  // Karne kaldırılınca dosya bilgisi de silinir
  expect((await admin.from('bbts_deneme').update({ karne: null }).eq('exam_id', exam)).error).toBeNull()
  row = (await admin.from('bbts_deneme').select('*').eq('exam_id', exam).single()).data!
  expect([row.karne, row.karne_dosya, row.karne_sha256, row.karne_at]).toEqual([null, null, null, null])
})

it('geçersiz seri ve nesne olmayan karne reddedilir', async () => {
  expect((await admin.from('bbts_deneme').insert({ exam_id: exam2, seri: 'baska' })).error).not.toBeNull()
  expect((await admin.from('bbts_deneme').insert({ exam_id: exam2, karne: [1, 2] })).error).not.toBeNull()
  expect((await admin.from('bbts_deneme').insert({ exam_id: exam2, karne, karne_sha256: 'kisa' })).error).not.toBeNull()
  // Karnesiz satırda dosya bilgisi tutulmaz
  expect((await admin.from('bbts_deneme').insert({ exam_id: exam2, karne_dosya: 'x.pdf', karne_sha256: 'kisa' })).error).toBeNull()
  expect((await admin.from('bbts_deneme').select('karne_dosya, karne_sha256').eq('exam_id', exam2).single()).data).toEqual({ karne_dosya: null, karne_sha256: null })
  await svc.from('bbts_deneme').delete().eq('exam_id', exam2)
})

it('rehber, branş öğretmeni, veli, öğrenci, MFA doğrulamamış yönetici ve oturumsuz kişi okuyamaz, yazamaz', async () => {
  await svc.from('bbts_deneme').upsert({ exam_id: exam, school_id: (await admin.rpc('my_school')).data, dahil: true, karne })
  for (const c of [anon(), await signIn('rehber'), await signIn('matematik'), await signIn('veliElif'), await signIn('elif'), await signIn('admin')]) {
    expect((await c.from('bbts_deneme').select('exam_id, karne')).data ?? []).toEqual([])
    expect((await c.from('bbts_deneme').insert({ exam_id: exam2, dahil: true })).error).not.toBeNull()
    await c.from('bbts_deneme').update({ dahil: false }).eq('exam_id', exam)
    await c.from('bbts_deneme').delete().eq('exam_id', exam)
  }
  const row = (await svc.from('bbts_deneme').select('dahil, karne').eq('exam_id', exam).single()).data!
  expect(row.dahil).toBe(true)
  expect(row.karne).not.toBeNull()
  expect((await svc.from('bbts_deneme').select('exam_id').eq('exam_id', exam2)).data).toEqual([])
})

it('deneme silinince seçimi de silinir', async () => {
  const { data: e } = await svc
    .from('exams')
    .insert({ school_id: (await admin.rpc('my_school')).data, name: `BBTS silme ${Date.now()}`, exam_date: '2026-11-01' })
    .select('id')
    .single()
  expect((await admin.from('bbts_deneme').insert({ exam_id: e!.id, dahil: true })).error).toBeNull()
  await svc.from('exams').delete().eq('id', e!.id)
  expect((await svc.from('bbts_deneme').select('exam_id').eq('exam_id', e!.id)).data).toEqual([])
})
