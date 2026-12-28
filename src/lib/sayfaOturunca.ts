// Süs işleri açılışı geciktirmesin: sayfa yüklenip içeriği bir süre değişmeyince ve işlemci boşa çıkınca çalışır.
const ARA = 100
/** Bu kadar süre ne içerik değişir ne işlemci takılırsa sayfa oturmuştur (ms) */
export const SAKIN = 500
/** Bağlantı çok yavaşsa ya da sayfa hiç durulmazsa en geç bu sürede çalışır (ms) */
export const EN_GEC = 5000

/** f'yi sayfa oturunca bir kez çalıştırır; dönen işlev bekleyen işi iptal eder. */
export function sayfaOturunca(f: () => void): () => void {
  const bas = performance.now()
  let sonHareket = bas
  let onceki = bas
  const gozcu = new MutationObserver(() => (sonHareket = performance.now()))
  gozcu.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true })
  const bak = () => {
    const z = performance.now()
    if (z - onceki > ARA * 1.6) sonHareket = z // bekleme uzadı: işlemci hâlâ meşgul
    onceki = z
    if ((document.readyState === 'complete' && z - sonHareket >= SAKIN) || z - bas >= EN_GEC) {
      gozcu.disconnect()
      f()
    } else no = setTimeout(bak, ARA)
  }
  let no = setTimeout(bak, ARA)
  return () => {
    clearTimeout(no)
    gozcu.disconnect()
  }
}
