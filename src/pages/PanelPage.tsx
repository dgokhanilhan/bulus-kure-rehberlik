// Ana sayfa (Faz H · 0019; ana sayfa 2 · 0097): rol başına üst özet + gruplu kartlar. Hangi kartın görüneceği ve sırası
// Yönetim Merkezi → Ana sayfa düzeni'nden; grupların sırası düzendeki ilk kartlarına göre. Kapalı modülün kartı ve boş kart gösterilmez.
// Veriler RLS'ten geçer: kişi yalnız görebildiğini görür.
import { KarKutlama } from '@/components/Kar'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase, SCHOOL_SLUG } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import {
  EVENT_COLOR,
  EVENT_TR,
  MEAL_TR,
  useAnnouncements,
  useBellTimes,
  useCalendar,
  useClasses,
  useConversations,
  useCourses,
  useDataset,
  useHomework,
  useHomeworkRows,
  useMeals,
  useModules,
  useSettings,
  useStudents,
  useTimetable,
} from '@/lib/data'
import { fmt, indexResults, studentExams, totalNet } from '@/lib/analiz'
import { GUN, addDays, isoDow, localDate, todayISO, todayLong, trD, trDW } from '@/lib/format'
import type { Modules } from '@/lib/roles'
import type { Student } from '@/lib/types'
import { LimitBars, useAttendanceLimits, useAttendanceWatchlist, LEVEL_INK, gun } from '@/components/Devamsizlik'
import { Seg } from '@/components/Indicator'
import { Icon } from '@/components/Icon'
import { OgretmenGorusmeleri } from '@/components/GorusmeIstegiOkul'
import { BransTakipKart } from '@/components/BransTakipKart'
import { HaftalikProgramWidget } from '@/components/HaftalikProgramWidget'
import { examTrack } from '@/lib/roles'
import { ProgramimIndir } from '@/components/ProgramimIndir'
import { GunAkisi, cogunDuzey, sinifDuzeyi, type AkisOgesi } from '@/components/GunAkisi'
import { useEtutBenim } from '@/lib/etutData'
import { hucreSaati } from '@/lib/denemeYoklama'
import { useOgrenciEtutAkisi } from '@/components/OgrenciEtutAkisi'
import {
  BugununKonulari,
  Card,
  CozemedimKart,
  DefterKart,
  Empty,
  GorevlerKart,
  GorusmeRaporKart,
  GrupCtx,
  GRUP_TR,
  HedeflerKart,
  NobetKart,
  OdaKart,
  OgrenciUst,
  OgretmenUst,
  VeliBeklenen,
  VeliUst,
  WideCtx,
  YapilacaklarKart,
  useBugunDerslerim,
  useKontrolBekleyen,
  type Grup,
} from '@/components/AnaSayfa'

/** 'yonetim': yöneticinin Bugün ekranındaki yan kartlar (0024). */
export type PanelRole = 'veli' | 'ogrenci' | 'ogretmen' | 'yonetim'
export type CardId =
  | 'duyuru' | 'odev' | 'yoklama' | 'program' | 'yemek' | 'takvim' | 'mesaj' | 'lgs' | 'bursluluk' | 'derslerim' | 'odev_kontrol' | 'devamsizlik'
  | 'deneme' | 'gorusmeler' | 'gorevler'
  | 'hedefler' | 'defter' | 'gorusme' | 'cozemedim' | 'nobet' | 'oda'
