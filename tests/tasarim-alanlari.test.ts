// Tasarım dalgası 6 (0112): görüşme durumu, duyuru düzenleme / sabitleme / okunma kaydı, kısa adlar. RLS gevşemedi.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { service, signIn, ELIF, KEREM, REHBER_ID } from './helpers'

const SCHOOL = '00000000-0000-4000-8000-000000000001'
const svc = service()
let toplanti = ''
let duyuru = ''

beforeAll(async () => {
  await svc.from('meetings').delete().like('note', 'T6 %')
  await svc.from('announcements').delete().like('title', 'T6 %')
  const m = await svc
    .from('meetings')
    .insert({ student_id: ELIF, with_whom: 'veli', starts_at: new Date(Date.now() - 86400000).toISOString(), note: 'T6 görüşme', created_by: REHBER_ID })
    .select('id')
    .single()
  toplanti = m.data!.id
  await svc.from('meetings').insert({ student_id: KEREM, with_whom: 'veli', starts_at: new Date(Date.now() - 86400000).toISOString(), note: 'T6 başka çocuk', created_by: REHBER_ID })
  const rehber = await signIn('rehber')
  const a = await rehber.from('announcements').insert({ school_id: SCHOOL, title: 'T6 okul duyurusu', body: 'Metin', scope: 'okul', created_by: REHBER_ID }).select('id').single()
  expect(a.error).toBeNull()
  duyuru = a.data!.id
})

afterAll(async () => {
  await svc.from('meetings').delete().like('note', 'T6 %')
  await svc.from('announcements').delete().like('title', 'T6 %')
})

describe('Görüşme durumu', () => {
  it('rehber durumu işaretler; veli durumu değiştiremez, yalnız kendi çocuğunun görüşmesini görür', async () => {
    const rehber = await signIn('rehber')
    expect((await rehber.from('meetings').update({ durum: 'yapildi' }).eq('id', toplanti)).error).toBeNull()
    expect((await svc.from('meetings').select('durum').eq('id', toplanti).single()).data!.durum).toBe('yapildi')
    expect((await rehber.from('meetings').update({ durum: 'baska' }).eq('id', toplanti)).error).not.toBeNull()

    const veli = await signIn('veliElif')
    expect((await veli.from('meetings').update({ durum: 'gelinmedi' }).eq('id', toplanti)).error).not.toBeNull()
    expect((await svc.from('meetings').select('durum').eq('id', toplanti).single()).data!.durum).toBe('yapildi')
    const gorunen = ((await veli.from('meetings').select('note').like('note', 'T6 %')).data ?? []).map((x) => x.note)
    expect(gorunen).toEqual(['T6 görüşme'])
  })
})

describe('Duyuru düzenleme, sabitleme, okunma', () => {
  it('yazan başlığı düzenler ve sabitler; kitle değiştirilemez; veli düzenleyemez', async () => {
    const rehber = await signIn('rehber')
    expect((await rehber.from('announcements').update({ title: 'T6 okul duyurusu (güncel)', pinned_at: new Date().toISOString() }).eq('id', duyuru)).error).toBeNull()
    const r = (await svc.from('announcements').select('title, pinned_at, updated_at').eq('id', duyuru).single()).data!
    expect(r.title).toBe('T6 okul duyurusu (güncel)')
    expect(r.pinned_at).not.toBeNull()
    expect(r.updated_at).not.toBeNull()
    expect((await rehber.from('announcements').update({ audience: ['ogretmen'] }).eq('id', duyuru)).error).not.toBeNull()

    const veli = await signIn('veliElif')
    await veli.from('announcements').update({ title: 'T6 veli değiştirdi' }).eq('id', duyuru)
    expect((await svc.from('announcements').select('title').eq('id', duyuru).single()).data!.title).toBe('T6 okul duyurusu (güncel)')
  })

  it('okuyan kendi kaydını yazar; oranı yalnız yazan ve yönetici görür; başkasının yerine yazılamaz', async () => {
    const veli = await signIn('veliElif')
    expect((await veli.from('announcement_reads').insert({ announcement_id: duyuru })).error).toBeNull()
    expect((await veli.from('announcement_reads').insert({ announcement_id: duyuru, profile_id: REHBER_ID })).error).not.toBeNull()
    expect(((await veli.from('announcement_reads').select('profile_id')).data ?? []).length).toBeGreaterThan(0)

    const rehber = await signIn('rehber')
    const o = (await rehber.rpc('duyuru_okunma', { ids: [duyuru] })).data as { okuyan: number; hedef: number }[]
    expect(o[0]!.okuyan).toBe(1)
    expect(o[0]!.hedef).toBeGreaterThanOrEqual(1)
    expect(((await veli.rpc('duyuru_okunma', { ids: [duyuru] })).data ?? []).length).toBe(0)
    expect(((await (await signIn('matematik')).rpc('duyuru_okunma', { ids: [duyuru] })).data ?? []).length).toBe(0)
  })
})

describe('Kısa adlar', () => {
  it('deneme ve kazanımda kısa ad sütunu var; boş kısa ad reddedilir', async () => {
    const e = (await svc.from('exams').select('id, short_name').limit(1).single()).data!
    expect(e).toHaveProperty('short_name')
    expect((await svc.from('exams').update({ short_name: ' ' }).eq('id', e.id)).error).not.toBeNull()
    expect((await svc.from('outcomes').select('short_name').limit(1)).error).toBeNull()
  })
})
