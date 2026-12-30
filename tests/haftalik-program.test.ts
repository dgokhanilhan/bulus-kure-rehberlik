// Haftalık program yetkileri (0141): rehber yazar, branş öğretmeni hiçbir şey göremez, aile yalnız yayındakini okur,
// öğrenci yalnız kendi işini işaretler, veli işaretleyemez; rehber notu aileye hiçbir yoldan açılmaz.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ELIF, KEREM, service, signIn, signInAdminAal2 } from './helpers'

const svc = service()
const BAS = '2031-01-01' // başka testlerle çakışmayan hafta
const SON = '2031-01-08'
let rehber: SupabaseClient, matematik: SupabaseClient, elif: SupabaseClient, veli: SupabaseClient, veliKerem: SupabaseClient
let pid = '', keremPid = '', isler: string[] = []

const IS = (gun: string, konu: string, ek = {}) => ({ gun, ders: 'Fen', konu, kaynak: null, aciklama: null, ...ek })
const kaydet = (c: SupabaseClient, sid = ELIF, ek = {}) =>
  c.rpc('haftalik_program_kaydet', { p_student: sid, p_baslangic: BAS, p_gun_sayisi: 7, p_aciklama: 'Kitap hedefi', p_isler: [IS('2031-01-01', 'A'), IS('2031-01-02', 'B'), IS('2031-01-07', 'C')], ...ek })
const temizle = async () => {
  await svc.from('haftalik_program').delete().gte('baslangic', '2031-01-01').lte('baslangic', '2031-12-31')
  await svc.from('notifications').delete().eq('type', 'program')
}
const say = async (c: SupabaseClient, t: string, k: string, v: string) => (await c.from(t).select('*').eq(k, v)).data?.length ?? -1

beforeAll(async () => {
  await temizle()
  ;[rehber, matematik, elif, veli, veliKerem] = await Promise.all([signIn('rehber'), signIn('matematik'), signIn('elif'), signIn('veliElif'), signIn('veliKerem')])
})
afterAll(temizle)

