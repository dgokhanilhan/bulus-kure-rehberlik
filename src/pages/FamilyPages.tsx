import { scoreText } from '@/lib/examScores'
// Veli ve öğrenci ekranları: yalnız bağlı öğrencinin verisi (RLS). Sınıf sıralaması yok (CLAUDE.md §3).
// Hitap: öğrenciye "sen", veliye "siz".
import { VeriDurumu } from '@/components/VeriDurumu'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { denemeKisaAd, fmt, gorevEtkisi, indexResults, studentExams, totalNet } from '@/lib/analiz'
import { GorusmeIsteBolumu } from '@/components/GorusmeIstegiVeli'
import { Cozemedim, YanlisDefteri } from '@/components/OgrenciDestek'
import { SUBJECT_SHORT } from '@/components/Tasks'
import {
  ATT_TR,
  MEAL_TR,
  useAttendance,
  useBellTimes,
  useChildContacts,
  useModules,
  useDataset,
  useMeals,
  useMeetings,
  useNotes,
  useReports,
  useReportExamNames,
  useStudents,
  useStudySessions,
  useTasks,
  useTimetable,
  type AttendanceStatus,
} from '@/lib/data'
import { GUN, addDays, ago, gen, isoDow, localDate, localHM, todayISO, trD, trDW, weekStart } from '@/lib/format'
import type { Student } from '@/lib/types'
import { examTrack } from '@/lib/roles'
import { Icon } from '@/components/Icon'
import { LimitBars, useAttendanceLimits } from '@/components/Devamsizlik'
import { GunlukKontrolKart } from '@/components/GunlukKontrolKart'
import { Dropdown, Seg } from '@/components/Indicator'
import { LineChart } from '@/components/LineChart'
import { TaskList } from '@/components/Tasks'
import { MeetingList } from '@/components/Meetings'
import { ExamModal } from '@/components/ExamModal'
import { useOpenReport } from '@/components/RaporAc'
import { YuzdelikKart } from '@/components/Yuzdelik'
import { GenelDenemeler } from '@/components/GenelDenemeler'
import { AileHedefler, HedefimOzetKart } from '@/components/AileHedefler'
import { hedefSinifi, lgsYili } from '@/lib/hedefYolu'
import { useEtutOgrenci } from '@/lib/etutData'
import { useAyar } from '@/lib/ayarlar'
import { ProgramIndir, bugunUzun } from '@/components/ProgramIndir'
import { programDosyaAdi, sinifGirdisi } from '@/lib/dersProgramiVeri'
import { useSchoolInfo } from '@/lib/files'
import { BransTakipKart } from '@/components/BransTakipKart'
import { KURUM } from '@/lib/kurum'

/** Veli birden çok çocuğa bağlı olabilir: aktif öğrenci merkezi (AuthProvider; yalnız ekran seçimi, yetki parent_links'te). */
export function useMyStudent() {
  const { profile, activeStudent, switchStudent } = useAuth()
  const students = useStudents()
  const list = students.data ?? []
  const s = profile?.role === 'ogrenci' ? list.find((x) => x.id === profile.student_id) : (list.find((x) => x.id === activeStudent?.id) ?? list[0])
  return { s, list, loading: students.isLoading, choose: switchStudent, veli: profile?.role === 'veli', students }
}

function ChildPicker({ list, s, choose }: { list: Student[]; s: Student; choose: (id: string) => void }) {
  if (list.length < 2) return null
  return (
    <Seg
      className="a"
      label="Çocuk"
      value={s.id}
      onChange={choose}
      options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)}
      style={{ alignSelf: 'flex-start' }}
    />
  )
}

/** Yükleniyor / hata (gerçek mesaj + Tekrar dene) / bağlı öğrenci yok. Hata "öğrenci yok" diye gösterilmez. */
function Wait({ loading, sorgular = [] }: { loading: boolean; sorgular?: { isError: boolean; error: unknown; refetch: () => unknown }[] }) {
  return loading || sorgular.some((q) => q.isError) ? (
    <VeriDurumu sorgular={sorgular} />
  ) : (
    <div className="empty">Bağlı öğrenci bulunamadı. Okul rehberlik servisiyle görüşebilirsiniz.</div>
  )
}

