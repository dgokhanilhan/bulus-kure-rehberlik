// Servis yoklaması (0124): modül kapısı, servis rehberi yetkisi, toplu "bindi" bildirimi, anında teslim bildirimi,
// misafir, veli önceden bildirimi, içe aktarma, okul yoklamasıyla tek bildirim.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ELIF, KEREM, notesOf, service, sid, signIn, signInAdminAal2, snap } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const AYSE = sid('1185')
const ist = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10)
const today = ist(new Date())
const tomorrow = ist(new Date(Date.now() + 86400_000))
const dd = (d: string) => d.split('-').reverse().join('.')
const AD_A = 'Test Servis A', AD_B = 'Test Servis B'

let rehber: SupabaseClient, mat: SupabaseClient, fen: SupabaseClient, veli: SupabaseClient
let MAT_ID = '', FEN_ID = '', A = '', B = ''

async function temizle() {
  await svc.from('servisler').delete().eq('school_id', SCHOOL).in('ad', [AD_A, AD_B])
  await svc.from('servis_veli_bildirim').delete().in('student_id', [ELIF, AYSE, KEREM])
  await svc.from('attendance').delete().eq('student_id', ELIF).eq('day', today)
  await svc.from('yoklama_bildirim').delete().eq('student_id', ELIF)
  await svc.from('school_settings').delete().eq('school_id', SCHOOL).eq('key', 'modul.servis')
}
const modul = (acik: boolean) => svc.from('school_settings').upsert({ school_id: SCHOOL, key: 'modul.servis', value: acik }, { onConflict: 'school_id,key' })

beforeAll(async () => {
  await temizle()
  rehber = await signIn('rehber')
  mat = await signIn('matematik')
  fen = await signIn('fen')
  veli = await signIn('veliElif')
  MAT_ID = (await mat.auth.getUser()).data.user!.id
  FEN_ID = (await fen.auth.getUser()).data.user!.id
  await modul(true)
})
afterAll(temizle)

describe('Servis listeleri', () => {
  it('yalnız rehber öğretmen içe aktarır; adla eşleşen servis güncellenir', async () => {
    const p = [
      { ad: AD_A, sira: 10, rehberler: [MAT_ID], ogrenciler: [{ student_id: ELIF, durak: 'Kavşak' }, { student_id: AYSE, durak: null }] },
      { ad: AD_B, sira: 20, rehberler: [FEN_ID], ogrenciler: [{ student_id: KEREM, durak: 'Okul önü' }] },
    ]
    expect((await mat.rpc('servis_aktar', { p })).error).not.toBeNull()
    expect((await rehber.rpc('servis_aktar', { p })).data).toBe(2)
    expect((await rehber.rpc('servis_aktar', { p })).data).toBe(2) // ikinci kez: çoğalmaz
    const s = (await svc.from('servisler').select('id, ad').eq('school_id', SCHOOL).in('ad', [AD_A, AD_B])).data!
    expect(s).toHaveLength(2)
    A = s.find((x) => x.ad === AD_A)!.id
    B = s.find((x) => x.ad === AD_B)!.id
    expect((await svc.from('servis_ogrencileri').select('student_id').eq('servis_id', A)).data).toHaveLength(2)
  })

  it('servis rehberi yalnız kendi servisini görür; rehberi olmayan öğretmenin listesi boş', async () => {
    const m = (await mat.rpc('servis_gun', { p_day: today, p_hepsi: false })).data as { ad: string; ogrenciler: { ad: string; durak: string | null }[] }[]
    expect(m.map((x) => x.ad)).toEqual([AD_A])
    expect(m[0]!.ogrenciler.find((o) => o.durak === 'Kavşak')!.ad).toBe('Elif Yıldız')
    // hepsi=true rehber öğretmen değilse yine yalnız kendi servisi
    expect(((await mat.rpc('servis_gun', { p_day: today, p_hepsi: true })).data as { ad: string }[]).map((x) => x.ad)).toEqual([AD_A])
    const r = (await rehber.rpc('servis_gun', { p_day: today, p_hepsi: true })).data as { ad: string }[]
    expect(r.map((x) => x.ad)).toEqual(expect.arrayContaining([AD_A, AD_B]))
    expect(((await rehber.rpc('servis_gun', { p_day: today, p_hepsi: false })).data as unknown[]).length).toBe(0)
  })
})

