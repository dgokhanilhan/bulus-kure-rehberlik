import { ScoreCards } from '@/components/ScoreCards'
import { YuzdelikKart } from '@/components/Yuzdelik'
import { scoreText } from '@/lib/examScores'
import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { isFullAccess, ROLE_TR, roleOf } from '@/lib/roles'
import { useAyar } from '@/lib/ayarlar'
import {
  fmt,
  gorevEtkiOzeti,
  denemeKisaAd,
  gorevEtkisi,
  indexResults,
  outcomeCode,
  outcomeSourceLabel,
  repeats,
  studentExams,
  subjectOf,
  totalNet,
  type Subject,
} from '@/lib/analiz'
import {
  useMeetings,
  useNotes,
  useParentLinks,
  usePeople,
  useRefresh,
  useReports,
  useStudents,
  useTasks,
  type Meeting,
  type Task,
  useModules,
} from '@/lib/data'
import { ago, initials, todayISO, trD } from '@/lib/format'
import { Icon } from '@/components/Icon'
import { Cip, EylemMenusu } from '@/components/ui'
import { Seg, useIndicator } from '@/components/Indicator'
import { LineChart } from '@/components/LineChart'
import { TaskList, TaskModal } from '@/components/Tasks'
import { GorevTakip } from '@/components/GorevTakip'
import { MeetingList, MeetingModal } from '@/components/Meetings'
import { GorusmeHazirlik, GorusmeKararlari, type DenemeSatiri } from '@/components/GorusmeHazirlik'
import { useKararGuncelle } from '@/lib/gorusmeData'
import type { Karar } from '@/lib/haftalik'
import { KvkkDosyasi } from '@/components/Kvkk'
import { ogrenciGoruntulendi } from '@/lib/kvkkData'
import { ExamModal } from '@/components/ExamModal'
import { GelisimDosyasiKart } from '@/components/GelisimDosyasiKart'
import { useToast } from '@/components/Toast'
import { useOpenReport } from '@/components/RaporAc'
import { ConfirmDelete } from '@/components/ConfirmDelete'
import { useNavigate } from 'react-router-dom'
import { DevamsizlikTab } from '@/components/Devamsizlik'
import HedefTab from '@/components/HedefTab'
import { hedefSinifi } from '@/lib/hedefYolu'
import { EtutTab } from '@/components/EtutTab'
import { GunlukKontrolSekme } from '@/components/GunlukKontrolKart'
import { useExamContext } from '@/lib/sinavBaglami'
import { denemeBransiMi } from '@/lib/bransTakip'

const HaftalikProgramSekme = lazy(() => import('@/components/HaftalikProgramSekme').then((m) => ({ default: m.HaftalikProgramSekme })))

const TABS = [
  ['gelisim', 'Gelişim'],
  ['denemeler', 'Denemeler'],
  ['konular', 'Konular'],
  ['haftalik', 'Haftalık program'],
  ['gorevler', 'Görevler'],
  ['gorusmeler', 'Görüşmeler'],
  ['notlar', 'Notlar'],
  ['raporlar', 'Raporlar'],
  ['devamsizlik', 'Devamsızlık'],
  ['gunluk-kontrol', 'Günlük kontrol'],
  ['hedef', 'Hedef'],
  ['etut', 'Etüt'],
  ['kvkk', 'KVKK'],
] as const
type Tab = (typeof TABS)[number][0]

// Üst sekmeler: Genel bakış, Denemeler, Konular, Hedef, Takip, Devam ve kayıtlar, Raporlar. Tek sekmeli grupta alt sekme
// çubuğu çıkmaz. Adres değişmez: ?sekme=konular, ?sekme=raporlar (eski bağlantılar çalışır).
const GRUPLAR: readonly { id: string; ad: string; sekmeler: readonly Tab[] }[] = [
  { id: 'genel', ad: 'Genel bakış', sekmeler: ['gelisim'] },
  { id: 'denemeler', ad: 'Denemeler', sekmeler: ['denemeler'] },
  { id: 'konular', ad: 'Konular', sekmeler: ['konular'] },
  { id: 'hedef', ad: 'Hedef', sekmeler: ['hedef'] },
  { id: 'takip', ad: 'Takip', sekmeler: ['haftalik', 'gorevler', 'gorusmeler', 'notlar', 'etut'] },
  { id: 'kayitlar', ad: 'Devam ve kayıtlar', sekmeler: ['devamsizlik', 'gunluk-kontrol', 'kvkk'] },
  { id: 'raporlar', ad: 'Raporlar', sekmeler: ['raporlar'] },
]
const TAB_AD = Object.fromEntries(TABS) as Record<Tab, string>

type ModalState =
  | { t: 'task'; edit?: Task; preset?: { subject: Subject; code?: string; konuOther?: string; note?: string }; karar?: string }
  | { t: 'meeting'; edit?: Meeting }
  | { t: 'exam'; eid: string }
  | null

const HIST_TR = { y: 'Yanlış', d: 'Doğru', b: 'Boş', o: 'Okunamadı', n: 'Soru yok', x: 'Girmedi' } as const

