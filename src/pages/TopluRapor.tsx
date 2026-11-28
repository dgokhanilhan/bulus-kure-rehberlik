// Toplu rapor merkezi (Denemeler → bir denemenin "Raporlar" düğmesi): yönetici ve rehber öğretmen bir denemedeki bütün
// öğrencilerin veli raporunu tek listede görür; her satırdan raporu açar, PDF indirir ya da PDF'i WhatsApp'ta paylaşır.
// Kayıtlı rapor varsa onun metni, yoksa kural tabanlı varsayılan metin (genVeli) kullanılır. Hiçbir veri yazılmaz.
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { fmt, totalNet } from '@/lib/analiz'
import { useDatasetForExam } from '@/lib/sinavBaglami'
import { useReports, useStudents } from '@/lib/data'
import { genVeli, reportData, type VeliBody } from '@/lib/rapor'
import { veliPdfDosyaAdi, veliPdfVerisi, whatsappPaylas } from '@/lib/raporPdfVeri'
import { useAyar } from '@/lib/ayarlar'
import { trD } from '@/lib/format'
import { Icon } from '@/components/Icon'
import { useOpenReport } from '@/components/Report'
import { useToast } from '@/components/Toast'

export interface TopluExam {
  id: string
  name: string
  grade: number | null
  exam_date: string
  publisher: string | null
}

const cmp = (a: string, b: string) => a.localeCompare(b, 'tr')

