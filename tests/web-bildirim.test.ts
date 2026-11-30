// Web bildirimi (0108): abonelik yetkileri (RLS), kuyruk ve uçtan uca gönderim
// (bildirim eklenir → tetikleyici → pg_net → bildirim-gonder → push servisi). Push servisi sahtedir; gelen içerik
// tarayıcının yapacağı gibi çözülür ve telefona gidecek başlık / metin / bağlantı doğrulanır.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { ACCOUNTS, anon, service, signIn } from './helpers'
import { sahteAbonelik, sahtePushBaslat, type SahteAbonelik } from './sahte-push'
import { BILDIRIM_BASLIK, pushAdresiGecerli, pushIcerik } from '../supabase/functions/_shared/bildirim'
import { readFileSync } from 'node:fs'

const FN = `${process.env.VITE_SUPABASE_URL}/functions/v1/bildirim-gonder`
let push: Awaited<ReturnType<typeof sahtePushBaslat>>
const svc = service()
const kimlik = async (who: keyof typeof ACCOUNTS) => (await svc.from('profiles').select('id').eq('email', ACCOUNTS[who][0]).single()).data!.id as string
let veliId = ''
let rehberId = ''
const temizle: string[] = []

async function aboneEt(who: keyof typeof ACCOUNTS, a: SahteAbonelik) {
  const c = await signIn(who)
  const { error } = await c.rpc('push_abone_ol', { p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth, p_cihaz: 'test' })
  temizle.push(a.endpoint)
  push.ekle(a)
  return { c, error }
}
async function bildirimEkle(user_id: string, text: string, link: Record<string, unknown> = { page: 'raporlar' }) {
  const { data, error } = await svc.from('notifications').insert({ user_id, text, link }).select('id').single()
  if (error) throw error
  return data.id as string
}

beforeAll(async () => {
  push = await sahtePushBaslat()
  veliId = await kimlik('veliElif')
  rehberId = await kimlik('rehber')
  // Gönderici adresini kendisi yazar (GET); yerelde http://kong:8000/functions/v1/bildirim-gonder
  const r = await fetch(FN)
  expect(r.ok).toBe(true)
})
afterAll(async () => {
  await svc.from('push_abonelikler').delete().in('endpoint', temizle)
  await push?.kapat()
})

describe('saf kurallar', () => {
  it('başlıklar uygulama içi bildirim türü adlarıyla aynı', () => {
    // NTYPES (src/lib/notifications.ts) React bileşenleri içe aktardığı için kaynak metinden okunur
    const kaynak = readFileSync('src/lib/notifications.ts', 'utf8')
    const ntypes = Object.fromEntries([...kaynak.matchAll(/^\s+(\w+): \{ label: '([^']+)'/gm)].map((m) => [m[1], m[2]]))
    expect(ntypes).toEqual(BILDIRIM_BASLIK)
  })
  it('içerik: tür başlığı, metin (uzunsa kısaltılır), bildirimi açan bağlantı', () => {
    const k = pushIcerik({ id: 'abc', metin: '  Yeni   ödev:\nMatematik ', tur: 'odev_yeni' })
    expect(k).toEqual({ id: 'abc', baslik: 'Yeni ödev', govde: 'Yeni ödev: Matematik', url: '/?bildirim=abc' })
    expect(pushIcerik({ id: 'x', metin: 'a'.repeat(400), tur: null }).govde).toHaveLength(178)
    expect(pushIcerik({ id: 'x', metin: 'm', tur: 'bilinmeyen' }).baslik).toBe('Genel')
  })
  it('yalnız gerçek push servislerine gönderilir (SSRF)', () => {
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://web.push.apple.com/QGx',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://wns2-db5p.notify.windows.com/w/?token=x',
    ])
      expect(pushAdresiGecerli(ok), ok).toBe(true)
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com.kotu.com/x',
      'https://kong:8000/rest/v1/profiles',
      'https://169.254.169.254/latest',
      'https://user:pw@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'javascript:alert(1)',
      'bozuk',
    ])
      expect(pushAdresiGecerli(bad), bad).toBe(false)
    expect(pushAdresiGecerli('http://host.docker.internal:54397/push/x', ['http://host.docker.internal:54397'])).toBe(true)
  })
})