export function OzetPage() {
  const { profile } = useAuth()
  const { s, list, loading, choose, veli, students } = useMyStudent()
  const mods = useModules()
  // LGS bölümü yalnız 8. sınıf (classes.grade) ve LGS modülü açıkken; değilse deneme verisi hiç sorgulanmaz.
  // Görev, görüşme, rapor, not ve etütler herkes için.
  const lgs = mods.lgs && examTrack(s?.grade) === 'lgs'
  // 5–7 ve 9–12: genel denemeler (Deneme Analizi / TYT / AYT / YKS); LGS bölümü ve sorgusu bunlarda yok
  const genel = mods.lgs && !!s?.grade && s.grade !== 8 && ((s.grade >= 5 && s.grade <= 7) || (s.grade >= 9 && s.grade <= 12))
  const dsq = useDataset(lgs)
  const tasks = useTasks(s?.id)
  const meetings = useMeetings(s?.id)
  const reports = useReports(s?.id)
  const reportExamNames = useReportExamNames((reports.data ?? []).map((r) => r.exam_id))
  const openReport = useOpenReport()
  const sessions = useStudySessions()
  const ayar = useAyar()
  const etq = useEtutOgrenci(s?.id, mods.etut && ayar.bool('aile.etut'))
  const notes = useNotes(s?.id)
  const [exam, setExam] = useState<string | null>(null)
  const today = todayISO()
  const ex = useMemo(() => (dsq.data && s ? studentExams(dsq.data, s.id, indexResults(dsq.data.results)) : []), [dsq.data, s])

  if (!s || (lgs && !dsq.data)) return <Wait loading={loading || (lgs && dsq.isLoading)} sorgular={lgs ? [students, dsq] : [students]} />
  const first = s.full_name.split(' ')[0]!
  const L = ex.at(-1)
  const P = ex.at(-2)
  const nets = ex.map((x) => totalNet(x.result))
  const d = L && P ? totalNet(L.result) - totalNet(P.result) : null
  const openT = (tasks.data ?? []).filter((t) => !t.completed_at)
  const gs = (meetings.data ?? []).filter((g) => localDate(g.starts_at) >= today).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const et = (sessions.data ?? []).filter((x) => x.class_name === s.class_name && x.session_date >= today)
  // Yeni etüt programı (0051): yalnız yayınlanmış, kendi etütleri
  const et2 = (etq.data ?? []).filter((x) => x.etut_gunler && x.etut_gunler.tarih >= today)
  const rs = reports.data ?? []
  const ns = notes.data ?? []
  const cur = exam ? ex.findIndex((x) => x.exam.id === exam) : -1

  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4 }}>
          <span className="m" style={{ fontWeight: 500 }}>
            {veli ? `${profile?.declared.relation ?? 'Veli'} · ${profile?.full_name}` : `${s.class_name} · No ${s.school_no ?? '—'}`}
          </span>
          <h1 className="hd">{veli ? `${gen(first)} durumu` : `Merhaba ${first}`}</h1>
        </div>
      </div>
      <ChildPicker list={list} s={s} choose={choose} />
      <div className={`stats${!lgs ? ' family-task-summary' : ''}`}>
        {lgs && (
          <>
            <div className="card stat a lift" style={{ ['--d' as string]: 1 }}>
              <span className="m" style={{ fontSize: 13 }}>
                Son deneme
              </span>
              <span style={{ fontSize: 18, fontWeight: 600 }}>{L?.exam.name ?? '—'}</span>
              <span className="m" style={{ fontSize: 13 }}>
                {L ? trD(L.exam.exam_date) : ''}
              </span>
            </div>
            <div className="card stat a lift" style={{ ['--d' as string]: 2 }}>
              <span className="m" style={{ fontSize: 13 }}>
                Toplam net
              </span>
              <span className="big" style={{ fontSize: 27 }}>
                {L ? fmt(totalNet(L.result), 2) : '—'}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: d != null && d < 0 ? 'var(--signal)' : 'var(--primary)' }}>
                {d != null ? `${d >= 0 ? '↑' : '↓'} ${fmt(Math.abs(d))} önceki denemeye göre` : ''}
              </span>
            </div>
            <div className="card stat a lift" style={{ ['--d' as string]: 3 }}>
              <span className="m" style={{ fontSize: 13 }}>
                Puan
              </span>
              <span className="big" style={{ fontSize: 27 }}>
                {L ? scoreText(L.result) : '—'}
              </span>
              <span className="m" style={{ fontSize: 13 }}>
                {s.target_score ? `Hedef ${s.target_score}` : ''}
              </span>
            </div>
          </>
        )}
        <div className="card stat a lift" style={{ ['--d' as string]: 4 }}>
          <span className="m" style={{ fontSize: 13 }}>
            Açık görev
          </span>
          <span className="big" style={{ fontSize: 27 }}>
            {openT.length}
          </span>
          <Link className="btn ghost sm" style={{ alignSelf: 'flex-start', padding: 0 }} to="/gorevler">
            Görevlere git →
          </Link>
        </div>
      </div>
      <BransTakipKart s={s} />
      {lgs && <YuzdelikKart l={ex.map((x) => ({ exam: x.exam, derece: x.result.derece }))} lgs />}
      <div className={lgs || genel ? 'cols family-overview' : 'stack'}>
        {lgs && (
          <section
            className="card a"
            style={{ ['--d' as string]: 3, padding: 20, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}
            aria-label="LGS gelişimi"
          >
            <h2 className="sec">Gelişim</h2>
            {/* Kaydırma LineChart'ın içinde: telefonda en son deneme görünür açılır */}
            {ex.length ? (
              <LineChart values={nets} labels={ex.map((x) => denemeKisaAd(x.exam))} adlar={ex.map((x) => x.exam.name)} onSelect={(i) => setExam(ex[i]!.exam.id)} />
            ) : (
              <div className="empty">Henüz deneme yok.</div>
            )}
            <span className="m" style={{ fontSize: 13 }}>
              {veli
                ? `Deneme adına tıklayarak ders sonuçlarını görebilirsiniz.`
                : 'Deneme adına tıklayarak ders sonuçlarını görebilirsin.'}
            </span>
          </section>
        )}
        {genel && <GenelDenemeler studentId={s.id} grade={s.grade} />}
        <aside className="stack" style={{ gap: 12 }}>
          {ayar.bool('aile.raporlar') && (
            <Dropdown
              title="Raporlar"
              sub={rs.length ? `${rs.length} rapor` : 'Henüz rapor yok'}
              icon={<Icon name="doc" size={22} />}
              delay={4}
              right={rs.length ? <span className="chip gold">{rs.length}</span> : undefined}
            >
              {rs.length ? (
                rs.map((r) => (
                  <button key={r.id} className="btn sm" style={{ justifyContent: 'space-between' }} onClick={() => openReport({ id: r.id })}>
                    <span>{reportExamNames.data?.[r.exam_id] ? `${reportExamNames.data[r.exam_id]} raporu` : 'Gelişim raporu'}</span>
                    <span className="m">{r.sent_at ? ago(r.sent_at) : ''}</span>
                  </button>
                ))
              ) : (
                <span className="m">Rapor gönderildiğinde burada görünür.</span>
              )}
            </Dropdown>
          )}
          {ayar.bool('aile.gorusmeler') && (
            <Dropdown
              title="Görüşmeler"
              sub={gs.length ? `${gs.length} yaklaşan görüşme` : 'Yaklaşan görüşme yok'}
              icon={<Icon name="cal" size={22} />}
              delay={5}
            >
              {gs.length ? (
                gs.map((g) => (
                  <div className="kv" key={g.id}>
                    <b style={{ fontSize: 14 }}>
                      {trDW(localDate(g.starts_at))} · {localHM(g.starts_at)}
                    </b>
                    <Link className="btn sm" to="/gorusmeler">
                      Yanıtla
                    </Link>
                  </div>
                ))
              ) : (
                <span className="m">Planlanan görüşme yok.</span>
              )}
            </Dropdown>
          )}
          <Dropdown
            title="Cumartesi etütleri"
            sub={et.length + et2.length ? `${et.length + et2.length} etüt` : 'Etüt yok'}
            icon={<Icon name="flag" size={22} />}
            delay={6}
          >
            {et2.map((x) => {
              const sa = x.etut_gunler!.saatler[x.ders - 1]
              return (
                <div key={x.id}>
                  <b style={{ fontSize: 14 }}>
                    {trDW(x.etut_gunler!.tarih)} · {x.ders}. ders {sa ? `${sa.bas}–${sa.bit}` : ''}
                  </b>
                  <span className="m" style={{ display: 'block', fontSize: 13 }}>
                    {[x.etut_hucreler?.konu, x.etut_hucreler?.teacher_name, x.etut_hucreler?.salon].filter(Boolean).join(' · ')}
                  </span>
                </div>
              )
            })}
            {et.length || et2.length ? (
              et.map((x) => (
                <div key={x.id}>
                  <b style={{ fontSize: 14 }}>
                    {trDW(x.session_date)} · {x.slot.replace('-', '.00–')}.00
                  </b>
                  <span className="m" style={{ display: 'block', fontSize: 13 }}>
                    {SUBJECT_SHORT[x.subject] ?? x.subject} · {x.topics.join(', ')}
                  </span>
                </div>
              ))
            ) : (
              <span className="m">Sınıf için etüt planlandığında burada görünür.</span>
            )}
          </Dropdown>
          {veli && ayar.bool('aile.notlar') && (
            <Dropdown title="Öğretmen notları" sub={ns.length ? `${ns.length} not` : 'Henüz not yok'} icon={<Icon name="chat" size={22} />} delay={7}>
              {ns.length ? (
                ns.map((n) => (
                  <div key={n.id} className="stack" style={{ gap: 2 }}>
                    <p style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{n.body}</p>
                    <span className="m" style={{ fontSize: 12 }}>
                      {ago(n.created_at)}
                    </span>
                  </div>
                ))
              ) : (
                <span className="m">Öğretmenler sizinle paylaştığında burada görünür.</span>
              )}
            </Dropdown>
          )}
        </aside>
      </div>
      {/* Öğrenci desteği (0076): yanlış defteri (LGS denemelerinden) ve fotoğraflı soru gönderme */}
      {(lgs && dsq.data && ayar.bool('aile.yanlis_defteri')) || ayar.bool('aile.soru_sor') ? (
        <div className="ds-duzen">
          {lgs && dsq.data && ayar.bool('aile.yanlis_defteri') && <YanlisDefteri ds={dsq.data} sid={s.id} veli={veli} />}
          {ayar.bool('aile.soru_sor') && <Cozemedim sid={s.id} veli={veli} />}
        </div>
      ) : null}
      {/* Hedefler (0060, 0095): ayrıntı Hedefim sayfasında; burada yalnız kısa özet ve bağlantı */}
      {mods.lgs && hedefSinifi(s.grade) && <HedefimOzetKart sid={s.id} grade={s.grade} veli={veli} />}
      {cur >= 0 && dsq.data && (
        <ExamModal
          ds={dsq.data}
          exam={ex[cur]!.exam}
          result={ex[cur]!.result}
          prev={ex[cur - 1]?.result}
          studentName={s.full_name}
          onClose={() => setExam(null)}
        />
      )}
    </>
  )
}

