import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { VeriDurumu } from '@/components/VeriDurumu'
import { Link, useNavigate } from 'react-router-dom'
import { DEFAULT_TODAY, attention, fmt, indexResults, isOverdue, totalNet, type Attention } from '@/lib/analiz'
import { useDataset, useMeetings, useSchoolSettings, useStudents, useTasks, type Meeting } from '@/lib/data'
import { initials, localDate, localHM, todayISO, todayLong, trD, trDayShort } from '@/lib/format'
import { Icon } from '@/components/Icon'
import { Dropdown } from '@/components/Indicator'
import { BuHafta, GununAkisi, Yapilacaklar } from '@/components/BugunKartlar'
import { GorusmeIstekleriKarti } from '@/components/GorusmeIstegiOkul'
import { MeetingModal, WITH_SHORT } from '@/components/Meetings'
import { LEVEL_COLOR, LEVEL_INK, gun, useAttendanceWatchlist } from '@/components/Devamsizlik'
import { useModules } from '@/lib/data'
import { useAuth } from '@/auth/AuthProvider'
import { usePanelLayout } from './PanelPage'
import { KarSahne } from '@/components/Kar'

// Bugün: her öğrenci bir kez, en önemli nedeniyle görünür (öncelik bu sırayla); diğer nedenleri satırda "ayrıca" ile yazılır.
// Önceliğe göre: nedene göre bölümler; sınıfa göre: şube bölümleri. Her bölümde ilk 3 satır, "Tümünü gör" ile hepsi.
const GRUPLAR: { tag: Attention['tag']; ad: string; kind: Attention['kind']; ek: string }[] = [
  { tag: 'Düşüş', ad: '↓ Sınıfa göre belirgin düşüş', kind: 'down', ek: 'net düşüşü' },
  { tag: 'Tekrar eden hata', ad: 'Tekrar eden hata', kind: 'down', ek: 'tekrar eden hata' },
  { tag: 'Gecikme', ad: 'Gecikmiş görev', kind: 'n', ek: 'gecikmiş görev' },
  { tag: 'Eksik', ad: 'Denemeye girmedi', kind: 'n', ek: 'denemeye girmedi' },
  { tag: 'Gelişim', ad: '↑ Gelişim', kind: 'up', ek: 'gelişim' },
]
const GRUP = Object.fromEntries(GRUPLAR.map((g) => [g.tag, g])) as Record<Attention['tag'], (typeof GRUPLAR)[number]>
const SIRA = (t: Attention['tag']) => GRUPLAR.findIndex((g) => g.tag === t)
const ILK = 3

