// Toplu rapor merkezi (Denemeler → bir denemenin "Raporlar" düğmesi): yönetici ve rehber öğretmen bir denemedeki bütün
// öğrencilerin veli raporunu tek listede görür; her satırdan raporu açar, PDF indirir ya da PDF'i WhatsApp'ta paylaşır.
// Kayıtlı rapor varsa onun metni, yoksa kural tabanlı varsayılan metin (genVeli) kullanılır. PDF / WhatsApp veri yazmaz.
// Toplu gönderim: seçilen öğrencilerin raporu (yoksa otomatik metinle kaydedilerek) send_report ile veliye / öğrenciye
// gönderilir; öğretmen göndermeden önce alıcıları ve kaç raporun otomatik metinle gideceğini görür ve onaylar.
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import { fmt, totalNet } from '@/lib/analiz'
import { useDatasetForExam } from '@/lib/sinavBaglami'
import { useRefresh, useReports, useStudents } from '@/lib/data'
import { bildirimOzeti, genVeli, reportData, type VeliBody } from '@/lib/rapor'
import { veliPdfDosyaAdi, veliPdfVerisi, whatsappPaylas } from '@/lib/raporPdfVeri'
import { useAyar } from '@/lib/ayarlar'
import { trD } from '@/lib/format'
import { Icon } from '@/components/Icon'
import { Check } from '@/components/Report'
import { useOpenReport } from '@/components/RaporAc'
import { useToast } from '@/components/Toast'
import { KURUM } from '@/lib/kurum'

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
  const { profile } = useAuth()
  const refresh = useRefresh()
  const kutu = useRef<HTMLElement>(null)
  useEffect(() => {
    const az = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    kutu.current?.scrollIntoView?.({ behavior: az ? 'auto' : 'smooth', block: 'start' })
  }, [])
  const [sube, setSube] = useState('')
  const [mesgul, setMesgul] = useState<string | null>(null)
  // Telefonda paylaşım menüsü kullanıcı dokunuşu ister; PDF hazırlanırken süre dolarsa ikinci dokunuşta hazır PDF paylaşılır.
  const [hazir, setHazir] = useState<{ sid: string; blob: Blob } | null>(null)
  // Toplu gönderim: seçilen öğrenciler, onay kutusu, alıcılar ve ilerleme
  const [secili, setSecili] = useState<Set<string>>(new Set())
  const [onay, setOnay] = useState(false)
  const [alici, setAlici] = useState({ veli: true, ogrenci: false })
  const [ilerleme, setIlerleme] = useState<{ i: number; n: number } | null>(null)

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
  const secilebilir = liste.filter((r) => r.R)
  const gonderilmemis = secilebilir.filter((r) => r.rap?.status !== 'sent')
  const seciliSatir = secilebilir.filter((r) => secili.has(r.s.id))
  const otomatik = seciliSatir.filter((r) => !r.rap).length
  const tekrar = seciliSatir.filter((r) => r.rap?.status === 'sent').length
  const hepsiSecili = gonderilmemis.length > 0 && gonderilmemis.every((r) => secili.has(r.s.id))
  const sec = (sid: string) =>
    setSecili((x) => {
      const y = new Set(x)
      if (y.has(sid)) y.delete(sid)
      else y.add(sid)
      return y
    })

  async function topluGonder() {
    if (!alici.veli && !alici.ogrenci) return toast('En az bir alıcı seç.', 'warn')
    const hedef = seciliSatir
    setIlerleme({ i: 0, n: hedef.length })
    let tamam = 0
    let kisi = 0
    const hatali: string[] = []
    for (const [i, r] of hedef.entries()) {
      setIlerleme({ i: i + 1, n: hedef.length })
      try {
        let id = r.rap?.id
        if (!id) {
          // Raporu olmayan öğrenci: rapor ekranındaki "Kaydet" ile aynı biçimde, kural tabanlı metinle kaydedilir
          const b = genVeli(r.R!, r.s.full_name, r.s.id + exam.id)
          const ins = await supabase
            .from('reports')
            .insert({
              type: 'veli',
              student_id: r.s.id,
              exam_id: exam.id,
              created_by: profile!.id,
              ai_generated: false,
              body: { genel: b.genel, guclu: b.guclu, gelisim: b.gelisim, oneriler: b.oneriler, mentor: b.mentor, rehber: b.rehber ?? '', bildirim: bildirimOzeti(r.R!) },
            })
            .select('id')
            .single()
          if (ins.error) throw ins.error
          id = ins.data.id as string
        }
        const { data, error } = await supabase.rpc('send_report', { p_report: id, p_parent: alici.veli, p_student: alici.ogrenci })
        if (error) throw error
        tamam++
        kisi += Number(data ?? 0)
      } catch {
        hatali.push(r.s.full_name)
      }
    }
    setIlerleme(null)
    setOnay(false)
    setSecili(new Set())
    refresh('reports', 'report')
    if (tamam) toast(`${tamam} rapor gönderildi · ${kisi} kişiye bildirim gitti`)
    if (hatali.length) toast(`Gönderilemedi: ${hatali.slice(0, 3).join(', ')}${hatali.length > 3 ? ` ve ${hatali.length - 3} öğrenci daha` : ''}. Tekrar deneyebilirsin.`, 'warn')
  }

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
      const sonuc = await whatsappPaylas(blob, veliPdfDosyaAdi(r.s.full_name, exam.name), `${KURUM.ad} · ${exam.name} gelişim raporu`)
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
      {!yukleniyor && secilebilir.length > 0 && (
        <div className="toplu-arac" data-testid="toplu-arac">
          <button
            type="button"
            className="check toplu-hepsi"
            role="checkbox"
            aria-checked={hepsiSecili}
            disabled={!gonderilmemis.length || !!ilerleme}
            onClick={() => setSecili(hepsiSecili ? new Set() : new Set(gonderilmemis.map((r) => r.s.id)))}
          >
            <span className={`box ${hepsiSecili ? 'on' : ''}`}>{hepsiSecili && <Icon name="check" size={13} stroke={3} />}</span>
            <span>
              Gönderilmemişlerin hepsini seç <span className="m">({gonderilmemis.length})</span>
            </span>
          </button>
          <button className="btn pri" disabled={!seciliSatir.length || !!ilerleme} onClick={() => setOnay(true)} aria-expanded={onay}>
            <Icon name="right" size={16} />
            Seçilenleri gönder{seciliSatir.length ? ` (${seciliSatir.length})` : ''}
          </button>
        </div>
      )}
      {onay && seciliSatir.length > 0 && (
        <div className="toplu-onay" role="group" aria-label="Toplu gönderim onayı" data-testid="toplu-onay">
          <b>{seciliSatir.length} öğrencinin raporu gönderilecek</b>
          <ul>
            {otomatik > 0 && (
              <li>
                {otomatik} öğrencinin kayıtlı raporu yok; otomatik hazırlanan metinle kaydedilip gönderilecek. İstersen önce “Aç” ile bakabilirsin.
              </li>
            )}
            {seciliSatir.length - otomatik > 0 && <li>{seciliSatir.length - otomatik} öğrencinin kayıtlı metni gönderilecek.</li>}
            {tekrar > 0 && <li>{tekrar} rapor daha önce gönderilmişti; seçilen alıcılara yeniden bildirim gider.</li>}
          </ul>
          <div className="toplu-alici">
            <Check on={alici.veli} onClick={() => setAlici({ ...alici, veli: !alici.veli })} label="Veli" />
            <Check on={alici.ogrenci} onClick={() => setAlici({ ...alici, ogrenci: !alici.ogrenci })} label="Öğrenci" />
          </div>
          <span className="m" style={{ fontSize: 12.5 }}>
            Onaylı hesabı olanların uygulamasına bildirim gider; raporu uygulamada ve PDF olarak görürler.
          </span>
          <div className="btns">
            <button className="btn pri" onClick={topluGonder} disabled={!!ilerleme || (!alici.veli && !alici.ogrenci)}>
              {ilerleme ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Gönderiliyor… {ilerleme.i}/{ilerleme.n}
                </>
              ) : (
                <>
                  <Icon name="right" size={16} />
                  {seciliSatir.length} raporu gönder
                </>
              )}
            </button>
            <button className="btn" onClick={() => setOnay(false)} disabled={!!ilerleme}>
              Vazgeç
            </button>
          </div>
        </div>
      )}
      {yukleniyor ? (
        <div className="m">Yükleniyor…</div>
      ) : !liste.length ? (
        <div className="empty">Bu denemede sonucu olan öğrenci yok.</div>
      ) : (
        <div className="toplu-liste" role="list">
          {liste.map((r) => {
            const ad = r.s.full_name
            return (
              <div className={`toplu-satir${secili.has(r.s.id) ? ' secili' : ''}`} key={r.s.id} role="listitem" data-testid="toplu-satir">
                <button
                  type="button"
                  className="ts-sec"
                  role="checkbox"
                  aria-checked={secili.has(r.s.id)}
                  aria-label={`${ad} seç`}
                  disabled={!r.R || !!ilerleme}
                  onClick={() => sec(r.s.id)}
                >
                  <span className={`box ${secili.has(r.s.id) ? 'on' : ''}`}>{secili.has(r.s.id) && <Icon name="check" size={13} stroke={3} />}</span>
                </button>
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
