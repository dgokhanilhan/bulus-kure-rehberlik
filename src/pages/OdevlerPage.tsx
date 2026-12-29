// Ödevler (Faz B · 0013). Öğretmen: ödev ver, kontrol et (Yaptı / Yapmadı / Eksik / Gelmedi / İzinli + not).
// Veli ve öğrenci: bekleyen / geciken / tamamlanan ödevler. Yetki veritabanında (RLS + fonksiyonlar) zorlanır.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { BosDurum, Dugme, SayfaBasligi } from '@/components/ui'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import {
  HW_TR,
  useAssignments,
  useClasses,
  useCourses,
  useHomework,
  useHomeworkProgress,
  useHomeworkRows,
  usePeople,
  useSettings,
  useStudents,
  useTimetable,
  useMyTeachingClasses,
  type Homework,
  type HwStatus,
} from '@/lib/data'
import { LEVEL_TR, LEVELS } from '@/lib/roles'
import { gen, todayISO, trD, trDW } from '@/lib/format'
import type { ClassRow } from '@/lib/types'
import { Seg } from '@/components/Indicator'
import { Modal } from '@/components/Modal'
import { ConfirmDelete } from '@/components/ConfirmDelete'
import { Icon } from '@/components/Icon'
import { useToast } from '@/components/Toast'
import { AttachmentList, FilePick, PickedFiles } from '@/components/Files'
import { uploadFiles, useAttachments, useFileRules, type Attachment } from '@/lib/files'

const errText = (e: { message?: string } | null) => (e ? (/row-level security/i.test(e.message ?? '') ? 'Bu sınıf ve derse ödev verme yetkin yok.' : (e.message ?? 'Kaydedilemedi.')) : null)
const CHIP: Record<HwStatus, string> = { bekliyor: 'n', yapti: 'up', yapmadi: 'down', getirmedi: 'down', eksik: 'down', gelmedi: 'n', izinli: 'n' }

/** Ödev ayarları (Yönetim Merkezi → Ödev ayarları); yüklenirken varsayılanlar. */
export function useHwSettings() {
  const s = useSettings()
  const g = <T,>(k: string, d: T) => ((s.data?.[`odev.${k}`] as T | undefined) ?? d)
  return { dueRequired: g('son_tarih_zorunlu', true), parentSees: g('veli_durum_gorur', true), lateRed: g('geciken_kirmizi', true), teacherCan: g('ogretmen_verebilir', true) }
}

export default function OdevlerPage() {
  const { profile } = useAuth()
  return profile?.role === 'veli' || profile?.role === 'ogrenci' ? <AileOdev /> : <OgretmenOdev />
}

// ---------------------------------------------------------------- Öğretmen / yönetici
/** Öğretmenin ödev verebileceği sınıf + ders çiftleri (veritabanı kuralıyla aynı: atama, program, sınıf öğretmenliği). */
function useAssignable(classes: ClassRow[]) {
  const { profile } = useAuth()
  const courses = useCourses()
  const asg = useAssignments()
  const { teacherCan } = useHwSettings()
  const admin = profile?.role === 'admin'
  return useMemo(() => {
    if (!admin && !teacherCan) return new Map<string, Set<string>>()
    const act = (courses.data ?? []).filter((c) => c.active)
    const fits = (cl: ClassRow, lv: string[]) => !lv.length || lv.includes(cl.level)
    const pairs = new Map<string, Set<string>>()
    const add = (cl: string, co: string) => (pairs.get(cl) ?? pairs.set(cl, new Set()).get(cl)!).add(co)
    for (const cl of classes) {
      if (admin || cl.homeroom_teacher_id === profile?.id) for (const co of act) if (fits(cl, co.levels)) add(cl.id, co.id)
    }
    for (const a of asg.data ?? []) if (a.teacher_id === profile?.id) add(a.class_id, a.course_id)
    return pairs
  }, [classes, courses.data, asg.data, admin, teacherCan, profile?.id])
}