/** Kart genişliği (0024): geniş kart ana sayfa ızgarasında iki sütun kaplar. Yoksa dar. */
export type CardWidth = 'dar' | 'genis'
export interface LayoutItem {
  id: CardId
  on: boolean
  w?: CardWidth
}
export const CARD_TR: Record<CardId, string> = {
  duyuru: 'Duyurular',
  odev: 'Ödevler',
  yoklama: 'Devamsızlık',
  program: 'Bugünün dersleri',
  yemek: 'Bugünün yemeği',
  takvim: 'Yaklaşan etkinlikler',
  mesaj: 'Mesajlar',
  lgs: 'LGS / Deneme',
  bursluluk: 'Bursluluk sınavı',
  derslerim: 'Bugünkü derslerim',
  odev_kontrol: 'Kontrol bekleyen ödevler',
  devamsizlik: 'Devamsızlık sınırına yaklaşanlar',
  deneme: 'Son deneme',
  gorusmeler: 'Görüşmeler',
  gorevler: 'Görevler',
  hedefler: 'Hedefler',
  defter: 'Yanlış defteri',
  gorusme: 'Görüşmeler ve raporlar',
  cozemedim: 'Çözemedim soruları',
  nobet: 'Bugünkü nöbet',
  oda: 'Öğretmenler Odası',
}
/** Kartın bağlı olduğu modül: kapalıysa kart gösterilmez. */
const CARD_MODULE: Partial<Record<CardId, keyof Modules>> = {
  duyuru: 'duyuru', odev: 'odev', odev_kontrol: 'odev', yoklama: 'yoklama', devamsizlik: 'yoklama', program: 'ders_programi', derslerim: 'ders_programi',
  yemek: 'yemek', takvim: 'takvim', mesaj: 'mesaj', lgs: 'lgs', bursluluk: 'bursluluk', deneme: 'lgs', hedefler: 'lgs', defter: 'lgs', oda: 'oda',
}
/** Kartın ana sayfadaki grubu (renk ve başlık). */
const GRUP: Record<CardId, Grup> = {
  hedefler: 'calisma', gorevler: 'calisma', odev: 'calisma', lgs: 'calisma', defter: 'calisma', gorusme: 'calisma', cozemedim: 'calisma', derslerim: 'calisma',
  odev_kontrol: 'calisma', devamsizlik: 'calisma', deneme: 'calisma', gorusmeler: 'calisma',
  program: 'okul', yemek: 'okul', yoklama: 'okul', nobet: 'okul', takvim: 'okul', bursluluk: 'okul',
  duyuru: 'iletisim', mesaj: 'iletisim', oda: 'iletisim',
}
/** Veritabanı varsayılanlarıyla aynı (setting_spec, 0097). 'Dersimde son deneme' kartı kaldırıldı: kayıtlı düzende kalsa da CARD_TR'de olmadığı için atlanır. */
export const PANEL_DEFAULTS: Record<PanelRole, LayoutItem[]> = {
  veli: [
    { id: 'hedefler', on: true }, { id: 'gorevler', on: true }, { id: 'odev', on: true }, { id: 'lgs', on: true }, { id: 'defter', on: true }, { id: 'gorusme', on: true },
    { id: 'program', on: true }, { id: 'yemek', on: true }, { id: 'yoklama', on: true }, { id: 'takvim', on: true }, { id: 'duyuru', on: true }, { id: 'mesaj', on: true },
    { id: 'bursluluk', on: false },
  ],
  ogrenci: [
    { id: 'odev', on: true, w: 'genis' }, { id: 'hedefler', on: true }, { id: 'lgs', on: true }, { id: 'cozemedim', on: true }, { id: 'defter', on: true },
    { id: 'program', on: true }, { id: 'yemek', on: true }, { id: 'yoklama', on: true }, { id: 'takvim', on: true }, { id: 'duyuru', on: true }, { id: 'bursluluk', on: false },
  ],
  ogretmen: [
    { id: 'derslerim', on: true, w: 'genis' }, { id: 'odev_kontrol', on: true }, { id: 'cozemedim', on: true }, { id: 'devamsizlik', on: true },
    { id: 'nobet', on: true }, { id: 'takvim', on: true }, { id: 'yemek', on: false }, { id: 'duyuru', on: true }, { id: 'mesaj', on: true }, { id: 'oda', on: true },
  ],
  yonetim: [{ id: 'deneme', on: true }, { id: 'devamsizlik', on: true }, { id: 'gorusmeler', on: true }, { id: 'gorevler', on: true }],
}

