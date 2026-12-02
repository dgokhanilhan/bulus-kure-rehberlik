// Yönetim → Bursluluk → sınav sekmeleri (0111): salonlar ve otomatik dağıtım (kapı listesi, gözetmen çizelgesi),
// sınav günü girişi, sonuçlar (elle, CSV, PDF okuma; burs baremi; yayımla), kayıt takibi, rapor, paylaşım (bağlantı, karekod, metin).
// Yazmalar sunucuda yetki denetimli fonksiyonlarla (sch_assign_halls, sch_checkin, sch_save_results) ya da RLS'li tablolara.
import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useStudents } from '@/lib/data'
import { fold, trD } from '@/lib/format'
import { Icon } from '@/components/Icon'
import { useToast } from '@/components/Toast'
import { matchStudent, type RosterStudent } from '@/lib/isim'
import {
  FOLLOWUP,
  assignHalls,
  baremRate,
  codeKey,
  csvHucre,
  dosyaAdi,
  heardLabel,
  indir,
  pageUrl,
  parseResultsCsv,
  phoneIntl,
  qrPng,
  reminderText,
  shareText,
  trackUrl,
  waLink,
  type Followup,
  type Hall,
} from '@/lib/bursluluk'
import type { Org } from '@/lib/burslulukPdf'
import { GirisKutusu } from './BurslulukGiris'
import { sessionLabel, type Session } from './BurslulukSeans'
import type { App, Exam } from './BurslulukAdmin'

const ACTIVE = (a: App) => a.status === 'bekliyor' || a.status === 'onaylandi'
const errText = (e: { message?: string } | null) => (e ? (/row-level security/i.test(e.message ?? '') ? 'Bu işlem için yönetici yetkisi gerekir.' : (e.message ?? 'Kaydedilemedi.')) : null)

