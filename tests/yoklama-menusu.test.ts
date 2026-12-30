// Yoklama menüsü (0142): yalnız iki adımlı doğrulamış yönetici okur ve değiştirir; yalnız yönetici seçilebilir.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { REHBER_ID, service, signIn, signInAdminAal2 } from './helpers'

const svc = service()
let admin: SupabaseClient, uid = '', okul = ''
const temizle = async () => {
  await svc.from('yoklama_menusu').delete().not('id', 'is', null)
}
beforeAll(async () => {
  await temizle()
  admin = await signInAdminAal2()
  uid = (await admin.auth.getUser()).data.user!.id
  okul = (await svc.from('profiles').select('school_id').eq('id', uid).single()).data!.school_id
})
afterAll(temizle)

describe('yoklama menüsü', () => {
  it('yönetici bir yöneticiyi seçer; yönetici olmayan seçilemez', async () => {
    expect((await admin.from('yoklama_menusu').insert({ school_id: okul, profile_id: uid })).error).toBeNull()
    expect((await admin.from('yoklama_menusu').insert({ school_id: okul, profile_id: REHBER_ID })).error?.code).toBe('42501')
    expect((await admin.from('yoklama_menusu').select('profile_id')).data).toEqual([{ profile_id: uid }])
  })
  it('öğretmen, veli, öğrenci ve tek adımlı yönetici göremez, ekleyemez, silemez', async () => {
    for (const c of await Promise.all([signIn('rehber'), signIn('matematik'), signIn('veliElif'), signIn('elif'), signIn('admin')])) {
      expect((await c.from('yoklama_menusu').select('id')).data).toEqual([])
      expect((await c.from('yoklama_menusu').insert({ school_id: okul, profile_id: uid })).error).not.toBeNull()
      await c.from('yoklama_menusu').delete().eq('profile_id', uid)
    }
    expect((await svc.from('yoklama_menusu').select('id')).data).toHaveLength(1)
  })
  it('yönetici seçimi kaldırır', async () => {
    expect((await admin.from('yoklama_menusu').delete().eq('profile_id', uid)).error).toBeNull()
    expect((await svc.from('yoklama_menusu').select('id')).data).toHaveLength(0)
  })
})