export default function OgrenciPage() {
  const { sid = '' } = useParams()
  const [sp, setSp] = useSearchParams()
  const mods = useModules()
  const tab = (TABS.find(([k]) => k === sp.get('sekme'))?.[0] ?? 'gelisim') as Tab
  // Görev takip tablosu (0094): ?takip=tablo, karekoddan gelen telefon görünümü ?takip=hizli
  const takip = tab === 'gorevler' && !!sp.get('takip')
  const setTab = (t: Tab) => setSp(t === 'gelisim' ? {} : { sekme: t }, { replace: true })
  const { role, profile } = useAuth()
  const F = isFullAccess(role!)

  const students = useStudents()
  // Tek kaynak: 8 → LGS veri seti (değişmedi); 5–7 okul denemeleri; 9–12 seçili TYT ya da AYT (kartlar, Gelişim, Denemeler, Konular, raporlar)
  const sGrade = students.data?.find((x) => x.id === sid)?.grade
  const dsq = useExamContext(sGrade, !!students.data)
  const tasks = useTasks(sid)
  const links = useParentLinks(F)
  const [modal, setModal] = useState<ModalState>(null)
  const grupId = GRUPLAR.find((g) => g.sekmeler.includes(tab))!.id
  const tabs = useIndicator<HTMLDivElement>(grupId)
  const openReport = useOpenReport()
  const [delOpen, setDelOpen] = useState(false)
  const navigate = useNavigate()
  const refreshAll = useRefresh()
  const toastTop = useToast()
  const kararGuncelle = useKararGuncelle(sid)
  // KVKK erişim kaydı: öğrenci sayfasını açan öğretmen (sunucu kişi/öğrenci/gün başına bir kez yazar)
  useEffect(() => {
    if (sid && role !== 'veli' && role !== 'ogrenci') ogrenciGoruntulendi(sid)
  }, [sid, role])

  const s = students.data?.find((x) => x.id === sid)
  const ds = dsq.data
  const calc = useMemo(() => {
    if (!ds || !s) return null
    const idx = indexResults(ds.results)
    const ex = studentExams(ds, s.id, idx)
    const used = new Set<string>()
    for (const qs of ds.questionsByExam.values()) for (const q of qs) if (q.outcome_code) used.add(q.outcome_code)
    for (const r of ds.results) for (const c of Object.keys(r.kazanim?.g ?? {})) used.add(c)
    const denemeler: DenemeSatiri[] = ex.map((x) => ({ ad: x.exam.name, tarih: x.exam.exam_date, net: totalNet(x.result) }))
    return { ex, rep: repeats(ds, s.id, undefined, idx), weaknesses: repeats(ds, s.id, undefined, idx, 1), used, denemeler }
  }, [ds, s])

  if (students.isLoading || dsq.isLoading || (!!students.data && !dsq.data && !dsq.isError))
    return (
      <p className="m">
        <span className="spinner" aria-hidden="true" /> Yükleniyor…
      </p>
    )
  if (!s || !ds || !calc)
    return (
      <>
        <BackLink />
        <div className="empty">Öğrenci bulunamadı.</div>
      </>
    )

  const { ex, rep, weaknesses, used, denemeler } = calc
  // Yönetici / rehber bütün dersleri, branş öğretmeni kendi branşını görür; dersi denemede olmayan öğretmende düğme çıkmaz
  const takipLink = mods.lgs && (s.grade ?? 0) >= 5 && (F || denemeBransiMi(profile?.branch)) && (
    <Link className="btn takip" to={`/ogrenciler/${s.id}/brans`}>
      <Icon name="spark" size={18} />
      Branş Bazlı Takip
    </Link>
  )
  const L = ex.at(-1)
  const P = ex.at(-2)
  const nets = ex.map((x) => totalNet(x.result))
  const today = todayISO()
  const myTasks = (tasks.data ?? []).slice().sort((a, b) => Number(!!a.completed_at) - Number(!!b.completed_at) || a.due_date.localeCompare(b.due_date))
  const openT = myTasks.filter((t) => !t.completed_at)
  const lateAny = openT.some((t) => t.due_date < today)
  const hasParent = links.data ? links.data.some((l) => l.student_id === s.id) : undefined
  const scoreDelta = L?.result.score != null && P?.result.score != null ? L.result.score - P.result.score : null
  const netDelta = L && P ? totalNet(L.result) - totalNet(P.result) : null
  // Konular derse göre gruplu (S15); ders içinde sıra (en çok tekrar eden önce) korunur
  const dersSira = new Map(ds.subjects.map((d, i) => [d.code, i]))
  const derseGore = (l: typeof weaknesses) => l.slice().sort((a, b) => (dersSira.get(a.outcome.subject) ?? 99) - (dersSira.get(b.outcome.subject) ?? 99))
  const yks = dsq.kind === 'YKS'
  const none = yks ? `Henüz yayınlanmış ${dsq.fam} denemesi yok.` : 'Henüz deneme yok.'

  return (
    <>
      <BackLink />
      <div className="head a" style={{ ['--d' as string]: 1, alignItems: 'center' }}>
        <div className="ogr-bas" style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
          <span className="av" style={{ width: 58, height: 58, fontFamily: 'var(--font-display)', fontSize: 21 }}>
            {initials(s.full_name)}
          </span>
          <div style={{ minWidth: 0 }}>
            <h1 className="hd" style={{ fontSize: 30 }}>
              {s.full_name}
            </h1>
            <span className="m">
              {s.class_name} · No {s.school_no ?? '—'}
              {hasParent === undefined ? '' : hasParent ? ' · Veli bağlı' : ' · Veli bağlı değil'}
            </span>
          </div>
        </div>
        {F && (
          <div className="btns ogr-eylem">
            <button className="btn" onClick={() => setModal({ t: 'meeting' })}>
              <Icon name="cal" size={18} />
              <span data-kisa="Görüşme">Görüşme planla</span>
            </button>
            <button className="btn" disabled={!L} onClick={() => L && openReport({ type: 'veli', sid: s.id, eid: L.exam.id })}>
              <Icon name="doc" size={18} />
              <span data-kisa="Rapor">Veli raporu</span>
            </button>
            <button className="btn pri" onClick={() => setModal({ t: 'task' })}>
              <Icon name="task" size={18} />
              <span data-kisa="Görev">Görev ata</span>
            </button>
            {takipLink}
            <EylemMenusu etiket="Öğrenci işlemleri" ogeler={[{ etiket: 'Öğrenciyi sil', ikon: 'trash', tehlikeli: true, onClick: () => setDelOpen(true) }]} />
          </div>
        )}
        {!F && takipLink && <div className="btns">{takipLink}</div>}
      </div>
      {delOpen && (
        <ConfirmDelete
          title="Öğrenciyi sil"
          name={s.full_name}
          onClose={() => setDelOpen(false)}
          onConfirm={async () => {
            const { error } = await supabase.rpc('delete_student', { p_student: s.id })
            if (error) return error.message || 'Silinemedi.'
            toastTop(`${s.full_name} silindi`)
            refreshAll('students', 'dataset', 'tasks', 'meetings', 'notes', 'reports', 'parent_links', 'people')
            navigate('/ogrenciler')
            return null
          }}
        >
          <b>{s.full_name}</b> ({s.class_name}) ve bütün kayıtları kalıcı olarak silinecek: deneme sonuçları, görevler, görüşmeler, notlar, raporlar ve veli
          bağlantıları. Öğrencinin kendi hesabı silinmez; yeniden eşleştirilmek üzere onay bekleyen duruma döner.
        </ConfirmDelete>
      )}

      {dsq.kind !== 'LGS' && (
        <div className="kv a" style={{ ['--d' as string]: 2, alignItems: 'center' }} data-testid="sinav-baglami">
          <h2 className="sec">{dsq.title}</h2>
          {yks && (
            <Seg
              label="YKS oturumu"
              value={dsq.fam}
              onChange={dsq.setFam}
              options={
                [
                  ['TYT', 'TYT'],
                  ['AYT', 'AYT'],
                ] as const
              }
            />
          )}
        </div>
      )}
      <div className={`stats ogr-sayilar${Object.keys(L?.result.scores ?? {}).length ? ' has-field-scores' : ''}`}>
        <div className="card stat a lift" style={{ ['--d' as string]: 2 }}>
          <span className="m" style={{ fontSize: 13 }} data-kisa="Puan">
            Puan{L ? ` · ${denemeKisaAd(L.exam)}` : ''}
          </span>
          <ScoreCards score={L?.result.score ?? null} scores={L?.result.scores} compact={!Object.keys(L?.result.scores ?? {}).length} />
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: scoreDelta != null && scoreDelta < 0 ? 'var(--signal)' : scoreDelta != null ? 'var(--primary)' : 'var(--ink-muted)',
            }}
          >
            {scoreDelta != null ? `${scoreDelta >= 0 ? '↑' : '↓'} ${fmt(Math.abs(scoreDelta))}` : '—'}
          </span>
        </div>
        <div className="card stat a lift" style={{ ['--d' as string]: 3 }}>
          <span className="m" style={{ fontSize: 13 }} data-kisa="Net">
            Toplam net
          </span>
          <span className="big" style={{ fontSize: 27 }}>
            {L ? fmt(totalNet(L.result), 2) : '—'}
          </span>
          <span className="m" style={{ fontSize: 13 }}>
            {netDelta != null && (
              <b style={{ color: netDelta < 0 ? 'var(--signal)' : 'var(--primary)', marginRight: 6 }}>
                {netDelta >= 0 ? '↑' : '↓'} {fmt(Math.abs(netDelta))}
              </b>
            )}
            <span className="ogr-ort">Kendi ortalaması {nets.length ? fmt(nets.reduce((a, b) => a + b, 0) / nets.length) : '—'}</span>
          </span>
        </div>
        <div className="card stat a lift" style={{ ['--d' as string]: 4 }}>
          <span className="m" style={{ fontSize: 13 }} data-kisa="Tekrar">
            Tekrar eden hata
          </span>
          <span className="big" style={{ fontSize: 27 }}>
            {rep.length}
          </span>
          <span className="m" style={{ fontSize: 13 }} data-kisa="konu">
            konu · birden çok denemede yanlış
          </span>
        </div>
        <div className="card stat a lift" style={{ ['--d' as string]: 5 }}>
          <span className="m" style={{ fontSize: 13 }} data-kisa="Görev">
            Açık görev
          </span>
          <span className="big" style={{ fontSize: 27 }}>
            {openT.length}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: lateAny ? 'var(--signal)' : 'var(--ink-muted)' }} data-kisa={lateAny ? '↓ geciken' : 'zamanında'}>
            {lateAny ? '↓ Gecikmiş var' : 'Zamanında'}
          </span>
        </div>
      </div>

      <YuzdelikKart l={ex.map((x) => ({ exam: x.exam, derece: x.result.derece }))} lgs={dsq.kind === 'LGS'} />

      {(() => {
        const gorunur = (id: Tab) =>
          (id !== 'devamsizlik' || mods.yoklama) &&
          (id !== 'hedef' || hedefSinifi(sGrade)) &&
          (id !== 'etut' || mods.etut) &&
          (id !== 'haftalik' || F) &&
          (id !== 'kvkk' || role === 'admin')
        const gruplar = GRUPLAR.map((g) => ({ ...g, sekmeler: g.sekmeler.filter(gorunur) })).filter((g) => g.sekmeler.length)
        const aktif = gruplar.find((g) => g.id === grupId)
        return (
          <>
            <div className="tabs ogr-gruplar a" style={{ ['--d' as string]: 3 }} role="tablist" aria-label="Öğrenci dosyası" ref={tabs.ref}>
              {tabs.ind}
              {gruplar.map((g) => (
                <button key={g.id} role="tab" aria-selected={g.id === grupId} onClick={() => g.id !== grupId && setTab(g.sekmeler[0]!)}>
                  {g.ad}
                </button>
              ))}
            </div>
            {aktif && aktif.sekmeler.length > 1 && (
              <div className="alt-sekmeler a" style={{ ['--d' as string]: 3 }} role="tablist" aria-label={`${aktif.ad} bölümleri`}>
                {aktif.sekmeler.map((id) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                    {TAB_AD[id]}
                  </button>
                ))}
              </div>
            )}
          </>
        )
      })()}

      {tab === 'gelisim' && (
        <div className="cols" style={{ ['--side' as string]: '380px' }}>
          <section className="card a" style={{ ['--d' as string]: 3, padding: 20, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <div className="kv">
              <h2 className="sec">Toplam net</h2>
              <span className="m" style={{ fontSize: 13 }}>
                Deneme adına tıkla → detay
              </span>
            </div>
            {ex.length ? (
              <LineChart values={nets} labels={ex.map((x) => denemeKisaAd(x.exam))} adlar={ex.map((x) => x.exam.name)} avg onSelect={(i) => setModal({ t: 'exam', eid: ex[i]!.exam.id })} />
            ) : (
              <div className="empty">{none}</div>
            )}
          </section>
          <section className="card a" style={{ ['--d' as string]: 4, padding: 20 }}>
            <h2 className="sec" style={{ marginBottom: 8 }}>
              Dersler · son deneme
            </h2>
            {L ? (
              ds.subjects
                .filter((d) => dsq.kind === 'LGS' || L.result.subjects[d.code] != null)
                .map((d) => {
                  const n = L.result.subjects[d.code]?.net ?? 0
                  const pv = P?.result.subjects[d.code]?.net
                  const df = pv == null ? 0 : n - pv
                  return (
                    <div
                      key={d.code}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '96px minmax(0,1fr) 54px 56px',
                        gap: 10,
                        alignItems: 'center',
                        padding: '7px 0',
                        borderBottom: '1px solid var(--line)',
                      }}
                    >
                      <span style={{ fontSize: 14 }} title={d.ad}>
                        {d.short}
                      </span>
                      <div className="prog" style={{ height: 8 }}>
                        <i
                          className="bar-g"
                          style={{ width: `${(Math.max(0, n) / (d.q || 1)) * 100}%`, ...(df < -1 ? { background: 'var(--signal)' } : {}) }}
                        />
                      </div>
                      <span className="mono" style={{ textAlign: 'right', fontSize: 14 }}>
                        {fmt(n, 2)}
                      </span>
                      <span
                        className="mono"
                        style={{
                          textAlign: 'right',
                          fontSize: 13,
                          fontWeight: 600,
                          color: df < -1 ? 'var(--signal)' : df > 1 ? 'var(--primary)' : 'var(--ink-muted)',
                        }}
                      >
                        {pv == null ? '' : `${df > 0 ? '↑' : df < 0 ? '↓' : ''}${fmt(Math.abs(df))}`}
                      </span>
                    </div>
                  )
                })
            ) : (
              <div className="empty">{yks ? `${dsq.fam} denemesi yok` : 'Deneme yok'}</div>
            )}
          </section>
        </div>
      )}

      {tab === 'denemeler' && (
        <section className="card a" style={{ ['--d' as string]: 3, overflow: 'hidden' }}>
          <div className="tbl">
            <table>
              <thead>
                <tr>
                  <th>Deneme</th>
                  <th>Tarih</th>
                  <th className="num" title="Doğru / Yanlış / Boş">
                    D / Y / B
                  </th>
                  <th className="num">Net</th>
                  <th className="num">Değişim</th>
                  <th className="num">Puan</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ex
                  .map((x, i) => ({ ...x, onceki: i ? ex[i - 1]!.result : null }))
                  .reverse()
                  .map(({ exam, result, onceki }) => {
                    const dyb = Object.values(result.subjects).reduce<[number, number, number]>(
                      (a, v) => (v ? [a[0] + v.d, a[1] + v.y, a[2] + v.b] : a),
                      [0, 0, 0],
                    )
                    const fark = onceki ? totalNet(result) - totalNet(onceki) : null
                    return (
                      <tr key={exam.id}>
                        <td>
                          <button className="btn ghost" style={{ fontWeight: 600, padding: 0 }} onClick={() => setModal({ t: 'exam', eid: exam.id })}>
                            {exam.name}
                          </button>{' '}
                          <span className="m" style={{ fontSize: 12 }}>
                            {exam.publisher}
                          </span>
                        </td>
                        <td>{trD(exam.exam_date)}</td>
                        <td className="num mono">{dyb.join(' / ')}</td>
                        <td className="num">{fmt(totalNet(result), 2)}</td>
                        <td className="num">
                          {fark == null ? (
                            <span className="m">—</span>
                          ) : Math.abs(fark) < 0.005 ? (
                            <Cip>0</Cip>
                          ) : (
                            <Cip tur={fark > 0 ? 'yukselis' : 'dusus'}>{fmt(Math.abs(fark))}</Cip>
                          )}
                        </td>
                        <td className="num">{scoreText(result)}</td>
                        <td>
                          <div className="btns" style={{ justifyContent: 'flex-end' }}>
                            {F ? (
                              <EylemMenusu
                                kucuk
                                metin="Rapor"
                                etiket={`${exam.name} raporları`}
                                ogeler={[
                                  { etiket: 'Veli raporu', ikon: 'doc', onClick: () => openReport({ type: 'veli', sid: s.id, eid: exam.id }) },
                                  { etiket: 'Öğretmen raporu', ikon: 'rapor', onClick: () => openReport({ kendi: true, sid: s.id, eid: exam.id }) },
                                ]}
                              />
                            ) : (
                              <button className="btn sm" onClick={() => setModal({ t: 'exam', eid: exam.id })}>
                                Detay
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
          {!ex.length && (
            <div className="empty" style={{ margin: 16 }}>
              {none}
            </div>
          )}
        </section>
      )}

      {tab === 'konular' && (
        <section className="card a" style={{ ['--d' as string]: 3, overflow: 'hidden' }}>
          <div className="legend" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
            <i className="h-y" />
            Yanlış
            <i className="h-d" />
            Doğru
            <i className="h-b" />
            Boş
            <i className="h-o" />
            Okunamadı
            <i className="h-n" />
            Soru yok
          </div>
          {weaknesses.length ? (
            <div className="tbl konu-tbl">
              <table>
                <thead>
                  <tr>
                    <th>Konu</th>
                    <th>Denemeler (eski → yeni)</th>
                    <th>Tekrar</th>
                    {F && <th />}
                  </tr>
                </thead>
                <tbody>
                  {derseGore(weaknesses).map((k, i, l) => (
                    <Fragment key={k.outcome.code}>
                      {(i === 0 || l[i - 1]!.outcome.subject !== k.outcome.subject) && (
                        <tr className="ders-satiri">
                          <th colSpan={F ? 4 : 3} scope="colgroup">
                            {subjectOf(ds, k.outcome.subject).ad}
                          </th>
                        </tr>
                      )}
                      <tr>
                        <td>
                          <b>{k.outcome.title}</b>
                          <div className="m" style={{ fontSize: 12 }}>
                            {outcomeSourceLabel(k.outcome)}
                          </div>{' '}
                          <span className="m mono" style={{ fontSize: 12 }}>
                            {outcomeCode(k.outcome)}
                          </span>
                        </td>
                          <td>
                          <div className="hist">
                            {k.hist.map((h, i) => (
                              <i
                                key={i}
                                role="img"
                                className={`h-${h === 'x' ? 'n' : h} pp`}
                                style={{ ['--d' as string]: i }}
                                title={`${ex[i]?.exam.name}: ${HIST_TR[h]}`}
                                aria-label={`${ex[i]?.exam.name}: ${HIST_TR[h]}`}
                              />
                            ))}
                          </div>
                        </td>
                        <td>
                          <span className="chip n">{k.count} denemede yanlış</span>
                        </td>
                        {F && (
                          <td>
                            <button
                              className="btn sm soft"
                              onClick={() => setModal({ t: 'task', preset: { subject: k.outcome.subject, code: k.outcome.code } })}
                            >
                              Görev ata
                            </button>
                          </td>
                        )}
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty" style={{ margin: 16 }}>
              {!ex.length && yks ? (
                none
              ) : (
                <>
                  Güvenilir hedef bilgisiyle belirlenen yanlış konu yok
                  {ex.length && ex.every((x) => !x.result.outcomes_ok) ? ' · bu öğrencinin konu bilgisi okunamadı' : ''}.
                </>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'haftalik' && F && (
        <Suspense fallback={<p className="m">Yükleniyor…</p>}>
          <HaftalikProgramSekme sid={sid} ad={s.full_name} />
        </Suspense>
      )}

      {tab === 'gorevler' && (
        <>
          <div className="btns a" style={{ alignItems: 'center' }}>
            {F && (
              <button className="btn pri" onClick={() => setModal({ t: 'task' })}>
                <Icon name="plus" size={18} stroke={2} />
                Görev ata
              </button>
            )}
            <Seg
              label="Görev görünümü"
              value={takip ? 'takip' : 'kartlar'}
              onChange={(v) => setSp(v === 'takip' ? { sekme: 'gorevler', takip: 'tablo' } : { sekme: 'gorevler' }, { replace: true })}
              options={[
                ['kartlar', 'Kartlar'],
                ['takip', 'Takip tablosu'],
              ]}
            />
          </div>
          {takip ? (
            <GorevTakip s={s} tasks={myTasks} F={F} etki={ds ? (t) => gorevEtkisi(ds, sid, t) : undefined} />
          ) : (
            <>
              {(() => {
                const o = ds ? gorevEtkiOzeti(myTasks.map((t) => gorevEtkisi(ds, sid, t))) : null
                return o && o.olculen > 0 ? (
                  <p className="m a" style={{ fontSize: 14, margin: 0 }} data-testid="gorev-etki-ozet">
                    Konuya bağlı görevlerden sonraki denemelerde: <b>{o.olculen}</b> görevin <b>{o.duzelen}</b>'inde konu doğruya döndü
                    {o.bekleyen > 0 ? `; ${o.bekleyen} görev için konu henüz yeniden sorulmadı` : ''}.
                  </p>
                ) : null
              })()}
              <TaskList
                tasks={myTasks}
                mode={F ? 'staff' : 'view'}
                onEdit={(t) => setModal({ t: 'task', edit: t })}
                etki={ds ? (t) => gorevEtkisi(ds, sid, t) : undefined}
              />
            </>
          )}
        </>
      )}

      {tab === 'gorusmeler' && (
        <MeetingsTab
          sid={s.id}
          F={F}
          name={s.full_name}
          denemeler={denemeler}
          tasks={myTasks}
          onChange={(g) => setModal({ t: 'meeting', edit: g })}
          onGoreve={(k) =>
            setModal({
              t: 'task',
              karar: k.id,
              preset: { subject: (ds.subjects[0]?.code ?? 'MAT') as Subject, konuOther: k.metin.slice(0, 120), note: 'Görüşme kararı' },
            })
          }
        />
      )}
      {tab === 'notlar' && <NotesTab sid={s.id} F={F} />}
      {tab === 'devamsizlik' && <DevamsizlikTab s={s} />}
      {tab === 'gunluk-kontrol' && <GunlukKontrolSekme sid={s.id} sinif={s.class_name} />}
      {tab === 'hedef' && <HedefTab sid={s.id} grade={sGrade} sinif={s.class_name} />}
      {tab === 'etut' && mods.etut && (
        <EtutTab
          sid={s.id}
          ad={s.full_name}
          className={s.class_name}
          grade={sGrade}
          planlar={F}
          konular={(calc?.weaknesses ?? []).map((r) => ({ code: r.outcome.code, title: r.outcome.title, wrongByExam: [] }))}
        />
      )}
      {tab === 'kvkk' && role === 'admin' && <KvkkDosyasi sid={s.id} />}
      {tab === 'raporlar' && (
        <>
          {F && <GelisimDosyasiKart ds={ds} s={s} />}
          <KendiRaporOlustur sid={s.id} denemeler={ex.map((x) => x.exam)} onOlustur={(eid) => openReport({ kendi: true, sid: s.id, eid })} />
          {/* Branş öğretmeni veli raporlarını görmez (mentör / rehber yorumu içerir); kendi değerlendirme raporu yukarıda */}
          {F && <ReportsTab sid={s.id} F={F} examName={(eid) => ds.exams.find((e) => e.id === eid)?.name ?? ''} />}
        </>
      )}

      {modal?.t === 'task' && (
        <TaskModal
          student={s}
          subjects={ds.subjects}
          outcomes={ds.outcomes}
          usedCodes={used}
          repeats={rep}
          openTasks={openT}
          edit={modal.edit}
          preset={modal.preset}
          onSaved={
            modal.karar
              ? (id) => kararGuncelle.mutate({ id: modal.karar!, task_id: id }, { onError: (e) => toastTop((e as Error).message, 'warn') })
              : undefined
          }
          onClose={() => setModal(null)}
        />
      )}
      {modal?.t === 'meeting' && <MeetingModal student={s} edit={modal.edit} hasParent={hasParent} onClose={() => setModal(null)} />}
      {modal?.t === 'exam' &&
        (() => {
          const i = ex.findIndex((x) => x.exam.id === modal.eid)
          const cur = ex[i]
          if (!cur) return null
          return (
            <ExamModal
              ds={ds}
              exam={cur.exam}
              result={cur.result}
              prev={ex[i - 1]?.result}
              studentName={s.full_name}
              onClose={() => setModal(null)}
              onReport={F ? (t) => (setModal(null), openReport(t === 'veli' ? { type: 'veli', sid: s.id, eid: cur.exam.id } : { kendi: true, sid: s.id, eid: cur.exam.id })) : undefined}
            />
          )
        })()}
    </>
  )
}

function BackLink() {
  // Listeden gelindiyse aynı sınıf süzgecine dönülür
  const liste = (useLocation().state as { liste?: string } | null)?.liste
  return (
    <Link className="btn ghost a" to={liste ? `/ogrenciler?${liste}` : '/ogrenciler'} style={{ alignSelf: 'flex-start' }}>
      <Icon name="back" size={16} stroke={2} />
      Öğrenciler
    </Link>
  )
}

function MeetingsTab({
  sid,
  F,
  name,
  denemeler,
  tasks,
  onChange,
  onGoreve,
}: {
  sid: string
  F: boolean
  name: string
  denemeler: DenemeSatiri[]
  tasks: Task[]
  onChange: (g: Meeting) => void
  onGoreve: (k: Karar) => void
}) {
  const q = useMeetings(sid)
  if (!F)
    return (
      <div className="empty a" style={{ ['--d' as string]: 3 }}>
        Görüşmeleri rehberlik servisi planlar ve yönetir.
      </div>
    )
  return (
    <>
      {q.data && <GorusmeHazirlik sid={sid} denemeler={denemeler} tasks={tasks} meetings={q.data} />}
      {q.data && <MeetingList meetings={q.data} studentName={() => name} canManage onChange={onChange} />}
      {q.data && <GorusmeKararlari sid={sid} meetings={q.data} tasks={tasks} onGoreve={onGoreve} />}
    </>
  )
}

const VIS_TR = { ogretmen: 'Öğretmenler', rehber: 'Gizli', veli: 'Veli görüyor' } as const

function NotesTab({ sid, F }: { sid: string; F: boolean }) {
  const notes = useNotes(sid)
  const ayar = useAyar()
  const people = usePeople()
  const toast = useToast()
  const refresh = useRefresh()
  const [text, setText] = useState('')
  const [vis, setVis] = useState<'ogretmen' | 'rehber' | 'veli'>('ogretmen')
  const [busy, setBusy] = useState(false)
  // Rehberlik notlarının görüntülenmesi işlem kayıtlarına yazılır (KVKK: kim, ne zaman).
  const hasRehber = notes.data?.some((n) => n.visibility === 'rehber')
  useEffect(() => {
    if (F && hasRehber) supabase.rpc('log_view', { p_entity: 'rehber_notlari', p_student: sid }).then(() => {})
  }, [F, hasRehber, sid])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return toast('Önce notu yaz', 'warn')
    setBusy(true)
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('notes').insert({ student_id: sid, author_id: u.user!.id, visibility: vis, body: text.trim() })
    setBusy(false)
    if (error) return toast(error.message || 'Not kaydedilemedi.', 'warn')
    setText('')
    toast('Not kaydedildi')
    refresh('notes')
  }

  const author = (id: string) => {
    const p = people.data?.find((x) => x.id === id)
    if (!p) return { name: 'Öğretmen', sub: '' }
    const r = roleOf({ role: p.role as 'admin', branch: p.branch })
    return { name: p.full_name, sub: r === 'brans' ? (p.branch ?? '') : ROLE_TR[r] }
  }

  return (
    <>
      {(F || ayar.bool('ogretmen.not_ekleme')) && (
        <form className="card a" style={{ ['--d' as string]: 3, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={submit}>
          <label className="field" htmlFor="noteText">
            Not ekle
            <textarea id="noteText" placeholder="Gözlemin, ders içi durum…" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
          </label>
          <div className="kv" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" htmlFor="noteVis" style={{ flex: 1, minWidth: 200 }}>
              Kim görsün
              <select id="noteVis" value={vis} onChange={(e) => setVis(e.target.value as typeof vis)}>
                <option value="ogretmen">Öğretmenler</option>
                {F && <option value="rehber">Yalnız rehberlik ve yönetim</option>}
                {F && <option value="veli">Veli de görsün</option>}
              </select>
            </label>
            <button className="btn pri" type="submit" disabled={busy}>
              Kaydet
            </button>
          </div>
        </form>
      )}
      {notes.data?.length ? (
        notes.data.map((n, i) => {
          const a = author(n.author_id)
          return (
            <article
              key={n.id}
              className="card a"
              data-testid="note"
              style={{ ['--d' as string]: i + 4, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <div className="kv">
                <b style={{ fontSize: 14 }}>
                  {a.name}{' '}
                  <span className="m" style={{ fontWeight: 400 }}>
                    {a.sub ? `· ${a.sub}` : ''}
                  </span>
                </b>
                <span className={`chip ${n.visibility === 'rehber' ? 'dark' : 'n'}`}>
                  <Icon name={n.visibility === 'rehber' ? 'lock' : n.visibility === 'veli' ? 'user' : 'users'} size={12} stroke={2} />
                  {VIS_TR[n.visibility]}
                </span>
              </div>
              <p style={{ whiteSpace: 'pre-wrap' }}>{n.body}</p>
              <span className="m" style={{ fontSize: 12 }}>
                {ago(n.created_at)}
              </span>
            </article>
          )
        })
      ) : (
        <div className="empty">Henüz not yok.</div>
      )}
    </>
  )
}

function ReportsTab({ sid, F, examName }: { sid: string; F: boolean; examName: (eid: string) => string }) {
  const q = useReports(sid)
  const people = usePeople()
  const openReport = useOpenReport()
  // Branş öğretmeni veli raporlarını yalnız gönderildikten sonra görür (taslaklar rehber ve yönetimde kalır, 0106)
  if (!q.data?.length)
    return (
      <div className="empty a">
        {F ? 'Bu öğrenci için rapor yok.' : 'Bu öğrenci için veliye gönderilmiş rapor yok. Taslaklar yalnız rehber öğretmen ve yönetimde görünür.'}
      </div>
    )
  return (
    <section className="card a" style={{ ['--d' as string]: 3, overflow: 'hidden' }}>
      {q.data.map((x) => {
        const who = people.data?.find((p) => p.id === x.created_by)?.full_name
        const to = [x.sent_to_parent && 'veli', x.sent_to_student && 'öğrenci'].filter(Boolean).join(', ')
        return (
          <button key={x.id} className="srow" onClick={() => openReport({ id: x.id })} data-testid="report-row">
            <span style={{ color: 'var(--primary)' }}>
              <Icon name="doc" size={22} />
            </span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block' }}>
                {x.type === 'veli' ? 'Veli raporu' : 'Öğretmen raporu'} · {examName(x.exam_id)}
              </b>
              <span className="m" style={{ fontSize: 13 }}>
                {who ? `${who} · ` : ''}
                {ago(x.updated_at)} · {x.status === 'sent' ? `Gönderildi${to ? `: ${to}` : ''}` : 'Taslak'}
              </span>
            </span>
            <Icon name="right" size={18} stroke={2} />
          </button>
        )
      })}
    </section>
  )
}

/** Öğretmenin kendi değerlendirme raporu: deneme seçilir, rapor ekranı açılır. Kaydedilmez, gönderilmez (veli/öğrenci raporlarından ayrı). */
function KendiRaporOlustur({ sid, denemeler, onOlustur }: { sid: string; denemeler: { id: string; name: string; exam_date: string }[]; onOlustur: (eid: string) => void }) {
  const sirali = denemeler.slice().reverse()
  const [eid, setEid] = useState(sirali[0]?.id ?? '')
  const secili = sirali.some((e) => e.id === eid) ? eid : (sirali[0]?.id ?? '')
  return (
    <section className="card kendi-rapor a" style={{ ['--d' as string]: 3 }} data-testid="kendi-rapor" aria-labelledby={`kr-${sid}`}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <h2 className="sec" id={`kr-${sid}`} style={{ margin: 0 }}>
          Değerlendirme raporu
        </h2>
        <p className="m" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
          İlk sayfa sana özel: denemenin genel yorumu, sınıf ortalamasıyla kıyas ve branşına göre ayrıntılar. Arkasında veli raporundaki ayrıntılar var.
          Kaydedilmez, kimseye gönderilmez.
        </p>
      </div>
      {sirali.length ? (
        <div className="kendi-rapor-eylem">
          <label className="field" style={{ margin: 0, minWidth: 0 }}>
            <span className="label">Deneme</span>
            <select value={secili} onChange={(e) => setEid(e.target.value)}>
              {sirali.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {trD(e.exam_date)}
                </option>
              ))}
            </select>
          </label>
          <button className="btn pri" onClick={() => secili && onOlustur(secili)} disabled={!secili}>
            <Icon name="doc" size={18} />
            Rapor oluştur
          </button>
        </div>
      ) : (
        <span className="m">Henüz deneme yok; ilk denemeden sonra rapor oluşturabilirsin.</span>
      )}
    </section>
  )
}