// ---------------------------------------------------------------- Salonlar
export function SalonPanel({ e, apps, sessions, org }: { e: Exam; apps: App[]; sessions: Session[]; org: Org }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [drafts, setDrafts] = useState<Record<string, Hall[]>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['sch_sessions', e.id] })
    qc.invalidateQueries({ queryKey: ['sch_apps', e.id] })
  }
  const hallsOf = (s: Session) => drafts[s.id] ?? s.halls ?? []
  const setHalls = (s: Session, h: Hall[]) => setDrafts((x) => ({ ...x, [s.id]: h }))

  async function save(s: Session) {
    const h = hallsOf(s)
      .map((x) => ({
        name: x.name.trim(),
        capacity: Math.min(500, Math.max(0, Math.round(Number(x.capacity) || 0))),
        ...(x.proctor?.trim() ? { proctor: x.proctor.trim().slice(0, 80) } : {}),
        ...(x.note?.trim() ? { note: x.note.trim().slice(0, 120) } : {}),
      }))
      .filter((x) => x.name)
    if (new Set(h.map((x) => x.name)).size !== h.length) return toast('Aynı adlı iki salon olamaz.', 'warn')
    if (h.some((x) => x.name.length > 60)) return toast('Salon adı en fazla 60 karakter.', 'warn')
    const { error } = await supabase.from('scholarship_sessions').update({ halls: h }).eq('id', s.id)
    if (error) return toast(errText(error)!, 'warn')
    setDrafts((x) => {
      const y = { ...x }
      delete y[s.id]
      return y
    })
    toast('Salonlar kaydedildi')
    refresh()
  }
  async function distribute(s: Session, keep: boolean) {
    const list = apps.filter((a) => a.session_id === s.id && ACTIVE(a))
    let plan: { id: string; hall: string }[]
    try {
      plan = assignHalls(list, s.halls ?? [], keep)
    } catch (x) {
      return toast((x as Error).message, 'warn')
    }
    setBusy(s.id)
    const { error, data } = await supabase.rpc('sch_assign_halls', { p_session: s.id, p_rows: plan })
    setBusy(null)
    if (error) return toast(errText(error)!, 'warn')
    toast(`${data} öğrenci salonlara dağıtıldı`)
    refresh()
  }
  async function doorLists(s: Session) {
    const { kapiListesiPdf } = await import('@/lib/burslulukPdf')
    const list = apps.filter((a) => a.session_id === s.id && ACTIVE(a))
    const tr = new Intl.Collator('tr')
    const halls = (s.halls ?? []).map((h) => ({
      name: h.name,
      proctor: h.proctor ?? null,
      capacity: h.capacity,
      rows: list
        .filter((a) => a.hall === h.name)
        .sort((a, b) => tr.compare(a.student_name, b.student_name))
        .map((a) => ({ name: a.student_name, grade: a.grade, code: a.tracking_code ?? a.code, school: a.current_school })),
    }))
    const none = list.filter((a) => !a.hall || !(s.halls ?? []).some((h) => h.name === a.hall))
    if (none.length) halls.push({ name: 'Salonu atanmamış', proctor: null, capacity: 0, rows: none.map((a) => ({ name: a.student_name, grade: a.grade, code: a.tracking_code ?? a.code, school: a.current_school })) })
    if (!halls.length) return toast('Bu seansta salon yok.', 'warn')
    indir(await kapiListesiPdf({ org, exam: e.name, session: sessionLabel(s), halls }), `kapi-listesi-${dosyaAdi(sessionLabel(s))}.pdf`)
  }
  async function proctors() {
    const { gozetmenCizelgesiPdf } = await import('@/lib/burslulukPdf')
    const data = sessions
      .filter((s) => (s.halls ?? []).length)
      .map((s) => ({
        label: sessionLabel(s),
        halls: (s.halls ?? []).map((h) => ({ name: h.name, capacity: h.capacity, proctor: h.proctor ?? null, count: apps.filter((a) => a.session_id === s.id && ACTIVE(a) && a.hall === h.name).length })),
      }))
    if (!data.length) return toast('Önce salon ekle.', 'warn')
    indir(await gozetmenCizelgesiPdf({ org, exam: e.name, sessions: data }), `gozetmen-cizelgesi-${dosyaAdi(e.name)}.pdf`)
  }

  if (!sessions.length) return <div className="empty a">Önce "Başvurular" sekmesinden seans ekle.</div>
  return (
    <>
      <div className="btns a">
        <button className="btn" onClick={proctors}>
          <Icon name="doc" size={16} /> Gözetmen çizelgesi (PDF)
        </button>
        <span className="m" style={{ fontSize: 13 }}>
          Dağıtım sınıf seviyesi ve ada göre sırayla yapılır; kapasite yetmezse kimse dağıtılmaz.
        </span>
      </div>
      {sessions.map((s) => {
        const h = hallsOf(s)
        const n = apps.filter((a) => a.session_id === s.id && ACTIVE(a)).length
        const placed = apps.filter((a) => a.session_id === s.id && ACTIVE(a) && a.hall && (s.halls ?? []).some((x) => x.name === a.hall)).length
        const cap = (s.halls ?? []).reduce((t, x) => t + (x.capacity || 0), 0)
        const dirty = !!drafts[s.id]
        return (
          <section key={s.id} className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label={`${sessionLabel(s)} salonları`}>
            <div className="kv" style={{ flexWrap: 'wrap' }}>
              <b>{sessionLabel(s)}</b>
              <span className={`chip ${cap >= n ? 'up' : 'down'}`}>
                {n} öğrenci · {cap} yer · {placed} yerleşti
              </span>
            </div>
            {h.map((x, i) => (
              <div key={i} className="btns" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <label className="field" style={{ flex: 2, minWidth: 120 }}>
                  <input aria-label={`Salon ${i + 1} adı`} placeholder="Salon adı (ör. A-101)" value={x.name} maxLength={60} onChange={(ev) => setHalls(s, h.map((y, j) => (j === i ? { ...y, name: ev.target.value } : y)))} />
                </label>
                <label className="field" style={{ width: 90 }}>
                  <input aria-label={`Salon ${i + 1} kapasite`} type="number" min={0} max={500} value={x.capacity} onChange={(ev) => setHalls(s, h.map((y, j) => (j === i ? { ...y, capacity: Number(ev.target.value) } : y)))} />
                </label>
                <label className="field" style={{ flex: 2, minWidth: 120 }}>
                  <input aria-label={`Salon ${i + 1} gözetmen`} placeholder="Gözetmen (isteğe bağlı)" value={x.proctor ?? ''} maxLength={80} onChange={(ev) => setHalls(s, h.map((y, j) => (j === i ? { ...y, proctor: ev.target.value } : y)))} />
                </label>
                <label className="field" style={{ flex: 3, minWidth: 160 }}>
                  <input aria-label={`Salon ${i + 1} yön tarifi`} placeholder="Yön tarifi (veliye görünür)" title="Ör. 2. kat, sağ koridor" value={x.note ?? ''} maxLength={120} onChange={(ev) => setHalls(s, h.map((y, j) => (j === i ? { ...y, note: ev.target.value } : y)))} />
                </label>
                <button className="btn sm" aria-label={`Salon ${i + 1} kaldır`} onClick={() => setHalls(s, h.filter((_, j) => j !== i))}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
            ))}
            <div className="btns">
              <button className="btn sm" onClick={() => setHalls(s, [...h, { name: '', capacity: 20 }])}>
                <Icon name="plus" size={15} /> Salon ekle
              </button>
              {dirty && (
                <button className="btn sm pri" onClick={() => save(s)}>
                  Salonları kaydet
                </button>
              )}
              {!dirty && (s.halls ?? []).length > 0 && (
                <>
                  <button className="btn sm pri" disabled={busy === s.id || !n} onClick={() => distribute(s, placed > 0)}>
                    {busy === s.id && <span className="spinner" aria-hidden="true" />} {placed > 0 ? 'Yeni gelenleri dağıt' : 'Salonlara dağıt'}
                  </button>
                  {placed > 0 && (
                    <button className="btn sm" disabled={busy === s.id} onClick={() => distribute(s, false)}>
                      Baştan dağıt
                    </button>
                  )}
                  <button className="btn sm" onClick={() => doorLists(s)} disabled={!n}>
                    <Icon name="doc" size={15} /> Kapı listeleri (PDF)
                  </button>
                </>
              )}
            </div>
          </section>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------- Sınav günü
export function GunPanel({ e, apps, sessions }: { e: Exam; apps: App[]; sessions: Session[] }) {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['sch_apps', e.id] })
  const act = apps.filter(ACTIVE)
  const needle = fold(q)
  const waiting = act.filter((a) => !a.checked_in_at && (!needle || fold(`${a.student_name} ${a.tracking_code ?? ''}`).includes(needle)))
  return (
    <>
      <div className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 14 }}>
          Görevliler giriş belgesindeki karekodu telefonla okutur (okulun öğretmen ya da yönetici hesabıyla giriş yapılmış olmalı). Karekod okunamazsa takip kodunu buraya yaz.
        </span>
        <div className="btns">
          {sessions.map((s) => {
            const all = act.filter((a) => a.session_id === s.id)
            const inn = all.filter((a) => a.checked_in_at).length
            return (
              <span key={s.id} className="chip n">
                {sessionLabel(s)}: {inn} / {all.length} geldi
              </span>
            )
          })}
        </div>
      </div>
      <GirisKutusu onDone={refresh} />
      <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }} aria-label="Henüz gelmeyenler">
        <div className="kv" style={{ flexWrap: 'wrap' }}>
          <b>Henüz gelmeyenler ({act.filter((a) => !a.checked_in_at).length})</b>
          <label className="field" style={{ minWidth: 200 }}>
            <input aria-label="Gelmeyenlerde ara" placeholder="Ad ya da kod" value={q} onChange={(ev) => setQ(ev.target.value)} />
          </label>
        </div>
        {waiting.slice(0, 200).map((a) => (
          <div key={a.id} className="kv" style={{ borderTop: '1px solid var(--line)', paddingTop: 6 }}>
            <span style={{ fontSize: 14 }}>
              {a.student_name} · {a.grade}. sınıf{a.hall ? ` · ${a.hall}` : ''} <span className="m mono">{a.tracking_code}</span>
            </span>
            <button
              className="btn sm"
              onClick={async () => {
                await supabase.rpc('sch_checkin', { p_code: a.tracking_code })
                refresh()
              }}
            >
              Geldi
            </button>
          </div>
        ))}
        {!waiting.length && <span className="m">Bekleyen yok.</span>}
      </section>
    </>
  )
}

