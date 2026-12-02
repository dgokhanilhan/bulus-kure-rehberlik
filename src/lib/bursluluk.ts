// Bursluluk 3.0 yardımcıları (0111): takvim dosyası, salon dağıtımı, burs baremi, sonuç CSV'si, paylaşım metni.
// Hepsi saf fonksiyon; sunucuya bir şey göndermez. Yetki ve kalıcı hesap sunucuda (sch_save_results, sch_assign_halls).

export const TANITIM_VERSION = 'TANITIM-1.0'

/** "Bizi nereden duydunuz?" seçenekleri — sunucudaki sch_app_heard_from listesiyle aynı. */
export const HEARD_FROM = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['whatsapp', 'WhatsApp'],
  ['afis', 'Afiş / broşür'],
  ['okul', 'Okulum / öğretmenim'],
  ['tavsiye', 'Tanıdık tavsiyesi'],
  ['internet', 'İnternet araması'],
  ['diger', 'Diğer'],
] as const
export type HeardFrom = (typeof HEARD_FROM)[number][0]
export const heardLabel = (k: string | null) => HEARD_FROM.find(([v]) => v === k)?.[1] ?? 'Belirtilmedi'

export const FOLLOWUP = [
  ['aranacak', 'Aranacak'],
  ['arandi', 'Arandı'],
  ['gorusme', 'Görüşmeye geldi'],
  ['kayit', 'Kayıt oldu'],
  ['vazgecti', 'Vazgeçti'],
] as const
export type Followup = (typeof FOLLOWUP)[number][0]

export interface Hall {
  name: string
  capacity: number
  proctor?: string
  note?: string
}
export interface BaremStep {
  min: number
  rate: number
}

/** Sunucudaki sch_barem_rate ile aynı kural: puanın girdiği en yüksek oran; sınava girdiyse en az taban oran; 0 → yok. */
export function baremRate(barem: BaremStep[], base: number | null, score: number | null, attended: boolean): number | null {
  let r = attended ? (base ?? 0) : 0
  if (score != null) for (const b of barem) if (score >= b.min && b.rate > r) r = b.rate
  return r > 0 ? r : null
}

/** Barem satırlarını puana göre sıralar, boş/yinelenen satırları atar; geçersizse açıklayıcı hata verir. */
export function cleanBarem(rows: { min: string | number; rate: string | number }[]): BaremStep[] {
  const out: BaremStep[] = []
  for (const r of rows) {
    if (String(r.min).trim() === '' && String(r.rate).trim() === '') continue
    const min = Number(String(r.min).replace(',', '.'))
    const rate = Number(r.rate)
    if (!Number.isFinite(min) || min < 0 || min > 1000) throw new Error('Barem puanı 0 ile 1000 arasında olmalı.')
    if (!Number.isInteger(rate) || rate < 1 || rate > 100) throw new Error('Burs oranı 1 ile 100 arasında tam sayı olmalı.')
    if (out.some((x) => x.min === min)) throw new Error(`${min} puanı baremde iki kez var.`)
    out.push({ min, rate })
  }
  if (out.length > 20) throw new Error('Barem en fazla 20 satır olabilir.')
  return out.sort((a, b) => a.min - b.min)
}

const tr = new Intl.Collator('tr', { sensitivity: 'base' })

/**
 * Seansın başvurularını salonlara dağıtır: sınıf seviyesi, sonra ada göre sıralanır; salonlar sırayla kapasitesine kadar
 * doldurulur. `keep` açıksa salonu zaten atanmış (ve o salon hâlâ tanımlıysa) başvuru yerinde kalır, kalan yer hesaplanır.
 * Toplam kapasite yetmezse hata verir (kimse dışarıda kalmasın diye kısmi dağıtım yapılmaz).
 */
export function assignHalls<T extends { id: string; grade: number; student_name: string; hall: string | null }>(
  apps: T[],
  halls: Hall[],
  keep = false,
): { id: string; hall: string }[] {
  const valid = halls.filter((h) => h.name.trim() && h.capacity > 0)
  if (!valid.length) throw new Error('Önce salon ekle (ad ve kapasite).')
  const used = new Map(valid.map((h) => [h.name, 0]))
  const out: { id: string; hall: string }[] = []
  const rest: T[] = []
  for (const a of apps) {
    if (keep && a.hall && used.has(a.hall) && used.get(a.hall)! < valid.find((h) => h.name === a.hall)!.capacity) {
      used.set(a.hall, used.get(a.hall)! + 1)
      out.push({ id: a.id, hall: a.hall })
    } else rest.push(a)
  }
  const free = valid.reduce((n, h) => n + h.capacity - used.get(h.name)!, 0)
  if (rest.length > free) throw new Error(`Salon kapasitesi yetmiyor: ${rest.length} öğrenci için ${free} yer var.`)
  rest.sort((a, b) => a.grade - b.grade || tr.compare(a.student_name, b.student_name))
  let i = 0
  for (const a of rest) {
    while (used.get(valid[i]!.name)! >= valid[i]!.capacity) i++
    const h = valid[i]!
    used.set(h.name, used.get(h.name)! + 1)
    out.push({ id: a.id, hall: h.name })
  }
  return out
}

