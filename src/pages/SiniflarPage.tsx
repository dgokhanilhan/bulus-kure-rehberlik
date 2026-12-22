import { useMemo, useState } from 'react'
import { bulunmaEki } from '@/lib/turkceEk'
import { VeriDurumu } from '@/components/VeriDurumu'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { classHeat, fmt, gorevEtkisi, kisaKonu, outcomeCode, repeats, subjectOf, type Dataset, type HeatRow, type Subject } from '@/lib/analiz'
import { SinifGorevFormlari } from '@/components/GorevTakip'
import { useClasses, useModules, useStudents } from '@/lib/data'
import { initials, todayISO, trD, trDW } from '@/lib/format'
import { DENEME_GRADE } from '@/lib/roles'
import { Icon } from '@/components/Icon'
import { Dropdown, Seg } from '@/components/Indicator'
import { denemeKisaAd } from '@/lib/denemeAd'
import { Modal } from '@/components/Modal'
import { Cip } from '@/components/ui'
import { useExamContext } from '@/lib/sinavBaglami'
import { GrupEtut } from '@/components/GrupEtut'
import { kademeOfGrade } from '@/lib/etutGrup'
import { useSinifEtutleri } from '@/lib/etutData'
import SinifAnalizi, { heatStyle } from './SinifAnalizi'
import { useAuth } from '@/auth/AuthProvider'
import { useAyar } from '@/lib/ayarlar'
import { EtutTalep } from '@/components/EtutTalep'
import { DenemeSecici, useDenemeSecimi } from '@/components/DenemeSecici'
import { bransDersleri, denemeNetleri, kapsamDenemeleri, konuToplam } from '@/lib/denemeSecimi'

