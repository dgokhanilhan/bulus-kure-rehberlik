// bildirim-gonder (0108): Web Push göndericisi.
//   GET  → VAPID genel anahtarı (tarayıcı abone olurken kullanır; gizli değildir).
//   POST → kuyruğu boşaltır: veritabanı tetikleyicisi (pg_net) ve iki dakikalık yedek iş çağırır.
// Çağrı hiçbir yetki taşımaz (JWT doğrulaması kapalı, config.toml): kim çağırırsa çağırsın yalnız kuyruktaki bildirimler,
// sahiplerinin abone olduğu cihazlara gider; kime ne gideceğini veritabanı belirler (push_kuyruk_al, yalnız service_role).
// Özel anahtar (VAPID_PRIVATE_KEY) ve service_role yalnız burada, Edge Function ortam değişkenlerinde.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { cors, json } from '../_shared/ai.ts'
import { pushAdresiGecerli, pushIcerik } from '../_shared/bildirim.ts'

const PUB = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const PRIV = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'https://buluskurementor.com'
const YEREL = (Deno.env.get('PUSH_YEREL_ADRESLER') ?? '').split(',').map((s) => s.trim()).filter(Boolean)

interface Satir {
  notification_id: string
  metin: string
  tur: string | null
  abonelik_id: string
  endpoint: string
  p256dh: string
  auth: string
}

const svc = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

/** Veritabanının uyandıracağı adres: bu fonksiyonun kendisi (yerelde http://kong:8000, canlıda https://<proje>.supabase.co). */
async function adresiKaydet() {
  const url = `${Deno.env.get('SUPABASE_URL')}/functions/v1/bildirim-gonder`
  await svc().rpc('bildirim_gonderici_kaydet', { p_url: url })
}

async function gonder(s: Satir): Promise<'ok' | 'sil' | 'hata'> {
  if (!pushAdresiGecerli(s.endpoint, YEREL)) return 'sil'
  const icerik = JSON.stringify(pushIcerik({ id: s.notification_id, metin: s.metin, tur: s.tur }))
  const d = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, icerik, {
    vapidDetails: { subject: SUBJECT, publicKey: PUB, privateKey: PRIV },
    TTL: 24 * 3600,
    urgency: 'high',
    topic: s.notification_id.replace(/-/g, '').slice(0, 32),
  })
  try {
    const r = await fetch(d.endpoint, { method: d.method, headers: d.headers as Record<string, string>, body: d.body as Uint8Array, signal: AbortSignal.timeout(10_000) })
    await r.body?.cancel()
    if (r.status === 404 || r.status === 410) return 'sil'
    if (!r.ok) console.warn(`[bildirim-gonder] push servisi ${new URL(s.endpoint).host}: ${r.status}`)
    return r.ok ? 'ok' : 'hata'
  } catch (e) {
    console.warn(`[bildirim-gonder] gönderilemedi (${new URL(s.endpoint).host}): ${(e as Error).message}`)
    return 'hata'
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!PUB || !PRIV) return json({ error: 'Bildirim anahtarı tanımlı değil.' }, 503)
  if (req.method === 'GET') {
    await adresiKaydet().catch(() => {})
    return json({ publicKey: PUB })
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const db = svc()
  let gonderilen = 0
  let silinen = 0
  const basla = Date.now()
  // Toplu bildirimde (ör. 10:00 veli bildirimi) kuyruk birkaç parti sürebilir; 40 sn'den uzun sürerse yedek iş devam eder.
  while (Date.now() - basla < 40_000) {
    const { data, error } = await db.rpc('push_kuyruk_al', { p_limit: 200 })
    if (error) return json({ error: error.message }, 500)
    const satirlar = (data ?? []) as Satir[]
    if (!satirlar.length) break
    const sil = new Set<string>()
    for (let i = 0; i < satirlar.length; i += 20) {
      const sonuc = await Promise.all(satirlar.slice(i, i + 20).map(gonder))
      sonuc.forEach((x, j) => {
        if (x === 'ok') gonderilen++
        if (x === 'sil') sil.add(satirlar[i + j]!.abonelik_id)
      })
    }
    if (sil.size) {
      await db.from('push_abonelikler').delete().in('id', [...sil])
      silinen += sil.size
    }
  }
  return json({ gonderilen, silinen })
})