export default function BugunPage() {
  const students = useStudents()
  const dsq = useDataset()
  const tasks = useTasks()
  const meetings = useMeetings()
  const settings = useSchoolSettings()
  const nav = useNavigate()
  const [acik, setAcik] = useState<Record<string, boolean>>({})
  const [gorunum, setGorunum] = useState<'oncelik' | 'sinif'>(() => {
    try {
      return localStorage.getItem('bugun.gorunum') === 'sinif' ? 'sinif' : 'oncelik'
    } catch {
      return 'oncelik'
    }
  })
  const gorunumSec = (g: 'oncelik' | 'sinif') => {
    setGorunum(g)
    setAcik({})
    try {
      localStorage.setItem('bugun.gorunum', g)
    } catch {
      /* tarayıcı depolaması kapalı: seçim yalnız bu açılışta */
    }
  }
  const [change, setChange] = useState<Meeting | null>(null)
  const mods = useModules()
  const { profile } = useAuth()
  const admin = profile?.role === 'admin'
  const layout = usePanelLayout('yonetim')
  const watch = useAttendanceWatchlist(mods.yoklama)
  const today = todayISO()

  const data = useMemo(() => {
    const ds = dsq.data
    if (!ds || !students.data || !tasks.data) return null
    const st = { ...DEFAULT_TODAY, ...((settings.data?.bugun as object) ?? {}) }
    // Bu veri kümesi yalnız LGS sınavlarını içerir. Görev gecikmeleri tüm sınıflarda izlenir.
    const lgsStudents = students.data.filter((s) => s.grade === 8)
    // Düşüş "sınıfa göre": öğrencinin değişimi − 8. sınıfların ortalama değişimi (zor denemede herkes düşmüş görünmez)
    const all = attention(ds, lgsStudents, tasks.data, today, st, { goreli: true })
    const idx = indexResults(ds.results)
    const L = ds.exams.at(-1)
    const P = ds.exams.at(-2)
    let up = 0,
      dn = 0,
      eq = 0,
      sum = 0,
      c = 0,
      ham = 0
    if (L && P)
      for (const s of lgsStudents) {
        const a = idx.get(`${L.id}|${s.id}`)
        const b = idx.get(`${P.id}|${s.id}`)
        if (a && b) {
          const d = totalNet(a) - totalNet(b)
          sum += d
          c++
          if (d <= -st.netDrop) ham++
          if (d > 1) up++
          else if (d < -1) dn++
          else eq++
        }
      }
    return { all, L, up, dn, eq, sum, c, ham }
  }, [dsq.data, students.data, tasks.data, settings.data, today])

  if (!data) return <VeriDurumu sorgular={[students, dsq, tasks]} />

  const name = (sid: string) => students.data?.find((s) => s.id === sid)
  const meet = (meetings.data ?? []).filter((g) => localDate(g.starts_at) >= today).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const ts = tasks.data ?? []
  const over = ts.filter((t) => isOverdue(t, today))
  const open = ts.filter((t) => !t.completed_at && !isOverdue(t, today))
  const done = ts.filter((t) => t.completed_at)
  const { L, up, dn, eq, sum, c, ham } = data
  const dususSay = data.all.filter((o) => o.tag === 'Düşüş').length
  const changing = change && name(change.student_id)
  // Öğrenci başına tek satır: en önemli neden + "ayrıca" ile diğerleri
  const tekil = new Map<string, { s: NonNullable<ReturnType<typeof name>>; ana: Attention; ek: Attention[] }>()
  for (const o of [...data.all].sort((x, y) => SIRA(x.tag) - SIRA(y.tag))) {
    const s = name(o.sid)
    if (!s) continue
    const v = tekil.get(o.sid)
    if (v) v.ek.push(o)
    else tekil.set(o.sid, { s, ana: o, ek: [] })
  }
  const satirlar = [...tekil.values()]
  const bolumler: { key: string; cip?: (typeof GRUPLAR)[number]; l: typeof satirlar }[] =
    gorunum === 'oncelik'
      ? GRUPLAR.map((g) => ({ key: g.tag, cip: g, l: satirlar.filter((x) => x.ana.tag === g.tag) })).filter((g) => g.l.length)
      : [...new Set(satirlar.map((x) => x.s.class_name ?? 'Sınıfsız'))]
          .sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))
          .map((k) => ({ key: k, l: satirlar.filter((x) => (x.s.class_name ?? 'Sınıfsız') === k) }))

  // Yan kartlar: yöneticide sıra ve görünürlük Yönetim Merkezi → Ana sayfa düzeni → Yönetim (Bugün)'den (0024); rehberlikte sabit.
  const side: Record<'deneme' | 'devamsizlik' | 'gorusmeler' | 'gorevler', ReactNode> = {
    deneme: (
      <>
        {L && (
          <section className="dark a" style={{ ['--d' as string]: 2, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="kv">
              <span className="label" style={{ color: 'var(--on-nav-muted)' }}>
                Son deneme · {L.name}
              </span>
              <span className="chip" style={{ background: 'var(--nav-active)', color: 'var(--on-nav)' }}>
                {trD(L.exam_date)}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
              <div>
                <div className="big">{c ? (sum / c >= 0 ? '+' : '') + fmt(sum / c) : '—'}</div>
                <div className="m" style={{ fontSize: 13 }}>
                  ortalama net değişimi
                </div>
              </div>
              <div>
                <div className="big">
                  {up}
                  <span className="m" style={{ fontSize: 18 }}>
                    {' '}
                    / {c}
                  </span>
                </div>
                <div className="m" style={{ fontSize: 13 }}>
                  yükseldi
                </div>
              </div>
            </div>
            {c > 0 && (
              <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', gap: 2 }} aria-hidden="true">
                <i className="bar-g" style={{ width: `${(up / c) * 100}%`, background: 'color-mix(in srgb, var(--primary) 55%, var(--surface))' }} />
                <i className="bar-g" style={{ width: `${(eq / c) * 100}%`, background: 'var(--line-strong)', opacity: 0.45 }} />
                <i className="bar-g" style={{ width: `${(dn / c) * 100}%`, background: 'color-mix(in srgb, var(--signal) 65%, var(--surface))' }} />
              </div>
            )}
            <div className="kv m" style={{ fontSize: 12 }}>
              <span>↑ {up} yükseldi</span>
              <span>{eq} sabit</span>
              <span>↓ {dn} düştü</span>
            </div>
            {c >= 2 && Math.abs(sum / c) >= 1 && (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--on-nav-muted)', lineHeight: 1.45 }} data-testid="deneme-zorluk">
                Bu denemede ortalama net bir öncekine göre {sum / c < 0 ? `${fmt(-sum / c)} düştü; deneme daha zordu` : `${fmt(sum / c)} arttı`}. Düşüş listesi
                sınıfa göre değişime bakar
                {ham !== dususSay ? `; ham düşüşe bakılsaydı ${ham} öğrenci listelenecekti (şimdi ${dususSay}).` : '.'}
              </p>
            )}
          </section>
        )}
      </>
    ),
    devamsizlik: (
      <>
        {mods.yoklama && (watch.data ?? []).length > 0 && (
          <section
            className="card a"
            style={{ ['--d' as string]: 3, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}
            aria-label="Devamsızlık sınırına yaklaşanlar"
          >
            <h2 style={{ fontSize: 16 }}>Devamsızlık sınırına yaklaşanlar</h2>
            {watch.data!.slice(0, 8).map((w) => (
              <button
                key={w.student_id}
                className="srow"
                style={{ padding: '6px 2px', borderTop: 0 }}
                onClick={() => nav(`/ogrenciler/${w.student_id}?sekme=devamsizlik`)}
                data-testid="watch-row"
              >
                <span style={{ width: 8, height: 8, borderRadius: 99, background: LEVEL_COLOR[w.level], flexShrink: 0 }} aria-hidden="true" />
                <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <b style={{ fontSize: 14 }}>{w.full_name}</b>{' '}
                  <span className="m" style={{ fontSize: 12 }}>
                    {w.class_name}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: LEVEL_INK[w.level], fontWeight: 600 }}>
                    {gun(w.used)}/{w.lim} · {w.used >= w.lim ? 'sınıra ulaştı' : `⚠ sınıra ${gun(w.lim - w.used)} gün kaldı`}
                  </span>
                </span>
              </button>
            ))}
            {watch.data!.length > 8 && (
              <span className="m" style={{ fontSize: 12 }}>
                +{watch.data!.length - 8} öğrenci daha
              </span>
            )}
          </section>
        )}
      </>
    ),
    gorusmeler: (
      <>
        <Dropdown
          title="Görüşmeler"
          sub={meet.length ? `${meet.length} yaklaşan görüşme` : 'Yaklaşan görüşme yok'}
          icon={<Icon name="cal" size={22} />}
          delay={3}
        >
          {meet.length ? (
            meet.map((g) => (
              <div className="kv" style={{ alignItems: 'center' }} key={g.id} data-testid="today-meeting">
                <span
                  style={{
                    width: 62,
                    textAlign: 'center',
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--primary)',
                    background: 'var(--primary-soft)',
                    borderRadius: 10,
                    padding: '6px 0',
                    lineHeight: 1.3,
                    flexShrink: 0,
                  }}
                >
                  {trDayShort(localDate(g.starts_at))}
                  <br />
                  {localHM(g.starts_at)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 14 }}>{name(g.student_id)?.full_name}</b>
                  <span className="m" style={{ fontSize: 12 }}>
                    {trD(localDate(g.starts_at))} · {WITH_SHORT[g.with_whom]}
                  </span>
                </span>
                <button className="btn sm" onClick={() => setChange(g)}>
                  Değiştir
                </button>
              </div>
            ))
          ) : (
            <span className="m">Öğrenci dosyasından görüşme planlayabilirsin.</span>
          )}
        </Dropdown>
      </>
    ),
    gorevler: (
      <>
        <Dropdown
          title="Görevler"
          sub={`${over.length} gecikmiş · ${open.length} devam ediyor`}
          icon={<Icon name="task" size={22} />}
          delay={4}
          right={over.length ? <span className="chip down">↓ {over.length}</span> : undefined}
        >
          <div className="kv">
            <span>Tamamlanan</span>
            <b className="mono">{done.length}</b>
          </div>
          <div className="kv">
            <span>Devam eden</span>
            <b className="mono">{open.length}</b>
          </div>
          <div className="kv" style={{ color: 'var(--signal)' }}>
            <span>Gecikmiş</span>
            <b className="mono">{over.length}</b>
          </div>
          {over.map((t) => (
            <button
              key={t.id}
              className="btn sm warn"
              style={{ justifyContent: 'space-between' }}
              onClick={() => nav(`/ogrenciler/${t.student_id}?sekme=gorevler`)}
            >
              <span>
                {name(t.student_id)?.full_name} · {t.topic}
              </span>
              <span>
                {t.solved}/{t.question_count}
              </span>
            </button>
          ))}
        </Dropdown>
      </>
    ),
  }
  const order = admin ? layout.filter((c) => c.on && c.id in side).map((c) => c.id as keyof typeof side) : (Object.keys(side) as (keyof typeof side)[])

  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4 }}>
          <span className="m" style={{ fontWeight: 500 }}>
            {todayLong()}
          </span>
          <h1 className="hd">Bugün {new Set(data.all.map((o) => o.sid)).size} öğrenciye bakmalısın.</h1>
        </div>
        <KarSahne />
        <Link className="btn pri" to="/denemeler">
          <Icon name="up" size={18} stroke={2} />
          Deneme yükle
        </Link>
      </div>
      <GorusmeIstekleriKarti />
      <GununAkisi />
      <div className="cols">
        <section className="stack">
          <Yapilacaklar />
          <section className="card a" style={{ ['--d' as string]: 2, overflow: 'hidden' }} aria-labelledby="bg-ogr-b">
            <div className="kv bg-ogr-bas" style={{ padding: '14px 16px 4px' }}>
              <h2 id="bg-ogr-b" style={{ fontSize: 16, margin: 0 }}>
                Bugün bakman gereken öğrenciler
              </h2>
              <div className="segm" role="group" aria-label="Sıralama">
                <button type="button" aria-pressed={gorunum === 'oncelik'} onClick={() => gorunumSec('oncelik')}>
                  Önceliğe göre
                </button>
                <button type="button" aria-pressed={gorunum === 'sinif'} onClick={() => gorunumSec('sinif')}>
                  Sınıfa göre
                </button>
              </div>
            </div>
            {satirlar.length ? (
              bolumler.map((g) => {
                const hepsi = !!acik[g.key]
                return (
                  <div key={g.key} data-testid="bugun-grup" data-grup={g.key}>
                    <h3 className="bg-gb">
                      {g.cip ? <span className={`chip ${g.cip.kind}`}>{g.cip.ad}</span> : <span>{g.key}</span>} {g.l.length} öğrenci
                    </h3>
                    {(hepsi ? g.l : g.l.slice(0, ILK)).map(({ s, ana, ek }) => (
                      <button key={s.id} className="srow" onClick={() => nav(`/ogrenciler/${s.id}`)} data-testid="attention-row">
                        <span className="av s">{initials(s.full_name)}</span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <b>{s.full_name}</b>
                            <span className="m" style={{ fontSize: 13 }}>
                              {s.class_name}
                            </span>
                            {gorunum === 'sinif' && <span className={`chip ${GRUP[ana.tag].kind}`}>{GRUP[ana.tag].ad}</span>}
                          </span>
                          <span style={{ display: 'block', fontSize: 14, color: 'var(--ink-2)' }}>
                            {ana.short}
                            {ek.length > 0 && <span className="m"> · ayrıca {ek.map((x) => GRUP[x.tag].ek).join(', ')}</span>}
                          </span>
                        </span>
                        <span className="m">
                          <Icon name="right" size={18} stroke={2} />
                        </span>
                      </button>
                    ))}
                    {g.l.length > ILK && (
                      <button type="button" className="btn sm ghost bg-tumu" aria-expanded={hepsi} onClick={() => setAcik((a) => ({ ...a, [g.key]: !hepsi }))}>
                        {hepsi ? 'Daha az göster' : `Tümünü gör (${g.l.length})`}
                      </button>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="empty">Bugün öne çıkan öğrenci yok.</div>
            )}
          </section>
        </section>
        <aside className="stack" style={{ gap: 14 }}>
          <BuHafta />
          {order.map((k) => (
            <Fragment key={k}>{side[k]}</Fragment>
          ))}
        </aside>
      </div>
      {change && changing && <MeetingModal student={changing} edit={change} onClose={() => setChange(null)} />}
    </>
  )
}
