// Quiz sonuçları (0131): modül kapısı, sınıf + ders yetkisi, taslağın gizliliği, veliye yalnız kendi çocuğu, düzeltme bildirimi.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { quizMesaji } from '../src/lib/quiz'
import { ELIF, KEREM, anon, inDays, notesOf, service, sid, signIn, signInAdminAal2, snap } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const AYSE = sid('1185')
const KONU = 'Test quiz kesirler'
let mat: SupabaseClient, fen: SupabaseClient, rehber: SupabaseClient, veli: SupabaseClient, veliK: SupabaseClient, elif: SupabaseClient
let A = '', B = '', MAT = '', FEN = '', Q = ''

const modul = (acik: boolean) => svc.from('school_settings').upsert({ school_id: SCHOOL, key: 'modul.quiz', value: acik }, { onConflict: 'school_id,key' })
async function temizle() {
  await svc.from('quizler').delete().like('konu', 'Test quiz%')
  await svc.from('school_settings').delete().eq('school_id', SCHOOL).eq('key', 'modul.quiz')
}
const yeni = (c: SupabaseClient, p: Record<string, unknown> = {}) =>
  c.rpc('quiz_kaydet', { p_id: null, p_class: A, p_course: MAT, p_konu: KONU, p_soru: 10, p_tarih: inDays(0), p_not: null, ...p })
const gir = (c: SupabaseClient, items: Record<string, unknown>[], q = Q) => c.rpc('quiz_sonuc_kaydet', { p_quiz: q, p_items: items })
const aile = async (c: SupabaseClient, s: string) => ((await c.rpc('quiz_aile', { p_student: s })).data ?? []) as Record<string, unknown>[]

beforeAll(async () => {
  await temizle()
  ;[mat, fen, rehber, veli, veliK, elif] = await Promise.all([signIn('matematik'), signIn('fen'), signIn('rehber'), signIn('veliElif'), signIn('veliKerem'), signIn('elif')])
  const c = (await svc.from('classes').select('id, name').eq('school_id', SCHOOL).in('name', ['8/A', '8/B'])).data!
  A = c.find((x) => x.name === '8/A')!.id
  B = c.find((x) => x.name === '8/B')!.id
  const d = (await svc.from('courses').select('id, name').eq('school_id', SCHOOL).in('name', ['Matematik', 'Fen Bilimleri'])).data!
  MAT = d.find((x) => x.name === 'Matematik')!.id
  FEN = d.find((x) => x.name === 'Fen Bilimleri')!.id
})
afterAll(temizle)

