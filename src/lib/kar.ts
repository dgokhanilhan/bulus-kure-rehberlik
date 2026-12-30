// Yılbaşı kar süsü: 26 Aralık 2026 - 3 Ocak 2027 (Türkiye saati), yalnız Buluş Küre Koleji sitesinde. Süre dolunca kendiliğinden kalkar.
// Yalnız görünüm: veri, PDF ve raporlara dokunmaz. Kişi profil menüsünden bu cihazda kapatabilir.
import { useSyncExternalStore } from 'react'
import { KURUM } from './kurum'
import { VARSAYILAN_KURUM } from './kurumMarka'

export const KAR_BASLANGIC = Date.parse('2026-12-26T00:00:00+03:00')
/** 3 Ocak gecesi 24.00 */
export const KAR_BITIS = Date.parse('2027-01-04T00:00:00+03:00')
/** Yağış 30 Aralık 2026'da kapatıldı: telefonda ilk 10 sn işlemciyi ~5 kat yoruyordu. Kartlardaki kar ve kutlama durur. */
export const KAR_YAGAR = false
export const karZamani = (simdi: number, kurum: string) => kurum === VARSAYILAN_KURUM && simdi >= KAR_BASLANGIC && simdi < KAR_BITIS

const ANAHTAR = 'bk-kar-kapali'
let kapali = (() => {
  try { return localStorage.getItem(ANAHTAR) === '1' } catch { return false }
})()
const dinleyiciler = new Set<() => void>()
const haberVer = () => dinleyiciler.forEach((f) => f())

export function karSec(acik: boolean) {
  kapali = !acik
  try {
    if (acik) localStorage.removeItem(ANAHTAR)
    else localStorage.setItem(ANAHTAR, '1')
  } catch { /* özel pencere: yalnız bu oturum */ }
  haberVer()
}

function abone(f: () => void) {
  dinleyiciler.add(f)
  // Sayfa açık kalsa da süre dolunca kalkar (uyuyan sekmede zamanlayıcı gecikirse sekmeye dönünce)
  const kalan = KAR_BITIS - Date.now()
  const t = kalan > 0 && kalan < 2 ** 31 ? setTimeout(f, kalan + 50) : undefined
  document.addEventListener('visibilitychange', f)
  return () => {
    dinleyiciler.delete(f)
    clearTimeout(t)
    document.removeEventListener('visibilitychange', f)
  }
}
/** 'yok': süre dışında (hiçbir iz yok) · 'kapali': kişi kapattı · 'acik' */
export const useKar = () => useSyncExternalStore(abone, () => (!karZamani(Date.now(), KURUM.slug) ? 'yok' : kapali ? 'kapali' : 'acik'))