/** Kaydedilmiş düzen + sonradan eklenen kartlar (kayıtta yoksa varsayılan durumuyla, en sonda). Bilinmeyen kart atlanır. */
export function usePanelLayout(role: PanelRole) {
  const s = useSettings()
  return useMemo(() => {
    const saved = (s.data?.[`panel.${role}`] as LayoutItem[] | undefined)?.filter((x) => x.id in CARD_TR)
    if (!saved) return PANEL_DEFAULTS[role]
    const known = new Set(saved.map((x) => x.id))
    return [...saved, ...PANEL_DEFAULTS[role].filter((x) => !known.has(x.id))]
  }, [s.data, role])
}

export default function PanelPage() {
  const { profile, activeStudent, switchStudent } = useAuth()
  const role: PanelRole = profile?.role === 'veli' ? 'veli' : profile?.role === 'ogrenci' ? 'ogrenci' : 'ogretmen'
  const settings = useSettings()
  const layout = usePanelLayout(role)
  const mods = useModules()
  const students = useStudents()
  const list = students.data ?? []
  const s = role === 'ogrenci' ? list.find((x) => x.id === profile?.student_id) : role === 'veli' ? (list.find((x) => x.id === activeStudent?.id) ?? list[0]) : undefined
  // LGS kartı yalnız seçili öğrenci 8. sınıftaysa: ana sayfa düzeni açık bıraksa da sınıf seviyesi aşılamaz (öğretmen ana sayfasında LGS kartı yok)
  const cards = layout.filter((c) => c.on && (!CARD_MODULE[c.id] || mods[CARD_MODULE[c.id]!]) && (c.id !== 'lgs' || examTrack(s?.grade) === 'lgs'))
  // Öğretmen: "Bugünkü derslerim" (açıksa) sayfanın en üstünde, tam genişlikte; gruplardan çıkar
  const ustDers = role === 'ogretmen' && cards.some((c) => c.id === 'derslerim')
  const kartlar = ustDers ? cards.filter((c) => c.id !== 'derslerim') : cards
  // Gruplar düzendeki ilk kartlarının sırasıyla dizilir (yöneticinin sıralaması korunur)
  const gruplar = [...new Set(kartlar.map((c) => GRUP[c.id]))].map((g) => [g, kartlar.filter((c) => GRUP[c.id] === g)] as const)
  const first = profile?.full_name.split(' ')[0]
  let sira = 0

  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4 }}>
          <span className="m" style={{ fontWeight: 500 }}>
            {todayLong()}
          </span>
          <h1 className="hd">Merhaba {first}</h1>
        </div>
        <KarKutlama />
      </div>
      {!!settings.data?.['okul.karsilama'] && <p className="school-welcome">{String(settings.data['okul.karsilama'])}</p>}
      {role === 'veli' && list.length > 1 && s && (
        <Seg className="a" label="Çocuk" value={s.id} onChange={switchStudent} options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)} style={{ alignSelf: 'flex-start' }} />
      )}
      {role !== 'ogretmen' && !s ? (
        <div className="empty">{students.isLoading ? 'Yükleniyor…' : 'Bağlı öğrenci bulunamadı.'}</div>
      ) : (
        <>
          {role === 'veli' && s && (
            <div className="as-ust">
              <VeliUst s={s} />
              <VeliBeklenen s={s} />
            </div>
          )}
          {role === 'ogrenci' && s && <HaftalikProgramWidget s={s} veli={false} />}
          {role === 'ogrenci' && s && (
            <div className="as-ust">
              <OgrenciUst s={s} />
              <BugununKonulari s={s} />
            </div>
          )}
          {role === 'veli' && s && <HaftalikProgramWidget s={s} veli />}
          {role !== 'ogretmen' && s && <BransTakipKart s={s} />}
          {ustDers && (
            <GrupCtx.Provider value="calisma">
              <WideCtx.Provider value>
                <DerslerimCard d={++sira} yatay />
              </WideCtx.Provider>
            </GrupCtx.Provider>
          )}
          {role === 'ogretmen' && <OgretmenUst />}
          {role === 'ogretmen' && <OgretmenGorusmeleri />}
          {kartlar.length ? (
            gruplar.map(([g, cs]) => (
              <section key={g} className="as-grup" aria-label={GRUP_TR[g]} data-grup={g}>
                <h2 className="as-grup-baslik">{GRUP_TR[g]}</h2>
                <div className="pgrid">
                  <GrupCtx.Provider value={g}>
                    {cs.map((c) => (
                      <WideCtx.Provider key={c.id} value={c.w === 'genis'}>
                        <CardBody id={c.id} s={s} role={role} d={Math.min(++sira, 8)} />
                      </WideCtx.Provider>
                    ))}
                  </GrupCtx.Provider>
                </div>
              </section>
            ))
          ) : ustDers ? null : (
            <div className="empty">Ana sayfada gösterilecek kart seçilmemiş.</div>
          )}
        </>
      )}
    </>
  )
}