describe('haftalık program', () => {
  it('rehber kaydeder; taslağı aile ve branş öğretmeni göremez', async () => {
    const r = await kaydet(rehber)
    expect(r.error).toBeNull()
    pid = r.data as string
    keremPid = (await kaydet(rehber, KEREM)).data as string
    isler = (await rehber.from('haftalik_is').select('id').eq('program_id', pid).order('gun')).data!.map((x) => x.id)
    expect(isler).toHaveLength(3)
    expect((await rehber.from('haftalik_program_not').insert({ program_id: pid, metin: 'gizli' })).error).toBeNull()
    for (const c of [matematik, elif, veli]) {
      expect(await say(c, 'haftalik_program', 'id', pid)).toBe(0)
      expect(await say(c, 'haftalik_is', 'program_id', pid)).toBe(0)
      expect(await say(c, 'haftalik_program_not', 'program_id', pid)).toBe(0)
    }
    expect((await elif.rpc('haftalik_isaretle', { p_is: isler[0], p_durum: 'yapti' })).error).not.toBeNull()
  })

  it('yalnız rehberlik yazar; aynı hafta istenmeden ezilmez; hafta dışı gün ve boş yayın kabul edilmez', async () => {
    for (const c of [matematik, elif, veli]) {
      expect((await kaydet(c, ELIF, { p_baslangic: '2031-02-01' })).error?.code).toBe('42501')
      expect((await c.rpc('haftalik_yayinla', { p_id: pid })).error?.code).toBe('42501')
      expect((await c.rpc('haftalik_kalani_tasi', { p_id: pid })).error?.code).toBe('42501')
      expect((await c.from('haftalik_program').insert({ student_id: ELIF, baslangic: '2031-02-01' })).error).not.toBeNull()
    }
    expect((await kaydet(rehber)).error?.code).toBe('23505')
    expect((await rehber.from('haftalik_is').insert({ program_id: pid, gun: SON, ders: 'Fen', konu: 'X' })).error).not.toBeNull()
    // Yayın durumu ve öğrencinin işareti doğrudan yazılamaz
    expect((await rehber.from('haftalik_program').update({ durum: 'yayinda' }).eq('id', pid)).error).not.toBeNull()
    expect((await rehber.from('haftalik_is').update({ durum: 'yapti' }).eq('id', isler[0]!)).error).not.toBeNull()
    const bos = await rehber.rpc('haftalik_program_kaydet', { p_student: ELIF, p_baslangic: '2031-03-01', p_gun_sayisi: 7, p_aciklama: '', p_isler: [] })
    expect((await rehber.rpc('haftalik_yayinla', { p_id: bos.data })).error).not.toBeNull()
    await svc.from('haftalik_program').delete().eq('id', bos.data as string)
  })

  it('yayınlanınca aile görür, bildirim bir kez gider; branş öğretmeni yine göremez, not gizli kalır', async () => {
    expect((await rehber.rpc('haftalik_yayinla', { p_id: pid })).error).toBeNull()
    await rehber.rpc('haftalik_yayinla', { p_id: pid, p_yayinda: false })
    expect(await say(elif, 'haftalik_program', 'id', pid)).toBe(0)
    await rehber.rpc('haftalik_yayinla', { p_id: pid })
    for (const c of [elif, veli]) {
      expect(await say(c, 'haftalik_is', 'program_id', pid)).toBe(3)
      expect(await say(c, 'haftalik_program_not', 'program_id', pid)).toBe(0)
      expect((await c.from('notifications').select('id').eq('type', 'program')).data).toHaveLength(1)
    }
    expect(await say(matematik, 'haftalik_program', 'id', pid)).toBe(0)
    expect(await say(matematik, 'haftalik_is', 'program_id', pid)).toBe(0)
    expect(await say(veliKerem, 'haftalik_program', 'id', pid)).toBe(0)
    expect(await say(elif, 'haftalik_program', 'id', keremPid)).toBe(0)
  })

  it('öğrenci yalnız kendi işini işaretler; veli işaretleyemez, aile içeriği değiştiremez', async () => {
    expect((await elif.rpc('haftalik_isaretle', { p_is: isler[0], p_durum: 'yarim', p_soru: 20, p_zorluk: 'orta' })).error).toBeNull()
    expect((await rehber.from('haftalik_is').select('durum, soru, zorluk').eq('id', isler[0]!).single()).data).toEqual({ durum: 'yarim', soru: 20, zorluk: 'orta' })
    expect((await elif.rpc('haftalik_isaretle', { p_is: isler[1], p_durum: 'yapti', p_soru: 5000 })).error).not.toBeNull()
    for (const c of [veli, rehber, matematik]) expect((await c.rpc('haftalik_isaretle', { p_is: isler[1], p_durum: 'yapti' })).error?.code).toBe('42501')
    await rehber.rpc('haftalik_yayinla', { p_id: keremPid })
    const kIs = (await svc.from('haftalik_is').select('id').eq('program_id', keremPid).limit(1).single()).data!.id
    expect((await elif.rpc('haftalik_isaretle', { p_is: kIs, p_durum: 'yapti' })).error?.code).toBe('42501')
    for (const c of [elif, veli]) {
      await c.from('haftalik_is').update({ konu: 'değişti' }).eq('id', isler[0]!)
      await c.from('haftalik_program').delete().eq('id', pid)
    }
    expect((await svc.from('haftalik_is').select('konu').eq('id', isler[0]!).single()).data!.konu).toBe('A')
  })

  it('kalan işler sonraki haftaya bir kez taşınır; bu haftadaki kayıt durur', async () => {
    await elif.rpc('haftalik_isaretle', { p_is: isler[1], p_durum: 'yapamadi' })
    const r = await rehber.rpc('haftalik_kalani_tasi', { p_id: pid })
    expect(r.data).toMatchObject({ adet: 2, baslangic: SON })
    expect((await rehber.from('haftalik_is').select('gun, konu, durum').eq('program_id', r.data.program).order('gun')).data).toEqual([
      { gun: '2031-01-08', konu: 'A', durum: null },
      { gun: '2031-01-09', konu: 'B', durum: null },
    ])
    expect((await rehber.rpc('haftalik_kalani_tasi', { p_id: pid })).error?.code).toBe('22023')
    expect(await say(rehber, 'haftalik_is', 'program_id', pid)).toBe(3)
    // Yeni hafta taslaktır; aile görmez
    expect(await say(elif, 'haftalik_program', 'id', r.data.program)).toBe(0)
  })

  it('yönetici görür; oturum açmayan hiçbir şey okuyamaz', async () => {
    const admin = await signInAdminAal2()
    expect(await say(admin, 'haftalik_is', 'program_id', pid)).toBe(3)
    expect((await signIn('bekleyenMert').then((c) => c.from('haftalik_program').select('id'))).data ?? []).toHaveLength(0)
  })
})
