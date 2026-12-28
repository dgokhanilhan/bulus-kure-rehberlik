// Raporlar (öğretmen tarafı): denemelerden çıkan veli ve öğretmen raporlarının tek merkezi.
// • Yönetici / rehber: son denemenin rapor durumu, denemeye göre rapor kartları (toplu rapor merkezi: PDF, WhatsApp,
//   toplu gönderim), bütün raporlar listesi (arama, süzgeç, aç, PDF) ve gelişim dosyası.
// • Branş öğretmeni: veli raporlarını görmez (mentör ve rehber yorumu içerir). Derse girdiği sınıflardaki öğrencilerin
//   kendi değerlendirme raporlarını sınıf ve denemeye göre listeler; açar ve PDF indirir. Bu rapor o an üretilir,
//   kaydedilmez, veliye / öğrenciye gitmez.
// Mevcut akışlar (Denemeler → Raporlar, öğrenci dosyası → Raporlar) aynen durur; bu sayfa onları tek yerde toplar.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { isFullAccess } from '@/lib/roles'
import { useReports, useStudents } from '@/lib/data'
import { useDatasetForExam, useExamContext } from '@/lib/sinavBaglami'
import { reportData, type VeliBody } from '@/lib/rapor'
import { pages } from '@/lib/sayfali'
import { veliPdfDosyaAdi, veliPdfVerisi } from '@/lib/raporPdfVeri'
import { useAyar } from '@/lib/ayarlar'
import { ago, fold, trD } from '@/lib/format'
import type { Student } from '@/lib/types'
import { Icon } from '@/components/Icon'
import { Seg } from '@/components/Indicator'
import { useOpenReport } from '@/components/RaporAc'
import { useToast } from '@/components/Toast'
import { GelisimDosyasiKart } from '@/components/GelisimDosyasiKart'
import { SayfaBasligi } from '@/components/ui'
import type { TopluExam } from './TopluRapor'

const TopluRapor = lazy(() => import('./TopluRapor'))

interface DenemeSatiri extends TopluExam {
  status: 'taslak' | 'yayinda' | 'arsiv'
  ogrenci: number
}
type Rapor = NonNullable<ReturnType<typeof useReports>['data']>[number]
type Sekme = 'denemeler' | 'liste' | 'gelisim'

const cmp = (a: string, b: string) => a.localeCompare(b, 'tr')
const OTUZ_GUN = 30 * 86_400_000

function useDenemeler() {
  return useQuery({
    queryKey: ['rapor-merkezi-denemeler'],
    queryFn: async (): Promise<DenemeSatiri[]> => {
      const [e, r] = await Promise.all([
        supabase.from('exams').select('id, name, publisher, exam_date, grade, status').neq('status', 'taslak').order('exam_date', { ascending: false }),
        supabase.from('exam_results').select('exam_id'),
      ])
      if (e.error) throw e.error
      const say = new Map<string, number>()
      for (const x of r.data ?? []) say.set(x.exam_id, (say.get(x.exam_id) ?? 0) + 1)
      return (e.data ?? []).map((x) => ({ ...(x as Omit<DenemeSatiri, 'ogrenci'>), ogrenci: say.get(x.id) ?? 0 }))
    },
  })
}

/** Branş öğretmeninin görebildiği öğrencilerin hangi denemeye girdiği (RLS: yalnız derse girdiği sınıflar). */
function useSonucCiftleri(enabled: boolean) {
  return useQuery({
    queryKey: ['rapor-merkezi-sonuclar'],
    enabled,
    queryFn: async () =>
      pages<{ student_id: string; exam_id: string }>((a, b) => supabase.from('exam_results').select('student_id, exam_id').order('exam_id').order('student_id').range(a, b)),
  })
}

/** Denemenin veli raporu durumu: gönderildi / taslak / hazırlanmadı (sonucu olan öğrenci sayısına göre). */
function durum(d: DenemeSatiri, raporlar: Rapor[]) {
  const v = raporlar.filter((r) => r.type === 'veli' && r.exam_id === d.id)
  const gonderildi = v.filter((r) => r.status === 'sent').length
  const taslak = v.length - gonderildi
  return { gonderildi, taslak, yok: Math.max(0, d.ogrenci - v.length), toplam: Math.max(d.ogrenci, v.length) }
}