function CardBody({ id, s, role, d }: { id: CardId; s?: Student; role: PanelRole; d: number }) {
  switch (id) {
    case 'duyuru':
      return <DuyuruCard d={d} />
    case 'odev':
      return s ? role === 'ogrenci' ? <YapilacaklarKart s={s} d={d} /> : <OdevCard s={s} d={d} /> : null
    case 'yoklama':
      return s ? <YoklamaCard s={s} d={d} /> : null
    case 'program':
      return s ? <ProgramCard s={s} d={d} /> : null
    case 'yemek':
      return <YemekCard d={d} />
    case 'takvim':
      return <TakvimCard d={d} />
    case 'mesaj':
      return role === 'ogrenci' ? null : <MesajCard d={d} />
    case 'lgs':
      return s ? <LgsCard s={s} d={d} /> : null
    case 'bursluluk':
      return <BurslulukCard d={d} />
    case 'derslerim':
      return <DerslerimCard d={d} />
    case 'odev_kontrol':
      return <OdevKontrolCard d={d} />
    case 'devamsizlik':
      return <DevamsizlikCard d={d} />
    case 'hedefler':
      return s ? <HedeflerKart s={s} d={d} veli={role === 'veli'} /> : null
    case 'gorevler':
      return s && role === 'veli' ? <GorevlerKart s={s} d={d} /> : null
    case 'defter':
      return s ? <DefterKart s={s} d={d} veli={role === 'veli'} /> : null
    case 'gorusme':
      return s && role === 'veli' ? <GorusmeRaporKart s={s} d={d} /> : null
    case 'cozemedim':
      return role === 'veli' ? null : <CozemedimKart s={s} d={d} />
    case 'nobet':
      return role === 'ogretmen' ? <NobetKart d={d} /> : null
    case 'oda':
      return role === 'ogretmen' ? <OdaKart d={d} /> : null
    default:
      return null
  }
}

function DuyuruCard({ d }: { d: number }) {
  const list = useAnnouncements()
  const s = useSettings()
  const days = (s.data?.['duyuru.gosterim_gun'] as number | undefined) ?? 14
  const since = addDays(todayISO(), -days)
  const recent = (list.data ?? []).filter((a) => localDate(a.created_at) >= since).slice(0, 3)
  if (!recent.length) return null
  return (
    <Card id="duyuru" title={CARD_TR.duyuru} to="/duyurular" d={d}>
      {recent.map((a) => (
        <Link key={a.id} to={`/duyurular?d=${a.id}`} className="prow">
          <b>{a.title}</b>
          <span className="m" style={{ fontSize: 12 }}>
            {trD(localDate(a.created_at))} · {a.author_name ?? 'Okul'}
          </span>
        </Link>
      ))}
    </Card>
  )
}