/** Hedefim: hedef okullar (LGS) / bölümler (YKS), deneme puanıyla tahmini karşılaştırma, okul ekleme, simülatör. */
export function HedefimPage() {
  const { s, list, loading, choose, veli, students } = useMyStudent()
  const mods = useModules()
  if (!s) return <Wait loading={loading} sorgular={[students]} />
  const first = s.full_name.split(' ')[0]!
  const uygun = mods.lgs && hedefSinifi(s.grade)
  const prova = uygun && s.grade === 7
  const [yil, ay] = todayISO().split('-').map(Number) as [number, number]
  const lgs = lgsYili(todayISO())
  const kalanAy = (lgs - yil) * 12 + 6 - ay
  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4 }}>
          <span className="m" style={{ fontWeight: 500 }}>
            {first} · {s.class_name}
          </span>
          <h1 className="hd">{prova ? (veli ? `${first} bu yıl LGS'ye girseydi` : "Bu yıl LGS'ye girseydin") : veli ? `${gen(first)} hedefleri` : 'Hedefim'}</h1>
          {prova && (
            <span className="m">
              Bu bir prova. {veli ? 'Asıl sınav' : 'Senin sınavın'} {lgs} Haziran'da, {veli ? '' : 'önünde '}{kalanAy} ay var.
            </span>
          )}
        </div>
      </div>
      <ChildPicker list={list} s={s} choose={choose} />
      {uygun ? (
        <AileHedefler key={s.id} sid={s.id} grade={s.grade} sinif={s.class_name} veli={veli} />
      ) : (
        <div className="empty a">Hedef okul ve bölüm seçimi 7., 8., 11. ve 12. sınıflar içindir.</div>
      )}
    </>
  )
}

