// Ders programı çıktısı: görsel (PNG), PDF (A4 yatay, her program bir sayfa) ve toplu görsel (ZIP).
// Yalnız "indir" düğmesine basılınca yüklenir (dinamik import).
import { Document, Image, Page, pdf } from '@react-pdf/renderer'
import regular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import medium from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Medium.woff?url'
import semi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import bold from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Bold.woff?url'
import okulLogo from '@/assets/okul-logo.jpg?url'
import { FONT_AILESI, programCiz, type ProgramGirdisi } from './dersProgramiCizim'
import { zipOlustur } from './zip'

let hazirlik: Promise<void> | null = null
function yaziTipleri() {
  hazirlik ??= Promise.all(
    (
      [
        [regular, 400],
        [medium, 500],
        [semi, 600],
        [bold, 700],
      ] as const
    ).map(async ([url, w]) => {
      const f = new FontFace(FONT_AILESI, `url(${url})`, { weight: String(w) })
      await f.load()
      document.fonts.add(f)
    }),
  ).then(
    () => undefined,
    () => {
      hazirlik = null // yazı tipi yüklenemezse sistem yazı tipiyle çizilir; sonraki denemede yeniden dener
    },
  )
  return hazirlik
}

async function resimYukle(url: string) {
  const img = new window.Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  return img
}

/** Okulun yüklediği logo (Yönetim → Okul); yoksa ya da açılamazsa uygulamadaki okul logosu. */
async function logoYukle(url?: string | null) {
  if (url) {
    try {
      return await resimYukle(url)
    } catch {
      /* uygulama logosuna düş */
    }
  }
  try {
    return await resimYukle(okulLogo)
  } catch {
    return null
  }
}

const blobOf = (cv: HTMLCanvasElement, tur: 'image/png' | 'image/jpeg', kalite?: number) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Görsel oluşturulamadı'))), tur, kalite))

const dataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

async function hazirla(girdiler: ProgramGirdisi[], logoUrl?: string | null) {
  await yaziTipleri()
  const logo = await logoYukle(logoUrl)
  return girdiler.map((g) => ({ ...g, logo }))
}

export async function programPng(g: ProgramGirdisi, logoUrl?: string | null): Promise<Blob> {
  const [x] = await hazirla([g], logoUrl)
  return blobOf(programCiz(x!, 1), 'image/png')
}

/** Her program A4 yatay bir sayfa. Sayfaya JPEG olarak gömülür (toplu PDF'te dosya boyutu makul kalsın). */
export async function programPdf(girdiler: ProgramGirdisi[], logoUrl?: string | null): Promise<Blob> {
  const xs = await hazirla(girdiler, logoUrl)
  const cv = document.createElement('canvas')
  const sayfalar: string[] = []
  for (const x of xs) sayfalar.push(await dataUrl(await blobOf(programCiz(x, 1, cv), 'image/jpeg', 0.92)))
  return pdf(
    <Document title={girdiler.length === 1 ? `${girdiler[0]!.baslik} ders programı` : 'Ders programları'}>
      {sayfalar.map((src, i) => (
        <Page key={i} size="A4" orientation="landscape" style={{ padding: 0 }} wrap={false}>
          <Image src={src} style={{ width: 841.89, height: 595.28 }} />
        </Page>
      ))}
    </Document>,
  ).toBlob()
}

/** Toplu görsel: her program ayrı PNG, hepsi tek ZIP dosyasında. */
export async function programZip(girdiler: { ad: string; g: ProgramGirdisi }[], logoUrl?: string | null): Promise<Blob> {
  const xs = await hazirla(
    girdiler.map((x) => x.g),
    logoUrl,
  )
  const cv = document.createElement('canvas')
  const dosyalar = []
  for (let i = 0; i < xs.length; i++) {
    const b = await blobOf(programCiz(xs[i]!, 1, cv), 'image/png')
    dosyalar.push({ ad: girdiler[i]!.ad, veri: new Uint8Array(await b.arrayBuffer()) })
  }
  return new Blob([zipOlustur(dosyalar)], { type: 'application/zip' })
}

export function blobKaydet(blob: Blob, ad: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = ad
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