function OdevCard({ s, d }: { s: Student; d: number }) {
  const hw = useHomework()
  const rows = useHomeworkRows({ student: s.id })
  const courses = useCourses()
  const today = todayISO()
  const st = new Map((rows.data ?? []).map((r) => [r.homework_id, r.status]))
  const open = (hw.data ?? []).filter((h) => h.class_id === s.class_id && (st.get(h.id) ?? 'bekliyor') === 'bekliyor').sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9'))
  const late = open.filter((h) => h.due_on && h.due_on < today)
  return (
    <Card id="odev" title={CARD_TR.odev} to="/odevler" d={d}>
      <div className="btns">
        <span className="chip n">Bekleyen {open.length - late.length}</span>
        {late.length > 0 && <span className="chip down">Geciken {late.length}</span>}
      </div>
      {open.slice(0, 3).map((h) => (
        <Link key={h.id} to={`/odevler?odev=${h.id}`} className="prow">
          <b>{h.title}</b>
          <span className="m" style={{ fontSize: 12, color: h.due_on && h.due_on < today ? 'var(--signal)' : undefined }}>
            {courses.data?.find((c) => c.id === h.course_id)?.name} · {h.due_on ? `son gün ${trD(h.due_on)}` : 'tarihsiz'}
          </span>
        </Link>
      ))}
      {!open.length && <Empty>Bekleyen ödev yok.</Empty>}
    </Card>
  )
}

function YoklamaCard({ s, d }: { s: Student; d: number }) {
  const lim = useAttendanceLimits(s.id)
  return (
    <Card id="yoklama" title={CARD_TR.yoklama} to="/okul" d={d}>
      {lim.data ? <LimitBars l={lim.data} compact /> : <Empty>{lim.isLoading ? 'Yükleniyor…' : 'Bilgi yok.'}</Empty>}
    </Card>
  )
}

function useHm() {
  const bells = useBellTimes()
  return (p: number) => {
    const b = bells.data?.find((x) => x.period === p)
    return b ? `${b.starts.slice(0, 5)}–${b.ends.slice(0, 5)}` : `${p}. ders`
  }
}

function ProgramCard({ s, d }: { s: Student; d: number }) {
  const { profile } = useAuth()
  const veli = profile?.role === 'veli'
  const etut = useOgrenciEtutAkisi(s.id, veli)
  const tt = useTimetable(s.class_id)
  const hm = useHm()
  const today = todayISO()
  const dow = isoDow(today)
  const bugun = (tt.data ?? []).filter((l) => l.weekday === dow)
  // Hafta sonu ya da bugün ders yoksa: programdaki bir sonraki okul günü ("Pazartesi'nin dersleri")
  const sonraki = bugun.length ? null : [1, 2, 3, 4, 5, 6, 7].map((i) => isoDow(addDays(today, i))).find((g) => (tt.data ?? []).some((l) => l.weekday === g))
  const list = sonraki ? (tt.data ?? []).filter((l) => l.weekday === sonraki) : bugun
  // Etüt günü (Cumartesi): bugünkü etütler zaman akışında
  const bugunEtut = bugun.length ? [] : etut.all.filter((x) => x.etut_gunler!.tarih === today)
  if (bugunEtut.length) {
    const dersAdlari = [...new Set(bugunEtut.map((x) => etut.brans(x)).filter(Boolean))]
    return (
      <Card id="program" title={veli ? 'Bugünkü etütler' : 'Bugünkü etütlerin'} label={CARD_TR.program} to="/etut" toLabel="Etüt" d={d}>
        <p className="m" style={{ margin: '0 0 10px', fontSize: 13 }}>
          {[`${bugunEtut.length} etüt`, dersAdlari.join(', ')].filter(Boolean).join(' · ')}
        </p>
        <GunAkisi tarih={today} ogeler={bugunEtut.map(etut.oge)} bitti={veli ? 'Bugünkü etütler bitti.' : 'Bugünkü etütlerin bitti. Emeğine sağlık!'} />
      </Card>
    )
  }
  return (
    <Card id="program" title={sonraki ? `${GUN[sonraki]} günün dersleri` : CARD_TR.program} label={CARD_TR.program} to="/okul" toLabel="Program" d={d}>
      {list.length ? (
        list.map((l) => (
          <div key={l.id} className="kv" style={{ fontSize: 14 }}>
            <b>{l.subject}</b>
            <span className="m mono" style={{ fontSize: 12 }}>
              {hm(l.period)}
            </span>
          </div>
        ))
      ) : (
        <Empty>{dow > 5 ? 'Bugün okul yok.' : 'Bugün için ders programı girilmemiş.'}</Empty>
      )}
    </Card>
  )
}

