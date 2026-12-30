// Varsayılan tazelik süresi: sayfalar arasında gezerken az önce gelen veri yeniden indirilmez (veri çıkışı ve hız).
// Bu cihazdan bir şey yazıldıysa o andan önce gelen bütün veriler bayat sayılır: kaydettiğini görmeyen ekran kalmaz.
export const TAZE_SURE = 30_000

/**
 * Açılışta ve sayfa gezerken kendiliğinden giden çağrılar. Listede olmayan RPC yazma sayılır (güvenli taraf).
 * İlk grup veritabanında STABLE tanımlıdır, yani yazamaz; ikinci grup yalnız günlük tutar, ekrandaki veriyi değiştirmez.
 */
const OKUMA_RPC = [
  'public_school_info', 'requires_mfa', 'teacher_classes', 'my_conversations', 'child_contacts', 'oda_okunmamis', 'oda_kanallari',
  'acilis_bekleyenler', 'acilis_yenilikler', 'attendance_limits', 'attendance_watchlist', 'aile_hedefleri', 'duyuru_okunma',
  'etut_ogretmen_branslari', 'etut_deneme_gozetmen_hucreleri', 'etut_deneme_eksiklerim',
]
const GUNLUK_RPC = ['etkinlik_yaz', 'hata_kaydet']
const OKUMA = new RegExp(`/rpc/(${[...OKUMA_RPC, ...GUNLUK_RPC].join('|')})(\\?|$)`)

let sonYazma = 0

export function yazmaMi(url: string, method = 'GET'): boolean {
  const m = method.toUpperCase()
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return false
  return !url.includes('/auth/v1/') && !OKUMA.test(url)
}

/** Yazma isteği başlarken ve bitince işaretlenir (arada başlayan okuma da bayat sayılsın). */
export function yazmaIzle(f: typeof fetch, simdi: () => number = Date.now): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const yaz = yazmaMi(url, init?.method ?? (input instanceof Request ? input.method : 'GET'))
    if (yaz) sonYazma = simdi()
    try {
      return await f(input, init)
    } finally {
      if (yaz) sonYazma = simdi()
    }
  }
}

export const tazelik = (q: { state: { dataUpdatedAt: number } }): number => (q.state.dataUpdatedAt <= sonYazma ? 0 : TAZE_SURE)
