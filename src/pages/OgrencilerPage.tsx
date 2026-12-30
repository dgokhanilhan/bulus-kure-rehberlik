import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { VeriDurumu } from '@/components/VeriDurumu'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fmt, indexResults, repeats, tekrarUyariEsigi, totalNet } from '@/lib/analiz'
import { useClasses, useDataset, useModules, useStudents } from '@/lib/data'
import { useAyar } from '@/lib/ayarlar'
import { useGenelDataset } from '@/lib/denemeData'
import { lastExamDelta } from '@/lib/denemeGenel'
import { fold, initials } from '@/lib/format'
import { LEVEL_TR, LEVELS } from '@/lib/roles'
import { useAuth } from '@/auth/AuthProvider'
import VeliToplantisi from './VeliToplantisi'
import BransVeliToplantisi from './BransVeliToplantisi'
import GunlukKontrol from './GunlukKontrol'

const HaftalikTakip = lazy(() => import('./HaftalikTakip'))
const OdaOgrenciTakip = lazy(() => import('./OdaOgrenciTakip'))
type Sutun = 'ad' | 'sinif' | 'net' | 'd'
const SAYFA = 60

export default function OgrencilerPage() {
  const { role, profile } = useAuth()
  // Branş öğretmeni yalnız atandığı sınıfların öğrencilerini görür (RLS, 0023); sınıf filtresi de yalnız o sınıflardan oluşur
  const scoped = role === 'brans'
  const students = useStudents()
  const dsq = useDataset()
  const genel = useGenelDataset()
  const classes = useClasses()
  const nav = useNavigate()
  // Seçili sınıf adreste durur: öğrenci dosyasından "Öğrenciler"le ya da tarayıcının geri tuşuyla aynı sınıfa dönülür.
  // Sol menüden (adreste sınıf yokken) gelince bu sekmede en son seçilen sınıf açılır.
  const [sp, setSp] = useSearchParams()
  const sonKey = `ogrenciler.sinif.${role}`
  const cls = sp.get('sinif') ?? sonSinif(sonKey) ?? 'all'
  const setCls = (v: string) => {
    try {
      sessionStorage.setItem(sonKey, v)
    } catch {
      /* depolama kapalıysa yalnız adres kullanılır */
    }
    setSp(v === 'all' ? {} : { sinif: v }, { replace: true })
  }
  useEffect(() => {
    if (!sp.has('sinif') && cls !== 'all') setSp({ sinif: cls }, { replace: true })
  }, [sp, cls, setSp])
  const [q, setQ] = useState('')
  // Sıralama (S10): sütun başlığına dokununca; varsayılan sınıf ve ad (tüm sınıflarda sınıf ayırıcıyla)
  const [sira, setSira] = useState<{ k: Sutun; ters: boolean }>({ k: 'sinif', ters: false })
  const [kac, setKac] = useState(SAYFA)
  const mods = useModules()
  const ayar = useAyar()
  // Öğrenci Takip (Öğretmenler Odası'ndan taşındı, S9): aynı ayarla açılır
  const takipVar = mods.oda && ayar.bool('oda.takip')

  const rows = useMemo(() => {
    const ds = dsq.data
    const gd = genel.data
    if (!ds || !students.data) return []

    const idx = indexResults(ds.results)

    return students.data.map((s) => {
      const grade = Number.parseInt(String(s.class_name ?? '').split('/')[0] ?? '', 10)

      // 8. sınıf LGS mevcut motoruyla aynen devam eder.
      if (grade === 8) {
        const L = ds.exams.at(-1)
        const P = ds.exams.at(-2)
        const a = L ? idx.get(`${L.id}|${s.id}`) : undefined
        const b = P ? idx.get(`${P.id}|${s.id}`) : undefined
        const d = a && b ? totalNet(a) - totalNet(b) : null

        return { s, net: a ? totalNet(a) : null, d, rep: repeats(ds, s.id, undefined, idx).filter((r) => r.count >= 3).length }
      }

      // 5–7 ve 9–12 yeni genel deneme altyapısını kullanır.
      const studentResults = new Map(
        (gd?.results ?? []).filter((r) => r.student_id === s.id).map((r) => [r.exam_id, { totalNet: r.total_net ?? 0, successPct: r.success_pct }]),
      )

      const delta = lastExamDelta(gd?.exams ?? [], studentResults)

      return { s, net: delta?.totalNet ?? null, d: delta?.deltaNet ?? null, rep: 0 }
    })
  }, [dsq.data, genel.data, students.data])

  const visible = new Set((students.data ?? []).map((s) => s.class_name))
  const needle = fold(q)
  const list = rows.filter(
    ({ s }) => (cls === 'all' || s.class_name === cls) && (!needle || fold(s.full_name).includes(needle) || (s.school_no ?? '').includes(needle)),
  )
  const tr = (a: string, b: string) => a.localeCompare(b, 'tr', { numeric: true })
  const sayi = (a: number | null, b: number | null) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : a - b)
  const sirali = [...list].sort((x, y) => {
    const v =
      sira.k === 'ad'
        ? tr(x.s.full_name, y.s.full_name)
        : sira.k === 'sinif'
          ? tr(x.s.class_name ?? '', y.s.class_name ?? '') || tr(x.s.full_name, y.s.full_name)
          : sira.k === 'net'
            ? sayi(y.net, x.net)
            : sayi(x.d, y.d)
    return sira.ters ? -v : v
  })
  const gorunen = sirali.slice(0, kac)
  const ayirici = cls === 'all' && sira.k === 'sinif'
  const sirala = (k: Sutun) => setSira((o) => ({ k, ters: o.k === k ? !o.ters : false }))
  const basSira = (k: Sutun) => (sira.k === k ? (sira.ters !== (k === 'net') ? 'descending' : 'ascending') : 'none')
  const bas = (k: Sutun, ad: string, className?: string) => (
    <th key={k} className={className} aria-sort={basSira(k)}>
      <button type="button" className="th-sirala" onClick={() => sirala(k)}>
        {ad}
        <span aria-hidden="true">{sira.k === k ? (basSira(k) === 'descending' ? ' ↓' : ' ↑') : ''}</span>
      </button>
    </th>
  )
  const tekrarEsik = tekrarUyariEsigi(rows.filter((r) => r.net != null).map((r) => r.rep))

  // Veli toplantısı görünümü (?gorunum=veli-toplantisi): seçili sınıfın her öğrencisi için özet ve görüşme formu
  const grade = (classes.data ?? []).find((c) => c.name === cls)?.grade ?? null
  if (sp.get('gorunum') === 'veli-toplantisi' && cls !== 'all') return <VeliToplantisi key={cls} cls={cls} grade={grade} onBack={() => setSp({ sinif: cls })} />
  // Branş veli toplantısı (?gorunum=brans-toplantisi): öğretmenin kendi dersi için özet ve derse özel gözlem formu
  if (sp.get('gorunum') === 'brans-toplantisi' && cls !== 'all')
    return <BransVeliToplantisi key={cls} cls={cls} grade={grade} onBack={() => setSp({ sinif: cls })} />
  // Günlük kontrol (?gorunum=gunluk-kontrol): kıyafet / materyal eksikleri; sınıf seçilmediyse yalnız kayıtlar
  if (sp.get('gorunum') === 'gunluk-kontrol') return <GunlukKontrol key={cls} cls={cls} onBack={() => setSp(cls === 'all' ? {} : { sinif: cls })} />
  // Haftalık programlar (?gorunum=haftalik-program): yalnız rehberlik ve yönetim (RLS 0141)
  if (sp.get('gorunum') === 'haftalik-program' && !scoped)
    return (
      <Suspense fallback={<p className="m">Yükleniyor…</p>}>
        <HaftalikTakip onBack={() => setSp(cls === 'all' ? {} : { sinif: cls })} />
      </Suspense>
    )
  const gorunumSec = takipVar ? (
    <div className="segm" role="group" aria-label="Görünüm">
      <button type="button" aria-pressed={sp.get('gorunum') !== 'takip'} onClick={() => setSp(cls === 'all' ? {} : { sinif: cls })}>
        Liste
      </button>
      <button type="button" aria-pressed={sp.get('gorunum') === 'takip'} onClick={() => setSp({ gorunum: 'takip' })}>
        Ayrıntılı takip
      </button>
    </div>
  ) : null
  if (sp.get('gorunum') === 'takip' && takipVar)
    return (
      <>
        <div className="head a">
          <h1 className="hd">Öğrenciler</h1>
          {gorunumSec}
        </div>
        <Suspense
          fallback={
            <p className="m" style={{ padding: 20 }}>
              <span className="spinner" aria-hidden="true" /> Yükleniyor…
            </p>
          }
        >
          <OdaOgrenciTakip />
        </Suspense>
      </>
    )
  // Düğmede öğretmenin branşı yazar (ör. "Branş veli toplantısı · Matematik"); rehberlik ve yönetici dersi içeride seçer
  const bransAdi = scoped && profile?.branch ? profile.branch : ''

  return (
    <>
      <div className="head a">
        <h1 className="hd">Öğrenciler</h1>
        {gorunumSec}
        <label className="field" style={{ minWidth: 160 }}>
          <select aria-label="Sınıf" value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="all">{scoped ? 'Tüm öğrencilerim' : 'Tüm sınıflar'}</option>
            {LEVELS.map((lv) => {
              const cs = (classes.data ?? []).filter((c) => c.level === lv && (!scoped || visible.has(c.name)))
              return cs.length ? (
                <optgroup key={lv} label={LEVEL_TR[lv]}>
                  {cs.map((c) => (
                    <option key={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        </label>
        {!scoped && (
          <button type="button" className="btn" onClick={() => setSp(cls === 'all' ? { gorunum: 'haftalik-program' } : { sinif: cls, gorunum: 'haftalik-program' })}>
            Haftalık programlar
          </button>
        )}
        {cls !== 'all' && (
          <button type="button" className="btn" onClick={() => setSp({ sinif: cls, gorunum: 'veli-toplantisi' })}>
            Veli toplantısı
          </button>
        )}
        {cls !== 'all' && (
          <button type="button" className="btn" onClick={() => setSp({ sinif: cls, gorunum: 'brans-toplantisi' })}>
            Branş veli toplantısı{bransAdi ? ` · ${bransAdi}` : ''}
          </button>
        )}
        <button type="button" className="btn" onClick={() => setSp(cls === 'all' ? { gorunum: 'gunluk-kontrol' } : { sinif: cls, gorunum: 'gunluk-kontrol' })}>
          Günlük kontrol{cls === 'all' ? ' kayıtları' : ''}
        </button>
      </div>
      {scoped && (
        <p className="m a" style={{ fontSize: 13, margin: 0 }}>
          Yalnız ders verdiğin ya da sınıf öğretmeni olduğun sınıfların öğrencileri listelenir. Sınıf ataması Yönetim Merkezi'nden yapılır.
        </p>
      )}
      <label className="field a" style={{ ['--d' as string]: 1, maxWidth: 420 }} htmlFor="qStu">
        <span className="m" style={{ fontWeight: 500 }}>
          Ara
        </span>
        <input id="qStu" placeholder="İsim veya okul no" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <section className="card a" style={{ ['--d' as string]: 2, overflow: 'hidden' }}>
        {students.isLoading || dsq.isLoading || genel.isLoading || students.isError || dsq.isError || genel.isError ? (
          <VeriDurumu sorgular={[students, dsq, genel]} padding={16} />
        ) : (
          <div className="tbl ogr-tbl">
            <table>
              <thead>
                <tr>
                  {bas('ad', 'Öğrenci')}
                  {bas('sinif', 'Sınıf', 'ogr-sinif')}
                  {bas('net', 'Son net', 'num')}
                  {bas('d', 'Değişim', 'num')}
                  <th className="ogr-durum">Durum</th>
                </tr>
              </thead>
              <tbody>
                {gorunen.map(({ s, net, d, rep }, i) => {
                  // Turuncu yalnız listedeki öğrencilerin belirgin üstündekilerde (uyarı körlüğü olmasın); diğerleri nötr sayı
                  const open = () => nav(`/ogrenciler/${s.id}`, { state: { liste: sp.toString() } })
                  const yeniSinif = ayirici && (i === 0 || gorunen[i - 1]!.s.class_name !== s.class_name)
                  return (
                    <Fragment key={s.id}>
                      {yeniSinif && (
                        <tr className="sinif-ayirici">
                          <th colSpan={5} scope="colgroup">
                            {s.class_name ?? 'Sınıfsız'}
                          </th>
                        </tr>
                      )}
                      <tr
                        className="click"
                        tabIndex={0}
                        onClick={open}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open())}
                        aria-label={`${s.full_name} dosyası`}
                      >
                        <td>
                          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                            <span className="av s ogr-av" style={{ width: 34, height: 34, fontSize: 12 }}>
                              {initials(s.full_name)}
                            </span>
                            <b className="ogr-ad">{s.full_name}</b>
                            <span className="m mono ogr-no" style={{ fontSize: 12 }}>
                              {s.school_no}
                            </span>
                          </span>
                        </td>
                        <td className="ogr-sinif">{s.class_name}</td>
                        <td className="num">{net != null ? fmt(net, 2) : '—'}</td>
                        <td
                          className="num"
                          style={{
                            color: d == null ? 'var(--ink-muted)' : d < -1 ? 'var(--signal)' : d > 1 ? 'var(--primary)' : 'var(--ink-muted)',
                            fontWeight: 600,
                          }}
                        >
                          {d == null ? '—' : `${d > 0 ? '↑ ' : d < 0 ? '↓ ' : ''}${fmt(Math.abs(d))}`}
                        </td>
                        <td className="ogr-durum">
                          {net == null ? (
                            <span className="chip n">{s.grade === 8 && dsq.data?.exams.length ? 'Girmedi' : 'Henüz sonuç yok'}</span>
                          ) : rep ? (
                            <span className={`chip ${rep >= tekrarEsik ? 'down' : 'n'}`}>{rep} tekrar eden hata</span>
                          ) : (
                            <span className="chip up">Takipte</span>
                          )}
                        </td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {sirali.length > kac && (
              <button type="button" className="btn ghost" style={{ margin: '8px 16px 14px' }} onClick={() => setKac((k) => k + SAYFA)}>
                Daha fazla göster ({sirali.length - kac} öğrenci daha)
              </button>
            )}
          </div>
        )}
        {!students.isLoading && !list.length && (
          <div className="empty" style={{ margin: 16 }}>
            {(students.data ?? []).length
              ? 'Aramaya uyan öğrenci yok.'
              : scoped
                ? 'Henüz sana atanmış bir sınıf yok; öğrenci listesi atama yapılınca görünür.'
                : 'Öğrenci yok.'}
          </div>
        )}
      </section>
    </>
  )
}

function sonSinif(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}