function YemekCard({ d }: { d: number }) {
  const today = todayISO()
  const meals = useMeals(today, today)
  if (!(meals.data ?? []).length) return null
  return (
    <Card id="yemek" title={CARD_TR.yemek} d={d}>
      {meals.data!.map((m) => (
        <div key={m.id} style={{ fontSize: 14 }}>
          <span className="label">{MEAL_TR[m.meal]}</span>
          <div>{m.items}</div>
        </div>
      ))}
    </Card>
  )
}

function TakvimCard({ d }: { d: number }) {
  const today = todayISO()
  const cal = useCalendar(today, addDays(today, 30))
  const list = (cal.data ?? []).slice(0, 4)
  if (!list.length) return null
  return (
    <Card id="takvim" title={CARD_TR.takvim} to="/takvim" d={d}>
      {list.map((e) => (
        <Link key={e.id} to={`/takvim?etkinlik=${e.id}`} className="prow" style={{ borderLeft: `3px solid ${EVENT_COLOR[e.type]}`, paddingLeft: 8 }}>
          <b>{e.title}</b>
          <span className="m" style={{ fontSize: 12 }}>
            {EVENT_TR[e.type]} · {trDW(e.starts_on)}
            {e.starts_at ? ` · ${e.starts_at.slice(0, 5)}` : ''}
          </span>
        </Link>
      ))}
    </Card>
  )
}

function MesajCard({ d }: { d: number }) {
  const convs = useConversations(true)
  const { profile } = useAuth()
  const unread = (convs.data ?? []).reduce((n, c) => n + c.unread, 0)
  const last = convs.data?.[0]
  if (!last) return null
  return (
    <Card id="mesaj" title={CARD_TR.mesaj} to="/iletisim" d={d}>
      <span className={`chip ${unread ? 'gold' : 'n'}`} style={{ alignSelf: 'flex-start' }}>
        {unread ? `${unread} okunmamış mesaj` : 'Okunmamış mesaj yok'}
      </span>
      {last && (
        <Link to={`/iletisim?c=${last.id}`} className="prow">
          <b>{profile?.id === last.parent_id ? last.teacher_name : last.parent_name}</b>
          <span className="m" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {last.last_body ?? ''}
          </span>
        </Link>
      )}
    </Card>
  )
}

function LgsCard({ s, d }: { s: Student; d: number }) {
  const ds = useDataset()
  const ex = useMemo(() => (ds.data ? studentExams(ds.data, s.id, indexResults(ds.data.results)) : []), [ds.data, s.id])
  const L = ex.at(-1)
  const P = ex.at(-2)
  const diff = L && P ? totalNet(L.result) - totalNet(P.result) : null
  return (
    <Card id="lgs" title={CARD_TR.lgs} to="/ozet" d={d}>
      {L ? (
        <>
          <span className="m" style={{ fontSize: 13 }}>
            Son deneme · {L.exam.name}
          </span>
          <div style={{ display: 'flex', gap: 18, alignItems: 'baseline' }}>
            <span className="num" style={{ fontSize: 28, fontWeight: 600 }}>{fmt(totalNet(L.result), 2)}</span>
            <span className="m">net</span>
            {diff != null && (
              <span style={{ color: diff < -1 ? 'var(--signal)' : diff > 1 ? 'var(--primary)' : 'var(--ink-muted)', fontWeight: 600 }}>
                {diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : ''}
                {fmt(Math.abs(diff))}
              </span>
            )}
          </div>
          {ex.length > 1 && <Spark v={ex.slice(-6).map((x) => totalNet(x.result))} />}
        </>
      ) : (
        <Empty>{ds.data ? 'Henüz deneme sonucu yok.' : ds.isError ? 'Deneme sonucu şu an yüklenemedi.' : 'Yükleniyor…'}</Empty>
      )}
    </Card>
  )
}

