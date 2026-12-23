// Kurumun derleme anındaki kimliği (VITE_SCHOOL_SLUG): ad, ekrandaki kısa ad, alan adı ve KVKK veri sorumlusu.
// Aynı kod ve aynı veritabanı birden çok kurum için ayrı adreste yayınlanır; veri ayrımı veritabanında (RLS, school_id).
// Bu dosya hem uygulamada hem vite.config.ts'te (manifest, index.html, simgeler) kullanılır: yalnız saf veri, import yok.
// Varsayılan kurum (bulus-kure) için değerler eski sabit metinlerin birebir aynısıdır; kolej derlemesi değişmez.

export interface KurumMarka {
  slug: string
  /** Tam ad: raporlar, PDF'ler, giriş ekranı. */
  ad: string
  /** Adın iyelik hâli (KVKK metni): "… Koleji’nin", "… Kursu’nun". */
  adIyelik: string
  /** Kısa ad: iki adımlı doğrulama uygulamasındaki hesap adı, liste başlıkları. */
  kisaAd: string
  /** Ana ekran simgesinin altındaki ad (manifest short_name, apple-mobile-web-app-title); iPhone bildiriminde de görünür. */
  ekranAdi: string
  /** Uygulamanın uzun adı (manifest name). */
  uygulamaAdi: string
  /** Sekme başlığı (index.html <title>). */
  sekmeBasligi: string
  /** Uygulamanın yayınlandığı alan adı (https:// olmadan). */
  alanAdi: string
  /** Kurumun ili: denemelerdeki il yüzdeliğinin adı. */
  il: string
  /** KVKK veri sorumlusu (tüzel kişi) ve adresi. */
  veriSorumlusu: string
  veriSorumlusuAdres: string
  /** KVKK başvuru e-postası. */
  kvkkEposta: string
  /** Kurumun kendi simge/logo dosyaları varsa klasörü (deploy/kurum/<slug>); yoksa varsayılan simgeler kullanılır. */
  simgeKlasoru?: string
}

const BARTIN_BULUS = 'BARTIN BULUŞ EĞİTİM ÖĞRETİM GIDA İNŞAAT TURİZM TARIM HAYVANCILIK SANAYİ VE TİCARET LİMİTED ŞİRKETİ'
const BARTIN_BULUS_ADRES = 'MERKEZ MEVKİİ MERKEZZ KÜME EVLER BULUŞ EĞİTİM NO: 2/1 İÇ KAPI NO: 1 TUZCULAR KÖYÜ MERKEZ/BARTIN'

export const VARSAYILAN_KURUM = 'bulus-kure'

export const KURUMLAR: Record<string, KurumMarka> = {
  'bulus-kure': {
    slug: 'bulus-kure',
    ad: 'Buluş Küre Koleji',
    adIyelik: 'Buluş Küre Koleji’nin',
    kisaAd: 'Buluş Küre',
    ekranAdi: 'Buluş Küre Koleji',
    uygulamaAdi: 'Buluş Küre Mentörlük Sistemi',
    sekmeBasligi: 'Buluş Küre Rehberlik & Mentörlük',
    alanAdi: 'buluskurementor.com',
    il: 'Bartın',
    veriSorumlusu: BARTIN_BULUS,
    veriSorumlusuAdres: BARTIN_BULUS_ADRES,
    kvkkEposta: 'kurebulus74@gmail.com',
  },
  'kure-kurs': {
    slug: 'kure-kurs',
    ad: 'Küre Özel Öğretim Kursu',
    adIyelik: 'Küre Özel Öğretim Kursu’nun',
    kisaAd: 'Küre Kurs',
    ekranAdi: 'Küre Kurs',
    uygulamaAdi: 'Küre Kurs Mentörlük Sistemi',
    sekmeBasligi: 'Küre Kurs Rehberlik & Mentörlük',
    alanAdi: 'kurs.buluskurementor.com',
    il: 'Bartın',
    veriSorumlusu: BARTIN_BULUS,
    veriSorumlusuAdres: BARTIN_BULUS_ADRES,
    kvkkEposta: 'kurebulus74@gmail.com',
    simgeKlasoru: 'deploy/kurum/kure-kurs',
  },
}

/**
 * Giriş yapan hesap başka bir kurumun hesabıysa o kurum (adı ve adresi biliniyorsa marka, değilse null); hesap bu sitenin
 * kurumundansa ya da hesabın kurumu okunamıyorsa null. Yalnız ekran uyarısı içindir: veri ayrımı veritabanında (RLS, my_school).
 */
export function kurumUyusmazligi(hesap: string | null | undefined, site: string): { slug: string; marka: KurumMarka | null } | null {
  if (!hesap || hesap === site) return null
  return { slug: hesap, marka: Object.hasOwn(KURUMLAR, hesap) ? KURUMLAR[hesap]! : null }
}

/** Bilinmeyen slug derlemeyi düşürür: yanlış kurum adıyla yayın yapılmasın. */
export function kurumBul(slug: string | undefined): KurumMarka {
  const s = slug || VARSAYILAN_KURUM
  const k = KURUMLAR[s]
  if (!k) throw new Error(`Bilinmeyen kurum: "${s}". src/lib/kurumMarka.ts içindeki KURUMLAR listesine ekle.`)
  return k
}