describe('modül ve yetki', () => {
  it('modül kapalıyken açılmaz; tablolar istemciye her zaman kapalı', async () => {
    expect((await mat.rpc('quiz_liste')).error?.message).toContain('kapalı')
    expect((await yeni(mat)).error).not.toBeNull()
    await modul(true)
    for (const c of [mat, rehber, veli, elif, anon()]) {
      expect((await c.from('quizler').select('id')).error).not.toBeNull()
      expect((await c.from('quiz_sonuclari').select('student_id')).error).not.toBeNull()
    }
    expect((await anon().rpc('quiz_liste')).error).not.toBeNull()
    for (const f of ['quiz_bildir', 'quiz_kilitle']) expect((await mat.rpc(f, { p_quiz: A })).error).not.toBeNull()
  })
  it('öğretmen yalnız kendi sınıf ve dersine quiz açar', async () => {
    const s = (await mat.rpc('quiz_secenekler')).data as { sinif: string; ders: string }[]
    expect(s).toEqual([expect.objectContaining({ sinif: '8/A', ders: 'Matematik', benim: true })])
    expect((await veli.rpc('quiz_secenekler')).data).toEqual([])
    // Yönetici bütün sınıfları görür; okutulan dersi olan sınıfta yalnız okutulan dersler ve öğretmeni gelir
    const hepsi = (await (await signInAdminAal2()).rpc('quiz_secenekler')).data as { class_id: string; course_id: string; ders: string; ogretmen: string | null; benim: boolean }[]
    expect(hepsi.find((x) => x.class_id === A && x.course_id === MAT)).toMatchObject({ benim: false, ogretmen: expect.any(String) })
    const okutulan = new Set([
      ...(await svc.from('timetable').select('course_id').eq('class_id', A)).data!.map((x) => x.course_id),
      ...(await svc.from('teaching_assignments').select('course_id').eq('class_id', A)).data!.map((x) => x.course_id),
    ])
    expect(new Set(hepsi.filter((x) => x.class_id === A).map((x) => x.course_id))).toEqual(okutulan)
    expect((await yeni(mat, { p_class: B })).error).not.toBeNull()
    expect((await yeni(mat, { p_course: FEN })).error).not.toBeNull()
    expect((await yeni(veli)).error).not.toBeNull()
    expect((await yeni(elif)).error).not.toBeNull()
    expect((await yeni(mat, { p_konu: ' ' })).error).not.toBeNull()
    expect((await yeni(mat, { p_soru: 0 })).error).not.toBeNull()
    expect((await yeni(mat, { p_tarih: inDays(1) })).error).not.toBeNull()
    const r = await yeni(mat)
    expect(r.error).toBeNull()
    Q = r.data as string
  })
  it('başka branş öğretmeni görmez ve yazamaz; rehber öğretmen ve yönetici görür', async () => {
    expect(((await fen.rpc('quiz_liste')).data as { id: string }[]).some((x) => x.id === Q)).toBe(false)
    expect((await fen.rpc('quiz_detay', { p_quiz: Q })).error).not.toBeNull()
    expect((await gir(fen, [{ student_id: ELIF, yanlis: 1, bos: 0 }])).error).not.toBeNull()
    expect((await fen.rpc('quiz_gonder', { p_quiz: Q })).error).not.toBeNull()
    expect((await fen.rpc('quiz_sil', { p_quiz: Q })).error).not.toBeNull()
    expect(((await rehber.rpc('quiz_liste')).data as { id: string }[]).some((x) => x.id === Q)).toBe(true)
    const admin = await signInAdminAal2()
    expect((await admin.rpc('quiz_detay', { p_quiz: Q })).data).toMatchObject({ yaz: true, sinif: '8/A', ders: 'Matematik' })
  })
  it('veli ve öğrenci öğretmen fonksiyonlarını kullanamaz, başka öğrenciyi göremez', async () => {
    for (const c of [veli, elif]) {
      expect((await c.rpc('quiz_liste')).error).not.toBeNull()
      expect((await c.rpc('quiz_detay', { p_quiz: Q })).error).not.toBeNull()
      expect((await c.rpc('quiz_aile', { p_student: KEREM })).error).not.toBeNull()
    }
    expect((await mat.rpc('quiz_aile', { p_student: ELIF })).error).not.toBeNull()
  })
})