function OgretmenOdev() {
  const { profile } = useAuth()
  const classes = useClasses()
  const courses = useCourses()
  const hw = useHomework()
  const teachingClasses = useMyTeachingClasses(profile?.role !== 'admin')
  const prog = useHomeworkProgress(true)
  const people = usePeople()
  const settings = useHwSettings()
  const [sp, setSp] = useSearchParams()
  const [cls, setCls] = useState('all')
  const [view, setView] = useState<'acik' | 'gecmis' | 'hepsi'>('acik')
  const [scope, setScope] = useState<'mine' | 'others'>('mine')
  const [edit, setEdit] = useState<Homework | 'new' | null>(null)
  const today = todayISO()
  const assignable = useAssignable(classes.data ?? [])
  const open = sp.get('odev')
  // Ana sayfadaki "＋ Ödev" (?yeni=<sınıf>): Ödev ver penceresi o sınıf seçili açılır; sınıf atanmamışsa yok sayılır
  const yeni = sp.get('yeni')
  const [ilkSinif, setIlkSinif] = useState<string | null>(null)
  useEffect(() => {
    if (!yeni || !assignable.size) return
    if (assignable.has(yeni)) {
      setIlkSinif(yeni)
      setEdit('new')
    }
    setSp({}, { replace: true })
  }, [yeni, assignable.size]) // eslint-disable-line react-hooks/exhaustive-deps
  const visibleHomework = (hw.data ?? []).filter((h) => profile?.role === 'admin' || h.teacher_id === profile?.id || teachingClasses.data?.includes(h.class_id))
  const cur = visibleHomework.find((h) => h.id === open)
  const cName = (id: string) => classes.data?.find((c) => c.id === id)?.name ?? '—'
  const coName = (id: string) => courses.data?.find((c) => c.id === id)?.name ?? '—'
  const tName = (id: string | null) => people.data?.find((p) => p.id === id)?.full_name
  const late = (h: Homework) => !!h.due_on && h.due_on < today
  const list = visibleHomework.filter((h) => (profile?.role === 'admin' || (scope === 'mine' ? h.teacher_id === profile?.id : h.teacher_id !== profile?.id)) && (cls === 'all' || h.class_id === cls) && (view === 'hepsi' || (view === 'acik' ? !late(h) : late(h))))
  const count = (id: string) => {
    const rows = (prog.data ?? []).filter((r) => r.homework_id === id)
    return { n: rows.length, done: rows.filter((r) => r.status !== 'bekliyor').length }
  }

  if (cur) return <HomeworkDetail h={cur} className={cName(cur.class_id)} courseName={coName(cur.course_id)} onBack={() => setSp({}, { replace: true })} onEdit={() => setEdit(cur)} editing={edit} closeEdit={() => setEdit(null)} assignable={assignable} classes={classes.data ?? []} />

  return (
    <>
      <SayfaBasligi
        baslik="Ödevler"
        eylem={
          <Dugme tur="birincil" ikon="plus" onClick={() => setEdit('new')} disabled={!assignable.size} title={assignable.size ? undefined : settings.teacherCan ? 'Ders atamanız yok' : 'Ödev verme yönetim tarafından kapatıldı'}>
            Ödev ver
          </Dugme>
        }
      >
        {/* S37: filtreler ortak başlığın altında, tek satırda */}
        {profile?.role !== 'admin' && <Seg label="Ödev kapsamı" value={scope} onChange={setScope} options={[[ 'mine', 'Verdiğim ödevler' ], [ 'others', 'Diğer verilen ödevler' ]]} />}
        <label className="field" htmlFor="oCls" style={{ minWidth: 150 }}>
          Sınıf
          <select id="oCls" value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="all">Tüm sınıflar</option>
            {(classes.data ?? [])
              .filter((c) => visibleHomework.some((h) => h.class_id === c.id) || assignable.has(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <Seg
          label="Ödev durumu"
          value={view}
          onChange={setView}
          options={[
            ['acik', 'Süresi devam eden'],
            ['gecmis', 'Süresi geçen'],
            ['hepsi', 'Tümü'],
          ]}
        />
      </SayfaBasligi>
      {profile?.role !== 'admin' && scope === 'others' && <p className="m">Ders verdiğin sınıfların diğer ödevlerini görebilirsin. Kontrol ve düzenleme ödevi veren öğretmene aittir.</p>}
      {!settings.teacherCan && profile?.role !== 'admin' ? (
        <p className="m a" style={{ fontSize: 13 }}>
          Okul yönetimi öğretmenlerin ödev vermesini şimdilik kapattı. Verilmiş ödevleri görmeye ve kontrol etmeye devam edebilirsin.
        </p>
      ) : !assignable.size && profile?.role !== 'admin' && (
        <p className="m a" style={{ fontSize: 13 }}>
          Ödev verebilmen için yönetimin seni bir sınıf ve derse ataması (Yönetim → Ders atamaları) ya da sınıf öğretmeni yapması gerekir.
        </p>
      )}
      {hw.isLoading ? (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      ) : list.length ? (
        <div className="stack">
          {list.map((h, i) => {
            const c = count(h.id)
            return (
              <button key={h.id} className="card a hwcard" style={{ ['--d' as string]: Math.min(i + 2, 8) }} onClick={() => setSp({ odev: h.id })} data-testid="homework-card" aria-label={`${h.title} · ${cName(h.class_id)} ${coName(h.course_id)}`}>
                <span className="kv" style={{ alignItems: 'flex-start' }}>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 16 }}>{h.title}</b>
                    <span className="m" style={{ fontSize: 13 }}>
                      {cName(h.class_id)} · {coName(h.course_id)}
                      {tName(h.teacher_id) ? ` · ${tName(h.teacher_id)}` : ''}
                    </span>
                  </span>
                  <span className={`chip ${late(h) && settings.lateRed && c.done < c.n ? 'down' : 'n'}`}>{h.due_on ? `Son gün ${trD(h.due_on)}` : 'Tarihsiz'}</span>
                </span>
                <span className="kv" style={{ marginTop: 8 }}>
                  <span className="m" style={{ fontSize: 12 }}>
                    Kontrol edildi: {c.done}/{c.n}
                  </span>
                  <span className="bar" aria-hidden="true" style={{ flex: 1, maxWidth: 220, height: 6, borderRadius: 99, background: 'var(--surface-sunken)', overflow: 'hidden' }}>
                    <i style={{ display: 'block', height: '100%', width: `${c.n ? (c.done / c.n) * 100 : 0}%`, background: 'var(--primary)' }} />
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <BosDurum ikon="book">{view === 'acik' ? 'Süresi devam eden ödev yok.' : 'Ödev yok.'}</BosDurum>
      )}
      {edit && <HomeworkModal h={edit === 'new' ? null : edit} ilkSinif={edit === 'new' ? ilkSinif : null} classes={classes.data ?? []} assignable={assignable} dueRequired={settings.dueRequired} onClose={() => (setEdit(null), setIlkSinif(null))} onSaved={(id) => setSp({ odev: id })} />}
    </>
  )
}

function HomeworkModal({
  h,
  ilkSinif,
  classes,
  assignable,
  dueRequired,
  onClose,
  onSaved,
}: {
  h: Homework | null
  ilkSinif?: string | null
  classes: ClassRow[]
  assignable: Map<string, Set<string>>
  dueRequired: boolean
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { profile } = useAuth()
  const courses = useCourses()
  const qc = useQueryClient()
  const toast = useToast()
  const clsOpts = classes.filter((c) => assignable.has(c.id) || c.id === h?.class_id)
  const [selectedClasses, setSelectedClasses] = useState<string[]>([h?.class_id ?? (ilkSinif && clsOpts.some((c) => c.id === ilkSinif) ? ilkSinif : clsOpts[0]?.id) ?? ''].filter(Boolean))
  const [multiple, setMultiple] = useState(false)
  const cls = selectedClasses[0] ?? ''
  const coOpts = (courses.data ?? []).filter((c) => (selectedClasses.length > 0 && selectedClasses.every((id) => assignable.get(id)?.has(c.id))) || c.id === h?.course_id)
  const [course, setCourse] = useState(h?.course_id ?? '')
  const courseId = coOpts.some((c) => c.id === course) ? course : (coOpts[0]?.id ?? '')
  const tt = useTimetable(cls)
  const [f, setF] = useState({ title: h?.title ?? '', description: h?.description ?? '', assigned_on: h?.assigned_on ?? todayISO(), due_on: h?.due_on ?? '' })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const close = useCallback(() => { if (!busy) onClose() }, [busy, onClose])
  const [files, setFiles] = useState<File[]>([])
  const rules = useFileRules()
  // Yeni ödevde bu sınıfta bu dersin haftadaki bir sonraki günü önerilir
  useEffect(() => {
    if (h || selectedClasses.length !== 1 || f.due_on || !tt.data || !courseId) return
    const days = [...new Set(tt.data.filter((l) => l.course_id === courseId).map((l) => l.weekday))].sort()
    if (!days.length) return
    for (let i = 1; i <= 7; i++) {
      const d = new Date(Date.parse(f.assigned_on) + i * 86400_000)
      const dow = d.getUTCDay() || 7
      if (days.includes(dow)) return setF((x) => ({ ...x, due_on: d.toISOString().slice(0, 10) }))
    }
  }, [tt.data, courseId, selectedClasses.length]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (busy) return
    if (!selectedClasses.length) return setErr('En az bir sınıf seç.')
    if (!courseId) return setErr('Seçilen sınıflarda ödev verebileceğin ortak bir ders yok. Sınıf seçimini değiştir.')
    if (f.title.trim().length < 3) return setErr('Başlık en az 3 harf olmalı.')
    if (dueRequired && !f.due_on) return setErr('Son teslim tarihini seç.')
    if (f.due_on && f.due_on < f.assigned_on) return setErr('Son teslim, veriliş tarihinden önce olamaz.')
    setBusy(true)
    const row = { title: f.title.trim(), description: f.description.trim() || null, assigned_on: f.assigned_on, due_on: f.due_on || null, course_id: courseId }
    const res = h
      ? await supabase.from('homework').update(row).eq('id', h.id).select('id, class_id')
      : await supabase.from('homework').insert(selectedClasses.map((class_id) => ({ ...row, class_id, school_id: profile!.school_id, teacher_id: profile!.id }))).select('id, class_id')
    if (res.error) {
      setBusy(false)
      return setErr(errText(res.error))
    }
    const saved = res.data ?? []
    if (!saved.length) {
      setBusy(false)
      return setErr('Ödev kaydedilemedi. Sayfayı yenileyip tekrar dene.')
    }
    // Tek INSERT tüm sınıfları birlikte kaydeder; her ödevin eki ve öğrenci takibi ayrıdır.
    for (const item of saved) {
      const upErr = files.length ? await uploadFiles('homework', item.id, files).catch(() => 'Dosya yüklenemedi.') : null
      if (upErr) toast(`${classes.find((c) => c.id === item.class_id)?.name ?? 'Sınıf'}: Ödev kaydedildi ama bir dosya yüklenemedi: ${upErr}`, 'warn')
    }
    setBusy(false)
    qc.invalidateQueries({ queryKey: ['attachments'] })
    qc.invalidateQueries({ queryKey: ['homework'] })
    qc.invalidateQueries({ queryKey: ['homework_students'] })
    toast(h ? 'Ödev güncellendi' : saved.length > 1 ? `${saved.length} sınıfa ödev verildi; öğrencilere ve velilere bildirim gitti` : 'Ödev verildi; öğrencilere ve velilere bildirim gitti')
    onClose()
    if (!h && saved.length === 1) onSaved(saved[0]!.id)
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal
      title={h ? 'Ödevi düzenle' : 'Ödev ver'}
      sub={h ? undefined : 'Seçilen sınıflardaki bütün öğrenciler ödevden sorumlu olur.'}
      width={620}
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn pri" onClick={save} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />} {h ? 'Kaydet' : 'Ödevi ver'}
          </button>
        </>
      }
    >
      <fieldset disabled={busy} className="stack" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {!h && (
        <label className="check" style={{ minHeight: 44 }}>
          <input type="checkbox" style={{ width: 18, height: 18, flexShrink: 0, accentColor: 'var(--primary)' }} checked={multiple} onChange={(e) => {
            setMultiple(e.target.checked)
            if (!e.target.checked) setSelectedClasses((ids) => ids.length ? ids.slice(0, 1) : clsOpts[0] ? [clsOpts[0].id] : [])
            setErr(null)
          }} />
          Birden fazla sınıf seç
        </label>
      )}
      <div className="grid2">
        {multiple ? (
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <legend style={{ fontWeight: 600 }}>Sınıflar</legend>
            <div className="stack" style={{ gap: 4, maxHeight: 200, overflowY: 'auto' }}>
              {clsOpts.map((c) => (
                <label className="check" key={c.id} style={{ minHeight: 44 }}>
                  <input type="checkbox" style={{ width: 18, height: 18, minHeight: 18, padding: 0, flexShrink: 0, accentColor: 'var(--primary)' }} checked={selectedClasses.includes(c.id)} onChange={(e) => {
                    setSelectedClasses((ids) => e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id))
                    setErr(null)
                  }} />
                  {c.name}
                </label>
              ))}
            </div>
            <span className="m" style={{ fontSize: 12 }}>{selectedClasses.length} sınıf seçildi</span>
          </fieldset>
        ) : (
        <label className="field" htmlFor="hCls">
          Sınıf
          <select id="hCls" value={cls} disabled={!!h} onChange={(e) => setSelectedClasses([e.target.value])}>
            {LEVELS.map((lv) => {
              const cs = clsOpts.filter((c) => c.level === lv)
              return cs.length ? (
                <optgroup key={lv} label={LEVEL_TR[lv]}>
                  {cs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        </label>
        )}
        <label className="field" htmlFor="hCourse">
          Ders
          <select id="hCourse" value={courseId} onChange={(e) => setCourse(e.target.value)}>
            {coOpts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {multiple && <span className="m" style={{ fontSize: 12 }}>Seçilen sınıflarda ortak olan dersler gösterilir.</span>}
          {multiple && selectedClasses.length > 0 && !coOpts.length && <span className="err" role="status">Bu sınıflarda ortak ders yetkin yok.</span>}
        </label>
      </div>
      <label className="field" htmlFor="hTitle">
        Başlık
        <input id="hTitle" value={f.title} onChange={set('title')} maxLength={150} placeholder="ör. Çarpanlar ve katlar — test 3" />
      </label>
      <label className="field" htmlFor="hDesc">
        Açıklama (isteğe bağlı)
        <textarea id="hDesc" rows={4} value={f.description} onChange={set('description')} maxLength={4000} placeholder="Kitap s. 42–44, 20 soru." />
      </label>
      <div className="grid2">
        <label className="field" htmlFor="hFrom">
          Veriliş tarihi
          <input id="hFrom" type="date" value={f.assigned_on} onChange={set('assigned_on')} />
        </label>
        <label className="field" htmlFor="hDue">
          Son teslim{dueRequired ? '' : ' (isteğe bağlı)'}
          <input id="hDue" type="date" value={f.due_on} min={f.assigned_on} onChange={set('due_on')} />
        </label>
      </div>
      {rules.teacherHomework && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="btns">
            <FilePick label="Dosya / görsel ekle" onPick={(f) => setFiles((x) => [...x, ...f])} />
            <span className="m" style={{ fontSize: 12 }}>
              JPG, PNG, WEBP{rules.types.includes('application/pdf') ? ', PDF' : ''} · en fazla {rules.maxMb} MB
            </span>
          </div>
          <PickedFiles files={files} onRemove={(i) => setFiles((x) => x.filter((_, j) => j !== i))} />
        </div>
      )}
      {err && (
        <div className="err" role="alert">
          {err}
        </div>
      )}
      </fieldset>
    </Modal>
  )
}

const MARKS: [HwStatus, string][] = [
  ['yapti', 'Yaptı'],
  ['yapmadi', 'Yapmadı'],
  ['getirmedi', 'Getirmedi'],
  ['eksik', 'Eksik'],
  ['gelmedi', 'Gelmedi'],
  ['izinli', 'İzinli'],
]

function HomeworkDetail({
  h,
  className,
  courseName,
  onBack,
  onEdit,
  editing,
  closeEdit,
  assignable,
  classes,
}: {
  h: Homework
  className: string
  courseName: string
  onBack: () => void
  onEdit: () => void
  editing: Homework | 'new' | null
  closeEdit: () => void
  assignable: Map<string, Set<string>>
  classes: ClassRow[]
}) {
  const { profile } = useAuth()
  const rows = useHomeworkRows({ homework: h.id })
  const students = useStudents()
  const qc = useQueryClient()
  const toast = useToast()
  const settings = useHwSettings()
  const [draft, setDraft] = useState<Record<string, { status: HwStatus; note: string }>>({})
  // Dar ekranda not kutusu "+ Not" düğmesiyle açılır; notu olan satırda hep açıktır.
  const [notAcik, setNotAcik] = useState<Record<string, true>>({})
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(false)
  // Ayar kapalıyken öğretmen kendi ödevini düzenleyemez (veritabanında hw_update de reddeder); durum işaretlemeye devam eder.
  const canEdit = profile?.role === 'admin' || (h.teacher_id === profile?.id && settings.teacherCan)
  const canCheck = profile?.role === 'admin' || h.teacher_id === profile?.id
  const atts = useAttachments({ kind: 'homework', ids: [h.id] })
  const subs = useAttachments({ kind: 'submission', ids: [h.id] })
  async function delFile(a: Attachment) {
    await supabase.storage.from('ekler').remove([a.path])
    await supabase.from('attachments').delete().eq('id', a.id)
    qc.invalidateQueries({ queryKey: ['attachments'] })
  }
  const sName = (id: string) => students.data?.find((s) => s.id === id)?.full_name ?? '—'
  const list = [...(rows.data ?? [])].sort((a, b) => sName(a.student_id).localeCompare(sName(b.student_id), 'tr'))
  const val = (sid: string) => {
    const r = rows.data?.find((x) => x.student_id === sid)
    return draft[sid] ?? { status: r?.status ?? 'bekliyor', note: r?.note ?? '' }
  }
  const changed = list.filter((r) => val(r.student_id).status !== r.status || (val(r.student_id).note || null) !== (r.note || null))
  const counts = MARKS.map(([k, l]) => [l, list.filter((r) => val(r.student_id).status === k).length] as const)
  const waiting = list.filter((r) => val(r.student_id).status === 'bekliyor').length

  async function save() {
    if (!canCheck || busy) return
    setBusy(true)
    const { data, error } = await supabase.rpc('set_homework_statuses', {
      p_homework: h.id,
      p_items: changed.map((r) => ({ student_id: r.student_id, status: val(r.student_id).status, note: val(r.student_id).note })),
    })
    setBusy(false)
    if (error) return toast(errText(error)!, 'warn')
    setDraft({})
    qc.invalidateQueries({ queryKey: ['homework_students'] })
    toast(`${data} öğrencinin durumu kaydedildi`)
  }
  function allDone() {
    if (!canCheck) return
    const d = { ...draft }
    for (const r of list) if (val(r.student_id).status === 'bekliyor') d[r.student_id] = { ...val(r.student_id), status: 'yapti' }
    setDraft(d)
  }

  return (
    <>
      <div className="head a">
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <button className="linkbtn" style={{ alignSelf: 'flex-start', textDecoration: 'none' }} onClick={onBack}>
            ← Ödevler
          </button>
          <span className="m" style={{ fontWeight: 500 }}>
            {className} · {courseName} · {trD(h.assigned_on)} → {h.due_on ? trDW(h.due_on) : 'tarihsiz'}
          </span>
          <h1 className="hd">{h.title}</h1>
        </div>
        {canEdit && (
          <div className="btns">
            <button className="btn" onClick={onEdit}>
              <Icon name="pen" size={16} /> Düzenle
            </button>
            <button className="btn" onClick={() => setDel(true)} aria-label="Ödevi sil">
              <Icon name="trash" size={16} />
            </button>
          </div>
        )}
      </div>
      {(h.description || (atts.data ?? []).length > 0) && (
        <div className="card a" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {h.description && <p style={{ fontSize: 14, whiteSpace: 'pre-line', margin: 0 }}>{h.description}</p>}
          <AttachmentList items={atts.data ?? []} onDelete={canEdit ? delFile : undefined} />
        </div>
      )}
      <div className="kv a" style={{ ['--d' as string]: 1, flexWrap: 'wrap' }}>
        <div className="btns" aria-label="Özet">
          {counts.map(([l, n]) => (
            <span key={l} className="chip n">
              {l} {n}
            </span>
          ))}
          <span className="chip gold">Bekliyor {waiting}</span>
        </div>
        {canCheck && <button className="btn" onClick={allDone} disabled={!waiting}>
          <Icon name="check" size={16} /> Bekleyenlerin hepsi yaptı
        </button>}
      </div>
      <section className="card a" style={{ ['--d' as string]: 2, overflow: 'hidden' }} aria-label="Öğrenci durumları">
        <div className="tbl hwk">
          <table>
            <thead>
              <tr>
                <th>Öğrenci</th>
                <th>Durum</th>
                <th>Not</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const v = val(r.student_id)
                return (
                  <tr key={r.student_id} data-testid="hw-row" className={notAcik[r.student_id] || v.note || r.note ? 'notlu' : undefined}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <b>{sName(r.student_id)}</b>
                      {(subs.data ?? []).some((x) => x.student_id === r.student_id) && (
                        <div style={{ marginTop: 4 }}>
                          <AttachmentList items={(subs.data ?? []).filter((x) => x.student_id === r.student_id)} />
                        </div>
                      )}
                    </td>
                    <td>
                      {canCheck ? <div className="seg" role="group" aria-label={`${sName(r.student_id)} ödev durumu`} style={{ display: 'inline-flex' }}>
                        {MARKS.map(([k, l]) => (
                          <button key={k} type="button" aria-pressed={v.status === k} onClick={() => setDraft((d) => ({ ...d, [r.student_id]: { ...v, status: v.status === k ? 'bekliyor' : k } }))} className={v.status === k ? `hwon ${CHIP[k]}` : undefined}>
                            {l}
                          </button>
                        ))}
                      </div> : <span className="chip n">{MARKS.find(([k]) => k === v.status)?.[1] ?? 'Bekliyor'}</span>}
                    </td>
                    <td className="hwk-not">
                      {canCheck && (
                        <button
                          type="button"
                          className="hwk-ekle"
                          aria-label={`Not ekle: ${sName(r.student_id)}`}
                          onClick={(e) => {
                            const td = e.currentTarget.parentElement
                            // Telefonda klavyenin açılması için kutu aynı dokunuşta odaklanır.
                            flushSync(() => setNotAcik((o) => ({ ...o, [r.student_id]: true })))
                            td?.querySelector('input')?.focus()
                          }}
                        >
                          + Not
                        </button>
                      )}
                      {canCheck ? <label className="field">
                        <input aria-label={`${sName(r.student_id)} notu`} value={v.note} maxLength={300} placeholder="ör. 4. sorudan sonrası eksik" onChange={(e) => setDraft((d) => ({ ...d, [r.student_id]: { ...v, note: e.target.value } }))} />
                      </label> : <span>{v.note || '—'}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!rows.isLoading && !list.length && (
          <div className="empty" style={{ margin: 16 }}>
            Bu ödevden sorumlu öğrenci yok.
          </div>
        )}
      </section>
      {canCheck ? <div className="kv a" style={{ ['--d' as string]: 3 }}>
        <span className="m" style={{ fontSize: 12 }}>
          Seçili duruma tekrar basınca “Bekliyor”a döner. {settings.parentSees ? 'Kaydedince veliler durumu görür ve bildirim alır.' : 'Veliler durumu görmüyor (Ödev ayarları).'}
        </span>
        <button className="btn pri" onClick={save} disabled={busy || !changed.length}>
          {busy && <span className="spinner" aria-hidden="true" />} Kaydet{changed.length ? ` (${changed.length})` : ''}
        </button>
      </div> : <p className="m">Bu ödevi yalnız görüntüleyebilirsin. Öğrenci durumlarını ödevi veren öğretmen kontrol eder.</p>}
      {editing && editing !== 'new' && <HomeworkModal h={editing} classes={classes} assignable={assignable} dueRequired={settings.dueRequired} onClose={closeEdit} onSaved={() => {}} />}
      {del && (
        <ConfirmDelete
          title="Ödevi sil"
          name={h.title}
          onClose={() => setDel(false)}
          onConfirm={async () => {
            const { error } = await supabase.from('homework').delete().eq('id', h.id)
            if (error) return errText(error)
            qc.invalidateQueries({ queryKey: ['homework'] })
            toast('Ödev silindi')
            onBack()
            return null
          }}
        >
          <b>{h.title}</b> ödevi ve öğrencilerin durum kayıtları silinecek.
        </ConfirmDelete>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Veli / öğrenci
function AileOdev() {
  const { profile, activeStudent, switchStudent } = useAuth()
  const [sp, setSp] = useSearchParams()
  const students = useStudents()
  const courses = useCourses()
  const hw = useHomework()
  const settings = useHwSettings()
  const list = students.data ?? []
  const veli = profile?.role === 'veli'
  const s = veli ? (list.find((x) => x.id === activeStudent?.id) ?? list[0]) : list.find((x) => x.id === profile?.student_id)
  const rows = useHomeworkRows({ student: s?.id })
  const [tab, setTab] = useState<'bekleyen' | 'geciken' | 'tamam'>('bekleyen')
  const today = todayISO()
  const focus = sp.get('odev')
  const rules = useFileRules()
  const qc = useQueryClient()
  const toast = useToast()
  const hwIds = (hw.data ?? []).map((h) => h.id)
  const atts = useAttachments({ kind: 'homework', ids: hwIds })
  const subs = useAttachments({ kind: 'submission', ids: hwIds })
  async function submit(hwId: string, files: File[]) {
    const e = await uploadFiles('submission', hwId, files, { student: profile!.student_id! })
    if (e) toast(e, 'warn')
    else toast('Dosya öğretmene gönderildi')
    qc.invalidateQueries({ queryKey: ['attachments'] })
  }

  const items = useMemo(() => {
    const byHw = new Map((rows.data ?? []).map((r) => [r.homework_id, r]))
    return (hw.data ?? [])
      .filter((h) => !s || h.class_id === s.class_id || byHw.has(h.id))
      .map((h) => {
        const r = byHw.get(h.id)
        const status: HwStatus = r?.status ?? 'bekliyor'
        const overdue = !!h.due_on && h.due_on < today
        const group = status === 'bekliyor' ? (overdue ? 'geciken' : 'bekleyen') : status === 'getirmedi' || status === 'yapmadi' || status === 'eksik' ? 'geciken' : 'tamam'
        return { h, r, status, overdue, group }
      })
      .sort((a, b) => (a.h.due_on ?? '9999').localeCompare(b.h.due_on ?? '9999'))
  }, [hw.data, rows.data, s, today])

  useEffect(() => {
    const f = items.find((x) => x.h.id === focus)
    if (f) setTab(f.group as typeof tab)
    // Bildirimden gelinen ödev silinmişse boş sekmede bırakma: söyle ve bağlantıyı temizle
    else if (focus && hw.isSuccess && rows.isSuccess && s) {
      toast('Bu ödev kaldırılmış ya da artık listede görünmüyor.', 'warn')
      setSp(
        (p) => {
          const n = new URLSearchParams(p)
          n.delete('odev')
          return n
        },
        { replace: true },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, items, hw.isSuccess, rows.isSuccess])

  if (!s)
    return students.isLoading ? (
      <p className="m">
        <span className="spinner" aria-hidden="true" /> Yükleniyor…
      </p>
    ) : (
      <div className="empty">Bağlı öğrenci bulunamadı.</div>
    )
  const first = s.full_name.split(' ')[0]!
  const co = (id: string) => courses.data?.find((c) => c.id === id)
  const n = (g: string) => items.filter((x) => x.group === g).length
  const shown = items.filter((x) => x.group === tab)

  return (
    <>
      <SayfaBasligi ust={s.class_name} baslik={veli ? `${gen(first)} ödevleri` : 'Ödevlerin'} />
      {veli && list.length > 1 && (
        <Seg className="a" label="Çocuk" value={s.id} onChange={switchStudent} options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)} style={{ alignSelf: 'flex-start' }} />
      )}
      <Seg
        className="a"
        style={{ ['--d' as string]: 1, alignSelf: 'flex-start' }}
        label="Ödev listesi"
        value={tab}
        onChange={setTab}
        options={[
          ['bekleyen', `Bekleyen (${n('bekleyen')})`],
          ['geciken', `Geciken / eksik (${n('geciken')})`],
          ['tamam', `Tamamlanan (${n('tamam')})`],
        ]}
      />
      {veli && !settings.parentSees && (
        <p className="m a" style={{ fontSize: 13 }}>
          Okul, ödev durumlarını velilere göstermiyor; burada yalnız ödevler ve tarihleri var.
        </p>
      )}
      {shown.length ? (
        <div className="stack">
          {shown.map(({ h, r, status, overdue }, i) => {
            const c = co(h.course_id)
            const red = overdue && settings.lateRed && (status === 'bekliyor' || status === 'getirmedi' || status === 'yapmadi' || status === 'eksik')
            return (
              <article key={h.id} className="card a" style={{ ['--d' as string]: Math.min(i + 2, 8), padding: 16, display: 'flex', flexDirection: 'column', gap: 6, borderLeft: `4px solid ${c?.color ?? 'var(--line-strong)'}`, outline: h.id === focus ? '2px solid var(--primary)' : undefined }} aria-label={h.title} data-testid="family-homework">
                <div className="kv" style={{ alignItems: 'flex-start' }}>
                  <span>
                    <span className="label">{c?.name}</span>
                    <b style={{ display: 'block', fontSize: 16 }}>{h.title}</b>
                  </span>
                  {(r || !veli || settings.parentSees) && status !== 'bekliyor' ? <span className={`chip ${CHIP[status]}`}>{HW_TR[status]}</span> : null}
                </div>
                {h.description && <p style={{ fontSize: 14, whiteSpace: 'pre-line', margin: 0 }}>{h.description}</p>}
                <AttachmentList items={(atts.data ?? []).filter((x) => x.homework_id === h.id)} />
                {r?.note && (
                  <p className="m" style={{ fontSize: 13, margin: 0 }}>
                    Öğretmen notu: {r.note}
                  </p>
                )}
                {(subs.data ?? []).some((x) => x.homework_id === h.id && x.student_id === s.id) && (
                  <div className="stack" style={{ gap: 4 }}>
                    <span className="label">Teslim edilen</span>
                    <AttachmentList items={(subs.data ?? []).filter((x) => x.homework_id === h.id && x.student_id === s.id)} />
                  </div>
                )}
                {!veli && rules.studentHomework && r && (
                  <div>
                    <FilePick label="Ödevimi yükle" onPick={(f) => submit(h.id, f)} />
                  </div>
                )}
                <span style={{ fontSize: 13, color: red ? 'var(--signal)' : 'var(--ink-muted)', fontWeight: red ? 600 : 400 }}>
                  {h.due_on ? `Son gün: ${trDW(h.due_on)}${red ? ' · gecikti' : ''}` : 'Son gün yok'}
                </span>
              </article>
            )
          })}
        </div>
      ) : (
        <BosDurum ikon="book">{tab === 'bekleyen' ? 'Bekleyen ödev yok.' : tab === 'geciken' ? 'Geciken ödev yok.' : 'Henüz tamamlanan ödev yok.'}</BosDurum>
      )}
    </>
  )
}
