// Web bildirimi (0108): bu cihazın (tarayıcının) bildirim durumu, açma / kapatma ve bildirime dokununca açılış.
// Gönderim sunucuda (bildirim-gonder); burada yalnız izin, abonelik ve arka plan betiği (public/bildirim-sw.js) var.
// Mobil uygulama paketinde (Capacitor) web bildirimi yok: orada ileride uygulama bildirimi kullanılır (docs/mobil.md).
import { supabase } from './supabase'
import { MOBIL } from './platform'

export type Destek =
  | 'var' // bu tarayıcı bildirim alabilir (Android Chrome, bilgisayar, ana ekrandan açılan iPhone/iPad)
  | 'ana-ekran' // iPhone / iPad tarayıcısı: önce ana ekrana eklenip oradan açılmalı
  | 'eski-ios' // ana ekrandan açılmış ama iOS 16.4'ten eski: güncelleme gerekir
  | 'yok' // desteklemeyen tarayıcı (uygulama içi tarayıcı vb.) ya da mobil paket

export type Cihaz = 'telefon' | 'tablet' | 'bilgisayar'

const SW = '/bildirim-sw.js'
const k = (uid: string, ad: 'durum' | 'soruldu') => `bk.bildirim.${ad}.${uid}`

const nav = () => (typeof navigator === 'undefined' ? null : navigator)
export const iosMu = () => {
  const n = nav()
  if (!n) return false
  // iPadOS 13+ kendini Mac olarak tanıtır; dokunmatik ekran ayırır
  return /iPad|iPhone|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1)
}
export const anaEkrandanMi = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (nav() as Navigator & { standalone?: boolean })?.standalone === true)

export function cihazTuru(): Cihaz {
  const n = nav()
  if (!n) return 'bilgisayar'
  const ua = n.userAgent
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1) || (/Android/.test(ua) && !/Mobile/.test(ua))) return 'tablet'
  if (/iPhone|iPod|Android|Mobile/.test(ua)) return 'telefon'
  return 'bilgisayar'
}

export function destek(): Destek {
  if (MOBIL || typeof window === 'undefined') return 'yok'
  const tam = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (iosMu() && !anaEkrandanMi()) return 'ana-ekran'
  if (tam && window.isSecureContext) return 'var'
  return iosMu() ? 'eski-ios' : 'yok'
}

/** Otomatik tarayıcı (Playwright) testlerinde pencere ve düğme kapalı; bildirim testleri bayrakla açar. */
export function testteKapali() {
  try {
    return nav()?.webdriver === true && localStorage.getItem('bk.bildirim.test') !== '1'
  } catch {
    return true
  }
}

export const izinDurumu = (): NotificationPermission => (typeof Notification === 'undefined' ? 'default' : Notification.permission)

const oku = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const yaz = (key: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(key)
    else localStorage.setItem(key, v)
  } catch {
    /* gizli sekme */
  }
}
/** Bu kişi bu cihazda: 'acik' (açtı), 'kapali' (ayarlardan bilerek kapattı) ya da hiç seçmedi (null). */
export const tercih = (uid: string) => oku(k(uid, 'durum')) as 'acik' | 'kapali' | null
export const soruldu = (uid: string) => oku(k(uid, 'soruldu')) === '1'
export const sorulduIsaretle = (uid: string) => yaz(k(uid, 'soruldu'), '1')

const b64ToBytes = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