// ---------------------------------------------------------------- Takvim (.ics)
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
/** Türkiye saati sabit UTC+3: yerel tarih + saat → UTC damgası (20270116T070000Z). */
export function icsStamp(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const [hh, mm] = time.split(':').map(Number) as [number, number]
  const t = new Date(Date.UTC(y, m - 1, d, hh - 3, mm))
  return t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}
/** Tek etkinlikli takvim dosyası; 1 gün ve 2 saat önce hatırlatma alarmı içerir. Satırlar 75 karakterde katlanır. */
export function icsEvent(o: { uid: string; title: string; date: string; start: string; end: string; location?: string | null; description?: string | null; now?: Date }): string {
  const fold = (l: string) => {
    const parts: string[] = []
    let s = l
    while (s.length > 74) {
      parts.push(s.slice(0, 74))
      s = ' ' + s.slice(74)
    }
    parts.push(s)
    return parts.join('\r\n')
  }
  const stamp = (o.now ?? new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const alarm = (trigger: string, text: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(text)}`, `TRIGGER:${trigger}`, 'END:VALARM']
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bulus Kure//Bursluluk//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${o.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsStamp(o.date, o.start)}`,
    `DTEND:${icsStamp(o.date, o.end)}`,
    `SUMMARY:${icsEsc(o.title)}`,
    ...(o.location ? [`LOCATION:${icsEsc(o.location)}`] : []),
    ...(o.description ? [`DESCRIPTION:${icsEsc(o.description)}`] : []),
    ...alarm('-P1D', `Yarın: ${o.title}`),
    ...alarm('-PT2H', `2 saat sonra: ${o.title}`),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

// ---------------------------------------------------------------- Adresler ve paylaşım
export const pageUrl = (origin: string, page: string | null) => (page ? `${origin}/bursluluk/${page}` : `${origin}/bursluluk`)
export const trackUrl = (origin: string, page: string | null, code: string) => `${pageUrl(origin, page)}?sekme=takip&kod=${encodeURIComponent(code)}`
export const checkinUrl = (origin: string, code: string) => `${origin}/bursluluk-giris?k=${encodeURIComponent(code)}`

/** Türkiye cep numarasını wa.me biçimine çevirir (905321234567); çevrilemezse null. */
export function phoneIntl(phone: string): string | null {
  let d = phone.replace(/\D/g, '')
  if (d.startsWith('0090')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = '90' + d.slice(1)
  if (d.length === 10 && d.startsWith('5')) d = '90' + d
  return /^90\d{10}$/.test(d) ? d : null
}
export const waLink = (phone: string | null, text: string) => `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
export const gunAd = (iso: string) => {
  const d = new Date(iso + 'T12:00:00Z')
  return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]} ${d.getUTCFullYear()} ${GUNLER[d.getUTCDay()]}`
}

/** Sosyal medya / WhatsApp için hazır duyuru metni. Kişisel veri içermez. */
export function shareText(o: { org: string; exam: string; grades: number[]; dates: string[]; url: string; baseRate: number | null; applyUntil: string; phone?: string | null }): string {
  const gunler = [...new Set(o.dates)].sort().map(gunAd).join(' ve ')
  return [
    `📣 ${o.org} · ${o.exam}`,
    '',
    `🗓 ${gunler}`,
    `🎓 ${o.grades.join(', ')}. sınıflar`,
    ...(o.baseRate ? [`⭐ Sınava giren her öğrenciye en az %${o.baseRate} burs`] : []),
    `⏳ Son başvuru: ${gunAd(o.applyUntil)}`,
    '',
    `Başvuru: ${o.url}`,
    ...(o.phone ? [`Bilgi: ${o.phone}`] : []),
  ].join('\n')
}

/** Sınav günü hatırlatması (veliye WhatsApp'tan, yöneticinin telefonundan gönderilir). */
export function reminderText(o: { org: string; student: string; exam: string; date: string; start: string; location?: string | null; hall?: string | null; code: string; url: string }): string {
  return [
    `Sayın veli, ${o.student} için ${o.exam} hatırlatması:`,
    `🗓 ${gunAd(o.date)} · ${o.start.slice(0, 5)}`,
    ...(o.location ? [`📍 ${o.location}${o.hall ? ` · ${o.hall}` : ''}`] : o.hall ? [`📍 ${o.hall}`] : []),
    `Takip kodu: ${o.code}`,
    `Giriş belgesi: ${o.url}`,
    'Lütfen sınavdan 20 dakika önce gelin. ' + o.org,
  ].join('\n')
}

// ---------------------------------------------------------------- Sonuç CSV'si
export interface ResultRow {
  code: string
  score: number | null
  correct: number | null
  wrong: number | null
  blank: number | null
}
const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]/g, '')
/**
 * "takip kodu; puan; doğru; yanlış; boş" sütunlu CSV'yi okur (ayraç ; , ya da sekme; başlık satırı isteğe bağlı,
 * sütun sırası başlıktan anlaşılır). Okunamayan sayı boş kalır (uydurulmaz); takip kodu olmayan satır atlanır.
 */
