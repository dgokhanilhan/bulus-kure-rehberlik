// Davet bağlantısının yönlendirme adresi: yalnız kurumların kendi alan adları (SITE_ORIGINS; aynı veritabanını kullanan
// her kurum ayrı adreste yayınlanır, src/lib/kurumMarka.ts). İstemciden gelen adres kesin listeyle karşılaştırılır;
// listede yoksa canlı adrese düşer (başka bir alan adına yönlendirme yapılamaz).
// Yerel geliştirme/test için DAVET_YEREL_ADRESLER (virgülle) yalnız localhost / 127.0.0.1 adreslerini ekleyebilir;
// başka bir adres yazılsa da yok sayılır. Canlıda bu değişken tanımlanmaz.
export const SITE_ORIGIN = 'https://buluskurementor.com'
export const SITE_ORIGINS = [SITE_ORIGIN, 'https://kurs.buluskurementor.com']
const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/

const norm = (s: string) => s.trim().replace(/\/+$/, '')

export function safeRedirect(requested: unknown, localList = ''): string {
  const r = typeof requested === 'string' ? norm(requested) : ''
  if (SITE_ORIGINS.includes(r)) return r
  const local = localList.split(',').map(norm).filter((x) => LOOPBACK.test(x))
  return local.includes(r) ? r : SITE_ORIGIN
}
