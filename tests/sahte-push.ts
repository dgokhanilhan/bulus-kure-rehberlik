// Testler için sahte push servisi (FCM / Apple yerine). Edge Function bu adrese (PUSH_YEREL_ADRESLER) gönderir;
// gelen istek tarayıcının yapacağı gibi çözülür (RFC 8291, aes128gcm) — telefona gidecek içerik testte okunur.
import { createServer, type Server } from 'node:http'
import { createECDH, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

export const SAHTE_PUSH_PORT = 54397
/** Edge Function konteynerinden bu bilgisayara ulaşılan köken (supabase/functions/.env → PUSH_YEREL_ADRESLER). */
export const SAHTE_PUSH_KOKEN = `http://host.docker.internal:${SAHTE_PUSH_PORT}`

export interface GelenPush {
  yol: string
  headers: Record<string, string | string[] | undefined>
  icerik: { id: string; baslik: string; govde: string; url: string } | null
}

const b64u = (b: Buffer) => b.toString('base64url')
const hkdf = (salt: Buffer, ikm: Buffer, info: Buffer, len: number) => {
  const prk = createHmac('sha256', salt).update(ikm).digest()
  return createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len)
}

/** Tarayıcı gibi bir abonelik anahtarı üretir; çözücü aynı anahtarla gelen içeriği açar. */
export function sahteAbonelik(yol = `/push/${randomBytes(6).toString('hex')}`) {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  const uaPublic = ecdh.getPublicKey()
  return {
    endpoint: `${SAHTE_PUSH_KOKEN}${yol}`,
    yol,
    p256dh: b64u(uaPublic),
    auth: b64u(auth),
    coz(body: Buffer): string {
      const salt = body.subarray(0, 16)
      const rs = body.readUInt32BE(16)
      const idlen = body[20]!
      const asPublic = body.subarray(21, 21 + idlen)
      const ciphertext = body.subarray(21 + idlen)
      if (ciphertext.length > rs) throw new Error('tek kayıt bekleniyordu')
      const shared = ecdh.computeSecret(asPublic)
      const ikm = hkdf(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32)
      const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
      const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)
      const d = createDecipheriv('aes-128-gcm', cek, nonce)
      d.setAuthTag(ciphertext.subarray(ciphertext.length - 16))
      const plain = Buffer.concat([d.update(ciphertext.subarray(0, ciphertext.length - 16)), d.final()])
      let end = plain.length - 1
      while (end >= 0 && plain[end] === 0) end--
      if (plain[end] !== 2) throw new Error('son kayıt sınırlayıcısı yok')
      return plain.subarray(0, end).toString('utf8')
    },
  }
}

export type SahteAbonelik = ReturnType<typeof sahteAbonelik>

/** Sahte servis: yol → abonelik eşlemesiyle gelen istekleri çözer. `kod` ile bir yol için yanıt kodu verilebilir (ör. 410). */
export async function sahtePushBaslat() {
  const gelen: GelenPush[] = []
  const abonelikler = new Map<string, SahteAbonelik>()
  const kodlar = new Map<string, number>()
  const server: Server = createServer((req, res) => {
    const parca: Buffer[] = []
    req.on('data', (c: Buffer) => parca.push(c))
    req.on('end', () => {
      const yol = req.url ?? ''
      const a = abonelikler.get(yol)
      let icerik: GelenPush['icerik'] = null
      try {
        icerik = a ? JSON.parse(a.coz(Buffer.concat(parca))) : null
      } catch {
        icerik = null
      }
      gelen.push({ yol, headers: req.headers, icerik })
      res.statusCode = kodlar.get(yol) ?? 201
      res.end()
    })
  })
  await new Promise<void>((ok, hata) => {
    server.once('error', hata)
    server.listen(SAHTE_PUSH_PORT, '0.0.0.0', () => ok())
  })
  return {
    gelen,
    ekle(a: SahteAbonelik) {
      abonelikler.set(a.yol, a)
    },
    kod(yol: string, k: number) {
      kodlar.set(yol, k)
    },
    /** Koşul sağlanana kadar bekler (pg_net + Edge Function zinciri birkaç saniye sürebilir). */
    async bekle(kosul: () => boolean, ms = 20_000) {
      const t = Date.now()
      while (!kosul()) {
        if (Date.now() - t > ms) throw new Error('push gelmedi')
        await new Promise((r) => setTimeout(r, 200))
      }
    },
    kapat: () =>
      new Promise<void>((ok) => {
        server.closeAllConnections()
        server.close(() => ok())
      }),
  }
}
