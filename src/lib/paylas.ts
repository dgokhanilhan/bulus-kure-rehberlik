// WhatsApp ile PDF/görsel paylaşımı (veli raporu, toplu rapor, gelişim dosyası, öğrenci etüt programı). Bağımlılıksız: birim testinde doğrudan çalışır.

/**
 * PDF'i WhatsApp'ta paylaşır: telefonda paylaşım menüsü (dosyayla) açılır, kişi orada seçilir. Dosya paylaşımı
 * desteklenmiyorsa (çoğu masaüstü tarayıcı) PDF indirilir ve WhatsApp açılır; dosya sohbete elle eklenir.
 * Dönüş: 'paylasildi' | 'iptal' | 'indirildi' | 'izin' (tarayıcı kullanıcı dokunuşu istedi; tekrar basılmalı)
 *
 * iPhone/iPad: dosyayla birlikte metin verilince WhatsApp PDF'i iki kez gönderiyor (iOS paylaşım menüsü dosyayı hem tek
 * başına hem metne ek olarak iletiyor). Bu yüzden iOS'ta yalnız dosya paylaşılır; Android'de metin dosyanın açıklaması olur.
 * Paylaşım menüsü açıkken ikinci çağrı yok sayılır ('iptal').
 */
let paylasimSuruyor = false
export function iosMu(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { platform?: string } = navigator): boolean {
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1)
}
export async function whatsappPaylas(blob: Blob, dosya: string, metin: string): Promise<'paylasildi' | 'iptal' | 'indirildi' | 'izin'> {
  if (paylasimSuruyor) return 'iptal'
  const file = new File([blob], dosya, { type: blob.type || 'application/pdf' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    paylasimSuruyor = true
    try {
      await nav.share(iosMu(nav) ? { files: [file] } : { files: [file], text: metin })
      return 'paylasildi'
    } catch (e) {
      const n = (e as DOMException)?.name
      if (n === 'AbortError') return 'iptal'
      if (n === 'NotAllowedError') return 'izin'
      // başka bir hata: indirme yoluna düş
    } finally {
      paylasimSuruyor = false
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = dosya
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  window.open(`https://wa.me/?text=${encodeURIComponent(metin)}`, '_blank', 'noopener')
  return 'indirildi'
}