describe('abonelik yetkileri', () => {
  it('oturumsuz kişi abone olamaz, tabloyu okuyamaz', async () => {
    const a = sahteAbonelik()
    const { error } = await anon().rpc('push_abone_ol', { p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth })
    expect(error).not.toBeNull()
    const { data } = await anon().from('push_abonelikler').select('id')
    expect(data ?? []).toHaveLength(0)
  })

  it('onay bekleyen hesap abone olamaz', async () => {
    const c = await signIn('bekleyenMert')
    const a = sahteAbonelik()
    const { error } = await c.rpc('push_abone_ol', { p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth })
    expect(error?.message).toMatch(/onaylı hesap/)
  })

  it('kişi yalnız kendi cihazını görür ve siler; doğrudan ekleyemez', async () => {
    const a = sahteAbonelik()
    const { c, error } = await aboneEt('veliElif', a)
    expect(error).toBeNull()
    const kendi = await c.from('push_abonelikler').select('endpoint, user_id, cihaz')
    expect(kendi.data?.map((x) => x.endpoint)).toContain(a.endpoint)
    const rehber = await signIn('rehber')
    expect((await rehber.from('push_abonelikler').select('id').eq('endpoint', a.endpoint)).data).toHaveLength(0)
    // başkasının cihazını silemez
    await rehber.from('push_abonelikler').delete().eq('endpoint', a.endpoint)
    expect((await svc.from('push_abonelikler').select('id').eq('endpoint', a.endpoint)).data).toHaveLength(1)
    // doğrudan ekleme kapalı
    const b = sahteAbonelik()
    const ins = await c.from('push_abonelikler').insert({ user_id: veliId, school_id: '00000000-0000-0000-0000-000000000000', endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth })
    expect(ins.error).not.toBeNull()
    // kendi cihazını kapatır
    await c.rpc('push_abonelik_sil', { p_endpoint: a.endpoint })
    expect((await svc.from('push_abonelikler').select('id').eq('endpoint', a.endpoint)).data).toHaveLength(0)
  })

  it('aynı tarayıcıda başka hesap abone olunca cihaz yeni hesaba geçer (ortak bilgisayar)', async () => {
    const a = sahteAbonelik()
    await aboneEt('veliElif', a)
    await aboneEt('rehber', a)
    const { data } = await svc.from('push_abonelikler').select('user_id').eq('endpoint', a.endpoint)
    expect(data).toEqual([{ user_id: rehberId }])
    await svc.from('push_abonelikler').delete().eq('endpoint', a.endpoint)
  })

  it('kuyruk, gönderici adresi ve kuyruk fonksiyonu kullanıcıya kapalı', async () => {
    const c = await signIn('veliElif')
    expect((await c.from('push_kuyruk').select('id')).data ?? []).toHaveLength(0)
    expect((await c.from('bildirim_ayar').select('gonderici_url')).data ?? []).toHaveLength(0)
    expect((await c.rpc('push_kuyruk_al', { p_limit: 5 })).error).not.toBeNull()
    expect((await c.rpc('bildirim_gonderici_kaydet', { p_url: 'https://kotu.example' })).error).not.toBeNull()
    expect((await svc.from('bildirim_ayar').select('gonderici_url').single()).data?.gonderici_url).toMatch(/\/functions\/v1\/bildirim-gonder$/)
  })
})