describe('Sabah yoklaması', () => {
  it('başka servisin rehberi işaretleyemez; geçmiş gün yalnız rehber öğretmende', async () => {
    expect((await fen.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'sabah', p_durum: 'bindi' })).error?.message).toMatch(/servis rehberi/)
    expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'sabah', p_durum: 'bindi', p_day: tomorrow })).error?.message).toMatch(/bugün/)
    expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'sabah', p_durum: 'teslim' })).error).not.toBeNull()
  })

  it('"bindi" gönderilene kadar bildirim gitmez; gönderince toplu gider, sonraki işaret anında', async () => {
    const once = await snap()
    expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'sabah', p_durum: 'bindi' })).error).toBeNull()
    expect(await notesOf(veli, once)).toEqual([])
    expect((await mat.rpc('servis_gonder', { p_servis: A, p_tur: 'sabah' })).data).toBe(1)
    const n = await notesOf(veli, once)
    expect(n).toHaveLength(1)
    expect(n[0]).toMatch(new RegExp(`^Elif Yıldız servise bindi · ${AD_A} · \\d\\d:\\d\\d$`))
    // Tekrar gönder: aynı durum yeniden bildirilmez
    expect((await mat.rpc('servis_gonder', { p_servis: A, p_tur: 'sabah' })).data).toBe(0)
    // Sonradan "binmedi"ye çevrilirse düzeltme gider
    const once2 = await snap()
    await mat.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'sabah', p_durum: 'binmedi' })
    expect(await notesOf(veli, once2)).toEqual(['Düzeltme: Elif Yıldız bu sabah servise binmedi.'])
    // Veli kendi çocuğunun kaydını görür, son işaretleyen kayıtlı
    const y = (await veli.from('servis_yoklama').select('durum, isaretleyen').eq('student_id', ELIF).eq('day', today)).data!
    expect(y).toEqual([{ durum: 'binmedi', isaretleyen: MAT_ID }])
  })

  it('servise binmeyen öğrenci okula da gelmezse veliye tek cümle gider', async () => {
    const once = await snap()
    const admin = await signInAdminAal2()
    expect((await admin.from('attendance').upsert({ school_id: SCHOOL, student_id: ELIF, day: today, status: 'devamsiz' }, { onConflict: 'student_id,day' })).error).toBeNull()
    const n = await notesOf(veli, once)
    expect(n).toContain(`Elif Yıldız ${dd(today)} günü servise binmedi ve okula gelmedi.`)
    expect(n.filter((x) => x.includes('okula gelmedi'))).toHaveLength(1)
  })

  it('misafir: başka servisin öğrencisi bu servise yazılır, ev servisinin listesinde "başka serviste" görünür', async () => {
    expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: KEREM, p_tur: 'sabah', p_durum: 'bindi', p_not: 'Misafir' })).error).toBeNull()
    const b = ((await fen.rpc('servis_gun', { p_day: today })).data as { yoklama: { student_id: string; servis_id: string }[] }[])[0]!
    expect(b.yoklama.find((y) => y.student_id === KEREM)!.servis_id).toBe(A)
    const ara = (await mat.rpc('servis_ogrenci_ara', { p_q: 'kerem' })).data as { full_name: string; servis: string }[]
    expect(ara[0]).toMatchObject({ full_name: 'Kerem Aydın', servis: AD_B })
    expect((await veli.rpc('servis_ogrenci_ara', { p_q: 'kerem' })).data).toEqual([])
  })
})

describe('Okul çıkışı ve veli', () => {
  it('"Teslim edildi" anında veliye gider', async () => {
    const once = await snap()
    expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: ELIF, p_tur: 'aksam', p_durum: 'teslim' })).error).toBeNull()
    const n = await notesOf(veli, once)
    expect(n).toHaveLength(1)
    expect(n[0]).toMatch(/^Elif Yıldız servisle teslim edildi · /)
  })

  it('veli önceden bildirir; servis rehberine bildirim gider ve listede görünür; başkası bildiremez', async () => {
    const once = await snap()
    expect((await veli.rpc('servis_veli_bildir', { p_student: ELIF, p_day: tomorrow, p_tur: 'ikisi', p_durum: 'binmeyecek', p_not: 'Doktor' })).error).toBeNull()
    expect(await notesOf(mat, once)).toEqual([`Servis · veli bildirimi: Elif Yıldız ${dd(tomorrow).slice(0, 5)} sabah ve okul çıkışı servise binmeyecek. Not: Doktor`])
    expect((await veli.rpc('servis_veli_bildir', { p_student: KEREM, p_day: tomorrow, p_tur: 'sabah', p_durum: 'binmeyecek' })).error).not.toBeNull()
    const g = ((await mat.rpc('servis_gun', { p_day: tomorrow })).data as { veli: { student_id: string }[] }[])[0]!
    expect(g.veli.map((v) => v.student_id)).toEqual([ELIF])
    const aile = (await veli.rpc('servis_aile')).data as { servis: string; bildirimler: { id: string }[] }[]
    expect(aile[0]!.servis).toBe(AD_A)
    expect((await veli.rpc('servis_veli_bildirim_sil', { p_id: aile[0]!.bildirimler[0]!.id })).error).toBeNull()
  })

  it('rapor yalnız rehber öğretmende; modül kapalıyken öğretmen işaretleyemez ve okuyamaz', async () => {
    expect((await mat.rpc('servis_rapor', { p_bas: today, p_bit: today })).error).not.toBeNull()
    const r = (await rehber.rpc('servis_rapor', { p_bas: today, p_bit: today })).data as { servis: string; ogrenci: string }[]
    expect(r.filter((x) => x.servis === AD_A).length).toBeGreaterThanOrEqual(2)
    await modul(false)
    try {
      expect((await mat.rpc('servis_isaretle', { p_servis: A, p_student: AYSE, p_tur: 'sabah', p_durum: 'bindi' })).error?.message).toMatch(/kapalı/)
      expect((await veli.from('servis_yoklama').select('id').eq('student_id', ELIF)).data).toEqual([])
      expect((await mat.rpc('servis_gun', { p_day: today })).data).toEqual([])
    } finally {
      await modul(true)
    }
  })
})
