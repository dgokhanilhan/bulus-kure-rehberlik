// Öğrenci davet kodu (0127): yalnız yönetici üretir, tek kullanımlık, ad/sınıf/no koddan yazılır, kayıt kapalıyken de geçer, onay şart.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { anon, service, signIn, signInAdminAal2 } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const AD = 'Davet Deneme Öğrenci'
const EPOSTA = [1, 2, 3, 4, 5].map((i) => `ogrdavet${i}@ornek.com`)
let admin: SupabaseClient, sinif = '', sid = '', kod = ''
interface Satir { id: string; ad: string; durum: string; kod: string | null }

const uye = (i: number, meta: object) =>
  anon().auth.signUp({
    email: EPOSTA[i]!,
    password: 'Ogrenci1234!',
    options: { data: { school: 'bulus-kure', consent_version: 'KVKK-1.3', acik_riza_version: 'ACIK-RIZA-1.0', full_name: 'Başka Biri', role: 'ogrenci', declared: { className: '8/B', schoolNo: '1' }, ...meta } },
  })
const satir = async () => ((await admin.rpc('ogrenci_davet_hazirla', { p_classes: [sinif] })).data as Satir[]).find((x) => x.id === sid)!
const profil = async (i: number) => (await svc.from('profiles').select('*').eq('email', EPOSTA[i]!).maybeSingle()).data
const temizle = async () => {
  const { data } = await svc.from('profiles').select('id').in('email', EPOSTA)
  for (const p of data ?? []) await svc.auth.admin.deleteUser(p.id)
  await svc.from('students').delete().eq('full_name', AD)
  await svc.from('school_settings').delete().eq('school_id', SCHOOL).eq('key', 'kayit.acik')
}

beforeAll(async () => {
  await temizle()
  admin = await signInAdminAal2()
  sinif = (await svc.from('classes').select('id').eq('school_id', SCHOOL).eq('name', '8/A').single()).data!.id
  sid = (await svc.from('students').insert({ school_id: SCHOOL, full_name: AD, class_name: '8/A', class_id: sinif, school_no: '98765' }).select('id').single()).data!.id
})
afterAll(async () => {
  await temizle()
  await svc.from('ogrenci_davet').delete().eq('school_id', SCHOOL)
})

describe('öğrenci davet kodu', () => {
  it('yalnız yönetici üretir; tablo ve yardımcılar kapalı; kod tekrar istenince değişmez', async () => {
    for (const r of ['rehber', 'matematik', 'veliElif', 'elif'] as const) {
      const c = await signIn(r)
      expect((await c.rpc('ogrenci_davet_hazirla', { p_classes: [sinif] })).error?.code).toBe('42501')
      expect((await c.from('ogrenci_davet').select('*')).error).not.toBeNull()
    }
    expect((await anon().rpc('ogrenci_davet_hazirla', { p_classes: [sinif] })).error).not.toBeNull()
    expect((await anon().rpc('ogrenci_davet_gecerli', { p_kod: 'AAAAAAAAAA' })).error).not.toBeNull()
    kod = (await satir()).kod!
    expect(kod).toMatch(/^[A-HJ-NP-Z2-9]{10}$/)
    expect((await satir()).kod).toBe(kod)
    const elif = ((await admin.rpc('ogrenci_davet_hazirla', { p_classes: [sinif] })).data as Satir[]).find((x) => x.ad === 'Elif Yıldız')!
    expect(elif).toMatchObject({ durum: 'hesap', kod: null })
  })

  it('sayfa yalnız kısaltılmış adı ve sınıfı verir', async () => {
    const b = (await anon().rpc('ogrenci_davet_bilgi', { p_kod: kod })).data
    expect(b).toMatchObject({ gecerli: true, ad: 'Davet Ö.', sinif: '8/A' })
    expect(Object.keys(b).sort()).toEqual(['ad', 'gecerli', 'sinif', 'son'])
    expect((await anon().rpc('ogrenci_davet_bilgi', { p_kod: 'AAAAAAAAAA' })).data).toEqual({ gecerli: false, neden: 'yok' })
  })

  it('veli kaydında kullanılamaz; kayıt kapalıyken kodla öğrenci kaydı alınır, kodsuz alınmaz; kod bir kez kullanılır', async () => {
    expect((await uye(0, { role: 'veli', declared: { childName: 'Biri', childClass: '8/A', relation: 'Anne' }, ogrenci_davet: kod })).error).not.toBeNull()
    await svc.from('school_settings').upsert({ school_id: SCHOOL, key: 'kayit.acik', value: false }, { onConflict: 'school_id,key' })
    expect((await uye(1, {})).error).not.toBeNull()
    expect((await uye(2, { ogrenci_davet: kod })).error).toBeNull()
    const p = await profil(2)
    expect(p).toMatchObject({ status: 'pending', role: 'ogrenci', full_name: AD, student_id: null })
    expect(p.declared).toMatchObject({ className: '8/A', schoolNo: '98765', davetOgrenci: sid })
    expect((await uye(3, { ogrenci_davet: kod })).error).not.toBeNull()
    expect((await anon().rpc('ogrenci_davet_bilgi', { p_kod: kod })).data).toEqual({ gecerli: false, neden: 'dolu' })
    expect(await satir()).toMatchObject({ durum: 'bekliyor', kod: null })
  })

  it('reddedilirse yeni kod verilir; onaylanınca hesap öğrenciye bağlanır ve kod verilmez', async () => {
    expect((await admin.rpc('reject_registration', { p_profile: (await profil(2)).id })).error).toBeNull()
    const yeni = await satir()
    expect(yeni.durum).toBe('hazir')
    expect(yeni.kod).not.toBe(kod)
    expect((await uye(4, { ogrenci_davet: yeni.kod })).error).toBeNull()
    expect((await admin.rpc('approve_registration', { p_profile: (await profil(4)).id, p_student: sid })).error).toBeNull()
    expect(await profil(4)).toMatchObject({ status: 'approved', student_id: sid })
    expect(await satir()).toMatchObject({ durum: 'hesap', kod: null })
  })
})