export function GorevlerPage() {
  const { s, list, loading, choose, veli, students } = useMyStudent()
  const tasks = useTasks(s?.id)
  // Görevden sonraki denemelerde konunun gidişi (LGS denemeleri; veri yoksa satır görünmez)
  const dsq = useDataset()
  const ds = dsq.data
  if (!s) return <Wait loading={loading} sorgular={[students]} />
  const ts = (tasks.data ?? []).slice().sort((a, b) => Number(!!a.completed_at) - Number(!!b.completed_at) || a.due_date.localeCompare(b.due_date))
  return (
    <>
      <h1 className="hd a">{veli ? `${gen(s.full_name.split(' ')[0]!)} görevleri` : 'Görevlerim'}</h1>
      <ChildPicker list={list} s={s} choose={choose} />
      {!veli && <p className="m a">Çözdükçe işaretle; öğretmenin ilerlemeni görür.</p>}
      {tasks.isError ? <VeriDurumu sorgular={[tasks]} /> : tasks.isLoading ? null : <TaskList tasks={ts} mode={veli ? 'view' : 'student'} etki={ds ? (t) => gorevEtkisi(ds, s.id, t) : undefined} />}
    </>
  )
}

export function GorusmelerPage() {
  const { s, list, loading, choose, veli, students } = useMyStudent()
  const meetings = useMeetings(s?.id)
  if (!s) return <Wait loading={loading} sorgular={[students]} />
  const gs = (meetings.data ?? []).slice().sort((a, b) => b.starts_at.localeCompare(a.starts_at))
  return (
    <>
      <h1 className="hd a">Görüşmeler</h1>
      <ChildPicker list={list} s={s} choose={choose} />
      {veli && <GorusmeIsteBolumu key={s.id} s={s} />}
      {meetings.isError ? <VeriDurumu sorgular={[meetings]} /> : meetings.isLoading ? null : <MeetingList meetings={gs} studentName={() => s.full_name} canRespond />}
    </>
  )
}