function Ilerleme({ d }: { d: ReturnType<typeof durum> }) {
  const y = (n: number) => `${d.toplam ? (n / d.toplam) * 100 : 0}%`
  return (
    <div className="rm-ilerleme-kap">
      <div className="rm-ilerleme" aria-hidden="true">
        <span className="g" style={{ width: y(d.gonderildi) }} />
        <span className="t" style={{ width: y(d.taslak) }} />
      </div>
      <div className="rm-lejant">
        <span>
          <i className="g" />
          <b>{d.gonderildi}</b> gönderildi
        </span>
        <span>
          <i className="t" />
          <b>{d.taslak}</b> taslak
        </span>
        <span>
          <i className="y" />
          <b>{d.yok}</b> hazırlanmadı
        </span>
      </div>
    </div>
  )
}

function indir(blob: Blob, ad: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = ad
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Listeden PDF: denemenin veri setini yükler (önbellekte varsa hemen), kayıtlı metinle veli raporu PDF'ini indirir. */
function PdfIsci({ r, s, deneme, onBitti }: { r: Rapor; s: Student; deneme: DenemeSatiri | undefined; onBitti: () => void }) {
  const ds = useDatasetForExam(r.exam_id, deneme?.grade ?? s.grade)
  const ayar = useAyar()
  const toast = useToast()
  const basladi = useRef(false)
  useEffect(() => {
    if (basladi.current) return
    if (!ds.data) {
      if (!ds.isLoading) {
        basladi.current = true
        toast('PDF oluşturulamadı', 'warn')
        onBitti()
      }
      return
    }
    basladi.current = true
    void (async () => {
      try {
        const R = reportData(ds.data!, s.id, r.exam_id)
        const ex = ds.data!.exams.find((e) => e.id === r.exam_id)
        if (!R || !ex) throw new Error('veri yok')
        const { data, error } = await supabase.from('reports_view').select('body, rehber').eq('id', r.id).maybeSingle()
        if (error || !data) throw error ?? new Error('rapor yok')
        const body = { ...(data.body as unknown as VeliBody), rehber: data.rehber ?? '' }
        const { reportPdfBlob } = await import('@/lib/pdf')
        const blob = await reportPdfBlob(veliPdfVerisi({ R, student: s, exam: { ...ex, publisher: deneme?.publisher ?? null }, body, ayar, mod: 'veli' }))
        indir(blob, veliPdfDosyaAdi(s.full_name, ex.name))
      } catch {
        toast('PDF oluşturulamadı', 'warn')
      } finally {
        onBitti()
      }
    })()
  }, [ds.data, ds.isLoading, r, s, deneme, ayar, toast, onBitti])
  return null
}

export default function RaporMerkezi() {
  const { role } = useAuth()
  const E = isFullAccess(role!)
  const students = useStudents()
  const reports = useReports()
  const denemeler = useDenemeler()
  const [sekme, setSekme] = useState<Sekme>(E ? 'denemeler' : 'liste')
  const [acik, setAcik] = useState<DenemeSatiri | null>(null)

  const ogr = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s])), [students.data])
  const tum = useMemo(() => (reports.data ?? []).filter((r) => ogr.has(r.student_id)), [reports.data, ogr])
  const dMap = useMemo(() => new Map((denemeler.data ?? []).map((d) => [d.id, d])), [denemeler.data])
  const sonDeneme = (denemeler.data ?? []).find((d) => d.ogrenci > 0)

  const simdi = Date.now()
  const veliG = tum.filter((r) => r.type === 'veli' && r.status === 'sent')
  if (!E) return <BransRaporlari />
  const sayilar: [string, string][] = E
    ? [
        [String(veliG.length), 'Gönderilen veli raporu'],
        [String(tum.filter((r) => r.status === 'draft').length), 'Taslakta bekleyen'],
        [String(veliG.filter((r) => r.sent_at && simdi - Date.parse(r.sent_at) < OTUZ_GUN).length), 'Son 30 günde gönderilen'],
      ]
    : [
        [String(tum.length), 'Okuyabileceğin rapor'],
        [String(new Set(tum.map((r) => r.student_id)).size), 'Raporu olan öğrenci'],
        [tum[0] ? trD((tum[0].sent_at ?? tum[0].updated_at).slice(0, 10)) : '—', 'Son rapor'],
      ]

  function ac(d: DenemeSatiri) {
    setSekme('denemeler')
    setAcik(d)
  }

  return (
    <>
      <SayfaBasligi
        baslik="Raporlar"
        alt={
          E
            ? 'Denemelerden çıkan veli ve öğretmen raporları tek yerde: hazırla, gözden geçir, toplu gönder, PDF al.'
            : 'Derse girdiğin öğrencilere gönderilen raporlar burada. Okuyabilir ve PDF olarak indirebilirsin.'
        }
      />
      {/* S31: gradyanlı kart yerine başlığın altında küçük sayı şeridi */}
      <div className="rm-serit a" role="group" aria-label="Rapor merkezi özeti" style={{ ['--d' as string]: 1 }}>
        {sayilar.map(([v, l]) => (
          <div className="rm-sayi" key={l} data-testid="rm-sayi">
            <b className={/^[\d…—]+$/.test(v) ? '' : 'yazi'}>{reports.isLoading ? '…' : v}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>

      {!E && (
        <div className="rm-bilgi a" style={{ ['--d' as string]: 1 }} role="note">
          <Icon name="lock" size={18} />
          <span>Raporları rehber öğretmen hazırlar ve gönderir. Bu sayfada yalnız okuma ve PDF indirme vardır; veliye giden metnin aynısını görürsün.</span>
        </div>
      )}

      {E && sonDeneme && (
        <SonDeneme d={sonDeneme} raporlar={tum} onAc={() => ac(sonDeneme)} />
      )}

      {E && (
        <div className="rm-sekmeler a" style={{ ['--d' as string]: 2 }}>
          <Seg
            label="Rapor görünümü"
            value={sekme}
            onChange={(v) => setSekme(v)}
            options={[
              ['denemeler', 'Denemeye göre'],
              ['liste', 'Tüm raporlar'],
              ['gelisim', 'Gelişim dosyası'],
            ]}
          />
        </div>
      )}

      {sekme === 'denemeler' && E && (
        <>
          {acik && (
            <Suspense fallback={null}>
              <TopluRapor key={acik.id} exam={acik} onClose={() => setAcik(null)} />
            </Suspense>
          )}
          <DenemeKartlari list={denemeler.data ?? []} raporlar={tum} yukleniyor={denemeler.isLoading} acikId={acik?.id} onAc={ac} />
        </>
      )}
      {sekme === 'liste' && <RaporListesi raporlar={tum} ogr={ogr} dMap={dMap} E={E} yukleniyor={reports.isLoading || students.isLoading} />}
      {sekme === 'gelisim' && E && <GelisimSekmesi students={students.data ?? []} />}
    </>
  )
}

function SonDeneme({ d, raporlar, onAc }: { d: DenemeSatiri; raporlar: Rapor[]; onAc: () => void }) {
  const x = durum(d, raporlar)
  const bitti = x.yok === 0 && x.taslak === 0
  return (
    <section className="card rm-odak a" style={{ ['--d' as string]: 1 }} aria-label="Son deneme" data-testid="rm-son-deneme">
      <div className="rm-odak-bas">
        <span className="rm-etiket">Son deneme</span>
        <h2>{d.name}</h2>
        <span className="m">{[d.grade ? `${d.grade}. sınıf` : '', d.publisher, trD(d.exam_date), `${d.ogrenci} öğrenci`].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="rm-odak-orta">
        <Ilerleme d={x} />
        <span className="rm-odak-not">
          {bitti
            ? 'Bu denemenin bütün veli raporları gönderildi.'
            : x.yok
              ? `${x.yok} öğrencinin raporu henüz hazırlanmadı; toplu rapor merkezinden seçip tek seferde gönderebilirsin.`
              : `${x.taslak} rapor taslakta bekliyor.`}
        </span>
      </div>
      <button className={`btn ${bitti ? '' : 'pri'} rm-odak-btn`} onClick={onAc}>
        <Icon name={bitti ? 'doc' : 'right'} size={16} />
        {bitti ? 'Raporları gör' : 'Raporları hazırla ve gönder'}
      </button>
    </section>
  )
}

function DenemeKartlari({
  list,
  raporlar,
  yukleniyor,
  acikId,
  onAc,
}: {
  list: DenemeSatiri[]
  raporlar: Rapor[]
  yukleniyor: boolean
  acikId?: string
  onAc: (d: DenemeSatiri) => void
}) {
  const [hepsi, setHepsi] = useState(false)
  const dolu = list.filter((d) => d.ogrenci > 0)
  const gor = hepsi ? dolu : dolu.slice(0, 9)
  if (yukleniyor) return <div className="m a">Yükleniyor…</div>
  if (!dolu.length) return <div className="empty a">Henüz sonucu yayınlanmış deneme yok.</div>
  return (
    <>
      <div className="rm-denemeler" role="list" aria-label="Denemeler">
        {gor.map((d, i) => {
          const x = durum(d, raporlar)
          return (
            <article
              key={d.id}
              role="listitem"
              className={`card rm-deneme a${acikId === d.id ? ' acik' : ''}`}
              style={{ ['--d' as string]: Math.min(i + 3, 10) }}
              data-testid="rm-deneme"
            >
              <div className="rm-deneme-bas">
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <b className="rm-deneme-ad" title={d.name}>
                    {d.name}
                  </b>
                  <span className="m" style={{ fontSize: 12.5 }}>
                    {[d.grade ? `${d.grade}. sınıf` : '', d.publisher, trD(d.exam_date)].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {d.status === 'arsiv' && <span className="chip n">Arşivde</span>}
              </div>
              <Ilerleme d={x} />
              <button className={`btn sm ${x.yok || x.taslak ? 'soft' : ''}`} style={{ minHeight: 44 }} onClick={() => onAc(d)} aria-label={`${d.name} raporlarını aç`}>
                <Icon name="doc" size={15} />
                {x.yok || x.taslak ? 'Raporları hazırla' : 'Raporları gör'}
              </button>
            </article>
          )
        })}
      </div>
      {dolu.length > 9 && (
        <button className="btn rm-daha" onClick={() => setHepsi(!hepsi)}>
          {hepsi ? 'Daha az göster' : `Bütün denemeleri göster (${dolu.length})`}
        </button>
      )}
    </>
  )
}

function RaporListesi({
  raporlar,
  ogr,
  dMap,
  E,
  yukleniyor,
}: {
  raporlar: Rapor[]
  ogr: Map<string, Student>
  dMap: Map<string, DenemeSatiri>
  E: boolean
  yukleniyor: boolean
}) {
  const openReport = useOpenReport()
  const [ara, setAra] = useState('')
  const [tur, setTur] = useState<'hepsi' | 'veli' | 'ogretmen'>('hepsi')
  const [durumF, setDurumF] = useState<'' | 'sent' | 'draft'>('')
  const [sube, setSube] = useState('')
  const [deneme, setDeneme] = useState('')
  const [adet, setAdet] = useState(40)
  const [pdf, setPdf] = useState<Rapor | null>(null)
  const subeler = [...new Set(raporlar.map((r) => ogr.get(r.student_id)!.class_name))].sort(cmp)
  const denemeIds = [...new Set(raporlar.map((r) => r.exam_id))].sort((a, b) => (dMap.get(b)?.exam_date ?? '').localeCompare(dMap.get(a)?.exam_date ?? ''))
  const q = fold(ara.trim())
  const liste = raporlar
    .filter((r) => tur === 'hepsi' || r.type === tur)
    .filter((r) => !durumF || r.status === durumF)
    .filter((r) => !sube || ogr.get(r.student_id)!.class_name === sube)
    .filter((r) => !deneme || r.exam_id === deneme)
    .filter((r) => !q || fold(ogr.get(r.student_id)!.full_name).includes(q))
    .sort((a, b) => (b.sent_at ?? b.updated_at).localeCompare(a.sent_at ?? a.updated_at))
  const filtreli = !!(ara || tur !== 'hepsi' || durumF || sube || deneme)
  useEffect(() => setAdet(40), [ara, tur, durumF, sube, deneme])

  return (
    <section className="card rm-liste-kart a" style={{ ['--d' as string]: 3 }} aria-label="Raporlar listesi">
      <div className="rm-filtre">
        <label className="rm-ara">
          <Icon name="search" size={17} />
          <input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Öğrenci ara" aria-label="Öğrenci ara" type="search" />
        </label>
        <Seg
          label="Rapor türü"
          value={tur}
          onChange={setTur}
          options={[
            ['hepsi', 'Hepsi'],
            ['veli', 'Veli'],
            ['ogretmen', 'Öğretmen'],
          ]}
        />
        {E && (
          <select value={durumF} onChange={(e) => setDurumF(e.target.value as typeof durumF)} aria-label="Durum">
            <option value="">Her durum</option>
            <option value="sent">Gönderildi</option>
            <option value="draft">Taslak</option>
          </select>
        )}
        {subeler.length > 1 && (
          <select value={sube} onChange={(e) => setSube(e.target.value)} aria-label="Şube">
            <option value="">Bütün şubeler</option>
            {subeler.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        {denemeIds.length > 1 && (
          <select value={deneme} onChange={(e) => setDeneme(e.target.value)} aria-label="Deneme">
            <option value="">Bütün denemeler</option>
            {denemeIds.map((id) => (
              <option key={id} value={id}>
                {dMap.get(id)?.name ?? 'Deneme'}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="rm-sonuc m" aria-live="polite">
        {yukleniyor ? 'Yükleniyor…' : `${liste.length} rapor${filtreli ? ' (süzgeçli)' : ''}`}
        {filtreli && (
          <button
            className="btn sm ghost"
            onClick={() => {
              setAra('')
              setTur('hepsi')
              setDurumF('')
              setSube('')
              setDeneme('')
            }}
          >
            Süzgeci temizle
          </button>
        )}
      </div>
      {!yukleniyor && !liste.length ? (
        <div className="empty" style={{ margin: '4px 16px 16px' }}>
          {filtreli ? 'Bu süzgece uyan rapor yok.' : E ? 'Henüz rapor yok. Denemeye göre sekmesinden raporları hazırlayabilirsin.' : 'Henüz sana açık bir rapor yok. Rehber öğretmen rapor gönderdiğinde burada görünür.'}
        </div>
      ) : (
        <ul className="rm-liste">
          {liste.slice(0, adet).map((r) => {
            const s = ogr.get(r.student_id)!
            const d = dMap.get(r.exam_id)
            const V = r.type === 'veli'
            const ad = s.full_name
            const alicilar = V ? [r.sent_to_parent && 'Veli', r.sent_to_student && 'Öğrenci'].filter(Boolean).join(' · ') : 'Öğretmenler'
            return (
              <li className="rm-satir" key={r.id} data-testid="rm-satir">
                <span className={`rm-avatar ${V ? 'v' : 'o'}`} aria-hidden="true">
                  {ad
                    .split(/\s+/)
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toLocaleUpperCase('tr')}
                </span>
                <div className="rm-satir-ad">
                  <b>{ad}</b>
                  <span className="m">
                    {s.class_name} · {d?.name ?? 'Deneme'}
                  </span>
                </div>
                <div className="rm-satir-etiket">
                  <span className={`chip ${V ? 'n' : 'dark'}`}>{V ? 'Veli raporu' : 'Öğretmen raporu'}</span>
                  <span className={`chip ${r.status === 'sent' ? 'up' : 'gold'}`} data-testid="rm-durum">
                    {r.status === 'sent' ? (
                      <>
                        <Icon name="check" size={12} stroke={3} />
                        Gönderildi
                      </>
                    ) : (
                      'Taslak'
                    )}
                  </span>
                </div>
                <div className="rm-satir-zaman m">
                  <span>{ago(r.sent_at ?? r.updated_at)}</span>
                  {r.status === 'sent' && alicilar && <span className="rm-alici">{alicilar}</span>}
                </div>
                <div className="rm-satir-btn">
                  <button className="btn sm" onClick={() => openReport({ id: r.id })} aria-label={`${ad} ${V ? 'veli' : 'öğretmen'} raporunu aç (${d?.name ?? 'deneme'})`}>
                    Aç
                  </button>
                  {V && (
                    <button
                      className="btn sm"
                      disabled={!!pdf}
                      onClick={() => setPdf(r)}
                      aria-label={`${ad} veli raporu PDF indir (${d?.name ?? 'deneme'})`}
                    >
                      <Icon name="doc" size={14} />
                      {pdf?.id === r.id ? 'Hazırlanıyor…' : 'PDF'}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {liste.length > adet && (
        <button className="btn rm-daha" style={{ margin: '0 16px 16px' }} onClick={() => setAdet(adet + 40)}>
          Daha fazla göster ({liste.length - adet} rapor daha)
        </button>
      )}
      {pdf && <PdfIsci key={pdf.id} r={pdf} s={ogr.get(pdf.student_id)!} deneme={dMap.get(pdf.exam_id)} onBitti={() => setPdf(null)} />}
    </section>
  )
}

function GelisimSekmesi({ students }: { students: Student[] }) {
  const [sube, setSube] = useState('')
  const [sid, setSid] = useState('')
  const subeler = [...new Set(students.map((s) => s.class_name))].sort(cmp)
  const liste = students.filter((s) => !sube || s.class_name === sube).sort((a, b) => cmp(a.full_name, b.full_name))
  const s = students.find((x) => x.id === sid)
  const ds = useExamContext(s?.grade, !!s)
  return (
    <div className="stack a" style={{ ['--d' as string]: 3, gap: 14 }}>
      <section className="card rm-gelisim-sec" aria-label="Öğrenci seç">
        <div className="stack" style={{ gap: 2, flex: '1 1 260px' }}>
          <b>Dönem gelişim dosyası</b>
          <span className="m" style={{ fontSize: 13 }}>
            Öğrenciyi seç: son denemelerini birlikte anlatan tek sayfalık PDF hazırlanır (toplam net, ders eğilimleri, düzelen ve hâlâ tekrar eden konular).
          </span>
        </div>
        <div className="rm-gelisim-secim">
          {subeler.length > 1 && (
            <select
              value={sube}
              onChange={(e) => {
                setSube(e.target.value)
                setSid('')
              }}
              aria-label="Şube"
            >
              <option value="">Bütün şubeler</option>
              {subeler.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          <select value={sid} onChange={(e) => setSid(e.target.value)} aria-label="Öğrenci">
            <option value="">Öğrenci seç</option>
            {liste.map((x) => (
              <option key={x.id} value={x.id}>
                {x.full_name} · {x.class_name}
              </option>
            ))}
          </select>
        </div>
      </section>
      {s && (ds.data ? <GelisimDosyasiKart key={s.id} ds={ds.data} s={s} /> : <div className="m">Yükleniyor…</div>)}
    </div>
  )
}

/** Branş öğretmeni: derse girdiği sınıfların öğrencileri × girdikleri denemeler; her satırda kendi değerlendirme raporu. */
function BransRaporlari() {
  const students = useStudents()
  const denemeler = useDenemeler()
  const ciftler = useSonucCiftleri(true)
  const openReport = useOpenReport()
  const [ara, setAra] = useState('')
  const [sinif, setSinif] = useState<string | null>(null)
  const [deneme, setDeneme] = useState('')
  const [adet, setAdet] = useState(40)

  const ogr = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s])), [students.data])
  const dMap = useMemo(() => new Map((denemeler.data ?? []).map((d) => [d.id, d])), [denemeler.data])
  const tum = useMemo(
    () => (ciftler.data ?? []).filter((c) => ogr.has(c.student_id) && dMap.has(c.exam_id)),
    [ciftler.data, ogr, dMap],
  )
  const siniflar = useMemo(() => [...new Set(tum.map((c) => ogr.get(c.student_id)!.class_name))].sort(cmp), [tum, ogr])
  // Varsayılan: ilk sınıf (liste sınıf sınıf görülür); "Bütün sınıflar" da seçilebilir
  const secili = sinif ?? siniflar[0] ?? ''
  const sinifta = tum.filter((c) => !secili || ogr.get(c.student_id)!.class_name === secili)
  const denemeIds = [...new Set(sinifta.map((c) => c.exam_id))].sort((a, b) => dMap.get(b)!.exam_date.localeCompare(dMap.get(a)!.exam_date))
  const q = fold(ara.trim())
  const liste = sinifta
    .filter((c) => !deneme || c.exam_id === deneme)
    .filter((c) => !q || fold(ogr.get(c.student_id)!.full_name).includes(q))
    .sort((a, b) => dMap.get(b.exam_id)!.exam_date.localeCompare(dMap.get(a.exam_id)!.exam_date) || cmp(ogr.get(a.student_id)!.full_name, ogr.get(b.student_id)!.full_name))
  useEffect(() => setAdet(40), [ara, secili, deneme])
  const yukleniyor = students.isLoading || denemeler.isLoading || ciftler.isLoading

  const sayilar: [string, string][] = [
    [String(siniflar.length), 'Sınıf'],
    [String(new Set(tum.map((c) => c.student_id)).size), 'Öğrenci'],
    [String(new Set(tum.map((c) => c.exam_id)).size), 'Deneme'],
  ]

  return (
    <>
      <SayfaBasligi baslik="Raporlar" alt="Derse girdiğin sınıflardaki öğrencilerin değerlendirme raporları. Sınıfı ve denemeyi seç; raporu aç ya da PDF indir." />
      <div className="rm-serit a" role="group" aria-label="Rapor merkezi özeti" style={{ ['--d' as string]: 1 }}>
        {sayilar.map(([v, l]) => (
          <div className="rm-sayi" key={l} data-testid="rm-sayi">
            <b>{yukleniyor ? '…' : v}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <div className="rm-bilgi a" style={{ ['--d' as string]: 1 }} role="note">
        <Icon name="lock" size={18} />
        <span>Değerlendirme raporu yalnız sana özeldir: açtığında o an hazırlanır, kaydedilmez, veliye ya da öğrenciye gitmez.</span>
      </div>
      <section className="card rm-liste-kart a" style={{ ['--d' as string]: 3 }} aria-label="Değerlendirme raporları">
        <div className="rm-filtre">
          <label className="rm-ara">
            <Icon name="search" size={17} />
            <input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Öğrenci ara" aria-label="Öğrenci ara" type="search" />
          </label>
          {siniflar.length > 0 && (
            <select
              value={secili}
              onChange={(e) => {
                setSinif(e.target.value)
                setDeneme('')
              }}
              aria-label="Sınıf"
            >
              <option value="">Bütün sınıflar</option>
              {siniflar.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          {denemeIds.length > 0 && (
            <select value={deneme} onChange={(e) => setDeneme(e.target.value)} aria-label="Deneme">
              <option value="">Bütün denemeler</option>
              {denemeIds.map((id) => (
                <option key={id} value={id}>
                  {dMap.get(id)!.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="rm-sonuc m" aria-live="polite">
          {yukleniyor ? 'Yükleniyor…' : `${liste.length} rapor`}
        </div>
        {!yukleniyor && !liste.length ? (
          <div className="empty" style={{ margin: '4px 16px 16px' }}>
            {tum.length ? 'Bu seçime uyan rapor yok.' : 'Derse girdiğin sınıflarda henüz sonucu olan deneme yok.'}
          </div>
        ) : (
          <ul className="rm-liste">
            {liste.slice(0, adet).map((c) => {
              const s = ogr.get(c.student_id)!
              const d = dMap.get(c.exam_id)!
              const ad = s.full_name
              return (
                <li className="rm-satir" key={`${c.student_id}:${c.exam_id}`} data-testid="rm-satir">
                  <span className="rm-avatar o" aria-hidden="true">
                    {ad
                      .split(/\s+/)
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toLocaleUpperCase('tr')}
                  </span>
                  <div className="rm-satir-ad">
                    <b>{ad}</b>
                    <span className="m">
                      {s.class_name} · {d.name}
                    </span>
                  </div>
                  <div className="rm-satir-etiket">
                    <span className="chip dark">Değerlendirme raporu</span>
                  </div>
                  <div className="rm-satir-zaman m">
                    <span>{trD(d.exam_date)}</span>
                  </div>
                  <div className="rm-satir-btn">
                    <button className="btn sm" onClick={() => openReport({ kendi: true, sid: s.id, eid: d.id })} aria-label={`${ad} değerlendirme raporunu aç (${d.name})`}>
                      Aç
                    </button>
                    <button className="btn sm" onClick={() => openReport({ kendi: true, sid: s.id, eid: d.id, pdf: true })} aria-label={`${ad} değerlendirme raporu PDF indir (${d.name})`}>
                      <Icon name="doc" size={14} />
                      PDF
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {liste.length > adet && (
          <button className="btn rm-daha" style={{ margin: '0 16px 16px' }} onClick={() => setAdet(adet + 40)}>
            Daha fazla göster ({liste.length - adet} rapor daha)
          </button>
        )}
      </section>
    </>
  )
}