export default function TopluRapor({ exam, onClose }: { exam: TopluExam; onClose: () => void }) {
  const students = useStudents()
  const ds = useDatasetForExam(exam.id, exam.grade ?? 8)
  const reports = useReports()
  const ayar = useAyar()
  const toast = useToast()
  const openReport = useOpenReport()
  const kutu = useRef<HTMLElement>(null)
  useEffect(() => {
    const az = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    kutu.current?.scrollIntoView?.({ behavior: az ? 'auto' : 'smooth', block: 'start' })
  }, [])
  const [sube, setSube] = useState('')
  const [mesgul, setMesgul] = useState<string | null>(null)
  // Telefonda paylaşım menüsü kullanıcı dokunuşu ister; PDF hazırlanırken süre dolarsa ikinci dokunuşta hazır PDF paylaşılır.
  const [hazir, setHazir] = useState<{ sid: string; blob: Blob } | null>(null)

  const rows = useMemo(() => {
    if (!ds.data || !students.data) return []
    const ids = new Set(ds.data.results.filter((r) => r.exam_id === exam.id).map((r) => r.student_id))
    return students.data
      .filter((s) => ids.has(s.id))
      .map((s) => {
        const R = reportData(ds.data!, s.id, exam.id)
        const rap = reports.data?.find((x) => x.type === 'veli' && x.student_id === s.id && x.exam_id === exam.id)
        return {
          s,
          R,
          net: R ? totalNet(R.cur) : null,
          fark: R?.prev ? totalNet(R.cur) - totalNet(R.prev) : null,
          rap,
        }
      })
      .sort((a, b) => cmp(a.s.class_name, b.s.class_name) || cmp(a.s.full_name, b.s.full_name))
  }, [ds.data, students.data, reports.data, exam.id])
  const subeler = [...new Set(rows.map((r) => r.s.class_name))].sort(cmp)
  const liste = sube ? rows.filter((r) => r.s.class_name === sube) : rows
  const gonderilen = liste.filter((r) => r.rap?.status === 'sent').length

  async function pdfOlustur(r: (typeof rows)[number]): Promise<Blob> {
    let body: VeliBody
    if (r.rap) {
      const { data, error } = await supabase.from('reports_view').select('body, rehber').eq('id', r.rap.id).maybeSingle()
      if (error) throw error
      body = { ...(data!.body as unknown as VeliBody), rehber: data!.rehber ?? '' }
    } else body = genVeli(r.R!, r.s.full_name, r.s.id + exam.id)
    const { reportPdfBlob } = await import('@/lib/pdf')
    const deneme = ds.data!.exams.find((e) => e.id === exam.id)!
    return reportPdfBlob(veliPdfVerisi({ R: r.R!, student: r.s, exam: { ...deneme, publisher: exam.publisher }, body, ayar, mod: 'veli' }))
  }

  async function pdf(r: (typeof rows)[number]) {
    setMesgul(r.s.id + 'pdf')
    try {
      const blob = await pdfOlustur(r)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = veliPdfDosyaAdi(r.s.full_name, exam.name)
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

  async function whatsapp(r: (typeof rows)[number]) {
    setMesgul(r.s.id + 'wa')
    try {
      const blob = hazir?.sid === r.s.id ? hazir.blob : await pdfOlustur(r)
      const sonuc = await whatsappPaylas(blob, veliPdfDosyaAdi(r.s.full_name, exam.name), `Buluş Küre Koleji · ${exam.name} gelişim raporu`)
      setHazir(sonuc === 'izin' ? { sid: r.s.id, blob } : null)
      if (sonuc === 'izin') toast('PDF hazır; paylaşmak için "WhatsApp"a yeniden bas.', 'doc')
      if (sonuc === 'indirildi') toast('PDF indirildi; WhatsApp’ta kişiyi seçip dosyayı ekle.', 'doc')
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    } finally {
      setMesgul(null)
    }
  }

  const yukleniyor = ds.isLoading || students.isLoading
  return (
    <section ref={kutu} className="card a toplu" style={{ ['--d' as string]: 1, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }} aria-label={`${exam.name} raporları`} data-testid="toplu-rapor">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div className="stack" style={{ gap: 2, flex: 1, minWidth: 200 }}>
          <h2 style={{ fontSize: 19 }}>{exam.name} · Veli raporları</h2>
          <span className="m" style={{ fontSize: 13 }}>
            {[exam.publisher, trD(exam.exam_date), `${liste.length} öğrenci`, gonderilen ? `${gonderilen} rapor gönderildi` : ''].filter(Boolean).join(' · ')}
          </span>
        </div>
        {subeler.length > 1 && (
          <label className="stack" style={{ gap: 4, fontSize: 13 }}>
            <span className="m">Şube</span>
            <select value={sube} onChange={(e) => setSube(e.target.value)} aria-label="Şube" style={{ minHeight: 44 }}>
              <option value="">Bütün şubeler</option>
              {subeler.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <button className="btn sm ghost" onClick={onClose} aria-label="Raporlar listesini kapat" style={{ minHeight: 44 }}>
          <Icon name="x" size={16} stroke={2.4} />
        </button>
      </div>
      <span className="m" style={{ fontSize: 13 }}>
        Kayıtlı raporu olan öğrencide o metin, olmayanlarda otomatik hazırlanan metin kullanılır. WhatsApp telefonda PDF'i paylaşım menüsüyle açar; bilgisayarda PDF
        indirilir ve WhatsApp açılır, dosyayı sohbete eklersin.
      </span>
      {yukleniyor ? (
        <div className="m">Yükleniyor…</div>
      ) : !liste.length ? (
        <div className="empty">Bu denemede sonucu olan öğrenci yok.</div>
      ) : (
        <div className="toplu-liste" role="list">
          {liste.map((r) => {
            const ad = r.s.full_name
            return (
              <div className="toplu-satir" key={r.s.id} role="listitem" data-testid="toplu-satir">
                <div className="ts-ad">
                  <b>{ad}</b>
                  <span className="m">{r.s.class_name}</span>
                </div>
                <div className="ts-net">
                  <span className="mono">{r.net == null ? '—' : `${fmt(r.net, 2)} net`}</span>
                  {r.fark == null ? (
                    <span className="m">İlk deneme</span>
                  ) : r.fark > 0 ? (
                    <span className="mono" style={{ color: 'var(--primary)' }}>↑ {fmt(r.fark, 2)}</span>
                  ) : r.fark < 0 ? (
                    <span className="mono" style={{ color: 'var(--signal-ink)' }}>↓ {fmt(-r.fark, 2)}</span>
                  ) : (
                    <span className="m">Aynı</span>
                  )}
                </div>
                <span className={`chip ts-durum ${r.rap?.status === 'sent' ? 'up' : r.rap ? 'gold' : 'n'}`} data-testid="toplu-durum">
                  {r.rap?.status === 'sent' ? 'Gönderildi' : r.rap ? 'Taslak' : 'Hazırlanmadı'}
                </span>
                <div className="ts-btn">
                  <button className="btn sm ghost" onClick={() => openReport({ type: 'veli', sid: r.s.id, eid: exam.id })} aria-label={`${ad} veli raporunu aç`}>
                    Aç
                  </button>
                  <button className="btn sm ghost" disabled={!r.R || !!mesgul} onClick={() => pdf(r)} aria-label={`${ad} veli raporu PDF indir`}>
                    <Icon name="doc" size={14} />
                    {mesgul === r.s.id + 'pdf' ? 'Hazırlanıyor…' : 'PDF'}
                  </button>
                  <button className="btn sm" disabled={!r.R || !!mesgul} onClick={() => whatsapp(r)} aria-label={`${ad} veli raporunu WhatsApp ile paylaş`}>
                    <Icon name="chat" size={14} />
                    {mesgul === r.s.id + 'wa' ? 'Hazırlanıyor…' : 'WhatsApp'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
