// Sayfa parçası (lazy chunk) yüklenemezse: yayından hemen sonra ya da eski sekmede parça adresi bulunamayınca sunucu
// SPA yedeği olarak index.html döner ve tarayıcı bunu o adres için saatlerce önbellekte tutar; düz yenileme aynı bozuk
// yanıtı yeniden kullanır. Bu yüzden önce parça önbelleği atlanarak yeniden indirilir, sonra sayfa yenilenir.
const PARCA_HATASI = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i

const mesaj = (e: unknown) => String((e as { message?: unknown })?.message ?? e ?? '')

export const parcaHatasi = (e: unknown): boolean => PARCA_HATASI.test(mesaj(e))

/** Hata mesajındaki parça adreslerini (aynı site) önbelleği atlayarak yeniden indirir. */
export async function parcaTazele(e: unknown): Promise<void> {
  const adresler = [...new Set(mesaj(e).match(/https?:\/\/[^\s'")]+/g) ?? [])].filter((u) => {
    try {
      return new URL(u).origin === location.origin
    } catch {
      return false
    }
  })
  await Promise.all(adresler.map((u) => fetch(u, { cache: 'reload', credentials: 'same-origin' }).catch(() => null)))
}

/** Parçayı tazeleyip sayfayı yeniler (yenilenirken hata sınırı "Yeni sürüm yükleniyor…" gösterir). */
export async function parcaYenile(e: unknown): Promise<void> {
  ;(window as Window & { __bkYenileniyor?: boolean }).__bkYenileniyor = true
  await parcaTazele(e)
  location.reload()
}