describe('taslak → gönderme → düzeltme', () => {
  it('taslak sessizdir ve aileye görünmez; hatalı sonuç reddedilir', async () => {
    const once = await snap()
    expect((await gir(mat, [{ student_id: ELIF, yanlis: 8, bos: 3 }])).error).not.toBeNull()
    expect((await gir(mat, [{ student_id: ELIF, yanlis: -1, bos: 3 }])).error).not.toBeNull()
    expect((await gir(mat, [{ student_id: ELIF, yanlis: 1 }])).error).not.toBeNull()
    expect((await gir(mat, [{ student_id: KEREM, yanlis: 1, bos: 0 }])).error).not.toBeNull() // 8/B öğrencisi
    expect((await mat.rpc('quiz_gonder', { p_quiz: Q })).error).not.toBeNull() // hiç sonuç yok
    expect((await gir(mat, [{ student_id: ELIF, yanlis: 1, bos: 1, not: 'Güzel çalışma.' }, { student_id: AYSE, girmedi: true }])).data).toBe(0)
    expect(await aile(veli, ELIF)).toEqual([])
    expect(await notesOf(veli, once)).toEqual([])
    const d = (await mat.rpc('quiz_detay', { p_quiz: Q })).data as { veli_sayisi: number; ogrenciler: { id: string; girildi: boolean; yanlis: number | null }[] }
    expect(d.veli_sayisi).toBeGreaterThan(0)
    // Girilmeyen öğrenci sıfır değil, girilmedi
    expect(d.ogrenciler.filter((o) => o.id !== ELIF && o.id !== AYSE).every((o) => !o.girildi && o.yanlis === null)).toBe(true)
  })
  it('gönderince her veliye yalnız kendi çocuğu gider; ikinci kez gönderilemez', async () => {
    const once = await snap()
    const n = (await mat.rpc('quiz_gonder', { p_quiz: Q })).data as number
    const yeniler = (await svc.from('notifications').select('id, text, type, link').eq('type', 'quiz')).data!.filter((x) => !once.has(x.id))
    expect(yeniler).toHaveLength(n)
    expect(new Set(yeniler.map((x) => x.link.sid))).toEqual(new Set([ELIF])) // girmedi ve girilmeyen öğrencilere bildirim yok
    expect(await notesOf(veli, once)).toEqual([quizMesaji('Elif Yıldız', 'Matematik', 10, 1, 1, KONU)])
    expect(await notesOf(veliK, once)).toEqual([])
    expect((await mat.rpc('quiz_gonder', { p_quiz: Q })).error).not.toBeNull()
  })
  it('aile kendi sonucunu görür; sınıf ortalaması ve başka öğrenci yok', async () => {
    for (const c of [veli, elif]) {
      const l = await aile(c, ELIF)
      expect(l).toHaveLength(1)
      expect(l[0]).toMatchObject({ ders: 'Matematik', konu: KONU, soru: 10, dogru: 8, yanlis: 1, bos: 1, not: 'Güzel çalışma.' })
      expect(Object.keys(l[0]!).sort()).toEqual(['bos', 'ders', 'dogru', 'girmedi', 'id', 'konu', 'not', 'ortak_not', 'soru', 'tarih', 'yanlis'])
    }
  })
  it('düzeltme yalnız sonucu değişenin velisine gider; not değişikliği bildirim üretmez', async () => {
    let once = await snap()
    expect((await gir(mat, [{ student_id: ELIF, yanlis: 1, bos: 1, not: 'Yeni not' }])).data).toBe(0)
    expect(await notesOf(veli, once)).toEqual([])
    expect((await gir(mat, [{ student_id: ELIF, sil: true }])).error).not.toBeNull()
    once = await snap()
    expect((await gir(mat, [{ student_id: ELIF, yanlis: 0, bos: 1 }])).data).toBeGreaterThan(0)
    expect(await notesOf(veli, once)).toEqual([`Elif Yıldız, Matematik quizinin sonucu güncellendi: 10 soruda 9 doğru, 0 yanlış, 1 boş. Konu: ${KONU}.`])
    once = await snap()
    expect((await yeni(mat, { p_id: Q, p_soru: 12 })).error).toBeNull()
    expect((await notesOf(veli, once))[0]).toContain('12 soruda 11 doğru')
    once = await snap()
    await gir(mat, [{ student_id: ELIF, girmedi: true }])
    expect((await notesOf(veli, once))[0]).toContain('quize katılmadı')
    expect((await aile(veli, ELIF))[0]).toMatchObject({ girmedi: true, dogru: null })
  })
  it('silince aileden de kalkar', async () => {
    expect((await mat.rpc('quiz_sil', { p_quiz: Q })).error).toBeNull()
    expect(await aile(veli, ELIF)).toEqual([])
  })
})
