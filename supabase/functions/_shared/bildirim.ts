// Web bildirimi (0108): bildirim türünün başlığı, telefona giden içerik ve push servisi adresi denetimi.
// Saf fonksiyonlar: Edge Function (Deno) ve istemci testleri (Vitest) aynı dosyayı kullanır.

/** Bildirim türü → telefondaki başlık. src/lib/notifications.ts NTYPES etiketleriyle aynı (test kilitler). */
export const BILDIRIM_BASLIK: Record<string, string> = {
  nobet: 'Nöbet hatırlatması',
  etut: 'Etüt',
  odev_yeni: 'Yeni ödev',
  odev_kontrol: 'Ödev kontrol edildi',
  odev_hatirlatma: 'Ödev hatırlatması',
  mesaj: 'Yeni mesaj',
  duyuru: 'Yeni duyuru',
  sinav: 'Sınav',
  sinav_hatirlatma: 'Yaklaşan sınav',
  etkinlik: 'Etkinlik',
  devamsizlik: 'Devamsızlık',
  rapor: 'Yeni rapor',
  deneme: 'Deneme sonucu',
  gorev: 'Görev',
  gorusme: 'Görüşme',
  not: 'Rehberlik notu',
  kayit: 'Kayıt',
  bursluluk: 'Bursluluk',
  galeri: 'Galeri',
  oda: 'Öğretmenler Odası',
  servis: 'Servis',
  quiz: 'Quiz sonucu',
  program: 'Haftalık program',
  sistem: 'Sistem',
  diger: 'Genel',
}

export interface PushIcerik {
  id: string
  baslik: string
  govde: string
  url: string
}

/** Telefona giden içerik. Metin uygulamadaki bildirimle aynıdır (içerik uçtan uca şifreli gider; push servisi okuyamaz).
 *  Uzun metin kilit ekranına sığsın diye kısaltılır; tıklanınca uygulama bildirimi açar (/?bildirim=…). */
export function pushIcerik(n: { id: string; metin: string; tur: string | null }): PushIcerik {
  const metin = n.metin.replace(/\s+/g, ' ').trim()
  const govde = metin.length > 180 ? `${metin.slice(0, 177).trimEnd()}…` : metin
  return { id: n.id, baslik: BILDIRIM_BASLIK[n.tur ?? 'diger'] ?? BILDIRIM_BASLIK.diger!, govde, url: `/?bildirim=${n.id}` }
}

// Tarayıcıların push servisleri (Chrome/Edge-Android: FCM, Safari/iOS: Apple, Firefox: Mozilla, Edge-Windows: WNS).
const PUSH_HOST = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]

/**
 * Abonelik adresi gerçek bir push servisi mi? Gönderici bu adrese istek attığı için (SSRF) yalnız bilinen servisler, https.
 * yerel: yalnız yerel testlerde (PUSH_YEREL_ADRESLER) izin verilen tam köken listesi; canlıda tanımlanmaz.
 */
export function pushAdresiGecerli(endpoint: string, yerel: string[] = []): boolean {
  let u: URL
  try {
    u = new URL(endpoint)
  } catch {
    return false
  }
  if (yerel.includes(u.origin)) return true
  return u.protocol === 'https:' && !u.username && !u.password && (u.port === '' || u.port === '443') && PUSH_HOST.some((r) => r.test(u.hostname))
}