export default function SiniflarPage() {
  const students = useStudents()
  const classes = useClasses()
  const mods = useModules()
  // Şube listesi gerçek sınıf tablosundan (denemesi olmayan şube de seçilebilir); ilk açılış 8. sınıf (mevcut davranış)
  // Branş öğretmeni yalnız derse girdiği sınıfları (RLS, 0023: öğrenci listesi zaten o sınıflarla sınırlı) ve kendi dersini görür
  const { role, profile } = useAuth()
  const scoped = role === 'brans'
  const gorunen = new Set((students.data ?? []).map((s) => s.class_name))
  const all = (classes.data ?? []).filter((c) => c.name && (!scoped || gorunen.has(c.name)))
  const secim = useDenemeSecimi()
  const ayar = useAyar()
  // Branş öğretmeni etüt planlamaz, talep eder: seçili konu kodları
  const [talep, setTalep] = useState<string[] | null>(null)
  const [pick, setCls] = useState<string | null>(null)
  const cls = pick ?? all.find((c) => c.grade === DENEME_GRADE)?.name ?? all[0]?.name ?? ''
  const cg = all.find((c) => c.name === cls)?.grade ?? null
  // Seçilen şubenin bağlamı: 8 → LGS veri seti (değişmedi); 5–7 okul denemeleri; 9–12 seçili TYT / AYT
  const dsq = useExamContext(cg, !!classes.data)
  const [pickSub, setSub] = useState<Subject>('MAT')
  const benim = scoped && dsq.data ? bransDersleri(dsq.data.subjects, profile?.branch) : []
  // Branşı denemede yer almayan öğretmen (ör. sınıf öğretmeni) bütün dersleri görür
  const subs = (dsq.data?.subjects ?? []).filter((x) => !benim.length || benim.includes(x.code))
  const sub = subs.some((x) => x.code === pickSub) ? pickSub : (subs.find((x) => x.code === 'MAT') ?? subs[0])?.code ?? pickSub
  const [konu, setKonu] = useState<HeatRow | null>(null)
  const [sira, setSira] = useState<'zayif' | 'mufredat'>('zayif')
  // Sınıf analizi görünümü adreste (?gorunum=analiz): tarayıcının geri tuşu Sınıflar'a döner
  const [sp, setSp] = useSearchParams()
  const analiz = sp.get('gorunum') === 'analiz'
  // Gruba etüt: seçili konu kodları ve başlangıç kapsamı (son kaç deneme)
  const [etut, setEtut] = useState<{ secili: string[]; son: number } | null>(null)
  const sinifEtut = useSinifEtutleri(cls || null, todayISO())

  const data = useMemo(() => {
    const ds = dsq.data
    if (!ds || !students.data) return null
    const inClass = students.data.filter((s) => s.class_name === cls)
    const ids = inClass.map((s) => s.id)
    // LGS: son 5 deneme (mevcut). Genel: bu şubenin sonucu olan son 5 deneme (başka sınıf düzeyinin denemesi sütun olmaz)
    const mine = new Set(ds.results.filter((r) => ids.includes(r.student_id)).map((r) => r.exam_id))
    // Bu şubenin denemeleri (LGS: hepsi; genel: şubenin sonucu olanlar) ve analiz kapsamı (tümü / son / seçilenler)
    const hepsi = dsq.kind === 'LGS' ? ds.exams : ds.exams.filter((e) => mine.has(e.id))
    const ex = kapsamDenemeleri(hepsi, secim.kapsam, secim.secili)
    const rows = classHeat(ds, ids, sub, ex).map((r) => ({ ...r, toplam: konuToplam(r) }))
    const worst = rows
      .filter((r) => r.toplam.p != null)
      .sort((a, b) => a.toplam.p! - b.toplam.p!)
      .slice(0, 3)
    const L = ex.at(-1)
    // Deneme deneme ortalama net (girmeyen öğrenci sıfır sayılmaz); özet = kapsamdaki denemelerin ortalaması
    const netler = denemeNetleri(ds, ids, sub, ex)
    const dolu = netler.flatMap((n) => (n.ort === null ? [] : [n.ort]))
    return { ds, hepsi, ex, rows, worst, L, inClass, netler, avg: dolu.length ? dolu.reduce((a, b) => a + b, 0) / dolu.length : null }
  }, [dsq.data, dsq.kind, students.data, cls, sub, secim.kapsam, secim.secili])

  if (analiz && cls) return <SinifAnalizi key={cls} cls={cls} grade={cg} onBack={() => setSp({})} brans={scoped ? (profile?.branch ?? null) : undefined} />
  const analizDugme = cls ? (
    <>
      <button type="button" className="btn pri" onClick={() => setSp({ gorunum: 'analiz' })}>
        <Icon name="grid" size={16} /> Sınıf analizi
      </button>
      {/* Görev takip formları (0094): rehber ve yönetici, şubenin bütün formları tek PDF */}
      {(role === 'admin' || role === 'rehber') && (
        <SinifGorevFormlari
          cls={cls}
          ogrenciler={(students.data ?? []).filter((s) => s.class_name === cls)}
          etki={dsq.data ? (sid, t) => gorevEtkisi(dsq.data!, sid, t) : undefined}
        />
      )}
    </>
  ) : null

  if (!data && (dsq.isLoading || dsq.isError || !classes.data || !students.data))
    return <VeriDurumu sorgular={[dsq, classes, students]} />
  if (!data)
    return (
      <>
        <div className="head a">
          <h1 className="hd">Sınıflar</h1>
          <ClassPicker value={cls} onChange={setCls} options={all.map((c) => c.name)} />
          {analizDugme}
        </div>
        <div className="empty a">Bu şube için deneme analizi yok (yalnız 5–12. sınıflarda deneme analizi yapılır).</div>
      </>
    )
  const { ds, hepsi, ex, rows, worst, L, inClass, avg, netler } = data
  const tek = ex.length === 1
  const kapsamAd = tek ? (L?.name ?? '') : `${ex.length} deneme`
  const olan = netler.flatMap((n) => (n.ort === null ? [] : [n.ort]))
  // Eğilim: kapsamdaki ilk denemeden son denemeye ortalama net farkı (en az iki deneme)
  const egilim = olan.length > 1 ? olan.at(-1)! - olan[0]! : null
  const sd = subjectOf(ds, sub)
  const et = sinifEtut.data ?? []
  // Etüt: 5–12. sınıflar ve modül açıkken; konular en zorlanılandan başlayarak (son denemedeki doğru oranı)
  const etutKademe = mods.etut ? kademeOfGrade(cg) : null
  // Yönetici / rehber planlar; branş öğretmeni talep eder (talepler açıksa); planlanan etütleri hepsi görür
  const kademe = scoped ? null : etutKademe
  const talepAcik = scoped && !!etutKademe && ayar.bool('etut.talep_acik')
  const ogrAdi = (id: string) => students.data?.find((x) => x.id === id)?.full_name ?? ''
  const konuKaynak = [...rows]
    .sort((a, b) => (a.toplam.p ?? 101) - (b.toplam.p ?? 101))
    .map((r) => ({ code: r.outcome.code, title: r.outcome.title, wrongByExam: r.cells.map((c) => c.wrong) }))

  // Konu sırası (S27): zayıftan güçlüye (seçili denemelerin toplam doğru oranı; ölçülmeyen en sonda) ya da müfredat sırası
  const sirali = sira === 'mufredat' ? rows : [...rows].sort((a, b) => (a.toplam.p ?? 101) - (b.toplam.p ?? 101))
  return (
    <>
      <div className="head a">
        <h1 className="hd">Sınıflar</h1>
        <ClassPicker value={cls} onChange={setCls} options={all.map((c) => c.name)} />
        {analizDugme}
      </div>
      {dsq.kind !== 'LGS' && (
        <div className="kv a" style={{ ['--d' as string]: 1, alignItems: 'center' }} data-testid="sinav-baglami">
          <h2 className="sec">{dsq.title}</h2>
          {dsq.kind === 'YKS' && <Seg label="YKS oturumu" value={dsq.fam} onChange={dsq.setFam} options={[['TYT', 'TYT'], ['AYT', 'AYT']] as const} />}
        </div>
      )}
      {subs.length > 0 && (
        <div className="a" style={{ ['--d' as string]: 1, overflowX: 'auto', alignSelf: 'flex-start', maxWidth: '100%' }}>
          <Seg label="Ders" value={sub} onChange={setSub} options={subs.map((s) => [s.code, s.short] as const)} />
        </div>
      )}
      <DenemeSecici exams={hepsi} s={secim} />
      <section className="card a" style={{ ['--d' as string]: 2, padding: '16px 20px', display: 'flex', gap: 26, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div className="m" style={{ fontSize: 13 }}>
            Ortalama net{L ? ` · ${kapsamAd}` : ''}
          </div>
          <div className="big">
            {avg != null ? fmt(avg) : '—'}
            <span className="m" style={{ fontSize: 16 }}>
              {' '}
              / {sd.q}
            </span>
          </div>
          {egilim !== null && Math.abs(egilim) >= 0.05 && (
            <div style={{ fontSize: 13, fontWeight: 600, color: egilim > 0 ? 'var(--primary)' : 'var(--signal)' }} data-testid="net-egilim">
              {egilim > 0 ? '↑' : '↓'} ilk denemeden sona {fmt(Math.abs(egilim))} net {egilim > 0 ? 'yükseldi' : 'düştü'}
            </div>
          )}
        </div>
        <div>
          <div className="m" style={{ fontSize: 13 }}>
            Öğrenci
          </div>
          <div className="big">{inClass.length}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="m" style={{ fontSize: 13 }}>
            En zor konu
          </div>
          <div className="enzor" title={worst[0]?.outcome.title}>
            {worst[0] ? (
              <>
                <b>{kisaKonu(worst[0].outcome)}</b> <span className="chip down">↓ %{worst[0].toplam.p} doğru</span>
              </>
            ) : (
              '—'
            )}
          </div>
        </div>
      </section>

      <section className="card a" style={{ ['--d' as string]: 3, padding: 20, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
        {rows.length ? (
          <>
            <div className="kv" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="sec">Konu doğru oranları · {sd.ad}</h2>
              <div className="segm" role="group" aria-label="Konu sırası">
                <button type="button" aria-pressed={sira === 'zayif'} onClick={() => setSira('zayif')}>
                  Zayıftan güçlüye
                </button>
                <button type="button" aria-pressed={sira === 'mufredat'} onClick={() => setSira('mufredat')}>
                  Müfredat sırası
                </button>
              </div>
            </div>
            <div className="heat-kap" role="table" aria-label={`${cls} ${sd.ad} konu doğru oranları`}>
              <div className="heat egilimli" role="row" style={{ ['--n' as string]: ex.length, fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
                <span role="columnheader" className="heat-ilk">
                  KONU
                </span>
                {ex.map((e, i) => (
                  <span
                    key={e.id}
                    role="columnheader"
                    className="heat-bas"
                    title={`${e.name} · ${trD(e.exam_date)} · ${netler[i]?.giren ?? 0}/${inClass.length} öğrenci girdi`}
                    data-testid="heat-deneme"
                  >
                    <span className="heat-ad">{denemeKisaAd(e)}</span>
                    <span className="mono" style={{ display: 'block', fontWeight: 500 }}>
                      {netler[i]?.ort == null ? 'net —' : `${fmt(netler[i]!.ort!)} net`}
                    </span>
                  </span>
                ))}
                <span role="columnheader" style={{ textAlign: 'center' }}>
                  Eğilim
                </span>
              </div>
              {sirali.map((r, ri) => {
                const olc = r.cells.flatMap((c) => (c.p === null ? [] : [c.p]))
                const fark = olc.length > 1 ? olc.at(-1)! - olc[0]! : null
                return (
                  <div key={r.outcome.code} className="heat egilimli" role="row" style={{ ['--n' as string]: ex.length, marginTop: 6 }}>
                    <div className="heat-ilk" role="rowheader">
                      <button type="button" className="heat-konu" onClick={() => setKonu(r)} title={`${r.outcome.title} · yanlış yapan öğrenciler`} data-testid="heat-konu">
                        <span className="mono m" style={{ fontSize: 11, display: 'block' }}>
                          {outcomeCode(r.outcome)}
                        </span>
                        <span className="heat-ad">{kisaKonu(r.outcome)}</span>
                      </button>
                    </div>
                    {r.cells.map((c, ci) => (
                      <span key={ci} role="cell" className="c pp" style={{ ['--d' as string]: ri * 5 + ci, ...heatStyle(c.p) }}>
                        {c.p === null ? '—' : `%${c.p}`}
                      </span>
                    ))}
                    <span role="cell" style={{ textAlign: 'center' }}>
                      {fark === null ? (
                        <span className="m" style={{ fontSize: 12 }}>
                          {olc.length ? 'tek ölçüm' : '—'}
                        </span>
                      ) : fark === 0 ? (
                        <Cip>0</Cip>
                      ) : (
                        <Cip tur={fark > 0 ? 'yukselis' : 'dusus'} aria-label={`İlk ölçümden son ölçüme ${Math.abs(fark)} puan ${fark > 0 ? 'yükseldi' : 'düştü'}`}>
                          {Math.abs(fark)}
                        </Cip>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <div className="empty">{ex.length ? 'Bu ders için güvenilir konu bilgisi olan deneme yok.' : dsq.kind === 'YKS' ? `Bu şubede yayınlanmış ${dsq.fam} denemesi yok.` : 'Bu şubede yayınlanmış deneme yok.'}</div>
        )}
        <div className="legend" style={{ marginTop: 8 }}>
          <span>Doğru oranı</span>
          <i style={{ background: 'var(--heat-1)' }} />
          0–39
          <i style={{ background: 'var(--heat-2)' }} />
          40–59
          <i style={{ background: 'var(--heat-3)' }} />
          60–79
          <i style={{ background: 'var(--heat-4)' }} />
          80+
          <i style={{ border: '1px dashed var(--line-strong)' }} />
          konu okunamadı
        </div>
      </section>

      <Dropdown
        title="En çok zorlanılan 3 konu"
        sub={worst.map((w) => w.outcome.title).join(' · ') || 'Veri yok'}
        icon={<span style={{ color: 'var(--signal)', display: 'inline-flex' }}><Icon name="flag" size={22} /></span>}
        delay={4}
        defaultOpen
      >
        {worst.map((w) => (
          <button key={w.outcome.code} className="srow" style={{ border: '1px solid var(--line)', borderRadius: 12 }} onClick={() => setKonu(w)} data-testid="hard-topic">
            <span className="mono" style={{ fontSize: 20, width: 56, color: 'var(--signal)' }}>
              %{w.toplam.p}
            </span>
            <span style={{ flex: 1 }}>
              <b style={{ display: 'block' }}>{w.outcome.title}</b>
              <span className="m" style={{ fontSize: 13 }}>
                {w.toplam.wrong.length} öğrenci {tek ? `${L?.name}'${bulunmaEki(L?.name ?? '')}` : `seçili ${ex.length} denemede`} yanlış yaptı · listeyi gör
              </span>
            </span>
            <Icon name="right" size={18} stroke={2} />
          </button>
        ))}
        {kademe && worst.length > 0 && (
          <button className="btn pri" style={{ alignSelf: 'flex-start' }} onClick={() => setEtut({ secili: worst.map((w) => w.outcome.code), son: Math.max(1, ex.length) })}>
            <Icon name="cal" size={18} />
            Etüt planla
          </button>
        )}
        {talepAcik && worst.length > 0 && (
          <button className={`btn${kademe ? '' : ' pri'}`} style={{ alignSelf: 'flex-start' }} onClick={() => setTalep(worst.map((w) => w.outcome.code))}>
            <Icon name="cal" size={18} />
            Etüt talep et
          </button>
        )}
      </Dropdown>

      {etutKademe && (
        <Dropdown title="Planlanan etütler" sub={et.length ? `${et.length} etüt` : 'Etüt yok'} icon={<Icon name="cal" size={22} />} delay={5}>
          {et.length ? (
            et.map((x) => (
              <div className="kv" key={x.hucre_id} data-testid="etut-row">
                <span>
                  <b>
                    {trDW(x.tarih)} · {x.ders}. ders{x.saat ? ` (${x.saat.bas}–${x.saat.bit})` : ''}
                  </b>
                  <span className="m" style={{ display: 'block', fontSize: 13 }}>
                    {[x.konu, x.teacher_name, `${x.ogrenciler.length} öğrenci`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={`chip ${x.durum === 'yayinda' ? 'up' : 'n'}`}>{x.durum === 'yayinda' ? 'Yayında' : 'Taslak'}</span>
              </div>
            ))
          ) : (
            <span className="m">
              Bu sınıfın yaklaşan etüdü yok. Konu satırına tıklayıp yanlış yapan öğrenciler için {scoped ? 'etüt talep edebilirsin' : 'etüt planlayabilirsin'}.
            </span>
          )}
        </Dropdown>
      )}

      {konu && (
        <KonuStudents
          ds={ds}
          row={konu}
          cls={cls}
          examName={kapsamAd}
          wrong={konuToplam(konu).wrong}
          onClose={() => setKonu(null)}
          onEtut={
            kademe
              ? () => (setEtut({ secili: [konu.outcome.code], son: Math.max(1, ex.length) }), setKonu(null))
              : talepAcik
                ? () => (setTalep([konu.outcome.code]), setKonu(null))
                : undefined
          }
          etutMetni={scoped ? 'Bu öğrenciler için etüt talep et' : 'Bu öğrencilere etüt planla'}
        />
      )}
      {talep && talepAcik && (
        <EtutTalep
          baslik={`${cls} · ${sd.ad} · ${kapsamAd}`}
          dersAdi={sd.ad}
          konular={[...rows].sort((a, b) => (a.toplam.p ?? 101) - (b.toplam.p ?? 101)).map((r) => ({ code: r.outcome.code, title: r.outcome.title, wrong: r.toplam.wrong }))}
          secili={talep}
          ogrenciAdi={ogrAdi}
          onClose={() => setTalep(null)}
        />
      )}
      {etut && kademe && (
        <GrupEtut
          baslik={`${cls} · ${sd.ad}`}
          kademe={kademe}
          dersAdi={sd.ad}
          classId={all.find((c) => c.name === cls)?.id}
          konular={konuKaynak}
          secili={etut.secili}
          son={etut.son}
          denemeler={ex.map((e) => e.name)}
          ogrenciAdi={ogrAdi}
          onClose={() => setEtut(null)}
        />
      )}
    </>
  )
}

function KonuStudents({
  ds,
  row,
  cls,
  examName,
  wrong,
  onClose,
  onEtut,
  etutMetni,
}: {
  ds: Dataset
  row: HeatRow
  cls: string
  examName: string
  wrong: string[]
  onClose: () => void
  onEtut?: () => void
  etutMetni: string
}) {
  const nav = useNavigate()
  const students = useStudents()
  return (
    <Modal
      title={row.outcome.title}
      sub={`${cls} · ${examName} · ${wrong.length} öğrenci yanlış yaptı`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Kapat
          </button>
          {onEtut && wrong.length > 0 && (
            <button className="btn pri" onClick={onEtut}>
              <Icon name="cal" size={16} /> {etutMetni}
            </button>
          )}
        </>
      }
    >
      <div style={{ margin: '-18px -22px' }}>
        {wrong.length ? (
          wrong.map((sid) => {
            const s = students.data?.find((x) => x.id === sid)
            const rp = repeats(ds, sid).find((r) => r.outcome.code === row.outcome.code)
            return (
              <button key={sid} className="srow" onClick={() => nav(`/ogrenciler/${sid}?sekme=konular`)} data-testid="konu-student">
                <span className="av s">{s ? initials(s.full_name) : ''}</span>
                <span style={{ flex: 1 }}>
                  <b style={{ display: 'block' }}>{s?.full_name}</b>
                  <span className="m" style={{ fontSize: 13 }}>
                    {rp ? `${rp.count} denemede yanlış` : 'Yanlış yaptı'}
                  </span>
                </span>
                {rp && rp.count >= 2 && <span className="chip n">Tekrar · {rp.count}</span>}
                <Icon name="right" size={18} stroke={2} />
              </button>
            )
          })
        ) : (
          <div className="empty" style={{ margin: 16 }}>
            Kimse yanlış yapmadı.
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Şube seçici (S29): açılır liste; şube sayısı artınca (kurs, 5–12, mezun) taşmaz. */
function ClassPicker({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <label className="field" htmlFor="clsPick" style={{ minWidth: 140 }}>
      <span className="label">Şube</span>
      <select id="clsPick" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  )
}
