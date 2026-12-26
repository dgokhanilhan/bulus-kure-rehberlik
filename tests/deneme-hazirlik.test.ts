// 0134: deneme günü yoklaması boşa düşmesin. Eksik denetimi (listesiz gözetmen, listesiz sınıf, taslak program), gözetmenin
// listeyi kendi açması, eksik ve bekleyen yoklama bildirimleri (bir kez), yetkiler.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { anon, service, signIn } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const TARIH = (() => {
  const d = new Date(Date.UTC(2092, 0, 1))
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
})()
const SAAT = [['09:20', '10:00'], ['10:10', '10:50'], ['11:00', '11:40'], ['11:50', '12:30'], ['12:40', '13:20']].map(([bas, bit]) => ({ bas, bit }))
let rehber: SupabaseClient, mat: SupabaseClient, veli: SupabaseClient
let matP: { id: string; full_name: string }, fenP: { id: string; full_name: string }
let a: string, b: string
let gun = ''
const BAS = new Date().toISOString()

const temizle = async () => {
  await svc.from('etut_gunler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('etut_denemeler').delete().eq('school_id', SCHOOL).eq('tarih', TARIH)
  await svc.from('notifications').delete().gte('created_at', BAS).or('text.like.%deneme için eksik%,text.like.Deneme yoklaması%')
}
const eksik = async () => ((await svc.rpc('etut_deneme_eksikleri', { p_school: SCHOOL, p_tarih: TARIH })).data as { tur: string; metin: string }[]).map((x) => `${x.tur}|${x.metin}`).sort()
const hucre = async (p: Record<string, unknown>) => (await svc.from('etut_hucreler').insert({ gun_id: gun, school_id: SCHOOL, ...p }).select('id').single()).data!.id as string
const sayi = async (text: string, user?: string) => {
  let q = svc.from('notifications').select('id').gte('created_at', BAS).like('text', text)
  if (user) q = q.eq('user_id', user)
  return (await q).data!.length
}

beforeAll(async () => {
  await temizle()
  rehber = await signIn('rehber')
  mat = await signIn('matematik')
  veli = await signIn('veliElif')
  const p = async (e: string) => (await svc.from('profiles').select('id, full_name').eq('email', e).single()).data!
  matP = await p('matematik@buluskure.k12.tr')
  fenP = await p('fen@buluskure.k12.tr')
  const c = async (n: string) => (await svc.from('classes').select('id').eq('school_id', SCHOOL).eq('name', n).single()).data!.id as string
  a = await c('8/A')
  b = await c('8/B')
  gun = (await svc.from('etut_gunler').insert({ school_id: SCHOOL, tarih: TARIH, kademe: 'lise', saatler: SAAT, durum: 'yayinda' }).select('id').single()).data!.id
})
afterAll(temizle)

describe('deneme hazırlığı (0134)', () => {
  let h2 = ''
  it('elle yazılmış gözetmenlik listesiz sayılır (iki derste bir kez); İzinli sayılmaz', async () => {
    h2 = await hucre({ ders: 2, teacher_id: matP.id, teacher_name: matP.full_name, tur: 'mesgul', aciklama: '12. SINIF DENEME SINAVI GÖZETMENLİK' })
    await hucre({ ders: 3, teacher_id: matP.id, teacher_name: matP.full_name, tur: 'mesgul', aciklama: 'Sınav gözetmeni' })
    await hucre({ ders: 2, teacher_id: fenP.id, teacher_name: fenP.full_name, tur: 'mesgul', aciklama: 'İZİNLİ' })
    expect(await eksik()).toEqual([`listesiz|${matP.full_name}: gözetmen yazılmış, yoklama listesi yok`])
  })

  it('eksik bildirimi rehbere bir kez gider', async () => {
    await svc.from('etut_hatirlatma').delete().like('anahtar', `${TARIH}%`)
    expect((await svc.rpc('etut_deneme_hatirlat', { p_tarih: TARIH })).data).toBeGreaterThan(0)
    const n = await sayi('%deneme için eksik%')
    expect(n).toBeGreaterThan(0)
    expect((await svc.rpc('etut_deneme_hatirlat', { p_tarih: TARIH })).data).toBe(0)
    expect(await sayi('%deneme için eksik%')).toBe(n)
    expect(await sayi('%deneme için eksik%', matP.id)).toBe(0)
  })

  it('liste açma: yalnız hücrenin öğretmeni ve yalnız o gün', async () => {
    const ac = (c: SupabaseClient) => c.rpc('etut_gozetmen_liste_ac', { p_hucre: h2, p_siniflar: [a, b] })
    expect((await ac(mat)).error?.message).toContain('yalnız sınav günü')
    for (const c of [veli, rehber]) expect((await ac(c)).error).not.toBeNull()
    expect((await ac(anon())).error).not.toBeNull()
    expect((await mat.rpc('etut_gozetmen_liste_yaz', { p_hucre: h2, p_siniflar: [a] })).error).not.toBeNull()
    expect((await mat.rpc('etut_deneme_eksikleri', { p_school: SCHOOL, p_tarih: TARIH })).error).not.toBeNull()
    expect((await mat.rpc('etut_deneme_eksiklerim')).data).toEqual([])
    expect((await rehber.rpc('etut_deneme_eksiklerim')).error).toBeNull()
    expect((await rehber.from('etut_hatirlatma').select('*')).data ?? []).toEqual([])
  })

  it('açılan liste iki sınıfı birleştirir, eksik kapanır, aynı sınıf ikinci kez açılmaz', async () => {
    const ogr = (await svc.from('students').select('id').in('class_id', [a, b]).is('archived_at', null)).data!
    expect((await svc.rpc('etut_gozetmen_liste_yaz', { p_hucre: h2, p_siniflar: [a, b] })).data).toBe(ogr.length)
    const h = (await svc.from('etut_hucreler').select('tur, konu, aciklama, etut_ogrenciler(student_id)').eq('id', h2).single()).data!
    expect(h).toMatchObject({ tur: 'etut', konu: 'Deneme · 8/A, 8/B', aciklama: 'Gözetmen listesi' })
    expect(h.etut_ogrenciler).toHaveLength(ogr.length)
    expect(await eksik()).toEqual([])
    const g = await hucre({ ders: 4, teacher_id: fenP.id, teacher_name: fenP.full_name, tur: 'mesgul', aciklama: 'GÖZETMEN · Sayısal' })
    expect((await svc.rpc('etut_gozetmen_liste_yaz', { p_hucre: g, p_siniflar: [a] })).error?.message).toContain(matP.full_name)
    await svc.from('etut_hucreler').delete().eq('id', g)
    // Öğretmen kendi listesini okur
    expect((await mat.from('etut_ogrenciler').select('student_id').eq('hucre_id', h2)).data).toHaveLength(ogr.length)
  })

  it('bekleyen yoklama: 15 dk öğretmene, 40 dk rehbere, birer kez; yoklama alınınca susar', async () => {
    const an = (hm: string) => ({ p_an: `${TARIH}T${hm}:00+03:00` })
    const calis = async (hm: string) => (await svc.rpc('etut_deneme_yoklama_bekleyen', an(hm))).data
    expect(await calis('10:20')).toBe(0)
    expect(await calis('10:26')).toBe(1)
    expect(await sayi('Deneme yoklaması bekleniyor: 8/A, 8/B%', matP.id)).toBe(1)
    expect(await calis('10:30')).toBe(0)
    expect(await calis('10:51')).toBeGreaterThan(0)
    expect(await sayi('Deneme yoklaması hâlâ alınmadı%')).toBeGreaterThan(0)
    expect(await calis('11:00')).toBe(0)
    await svc.from('etut_hatirlatma').delete().like('anahtar', `${TARIH}%`)
    const o = (await svc.from('etut_ogrenciler').select('id').eq('hucre_id', h2).limit(1).single()).data!
    await svc.from('etut_ogrenciler').update({ yoklama: 'geldi' }).eq('id', o.id)
    expect(await calis('10:51')).toBe(0)
  })

  it('denemede listesiz sınıf ve yayınlanmamış program', async () => {
    await svc.from('etut_hucreler').delete().eq('gun_id', gun)
    const r = await svc.from('etut_denemeler').insert({
      school_id: SCHOOL, tarih: TARIH, kademe: 'ortaokul', ad: 'LGS 3', class_ids: [a, b], oturumlar: [{ ad: 'Sözel', bas: '09:30', sure: 75, gozetmen: {} }],
    })
    expect(r.error).toBeNull()
    expect(await eksik()).toEqual(['sinif|LGS 3: 8/A, 8/B için yoklama listesi yok', 'taslak|Ortaokul programı yayınlanmadı, deneme yoklaması alınamaz'])
  })
})