let anahtarSozu: Promise<string> | null = null
/** VAPID genel anahtarı (gizli değildir; sunucudan bir kez alınır). */
export function genelAnahtar(): Promise<string> {
  // Basit GET (ek başlık yok → tarayıcı ön istek atmaz); fonksiyon JWT istemez
  anahtarSozu ??= fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bildirim-gonder`)
    .then(async (r) => {
      if (!r.ok) throw new Error(`anahtar ${r.status}`)
      return ((await r.json()) as { publicKey: string }).publicKey
    })
    .catch((e) => {
      anahtarSozu = null
      throw e
    })
  return anahtarSozu
}

/** Arka plan betiğini kaydeder (bildirim yalnız onunla gösterilir). Sayfa isteklerine karışmaz. */
export async function betikHazir(): Promise<ServiceWorkerRegistration> {
  const r = (await navigator.serviceWorker.getRegistration(SW)) ?? (await navigator.serviceWorker.register(SW, { scope: '/', updateViaCache: 'none' }))
  await navigator.serviceWorker.ready
  return r
}

async function mevcutAbonelik() {
  const r = await navigator.serviceWorker.getRegistration(SW)
  return (await r?.pushManager.getSubscription()) ?? null
}

async function sunucuyaYaz(s: PushSubscription) {
  const j = s.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const cihaz = `${cihazTuru()} · ${(navigator.userAgent.match(/(Edg|OPR|Chrome|CriOS|Firefox|FxiOS|Version)\/[\d.]+/)?.[0] ?? '').replace('Version', 'Safari')}`
  const { error } = await supabase.rpc('push_abone_ol', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_cihaz: cihaz })
  if (error) throw new Error(error.message)
}

/** Bu cihaz şu an bu kişi için bildirim alıyor mu? (tercih 'acik' + izin + tarayıcı aboneliği) */
export async function acikMi(uid: string) {
  if (destek() !== 'var' || izinDurumu() !== 'granted' || tercih(uid) !== 'acik') return false
  return !!(await mevcutAbonelik())
}

export type AcSonuc = 'acildi' | 'reddedildi' | 'kapatildi' | 'hata'

/**
 * Bildirimleri açar. Dokunma anında çağrılmalı: Safari izni yalnız kullanıcı dokunuşunda sorar; bu yüzden izin isteği
 * ilk satırda, beklemeden yapılır (betik ve anahtar önceden hazırlanır: hazirla()).
 */
export async function bildirimAc(uid: string): Promise<AcSonuc> {
  let izin: NotificationPermission
  try {
    izin = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  } catch {
    return 'hata'
  }
  if (izin === 'denied') return 'reddedildi'
  if (izin !== 'granted') return 'kapatildi'
  try {
    const [reg, key] = await Promise.all([betikHazir(), genelAnahtar()])
    let s = await reg.pushManager.getSubscription()
    // Anahtar değiştiyse (yeni VAPID) eski abonelik geçersizdir
    if (s && s.options.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(s.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== key) {
      await s.unsubscribe()
      s = null
    }
    s ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) })
    await sunucuyaYaz(s)
    yaz(k(uid, 'durum'), 'acik')
    sorulduIsaretle(uid)
    return 'acildi'
  } catch (e) {
    console.warn('[bildirim] açılamadı:', (e as Error).message)
    return 'hata'
  }
}

/** Bu cihazda kapatır (ayarlardan). `bilerek`: kişi kendisi kapattı → üst çubuktaki düğme bir daha çıkmaz. */
export async function bildirimKapat(uid: string, bilerek = true) {
  const s = await mevcutAbonelik().catch(() => null)
  if (s) {
    await supabase.rpc('push_abonelik_sil', { p_endpoint: s.endpoint })
    await s.unsubscribe().catch(() => {})
  }
  if (bilerek) yaz(k(uid, 'durum'), 'kapali')
}

/**
 * Çıkışta: bu tarayıcıya artık bu kişinin bildirimi gelmesin (ortak bilgisayar). Kişinin tercihi ('acik') kalır;
 * aynı kişi yeniden girince sessizce yeniden abone olunur (izin zaten verilmiş).
 */
export async function cikistaKapat() {
  if (destek() !== 'var') return
  const s = await mevcutAbonelik().catch(() => null)
  if (!s) return
  await Promise.race([supabase.rpc('push_abonelik_sil', { p_endpoint: s.endpoint }), new Promise((r) => setTimeout(r, 3000))])
  await s.unsubscribe().catch(() => {})
}

/**
 * Girişte: kişi bu cihazda daha önce açtıysa ve izin duruyorsa aboneliği tazeler (çıkışta silinmiş, süresi dolmuş ya da
 * tarayıcı yenilemiş olabilir). Açmadıysa betiği ve anahtarı hazırlar ki dokununca izin hemen sorulsun.
 */
export async function hazirla(uid: string): Promise<boolean> {
  if (destek() !== 'var') return false
  if (tercih(uid) === 'acik' && izinDurumu() === 'granted') {
    try {
      const [reg, key] = await Promise.all([betikHazir(), genelAnahtar()])
      const s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }))
      await sunucuyaYaz(s)
      return true
    } catch (e) {
      console.warn('[bildirim] yenilenemedi:', (e as Error).message)
      return false
    }
  }
  if (tercih(uid) !== 'kapali') void genelAnahtar().catch(() => {})
  return false
}

// ---------- Bildirime dokununca açılış ----------
const AC = 'bk.bildirim.ac'
/** /?bildirim=<id> ile açıldıysa kimliği saklar ve adresi temizler (giriş ekranından geçse de kaybolmaz). */
export function adrestenBildirimiAl() {
  if (typeof window === 'undefined') return
  const u = new URL(window.location.href)
  const id = u.searchParams.get('bildirim')
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return
  try {
    sessionStorage.setItem(AC, id)
  } catch {
    /* yok */
  }
  u.searchParams.delete('bildirim')
  window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
}
export function bekleyenBildirim(): string | null {
  try {
    const id = sessionStorage.getItem(AC)
    if (id) sessionStorage.removeItem(AC)
    return id
  } catch {
    return null
  }
}
