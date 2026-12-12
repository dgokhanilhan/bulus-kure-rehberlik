// Sayfa parçası (lazy chunk) yüklenemezse: yayından hemen sonra ya da eski sekmede parça adresi bulunamayınca sunucu
// SPA yedeği olarak index.html döner ve tarayıcı bunu o adres için saatlerce önbellekte tutar; düz yenileme aynı bozuk
// yanıtı yeniden kullanır. Bu yüzden önce parça önbelleği atlanarak yeniden indirilir, sonra sayfa yenilenir.
const PARCA_HATASI = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i

const mesaj = (e: unknown) => String((e as { message?: unknown })?.message ?? e ?? '')

export const parcaHatasi = (e: unknown): boolean => PARCA_HATASI.test(mesaj(e))

const ayniSite = (u: string) => {
  try {
    return new URL(u).origin === location.origin
  } catch {
    return false
  }
}

/** Parçanın içe aktardığı diğer parçalar ("./x.js"): bozuk önbellek bunlardan birinde de olabilir. */
async function bagimliliklar(yanit: Response | null, adres: string): Promise<string[]> {
  try {
    if (!yanit?.ok || !/javascript/i.test(yanit.headers.get('content-type') ?? '')) return []
    const metin = await yanit.text()
    return [...metin.matchAll(/["']\.\/([\w.-]+\.js)["']/g)].map((m) => new URL(m[1]!, adres).href)
  } catch {
    return []
  }
}

/** Hata mesajındaki parça adreslerini (aynı site) ve onların içe aktardığı parçaları (iki kat) önbelleği atlayarak
 *  yeniden indirir. Yayın sırasında bir alt parça SPA yedeği (index.html) olarak önbelleğe girmişse ana parça sağlam
 *  olsa da sayfa açılmaz; yalnız ana parçayı tazelemek yetmez. */
export async function parcaTazele(e: unknown): Promise<void> {
  const gorulen = new Set<string>()
  let sira = [...new Set(mesaj(e).match(/https?:\/\/[^\s'")]+/g) ?? [])].filter(ayniSite)
  for (let kat = 0; kat < 3 && sira.length; kat++) {
    sira = sira.filter((u) => !gorulen.has(u)).slice(0, 120 - gorulen.size)
    sira.forEach((u) => gorulen.add(u))
    const sonraki = await Promise.all(
      sira.map((u) =>
        fetch(u, { cache: 'reload', credentials: 'same-origin' })
          .catch(() => null)
          .then((r) => (kat < 2 ? bagimliliklar(r, u) : [])),
      ),
    )
    sira = [...new Set(sonraki.flat())].filter(ayniSite)
  }
}

/** Parçayı tazeleyip sayfayı yeniler (yenilenirken hata sınırı "Yeni sürüm yükleniyor…" gösterir). */
export async function parcaYenile(e: unknown): Promise<void> {
  ;(window as Window & { __bkYenileniyor?: boolean }).__bkYenileniyor = true
  await parcaTazele(e)
  location.reload()
}