export function RaporlarPage() {
  const { s, loading, students } = useMyStudent()
  const reports = useReports(s?.id)
  const reportExamNames = useReportExamNames((reports.data ?? []).map((r) => r.exam_id))
  const openReport = useOpenReport()
  if (!s) return <Wait loading={loading} sorgular={[students]} />
  return (
    <>
      <h1 className="hd a">Raporlar</h1>
      {reports.isError ? (
        <VeriDurumu sorgular={[reports]} />
      ) : reports.data?.length ? (
        <section className="card a" style={{ ['--d' as string]: 1, overflow: 'hidden' }}>
          {reports.data.map((x) => (
            <button className="srow" key={x.id} onClick={() => openReport({ id: x.id })} data-testid="report-row">
              <span style={{ color: 'var(--primary)' }}>
                <Icon name="doc" size={22} />
              </span>
              <span style={{ flex: 1 }}>
                <b style={{ display: 'block' }}>{reportExamNames.data?.[x.exam_id] ? `${reportExamNames.data[x.exam_id]} · ` : ''}Gelişim raporu</b>
                <span className="m" style={{ fontSize: 13 }}>
                  {x.sent_at ? ago(x.sent_at) : ''}
                </span>
              </span>
              <Icon name="right" size={18} stroke={2} />
            </button>
          ))}
        </section>
      ) : (
        <div className="empty a">Henüz rapor gönderilmedi.</div>
      )}
    </>
  )
}

