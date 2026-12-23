// Yüzdelik dilim (0126): yalnız rehber/yönetici yazar, puan tutmazsa reddedilir, sonuç alanları değişmez, aile yalnız kendininkini görür.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ELIF, KEREM, anon, service, signIn, signInAdminAal2 } from './helpers'

const svc = service()
const EXAM = '00000000-0000-4000-8002-000000000005'
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const YIL = 2093
let admin: SupabaseClient, rehber: SupabaseClient, mat: SupabaseClient, veli: SupabaseClient, elif: SupabaseClient
let puan = 0
const oku = async (c: SupabaseClient, sid = ELIF) => (await c.from('exam_results').select('*').eq('exam_id', EXAM).eq('student_id', sid).maybeSingle()).data
const kaydet = (c: SupabaseClient, rows: unknown) => c.rpc('deneme_yuzdelik_kaydet', { p_exam: EXAM, p_rows: rows })
const satir = (x: object = {}) => ({ student_id: ELIF, puan, tr: { s: 4965, k: 23148 }, il: { s: 59, k: 687 }, tek: false, ...x })
const temizle = async () => {
  await svc.from('exam_results').update({ derece: null }).eq('exam_id', EXAM)
  await svc.from('hedef_programlar').delete().eq('yil', YIL)
}

beforeAll(async () => {
  await temizle()
  admin = await signInAdminAal2()
  rehber = await signIn('rehber')
  mat = await signIn('matematik')
  veli = await signIn('veliElif')
  elif = await signIn('elif')
  puan = Number((await oku(svc))!.score)
})
afterAll(temizle)

describe('deneme yüzdeliği', () => {
  it('öğretmen, veli, öğrenci ve anonim yazamaz', async () => {
    for (const c of [mat, veli, elif, anon()]) expect((await kaydet(c, [satir()])).error).not.toBeNull()
    expect((await oku(svc))!.derece).toBeNull()
    expect((await rehber.rpc('derece_dilim', { p: { s: 1, k: 2 } })).error).not.toBeNull()
  })

  it('tutarsız satır reddedilir ve hiçbiri yazılmaz', async () => {
    const kerem = { ...satir(), student_id: KEREM, puan: null }
    for (const rows of [[satir({ puan: puan + 1 })], [satir(), satir()], [kerem, satir({ tr: { s: 10, k: 5 } })], [satir({ tr: null, il: null })], [satir({ tr: { y: 120 }, il: null })], []])
      expect((await kaydet(rehber, rows)).error).not.toBeNull()
    expect((await oku(svc))!.derece).toBeNull()
    expect((await oku(svc, KEREM))?.derece ?? null).toBeNull()
  })

  it('rehber kaydeder; yüzde sunucuda hesaplanır; puan, net ve cevaplar aynı kalır; veli yalnız kendi çocuğununkini görür', async () => {
    const once = (await oku(svc))!
    expect((await kaydet(rehber, [satir({ tr: { s: 4965, k: 23148, y: 1 } })])).data).toBe(1)
    const sonra = (await oku(svc))!
    expect(sonra.derece).toEqual({ tr: { s: 4965, k: 23148, y: 21.45 }, il: { s: 59, k: 687, y: 8.59 }, tek: false })
    expect({ ...sonra, derece: null }).toEqual({ ...once, derece: null })
    for (const c of [veli, elif]) {
      expect((await oku(c))!.derece.tr.y).toBe(21.45)
      expect(await oku(c, KEREM)).toBeNull()
    }
    // 0128: AYT'de sıranın göre olduğu alan; bilinmeyen değer yazılmaz
    expect((await kaydet(rehber, [satir({ pt: 'SAY' })])).error).toBeNull()
    expect((await oku(veli))!.derece.pt).toBe('SAY')
    await kaydet(rehber, [satir({ pt: 'XYZ' })])
    expect((await oku(veli))!.derece.pt ?? null).not.toBe('XYZ')
    expect((await kaydet(rehber, [satir({ il: null, tek: true })])).error).toBeNull()
    expect((await oku(veli))!.derece).toMatchObject({ il: null, tek: true })
  })
})

describe('lise yüzdeliği', () => {
  it('yalnız yönetici; liste ve öğrenci hedefi korunur; başka tür listeye dokunmaz', async () => {
    const l = { kod: 'x|y', kurum: 'Yüzdelik Lisesi', il: 'Bartın', ilce: 'Merkez', birim: 'Anadolu Lisesi', program: null, puan_turu: null, taban_puan: 400, tavan_puan: null, yuzdelik: null, kontenjan: 90, yerlesen: null }
    expect((await admin.rpc('hedef_yukle', { p_sinav: 'LGS', p_yil: YIL, p_kaynak: 'test', p_satirlar: [l], p_bastan: true })).data).toBe(1)
    const id = (await svc.from('hedef_programlar').select('id').eq('yil', YIL).single()).data!.id
    await svc.from('ogrenci_hedefleri').insert({ school_id: SCHOOL, student_id: ELIF, program_id: id })
    const g = (c: SupabaseClient, p_satirlar: unknown) => c.rpc('hedef_yuzdelik_guncelle', { p_satirlar })
    for (const c of [rehber, mat, veli, elif, anon()]) expect((await g(c, [{ id, yuzdelik: 9.4 }])).error).not.toBeNull()
    expect((await g(admin, [{ id, yuzdelik: 0 }])).error).not.toBeNull()
    expect((await g(admin, [{ id, yuzdelik: 9.4 }])).data).toBe(1)
    const p = (await svc.from('hedef_programlar').select('yuzdelik, taban_puan').eq('id', id).single()).data!
    expect([Number(p.yuzdelik), Number(p.taban_puan)]).toEqual([9.4, 400])
    expect((await svc.from('ogrenci_hedefleri').select('id').eq('program_id', id)).data).toHaveLength(1)
    const yks = (await svc.from('hedef_programlar').select('id').eq('sinav', 'YKS').limit(1).single()).data!.id
    expect((await g(admin, [{ id: yks, yuzdelik: 5 }])).data).toBe(0)
  })
})