function BurslulukCard({ d }: { d: number }) {
  const q = useQuery({ queryKey: ['public-scholarship'], queryFn: async () => ((await supabase.rpc('public_scholarship_exams', { p_slug: SCHOOL_SLUG })).data ?? []) as { id: string; name: string; exam_date: string; apply_until: string }[] })
  if (!(q.data ?? []).length) return null
  return (
    <Card id="bursluluk" title={CARD_TR.bursluluk} d={d}>
      {(q.data ?? []).length ? (
        q.data!.map((e) => (
          <a key={e.id} href="/bursluluk" className="prow">
            <b>{e.name}</b>
            <span className="m" style={{ fontSize: 12 }}>
              Sınav {trD(e.exam_date)} · son başvuru {trD(e.apply_until)}
            </span>
          </a>
        ))
      ) : (
        <Empty>Şu anda başvuruya açık bursluluk sınavı yok.</Empty>
      )}
    </Card>
  )
}

/** Ders satırındaki Ödev / Not düğmeleri */
const dersEylem = (sinif: string, ders: string, classId: string, vurgu: boolean) => (
  <>
    <Link className={`btn sm${vurgu ? ' pri' : ''}`} to={`/odevler?yeni=${classId}`} aria-label={`${sinif} ${ders} için ödev ver`}>
      ＋ Ödev
    </Link>
    <Link className="btn sm" to={`/ogrenciler?sinif=${encodeURIComponent(sinif)}`} aria-label={`${sinif} öğrencilerine not ekle`}>
      ✎ Not
    </Link>
  </>
)

function DerslerimCard({ d, yatay = false }: { d: number; yatay?: boolean }) {
  const { profile } = useAuth()
  const classes = useClasses()
  const bells = useBellTimes()
  const today = todayISO()
  const dow = isoDow(today)
  const q = useBugunDerslerim()
  const etut = useEtutBenim(dow === 6 ? profile?.id : null)
  const ad = (id: string) => classes.data?.find((c) => c.id === id)?.name ?? ''
  const bell = (p: number) => bells.data?.find((x) => x.period === p)
  const dersler = q.data ?? []
  const etutler = (etut.data ?? []).filter((h) => h.etut_gunler?.tarih === today)
  const zilsiz = dersler.some((l) => !bell(l.period))
  const ogeler: AkisOgesi[] = [
    ...(zilsiz
      ? []
      : dersler.map((l) => {
          const b = bell(l.period)!
          const sinif = ad(l.class_id)
          return {
            id: l.id,
            bas: b.starts.slice(0, 5),
            bit: b.ends.slice(0, 5),
            etiket: sinif,
            baslik: l.subject,
            ozet: `${l.period}. ders · ${sinif} ${l.subject}`,
            eylem: dersEylem(sinif, l.subject, l.class_id, true),
          }
        })),
    ...etutler.flatMap((h) => {
      const sa = hucreSaati(h.etut_gunler!.saatler, h)
      if (!sa) return []
      const duzey = cogunDuzey(h.etut_ogrenciler.map((o) => sinifDuzeyi(o.class_name)))
      const n = h.etut_ogrenciler.length
      return [
        {
          id: h.id,
          bas: sa.bas,
          bit: sa.bit,
          etiket: duzey ? `${duzey}. sınıf` : 'Etüt',
          baslik: h.konu || 'Etüt',
          ozet: `${h.ders}. ders · ${duzey ? `${duzey}. sınıf etüdü` : 'Etüt'}`,
          alt: [h.salon ? `Salon ${h.salon}` : null, `${n} öğrenci`].filter(Boolean).join(' · '),
          eylem: (
            <Link className="btn sm pri" to="/etut">
              Öğrenciler ve yoklama
            </Link>
          ),
        },
      ]
    }),
  ]
  const etutGunu = dow === 6 && etutler.length > 0
  return (
    <Card id="derslerim" title={etutGunu ? 'Cumartesi etüt günü' : CARD_TR.derslerim} to={etutGunu ? '/etut' : '/okul'} toLabel={etutGunu ? 'Etütlerim' : 'Program'} d={d}>
      {ogeler.length ? (
        <>
          <p className="m" style={{ margin: '0 0 10px', fontSize: 13 }}>
            {etutGunu ? `${etutler.length} etüdün var` : `${dersler.length} dersin var`} · {[...ogeler].sort((a, b) => a.bas.localeCompare(b.bas))[0]!.bas}–
            {[...ogeler].sort((a, b) => b.bit.localeCompare(a.bit))[0]!.bit}
          </p>
          <GunAkisi tarih={today} ogeler={ogeler} yatay={yatay} bitti={etutGunu ? 'Bugünkü etütlerin bitti. Emeğine sağlık!' : 'Bugünkü derslerin bitti.'} />
        </>
      ) : dersler.length ? (
        dersler.map((l) => (
          <div key={l.id} className="as-ders">
            <span className="m num">{l.period}. ders</span>
            <div className="t">
              <b>
                {ad(l.class_id)} · {l.subject}
              </b>
            </div>
            <div className="as-acts">{dersEylem(ad(l.class_id), l.subject, l.class_id, false)}</div>
          </div>
        ))
      ) : (
        <Empty>{dow > 5 ? 'Bugün ders yok.' : 'Bugün için ders programında dersin yok.'}</Empty>
      )}
      <div style={{ marginTop: 10 }}>
        <ProgramimIndir kucuk />
      </div>
    </Card>
  )
}