/** Okul günü: bugünkü dersler ve yemek, haftalık ders programı, yemek listesi, devamsızlık (0009). */
export function OkulPage() {
  const { s, list, loading, choose, veli, students } = useMyStudent()
  const today = todayISO()
  const week = weekStart(today)
  const tt = useTimetable(s?.class_id)
  const bells = useBellTimes()
  const meals = useMeals(week, addDays(week, 4))
  const att = useAttendance({ student: s?.id })
  const contacts = useChildContacts(s?.id)
  const mods = useModules()
  const lim = useAttendanceLimits(s?.id)
  const okul = useSchoolInfo()
  if (!s) return <Wait loading={loading} sorgular={[students]} />
  const tName = (id: string | null) => contacts.data?.find((c) => c.id === id)?.full_name
  const first = s.full_name.split(' ')[0]!
  const dow = isoDow(today)
  const lessons = tt.data ?? []
  const days = lessons.some((l) => l.weekday === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]
  const nPer = Math.max(0, ...lessons.map((l) => l.period))
  const bell = (p: number) => bells.data?.find((b) => b.period === p)
  const hm = (p: number) => (bell(p) ? `${bell(p)!.starts.slice(0, 5)}–${bell(p)!.ends.slice(0, 5)}` : `${p}. ders`)
  const todayL = lessons.filter((l) => l.weekday === dow)
  const todayM = (meals.data ?? []).filter((m) => m.day === today)
  const recs = att.data ?? []
  const cnt = (k: AttendanceStatus) => recs.filter((a) => a.status === k).length

  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4 }}>
          <span className="m" style={{ fontWeight: 500 }}>
            {s.class_name} · {trDW(today)}
          </span>
          <h1 className="hd">{veli ? `${gen(first)} okul günü` : 'Okul günün'}</h1>
        </div>
      </div>
      <ChildPicker list={list} s={s} choose={choose} />
      <div className="cols">
        <section className="stack">
          {mods.ders_programi ? (
            <>
              <article
                className="card a"
                style={{ ['--d' as string]: 1, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}
                aria-label="Bugünün dersleri"
              >
                <h2 style={{ fontSize: 17 }}>Bugünün dersleri</h2>
                {todayL.length ? (
                  todayL.map((l) => (
                    <div key={l.id} className="kv" data-testid="today-lesson">
                      <span>
                        <b>{l.subject}</b>
                        {tName(l.teacher_id) && (
                          <span className="m" style={{ fontSize: 12 }}>
                            {' '}
                            · {tName(l.teacher_id)}
                          </span>
                        )}
                      </span>
                      <span className="m mono" style={{ fontSize: 13 }}>
                        {hm(l.period)}
                      </span>
                    </div>
                  ))
                ) : (
                  <span className="m">{dow > 5 && !lessons.some((l) => l.weekday === dow) ? 'Bugün okul yok.' : 'Bugün için ders programı girilmemiş.'}</span>
                )}
              </article>
              <article className="card a" style={{ ['--d' as string]: 2, overflow: 'hidden' }} aria-label="Haftalık ders programı">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '16px 18px 4px' }}>
                  <h2 style={{ fontSize: 17 }}>Haftalık ders programı</h2>
                  {nPer > 0 && (
                    <ProgramIndir
                      kucuk
                      dosya={programDosyaAdi(s.class_name ?? 'Sinif')}
                      girdi={() =>
                        sinifGirdisi({
                          okul: okul.data?.name ?? KURUM.ad,
                          zil: (bells.data ?? []).filter((b) => b.active !== false),
                          tarih: bugunUzun(),
                          rozet: true,
                          sinif: { name: s.class_name ?? '' },
                          dersler: lessons,
                          ogretmenAdi: (id) => tName(id) ?? undefined,
                        })
                      }
                    />
                  )}
                </div>
                {nPer ? (
                  <div className="tbl" tabIndex={0} role="region" aria-label="Haftalık ders programı tablosu (yana kaydırılabilir)">
                    <table>
                      <thead>
                        <tr>
                          <th>Ders</th>
                          {days.map((d) => (
                            <th key={d} style={d === dow ? { color: 'var(--primary)' } : undefined}>
                              {GUN[d]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: nPer }, (_, i) => i + 1).map((p) => (
                          <tr key={p}>
                            <td className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                              {hm(p)}
                            </td>
                            {days.map((d) => (
                              <td key={d} style={d === dow ? { background: 'var(--primary-soft)' } : undefined}>
                                {lessons.find((l) => l.weekday === d && l.period === p)?.subject ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty" style={{ margin: 16 }}>
                    Ders programı henüz girilmemiş.
                  </div>
                )}
              </article>
            </>
          ) : (
            <div className="empty">Ders programı okul yönetimince kapatıldı.</div>
          )}
        </section>
        <aside className="stack" style={{ gap: 14 }}>
          {mods.yemek && (
            <>
              <article
                className="card a"
                style={{ ['--d' as string]: 2, padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}
                aria-label="Bugünün yemeği"
              >
                <h2 style={{ fontSize: 17 }}>Bugünün yemeği</h2>
                {todayM.length ? (
                  todayM.map((m) => (
                    <div key={m.id}>
                      <span className="label">{MEAL_TR[m.meal]}</span>
                      <div style={{ fontSize: 14, whiteSpace: 'pre-line' }}>{m.items}</div>
                    </div>
                  ))
                ) : (
                  <span className="m">Bugün için yemek listesi yok.</span>
                )}
              </article>
              <Dropdown title="Bu haftanın yemek listesi" sub={`${trD(week)} – ${trD(addDays(week, 4))}`} icon={<Icon name="cal" size={22} />} delay={3}>
                {(meals.data ?? []).length ? (
                  [0, 1, 2, 3, 4].map((i) => {
                    const d = addDays(week, i)
                    const ms = (meals.data ?? []).filter((m) => m.day === d)
                    return ms.length ? (
                      <div key={d} className="stack" style={{ gap: 2 }}>
                        <b style={{ fontSize: 14 }}>{GUN[i + 1]}</b>
                        {ms.map((m) => (
                          <span key={m.id} style={{ fontSize: 13 }}>
                            <span className="m">{MEAL_TR[m.meal]}:</span> {m.items}
                          </span>
                        ))}
                      </div>
                    ) : null
                  })
                ) : (
                  <span className="m">Bu hafta için liste girilmemiş.</span>
                )}
              </Dropdown>
            </>
          )}
          {mods.yoklama && (
            <Dropdown
              title="Devamsızlık"
              sub={recs.length ? `${cnt('devamsiz')} gün gelmedi · ${cnt('gec')} geç` : 'Kayıt yok'}
              icon={<Icon name="task" size={22} />}
              delay={4}
              right={cnt('devamsiz') ? <span className="chip down">{cnt('devamsiz')}</span> : undefined}
            >
              {lim.data && <LimitBars l={lim.data} compact />}
              <div className="btns">
                {(['devamsiz', 'gec', 'izinli', 'raporlu'] as AttendanceStatus[]).map((k) => (
                  <span key={k} className={`chip ${k === 'devamsiz' && cnt(k) ? 'down' : 'n'}`}>
                    {ATT_TR[k]}: {cnt(k)}
                  </span>
                ))}
              </div>
              {recs.slice(0, 12).map((a) => (
                <div key={a.id} className="kv" data-testid="att-record">
                  <span>{trDW(a.day)}</span>
                  <span className={`chip ${a.status === 'devamsiz' ? 'down' : 'n'}`}>{ATT_TR[a.status]}</span>
                </div>
              ))}
            </Dropdown>
          )}
          <GunlukKontrolKart sid={s.id} veli={veli} delay={5} />
        </aside>
      </div>
    </>
  )
}