export function parseResultsCsv(text: string): { rows: ResultRow[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { rows: [], skipped: 0 }
  const sep = [';', '\t', ','].find((s) => lines[0]!.includes(s)) ?? ';'
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''))
  let idx = { code: 0, score: 1, correct: 2, wrong: 3, blank: 4 }
  const head = cells(lines[0]!).map(norm)
  const isHead = head.some((h) => /kod|puan|dogru|doğru/.test(h))
  if (isHead) {
    const f = (re: RegExp, d: number) => {
      const i = head.findIndex((h) => re.test(h))
      return i >= 0 ? i : d
    }
    idx = { code: f(/kod/, 0), score: f(/puan/, -1), correct: f(/do[gğ]ru/, -1), wrong: f(/yanl[iı][sş]/, -1), blank: f(/bo[sş]/, -1) }
  }
  const num = (v: string | undefined, int: boolean) => {
    if (v == null || v.trim() === '') return null
    const n = Number(v.replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) return null
    return int ? (Number.isInteger(n) ? n : null) : n
  }
  const rows: ResultRow[] = []
  let skipped = 0
  for (const l of lines.slice(isHead ? 1 : 0)) {
    const c = cells(l)
    const code = (c[idx.code] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (code.length < 8) {
      skipped++
      continue
    }
    rows.push({
      code,
      score: idx.score >= 0 ? num(c[idx.score], false) : null,
      correct: idx.correct >= 0 ? num(c[idx.correct], true) : null,
      wrong: idx.wrong >= 0 ? num(c[idx.wrong], true) : null,
      blank: idx.blank >= 0 ? num(c[idx.blank], true) : null,
    })
  }
  return { rows, skipped }
}
/** Takip kodlarını öneksiz karşılaştırmak için: harf/rakam dışı atılır, son 8 karakter. */
export const codeKey = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-8)

/** Dosyayı indirir (bağlantı tıklatılır; adres bir dakika sonra bırakılır). */
/**
 * Excel'e aktarılan CSV hücresi. Başvuru formundan gelen metin "=", "+", "-", "@" ile başlıyorsa Excel onu formül sayar
 * (formül enjeksiyonu); başına ' eklenir. Telefon gibi yalnız rakam/boşluk/parantez içeren "+90 …" değerlerine dokunulmaz.
 */
export function csvHucre(v: unknown): string {
  let s = v == null ? '' : String(v)
  if (/^[=@\t\r]/.test(s) || /^[+-](?![\d\s()]*$)/.test(s)) s = `'${s}`
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function indir(blob: Blob, ad: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = ad.replace(/[<>:"/\\|?*]/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
/** Dosya adı için güvenli parça: Türkçe harfler sadeleşir, boşluk tire olur. */
export const dosyaAdi = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

/** Logo dosyasını en fazla 256 piksel kenarlı PNG veri adresine çevirir (sunucu sınırı 200 000 karakter). */
export async function logoToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Logo PNG ya da JPG olmalı.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('Görsel açılamadı.'))
      i.src = url
    })
    for (const side of [256, 192, 128]) {
      const k = Math.min(1, side / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k))
      c.height = Math.max(1, Math.round(img.height * k))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      const d = c.toDataURL('image/png')
      if (d.length <= 200000) return d
    }
    throw new Error('Logo çok büyük; daha küçük bir görsel seç.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Karekodu PNG olarak çizer (afiş, sosyal medya). Kenarda boşluk bırakır; altına isteğe bağlı yazı. */
export async function qrPng(url: string, size = 1024, caption?: string): Promise<Blob> {
  const { default: qrcode } = await import('qrcode-generator')
  const q = qrcode(0, 'M')
  q.addData(url)
  q.make()
  const n = q.getModuleCount()
  const cap = caption ? Math.round(size * 0.12) : 0
  const c = document.createElement('canvas')
  c.width = size
  c.height = size + cap
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  const cell = size / (n + 8)
  g.fillStyle = '#1b2a2f'
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect((col + 4) * cell, (r + 4) * cell, Math.ceil(cell), Math.ceil(cell))
  if (caption) {
    g.font = `600 ${Math.round(cap * 0.42)}px "IBM Plex Sans", system-ui, sans-serif`
    g.textAlign = 'center'
    g.fillText(caption, size / 2, size + cap * 0.45)
  }
  return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Görsel üretilemedi.'))), 'image/png'))
}