describe('gönderim', () => {
  it('bildirim eklenince abone cihaza şifreli gider: başlık, metin, bildirimi açan bağlantı, VAPID', async () => {
    const a = sahteAbonelik()
    await aboneEt('veliElif', a)
    const id = await bildirimEkle(veliId, 'Öğretmeniniz yeni bir gelişim raporu gönderdi.', { report: '00000000-0000-4000-8000-00000000abcd' })
    await push.bekle(() => push.gelen.some((g) => g.yol === a.yol))
    const g = push.gelen.find((x) => x.yol === a.yol)!
    expect(g.icerik).toEqual({ id, baslik: 'Yeni rapor', govde: 'Öğretmeniniz yeni bir gelişim raporu gönderdi.', url: `/?bildirim=${id}` })
    expect(String(g.headers.authorization)).toMatch(/^vapid t=.+, k=/)
    expect(g.headers['content-encoding']).toBe('aes128gcm')
    expect(Number(g.headers.ttl)).toBeGreaterThan(0)
    // kuyruk boşaldı
    expect((await svc.from('push_kuyruk').select('id').eq('notification_id', id)).data).toHaveLength(0)
  })

  it('abonesi olmayan kişinin bildirimi kuyruğa girmez', async () => {
    const id = await bildirimEkle(rehberId, 'Kuyruğa girmemeli')
    expect((await svc.from('push_kuyruk').select('id').eq('notification_id', id)).data).toHaveLength(0)
  })

  it('toplu bildirim (tek deyimde birden çok satır) her biri için bir kez gider; kişinin tüm cihazlarına', async () => {
    const tel = sahteAbonelik()
    const pc = sahteAbonelik()
    await aboneEt('veliElif', tel)
    await aboneEt('veliElif', pc)
    const { data, error } = await svc
      .from('notifications')
      .insert([1, 2, 3].map((i) => ({ user_id: veliId, text: `Toplu bildirim ${i}`, link: { page: 'takvim' } })))
      .select('id')
    expect(error).toBeNull()
    const ids = data!.map((x) => x.id as string)
    await push.bekle(() => ids.every((id) => [tel.yol, pc.yol].every((y) => push.gelen.some((g) => g.yol === y && g.icerik?.id === id))))
    await new Promise((r) => setTimeout(r, 1500))
    for (const y of [tel.yol, pc.yol]) expect(push.gelen.filter((g) => g.yol === y && ids.includes(g.icerik?.id ?? ''))).toHaveLength(3)
  })

  it('push servisi "abonelik yok" (410) derse cihaz kaydı silinir', async () => {
    const a = sahteAbonelik()
    await aboneEt('veliElif', a)
    push.kod(a.yol, 410)
    await bildirimEkle(veliId, 'Eski cihaza gidecek')
    await push.bekle(() => push.gelen.some((g) => g.yol === a.yol))
    const t = Date.now()
    while ((await svc.from('push_abonelikler').select('id').eq('endpoint', a.endpoint)).data?.length && Date.now() - t < 10_000) await new Promise((r) => setTimeout(r, 300))
    expect((await svc.from('push_abonelikler').select('id').eq('endpoint', a.endpoint)).data).toHaveLength(0)
  })

  it('bilinmeyen adrese gönderilmez, kayıt silinir (SSRF koruması)', async () => {
    const c = await signIn('veliElif')
    const endpoint = 'https://kotu.example.com/push/1'
    const a = sahteAbonelik()
    expect((await c.rpc('push_abone_ol', { p_endpoint: endpoint, p_p256dh: a.p256dh, p_auth: a.auth })).error).toBeNull()
    temizle.push(endpoint)
    await bildirimEkle(veliId, 'Gitmemeli')
    const t = Date.now()
    while ((await svc.from('push_abonelikler').select('id').eq('endpoint', endpoint)).data?.length && Date.now() - t < 15_000) await new Promise((r) => setTimeout(r, 300))
    expect((await svc.from('push_abonelikler').select('id').eq('endpoint', endpoint)).data).toHaveLength(0)
  })
})