function OdevKontrolCard({ d }: { d: number }) {
  const classes = useClasses()
  const mine = useKontrolBekleyen()
  return (
    <Card id="odev_kontrol" title={CARD_TR.odev_kontrol} to="/odevler" d={d}>
      {mine.length ? (
        mine.slice(0, 4).map(({ h, waiting }, i) => (
          <div key={h.id} className="as-li">
            <div className="t">
              <b>{h.title}</b>
              <span className="m">
                {classes.data?.find((c) => c.id === h.class_id)?.name} · son gün {trD(h.due_on!)} · {waiting} öğrenci bekliyor
              </span>
            </div>
            <Link className={`btn sm${i === 0 ? ' pri' : ''}`} to={`/odevler?odev=${h.id}`}>
              Kontrol et
            </Link>
          </div>
        ))
      ) : (
        <Empty>Kontrol bekleyen ödev yok.</Empty>
      )}
    </Card>
  )
}

function DevamsizlikCard({ d }: { d: number }) {
  const w = useAttendanceWatchlist(true)
  return (
    <Card id="devamsizlik" title={CARD_TR.devamsizlik} d={d}>
      {(w.data ?? []).length ? (
        w.data!.slice(0, 5).map((x) => (
          <Link key={x.student_id} to={`/ogrenciler/${x.student_id}?sekme=devamsizlik`} className="prow">
            <b>
              {x.full_name} <span className="m" style={{ fontWeight: 400, fontSize: 12 }}>{x.class_name}</span>
            </b>
            <span style={{ fontSize: 12, color: LEVEL_INK[x.level], fontWeight: 600 }}>
              {gun(x.used)}/{x.lim} · {x.used >= x.lim ? 'sınıra ulaştı' : `sınıra ${gun(x.lim - x.used)} gün kaldı`}
            </span>
          </Link>
        ))
      ) : (
        <Empty>Sınıra yaklaşan öğrenci yok.</Empty>
      )}
    </Card>
  )
}

function Spark({ v }: { v: number[] }) {
  const max = Math.max(...v, 1)
  return (
    <span className="as-spark" role="img" aria-label={`Son ${v.length} denemenin toplam neti`}>
      {v.map((x, i) => (
        <i key={i} style={{ height: `${Math.max(8, Math.round((x / max) * 100))}%` }} />
      ))}
    </span>
  )
}

export { Icon }
