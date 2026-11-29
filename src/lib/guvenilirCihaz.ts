/**
 * "Bu cihaza 30 gün güven": iki adımlı doğrulamadan sonra bu tarayıcıdaki oturum 30 gün açık kalır.
 *
 * - Doğrulama kodu atlanmaz: güven yalnız açık oturumun süresini uzatır. Yeni girişte (çıkış yapıldıysa, şifre değiştiyse,
 *   "tüm cihazlardan çık" denildiyse) kod yine sorulur; veritabanı yöneticiden her zaman aal2 ister.
 * - Kayıt yalnız bu tarayıcıda durur (localStorage). Safari, Chrome ve ana ekran uygulaması ayrı cihaz sayılır.
 * - Süre son kod doğrulamasından sayılır; ayarlardan güven vermek süreyi bu tarihin ötesine uzatmaz.
 * - Güvenilmeyen cihazda yönetici oturumu kod doğrulamasından 8 saat sonra kapanır (önceki kural).
 */
export const GUVEN_GUN = 30
export const GUVEN_MS = GUVEN_GUN * 24 * 3600_000
export const YONETICI_SURE_MS = 8 * 3600_000

const KEY = 'bk.guven'

export interface GuvenKaydi {
  uid: string
  until: number
}

export function guvenOku(uid: string): GuvenKaydi | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<GuvenKaydi> | null
    return v && v.uid === uid && typeof v.until === 'number' ? { uid, until: v.until } : null
  } catch {
    return null
  }
}

/** Güven süresi son kod doğrulamasından (yoksa şimdiden) 30 gündür. Dönen değer bitiş zamanıdır (ms). */
export function guvenKaydet(uid: string, mfaAt: number | null, now = Date.now()): number {
  const until = Math.min(now, mfaAt ?? now) + GUVEN_MS
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid, until }))
  } catch {
    /* depolama kapalı: güven verilemez, oturum normal kurala göre kapanır */
  }
  return until
}

export function guvenSil() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* yok say */
  }
}

export type OturumKarari = { kapat: false } | { kapat: true; neden: 'guven' | 'yonetici' }

/**
 * Açık oturum kapanmalı mı? Saf fonksiyon (testli).
 * @param mfaAt bu oturumdaki son kod doğrulaması (ms); yoksa null
 * @param girisAt hesabın son giriş zamanı (ms); kod doğrulaması okunamazsa yedek
 */
export function oturumKarari(o: {
  yonetici: boolean
  guven: GuvenKaydi | null
  mfaAt: number | null
  girisAt: number | null
  now: number
}): OturumKarari {
  if (o.guven) return o.now > o.guven.until ? { kapat: true, neden: 'guven' } : { kapat: false }
  if (!o.yonetici) return { kapat: false }
  const bas = o.mfaAt ?? o.girisAt
  return bas && o.now - bas > YONETICI_SURE_MS ? { kapat: true, neden: 'yonetici' } : { kapat: false }
}
