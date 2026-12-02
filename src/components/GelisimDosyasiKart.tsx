// Gelişim dosyası (Ö8) kartı: öğrenci sayfası → Raporlar. Son 4 / 5 / bütün denemeleri birlikte anlatan dönem raporu;
// PDF indirilir ya da WhatsApp ile paylaşılır. Veritabanına yazılmaz; yalnız tam yetkili (yönetici / rehber) görür.
import { useMemo, useState } from 'react'
import type { Dataset } from '@/lib/analiz'
import type { Student } from '@/lib/types'
import { gelisimDosyasi } from '@/lib/gelisimDosyasi'
import { whatsappPaylas } from '@/lib/raporPdfVeri'
import { useAyar } from '@/lib/ayarlar'
import { fold } from '@/lib/format'
import { Icon } from './Icon'
import { Seg } from './Indicator'
import { useToast } from './Toast'
import { KURUM } from '@/lib/kurum'

export function GelisimDosyasiKart({ ds, s }: { ds: Dataset; s: Student }) {
  const ayar = useAyar()
  const toast = useToast()
  const [n, setN] = useState<'4' | '5' | '0'>('5')
  const [mesgul, setMesgul] = useState<null | 'pdf' | 'wa'>(null)
  const [hazir, setHazir] = useState<Blob | null>(null)
  const g = useMemo(() => gelisimDosyasi(ds, s.id, Number(n)), [ds, s.id, n])
  const toplam = useMemo(() => gelisimDosyasi(ds, s.id, 0)?.denemeler.length ?? 0, [ds, s.id])
  const dosya = `Gelisim-Dosyasi_${fold(s.full_name).replace(/\s+/g, '-')}_${g ? `${g.denemeler[0]!.ad}-${g.denemeler.at(-1)!.ad}`.replace(/[^\p{L}\d-]+/gu, '-') : ''}.pdf`

  async function olustur(): Promise<Blob> {
    const { gelisimPdfBlob } = await import('@/lib/pdf')
    return gelisimPdfBlob({
      logo: ayar.bool('rapor.logo'),
      student: s.full_name,
      className: s.class_name,
      reportDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
      altBilgi: ayar.text('rapor.veli_alt_bilgi'),
      imza: ayar.text('rapor.imza'),
      g: g!,
    })
  }
  async function pdf() {
    setMesgul('pdf')
    try {
      const blob = await olustur()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = dosya
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    } finally {
      setMesgul(null)
    }
  }
  async function wa() {
    setMesgul('wa')
    try {
      const blob = hazir ?? (await olustur())
      const r = await whatsappPaylas(blob, dosya, `${KURUM.ad} · gelişim dosyası`)
      setHazir(r === 'izin' ? blob : null)
      if (r === 'izin') toast('PDF hazır; paylaşmak için "WhatsApp"a yeniden bas.', 'doc')
      if (r === 'indirildi') toast('PDF indirildi; WhatsApp’ta kişiyi seçip dosyayı ekle.', 'doc')
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    } finally {
      setMesgul(null)
    }
  }

  return (
    <section className="card a" style={{ ['--d' as string]: 2, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Gelişim dosyası" data-testid="gelisim-dosyasi">
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <span style={{ color: 'var(--primary)' }}>
          <Icon name="spark" size={22} />
        </span>
        <div className="stack" style={{ gap: 2, flex: 1, minWidth: 200 }}>
          <b>Gelişim dosyası</b>
          <span className="m" style={{ fontSize: 13 }}>
            Son denemeleri birlikte anlatan dönem raporu: toplam net, ders eğilimleri, düzelen ve hâlâ tekrar eden konular. Veliye PDF olarak verilir.
          </span>
        </div>
      </div>
      {toplam < 2 ? (
        <span className="m" style={{ fontSize: 13 }}>
          Gelişim dosyası için en az iki deneme sonucu gerekir.
        </span>
      ) : (
        <>
          <Seg
            label="Dönem"
            value={n}
            onChange={(v) => {
              setN(v)
              setHazir(null)
            }}
            options={[
              ['4', 'Son 4'],
              ['5', 'Son 5'],
              ['0', `Tümü (${toplam})`],
            ]}
          />
          {g && (
            <span className="m" style={{ fontSize: 13 }} data-testid="gelisim-ozet">
              {g.metin[0]}
            </span>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" disabled={!g || !!mesgul} onClick={pdf} style={{ minHeight: 44 }} aria-label="Gelişim dosyası PDF indir">
              <Icon name="doc" size={16} />
              {mesgul === 'pdf' ? 'Hazırlanıyor…' : 'PDF indir'}
            </button>
            <button className="btn sm" disabled={!g || !!mesgul} onClick={wa} style={{ minHeight: 44 }} aria-label="Gelişim dosyasını WhatsApp ile paylaş">
              <Icon name="chat" size={16} />
              {mesgul === 'wa' ? 'Hazırlanıyor…' : 'WhatsApp'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