// ---------------------------------------------------------------- Sonuçlar
type Draft = { score: string; correct: string; wrong: string; blank: string; manual: boolean; rate: string }
const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

export function SonucPanel({ e, apps }: { e: Exam; apps: App[] }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [d, setD] = useState<Record<string, Draft>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [unmatched, setUnmatched] = useState<{ name: string; score: number | null; candidates: string[] }[]>([])
  const csv = useRef<HTMLInputElement>(null)
  const pdfIn = useRef<HTMLInputElement>(null)
  const rows = apps.filter(ACTIVE)
  const needle = fold(q)
  const shown = rows.filter((a) => !needle || fold(`${a.student_name} ${a.tracking_code ?? ''}`).includes(needle))
  const draftOf = (a: App): Draft =>
    d[a.id] ?? { score: a.score?.toString() ?? '', correct: a.correct?.toString() ?? '', wrong: a.wrong?.toString() ?? '', blank: a.blank?.toString() ?? '', manual: a.rate_manual, rate: a.rate?.toString() ?? '' }
  const put = (a: App, p: Partial<Draft>) => setD((x) => ({ ...x, [a.id]: { ...draftOf(a), ...p } }))
  const preview = (a: App, x: Draft) => (x.manual ? numOrNull(x.rate) : baremRate(e.barem ?? [], e.base_rate, numOrNull(x.score), !!a.checked_in_at || x.score.trim() !== ''))
  const changed = Object.keys(d).length

  async function save() {
    const list = Object.entries(d).map(([id, x]) => ({ id, score: numOrNull(x.score), correct: numOrNull(x.correct), wrong: numOrNull(x.wrong), blank: numOrNull(x.blank), rate_manual: x.manual, rate: x.manual ? numOrNull(x.rate) : null }))
    if (list.some((r) => [r.score, r.correct, r.wrong, r.blank, r.rate].some((v) => v != null && !Number.isFinite(v)))) return toast('Sayı olmayan bir değer var.', 'warn')
    setBusy('save')
    const { error, data } = await supabase.rpc('sch_save_results', { p_exam: e.id, p_rows: list })
    setBusy(null)
    if (error) return toast(errText(error)!, 'warn')
    setD({})
    toast(`${data} sonuç kaydedildi`)
    qc.invalidateQueries({ queryKey: ['sch_apps', e.id] })
  }
  async function publish() {
    const { error } = await supabase.from('scholarship_exams').update({ results_published: !e.results_published }).eq('id', e.id)
    if (error) return toast(errText(error)!, 'warn')
    toast(e.results_published ? 'Sonuçlar yayından kaldırıldı' : 'Sonuçlar yayımlandı; veliler takip koduyla görebilir')
    qc.invalidateQueries({ queryKey: ['sch_exams'] })
  }
  async function readCsv(f: File) {
    const { rows: rs, skipped } = parseResultsCsv(await f.text())
    const byKey = new Map(rows.map((a) => [codeKey(a.tracking_code ?? ''), a]))
    let n = 0
    const miss: string[] = []
    const next = { ...d }
    for (const r of rs) {
      const a = byKey.get(codeKey(r.code))
      if (!a) {
        miss.push(r.code)
        continue
      }
      const s = (v: number | null) => (v == null ? '' : String(v))
      next[a.id] = { ...draftOf(a), score: s(r.score), correct: s(r.correct), wrong: s(r.wrong), blank: s(r.blank) }
      n++
    }
    setD(next)
    toast(`${n} satır eşleşti${miss.length ? `, ${miss.length} kod bulunamadı` : ''}${skipped ? `, ${skipped} satır kodsuz` : ''}. Kontrol edip "Sonuçları kaydet"e bas.`, miss.length ? 'warn' : 'doc')
  }
  async function readPdf(f: File) {
    setBusy('pdf')
    try {
      const { readGeneralFile } = await import('@/lib/genelEngine')
      const pack = await readGeneralFile(f)
      if (!pack.records.length) return toast('PDF’te öğrenci sonucu okunamadı. Sonuçları CSV ile yükleyebilirsin.', 'warn')
      const roster: RosterStudent[] = rows.map((a) => ({ id: a.id, full_name: a.student_name, class_name: String(a.grade), school_no: null }))
      const next = { ...d }
      const miss: typeof unmatched = []
      let n = 0
      for (const r of pack.records) {
        const name = r.student.name ?? ''
        const m = name ? matchStudent({ name }, roster) : { kind: 'unknown' as const, candidates: [] }
        const sum = (k: 'd' | 'y' | 'b') => (r.sections.length ? String(r.sections.reduce((t, s) => t + s[k], 0)) : '')
        if (m.kind === 'unknown') {
          miss.push({ name: name || `Sayfa ${r.page}`, score: r.score, candidates: m.candidates })
          continue
        }
        const a = rows.find((x) => x.id === m.id)!
        next[a.id] = { ...draftOf(a), score: r.score == null ? '' : String(r.score), correct: sum('d'), wrong: sum('y'), blank: sum('b') }
        n++
      }
      setD(next)
      setUnmatched(miss)
      toast(`${n} öğrenci eşleşti${miss.length ? `; ${miss.length} kişi eşleşmedi (aşağıda)` : ''}. Kontrol edip kaydet.`, miss.length ? 'warn' : 'doc')
    } catch (x) {
      toast((x as Error).message || 'PDF okunamadı.', 'warn')
    } finally {
      setBusy(null)
    }
  }
  const withRate = rows.filter((a) => a.rate).length
  return (
    <>
      <div className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="kv" style={{ flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14 }}>
            Baremde oran: {(e.barem ?? []).length ? (e.barem ?? []).map((b) => `${b.min}+ → %${b.rate}`).join(' · ') : 'tanımlı değil'}
            {e.base_rate ? ` · sınava giren herkese en az %${e.base_rate}` : ''} · {withRate} öğrenciye burs
          </span>
          <button className={`btn ${e.results_published ? '' : 'pri'}`} role="switch" aria-checked={e.results_published} onClick={publish}>
            {e.results_published ? 'Sonuçlar yayında · kaldır' : 'Sonuçları yayımla'}
          </button>
        </div>
        <span className="m" style={{ fontSize: 13 }}>
          {e.results_published
            ? e.result_date
              ? `Veliler ${trD(e.result_date)} tarihinden itibaren takip koduyla sonucu ve sonuç belgesini görür.`
              : 'Veliler takip koduyla sonucu ve sonuç belgesini görüyor.'
            : 'Yayımlanana kadar sonuçları yalnız yönetim görür. Barem ve taban oran sınav ayarlarından değişir; değişince oranlar yeniden hesaplanır.'}
        </span>
        <div className="btns">
          <input ref={csv} type="file" accept=".csv,.txt,text/csv" hidden onChange={(ev) => ev.target.files?.[0] && readCsv(ev.target.files[0]).finally(() => (ev.target.value = ''))} />
          <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={(ev) => ev.target.files?.[0] && readPdf(ev.target.files[0]).finally(() => (ev.target.value = ''))} />
          <button className="btn sm" onClick={() => csv.current?.click()}>
            <Icon name="doc" size={15} /> CSV yükle
          </button>
          <button className="btn sm" onClick={() => pdfIn.current?.click()} disabled={busy === 'pdf'}>
            {busy === 'pdf' ? <span className="spinner" aria-hidden="true" /> : <Icon name="doc" size={15} />} Sonuç PDF’ini oku
          </button>
          <span className="m" style={{ fontSize: 12 }}>
            CSV sütunları: takip kodu; puan; doğru; yanlış; boş
          </span>
        </div>
      </div>
      {unmatched.length > 0 && (
        <section className="card a" style={{ padding: 14 }} aria-label="Eşleşmeyenler">
          <b>PDF’te eşleşmeyenler — elle gir</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 14 }}>
            {unmatched.map((u, i) => (
              <li key={i}>
                {u.name}
                {u.score != null ? ` · ${u.score} puan` : ''}
                {u.candidates.length ? ` · olası: ${u.candidates.map((c) => rows.find((a) => a.id === c)?.student_name).filter(Boolean).join(', ')}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="kv a" style={{ flexWrap: 'wrap' }}>
        <label className="field" style={{ minWidth: 220 }}>
          <input aria-label="Sonuçlarda ara" placeholder="Ad ya da kod" value={q} onChange={(ev) => setQ(ev.target.value)} />
        </label>
        <button className="btn pri" onClick={save} disabled={!changed || busy === 'save'}>
          {busy === 'save' && <span className="spinner" aria-hidden="true" />} Sonuçları kaydet{changed ? ` (${changed})` : ''}
        </button>
      </div>
      <section className="card a" style={{ overflow: 'hidden' }} aria-label="Sonuç listesi">
        <div className="tbl">
          <table>
            <thead>
              <tr>
                <th>Öğrenci</th>
                <th>Puan</th>
                <th>D / Y / B</th>
                <th>Burs</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => {
                const x = draftOf(a)
                const r = preview(a, x)
                return (
                  <tr key={a.id} data-testid="result-row" style={d[a.id] ? { background: 'var(--soft, rgba(0,0,0,.03))' } : undefined}>
                    <td>
                      <b>{a.student_name}</b>
                      <span className="m" style={{ display: 'block', fontSize: 12 }}>
                        {a.grade}. sınıf · <span className="mono">{a.tracking_code}</span>
                        {a.checked_in_at ? ' · geldi' : ''}
                      </span>
                    </td>
                    <td>
                      <label className="field" style={{ width: 96 }}>
                        <input aria-label={`${a.student_name} puan`} inputMode="decimal" value={x.score} onChange={(ev) => put(a, { score: ev.target.value })} />
                      </label>
                    </td>
                    <td>
                      <div className="btns" style={{ flexWrap: 'nowrap' }}>
                        {(['correct', 'wrong', 'blank'] as const).map((k) => (
                          <label key={k} className="field" style={{ width: 58 }}>
                            <input aria-label={`${a.student_name} ${k === 'correct' ? 'doğru' : k === 'wrong' ? 'yanlış' : 'boş'}`} inputMode="numeric" value={x[k]} onChange={(ev) => put(a, { [k]: ev.target.value })} />
                          </label>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="btns" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                        {x.manual ? (
                          <label className="field" style={{ width: 70 }}>
                            <input aria-label={`${a.student_name} burs oranı`} inputMode="numeric" value={x.rate} onChange={(ev) => put(a, { rate: ev.target.value })} />
                          </label>
                        ) : (
                          <b style={{ minWidth: 44 }}>{r ? `%${r}` : '—'}</b>
                        )}
                        <button className="btn sm ghost" onClick={() => put(a, { manual: !x.manual, rate: x.manual ? '' : String(r ?? '') })}>
                          {x.manual ? 'Baremden' : 'Elle'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!shown.length && (
          <div className="empty" style={{ margin: 16 }}>
            Sonuç girilecek başvuru yok.
          </div>
        )}
      </section>
    </>
  )
}

// ---------------------------------------------------------------- Kayıt takibi
export function TakipPanel({ e, apps, org }: { e: Exam; apps: App[]; org: Org }) {
  const qc = useQueryClient()
  const toast = useToast()
  const own = !e.org_name
  const students = useStudents(own)
  const [f, setF] = useState<'all' | 'none' | Followup>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const list = apps.filter((a) => ACTIVE(a) && (a.checked_in_at || a.score != null || a.followup))
  const rows = list.filter((a) => f === 'all' || (f === 'none' ? !a.followup : a.followup === f))
  const refresh = () => qc.invalidateQueries({ queryKey: ['sch_apps', e.id] })
  async function upd(a: App, p: Partial<App>) {
    const { error } = await supabase.from('scholarship_applications').update(p).eq('id', a.id)
    if (error) return toast(errText(error)!, 'warn')
    refresh()
  }
  const msg = (a: App) =>
    a.rate
      ? `Sayın ${a.parent_name}, ${a.student_name} ${e.name} sonucunda %${a.rate} burs kazandı. Tebrik ederiz!${e.enroll_until ? ` Burstan yararlanmak için ${trD(e.enroll_until)} tarihine kadar kayıt yaptırmanız gerekir.` : ''} Sonuç belgesi: ${trackUrl(window.location.origin, e.page_slug, a.tracking_code ?? '')} · ${org.name}${org.phone ? ` · ${org.phone}` : ''}`
      : `Sayın ${a.parent_name}, ${a.student_name} ${e.name} sınavına katıldığı için teşekkür ederiz. Sonuç: ${trackUrl(window.location.origin, e.page_slug, a.tracking_code ?? '')} · ${org.name}${org.phone ? ` · ${org.phone}` : ''}`
  function exportList() {
    const head = ['Öğrenci', 'Sınıf', 'Okulu', 'Veli', 'Telefon', 'E-posta', 'Puan', 'Burs', 'Takip', 'Not', 'Tanıtım izni', 'Nereden duydu', 'Takip kodu']
    const lines = rows.map((a) =>
      [a.student_name, a.grade, a.current_school, a.parent_name, a.phone, a.email, a.score, a.rate ? `%${a.rate}` : '', FOLLOWUP.find(([k]) => k === a.followup)?.[1] ?? '', a.followup_note, a.marketing_consent ? 'Evet' : 'Hayır', a.heard_from ? heardLabel(a.heard_from) : '', a.tracking_code]
        .map(csvHucre)
        .join(';'),
    )
    indir(new Blob(['﻿' + [head.join(';'), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }), `kayit-takibi-${dosyaAdi(e.name)}.csv`)
  }
  return (
    <>
      <div className="kv a" style={{ flexWrap: 'wrap' }}>
        <div className="btns" role="group" aria-label="Takip durumu">
          {([['all', 'Hepsi'], ['none', 'Durumsuz'], ...FOLLOWUP] as const).map(([k, l]) => (
            <button key={k} className={`btn sm ${f === k ? 'pri' : ''}`} aria-pressed={f === k} onClick={() => setF(k as typeof f)}>
              {l} ({k === 'all' ? list.length : k === 'none' ? list.filter((a) => !a.followup).length : list.filter((a) => a.followup === k).length})
            </button>
          ))}
        </div>
        <button className="btn" onClick={exportList} disabled={!rows.length}>
          <Icon name="doc" size={16} /> Excel'e aktar ({rows.length})
        </button>
      </div>
      <section className="card a" style={{ overflow: 'hidden' }} aria-label="Kayıt takibi listesi">
        {rows.length ? (
          <div className="tbl">
            <table>
              <thead>
                <tr>
                  <th>Öğrenci</th>
                  <th>Veli</th>
                  <th>Sonuç</th>
                  <th>Takip</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} data-testid="followup-row">
                    <td>
                      <b>{a.student_name}</b>
                      <span className="m" style={{ display: 'block', fontSize: 12 }}>
                        {a.grade}. sınıf{a.current_school ? ` · ${a.current_school}` : ''}
                        {a.marketing_consent ? ' · tanıtım izni var' : ''}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {a.parent_name}
                      <span className="m" style={{ display: 'block', fontSize: 12 }}>
                        <a href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>{a.phone}</a>
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {a.score != null ? `${a.score} puan` : a.checked_in_at ? 'Geldi' : '—'}
                      {a.rate ? (
                        <b style={{ display: 'block' }}>%{a.rate} burs</b>
                      ) : null}
                    </td>
                    <td>
                      <div className="stack" style={{ gap: 6, minWidth: 220 }}>
                        <div className="btns" style={{ flexWrap: 'nowrap' }}>
                          <label className="field" style={{ flex: 1 }}>
                            <select aria-label={`${a.student_name} takip durumu`} value={a.followup ?? ''} onChange={(ev) => upd(a, { followup: (ev.target.value || null) as Followup | null })}>
                              <option value="">Durum seç</option>
                              {FOLLOWUP.map(([k, l]) => (
                                <option key={k} value={k}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          </label>
                          <a className="btn sm" href={waLink(phoneIntl(a.phone), msg(a))} target="_blank" rel="noreferrer" aria-label={`${a.student_name} velisine WhatsApp`}>
                            <Icon name="chat" size={15} />
                          </a>
                        </div>
                        <div className="btns" style={{ flexWrap: 'nowrap' }}>
                          <label className="field" style={{ flex: 1 }}>
                            <input aria-label={`${a.student_name} not`} placeholder="Not" maxLength={300} value={notes[a.id] ?? a.followup_note ?? ''} onChange={(ev) => setNotes((x) => ({ ...x, [a.id]: ev.target.value }))} />
                          </label>
                          {notes[a.id] != null && notes[a.id] !== (a.followup_note ?? '') && (
                            <button
                              className="btn sm pri"
                              onClick={() =>
                                upd(a, { followup_note: notes[a.id]!.trim() || null }).then(() =>
                                  setNotes((x) => {
                                    const y = { ...x }
                                    delete y[a.id]
                                    return y
                                  }),
                                )
                              }
                            >
                              Kaydet
                            </button>
                          )}
                        </div>
                        {own && a.followup === 'kayit' && (
                          <label className="field">
                            <select aria-label={`${a.student_name} okul kaydı`} value={a.enrolled_student_id ?? ''} onChange={(ev) => upd(a, { enrolled_student_id: ev.target.value || null })}>
                              <option value="">Okuldaki öğrenci kaydını bağla</option>
                              {(students.data ?? []).map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.full_name} · {s.class_name}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty" style={{ margin: 16 }}>
            Sınava giren ya da sonucu girilen öğrenci yok. Sonuç girildikçe öğrenciler "Aranacak" olarak buraya düşer.
          </div>
        )}
      </section>
    </>
  )
}

// ---------------------------------------------------------------- Rapor
function Bars({ title, data }: { title: string; data: [string, number][] }) {
  const max = Math.max(1, ...data.map(([, n]) => n))
  return (
    <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }} aria-label={title}>
      <b>{title}</b>
      {data.length ? (
        data.map(([k, n]) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 38%) 1fr 40px', gap: 8, alignItems: 'center', fontSize: 14 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
            <span style={{ height: 10, borderRadius: 5, background: 'var(--primary)', width: `${(n / max) * 100}%`, minWidth: 2 }} />
            <b style={{ textAlign: 'right' }}>{n}</b>
          </div>
        ))
      ) : (
        <span className="m">Veri yok.</span>
      )}
    </section>
  )
}

export function RaporPanel({ e, apps }: { e: Exam; apps: App[] }) {
  const nonCancel = apps.filter((a) => a.status !== 'iptal')
  const act = apps.filter(ACTIVE)
  const funnel: [string, number][] = [
    ['Başvuru', nonCancel.length],
    ['Yedek listede', apps.filter((a) => a.status === 'yedek').length],
    ['İptal / red', apps.filter((a) => a.status === 'iptal' || a.status === 'reddedildi').length],
    ['Sınava giren', act.filter((a) => a.checked_in_at || a.score != null).length],
    ['Sonucu girilen', act.filter((a) => a.score != null).length],
    ['Burs kazanan', act.filter((a) => a.rate).length],
    ['Görüşmeye gelen', act.filter((a) => a.followup === 'gorusme' || a.followup === 'kayit').length],
    ['Kayıt olan', act.filter((a) => a.followup === 'kayit').length],
  ]
  const count = <K extends string | number>(xs: App[], f: (a: App) => K | null) => {
    const m = new Map<K, number>()
    for (const a of xs) {
      const k = f(a)
      if (k != null) m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }
  const byGrade = [...count(nonCancel, (a) => a.grade).entries()].sort((a, b) => a[0] - b[0]).map(([g, n]) => [`${g}. sınıf`, n] as [string, number])
  const heard = [...count(nonCancel, (a) => a.heard_from ?? (e.ask_source ? 'yok' : null)).entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k === 'yok' ? 'Belirtilmedi' : heardLabel(k), n] as [string, number])
  const schools = [...count(nonCancel, (a) => (a.current_school?.trim() ? a.current_school.trim().toLocaleUpperCase('tr') : null)).entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  const consent = nonCancel.filter((a) => a.marketing_consent).length
  const days = [...count(nonCancel, (a) => a.created_at.slice(0, 10)).entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, n]) => [trD(k), n] as [string, number])
  return (
    <>
      <Bars title="Başvurudan kayda" data={funnel} />
      <div className="grid2 a" style={{ alignItems: 'start' }}>
        <Bars title="Sınıf seviyesine göre" data={byGrade} />
        {e.ask_source ? <Bars title="Bizi nereden duydular" data={heard} /> : <Bars title="Günlere göre başvuru" data={days.slice(-14)} />}
      </div>
      <div className="grid2 a" style={{ alignItems: 'start' }}>
        <Bars title="En çok başvuru gelen okullar" data={schools} />
        <section className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }} aria-label="Tanıtım izni">
          <b>Tanıtım izni</b>
          <span style={{ fontSize: 14 }}>{e.marketing_consent ? `${consent} / ${nonCancel.length} veli kampanya ve duyuru bilgilendirmesine izin verdi.` : 'Bu sınavda tanıtım izni sorulmuyor.'}</span>
          <span className="m" style={{ fontSize: 13 }}>
            İzin vermeyen veliye sonuç ve kayıt bilgisi dışında tanıtım mesajı gönderilmemeli. Başvurular sınavdan {e.retention_months} ay sonra (kayıt olanlar hariç) otomatik silinir.
          </span>
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Paylaş
export function PaylasPanel({ e, sessions, org }: { e: Exam; sessions: Session[]; org: Org }) {
  const toast = useToast()
  const url = pageUrl(window.location.origin, e.page_slug)
  const text = useMemo(
    () => shareText({ org: org.name, exam: e.name, grades: e.grades, dates: sessions.length ? sessions.map((s) => s.session_date) : [e.exam_date], url, baseRate: e.base_rate, applyUntil: e.apply_until, phone: org.phone }),
    [org, e, sessions, url],
  )
  const copy = (s: string, m: string) => navigator.clipboard?.writeText(s).then(() => toast(m))
  return (
    <>
      <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Başvuru bağlantısı">
        <b>Başvuru bağlantısı</b>
        <span className="mono" style={{ fontSize: 15, wordBreak: 'break-all' }}>
          {url}
        </span>
        <div className="btns">
          <button className="btn sm" onClick={() => copy(url, 'Bağlantı kopyalandı')}>
            Bağlantıyı kopyala
          </button>
          <button className="btn sm" onClick={async () => indir(await qrPng(url, 1024, org.name), `karekod-${dosyaAdi(e.name)}.png`)}>
            <Icon name="image" size={15} /> Karekod (PNG)
          </button>
          <a className="btn sm" href={url} target="_blank" rel="noreferrer">
            Sayfayı aç
          </a>
        </div>
        <span className="m" style={{ fontSize: 13 }}>
          Karekodu afişe, broşüre ya da Instagram gönderisine koy; okutan veli doğrudan başvuru sayfasına gelir.
          {!e.applications_open || !e.active ? ' Dikkat: başvuru şu an kapalı.' : ''}
        </span>
      </section>
      <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Duyuru metni">
        <b>Duyuru metni (Instagram, WhatsApp)</b>
        <textarea readOnly rows={10} value={text} aria-label="Hazır duyuru metni" style={{ fontSize: 14 }} />
        <div className="btns">
          <button className="btn sm" onClick={() => copy(text, 'Metin kopyalandı')}>
            Metni kopyala
          </button>
          <a className="btn sm" href={waLink(null, text)} target="_blank" rel="noreferrer">
            <Icon name="chat" size={15} /> WhatsApp’ta paylaş
          </a>
        </div>
      </section>
      <section className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }} aria-label="Hatırlatma">
        <b>Sınav günü hatırlatması</b>
        <span style={{ fontSize: 14 }}>
          Başvurular sekmesinde her satırdaki WhatsApp düğmesi veliye seans, salon ve giriş belgesi bağlantısını içeren hazır mesajı açar. Veliler başvuru sonrasında "Takvime ekle" ile 1 gün ve 2 saat önce
          telefon hatırlatması da kurabilir.
        </span>
      </section>
    </>
  )
}

/** Başvurular tablosundaki WhatsApp hatırlatma bağlantısı */
export function reminderLink(e: Exam, a: App, s: Session | undefined, org: Org) {
  const text = reminderText({
    org: org.name,
    student: a.student_name,
    exam: e.name,
    date: s?.session_date ?? e.exam_date,
    start: s?.starts_at ?? e.starts_at ?? '',
    location: s?.location ?? e.location,
    hall: a.hall,
    code: a.tracking_code ?? a.code,
    url: trackUrl(window.location.origin, e.page_slug, a.tracking_code ?? a.code),
  })
  return waLink(phoneIntl(a.phone), text)
}

