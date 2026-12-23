import { scoreText } from '@/lib/examScores'
// Rapor ekranı (veli / öğretmen): prototipteki tam ekran "kâğıt" görünümü.
// Tam yetkili düzenler, yapay zekâyla yazdırır, kaydeder, gönderir; alıcılar yalnız okur ve PDF indirir.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { isFullAccess, isTeacherP, ROLE_TR, roleOf } from '@/lib/roles'
import { SUBJECTS, fmt, outcomeCode, totalNet, type Dataset } from '@/lib/analiz'
import { useDatasetForExam } from '@/lib/sinavBaglami'
import { useNotes, usePeople, useRefresh, useStudents, useTasks, useParentLinks } from '@/lib/data'
import { aiPayload, bildirimOzeti, genVeli, gorevDurumu, oneriGorevleri, raporOzet, raporYuzdelikCumlesi, reportData, yolHaritasi, type OgretmenBody, type OneriGorev, type VeliBody } from '@/lib/rapor'
import { TaskModal } from './Tasks'
import { RaporOzetKagidi, type OzetMod } from './RaporOzet'
import { tekTamamlama } from '@/lib/baslik'
import { veliPdfDosyaAdi, veliPdfVerisi, yuzdelikBilgi, whatsappPaylas } from '@/lib/raporPdfVeri'
import { fold, todayISO, trD, trDY } from '@/lib/format'
import type { Student } from '@/lib/types'
import { Icon } from './Icon'
import { useAyar } from '@/lib/ayarlar'
import okulLogo from '@/assets/okul-logo.jpg'
import { useToast } from './Toast'
import type { PdfOgretmen, PdfVeli } from '@/lib/pdf'
import { KURUM } from '@/lib/kurum'
import { OgretmenIlkSayfa } from './OgretmenIlkSayfa'
import { ogretmenDegerlendirme } from '@/lib/ogretmenDegerlendirme'
import { bransDersleri } from '@/lib/denemeSecimi'

// kendi: öğretmenin kendi değerlendirme raporu (ilk sayfa öğretmene özel, ayrıntılar veli raporuyla aynı). Veritabanına
// yazılmaz, rehberin veli/öğrenci raporlarıyla karışmaz, gönderilemez. pdf: açmadan PDF indirir (Raporlar listesindeki PDF düğmesi).
type Target = { id: string } | { type: 'veli' | 'ogretmen'; sid: string; eid: string } | { kendi: true; sid: string; eid: string; pdf?: boolean }
const Ctx = createContext<(t: Target) => void>(() => {})
export const useOpenReport = () => useContext(Ctx)

export function ReportProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Target | null>(null)
  const open = useCallback((x: Target) => setT(x), [])
  return (
    <Ctx.Provider value={open}>
      {children}
      {t && <ReportLoader target={t} onClose={() => setT(null)} />}
    </Ctx.Provider>
  )
}

interface Row {
  id: string
  type: 'veli' | 'ogretmen'
  student_id: string
  exam_id: string
  body: Record<string, unknown>
  ai_generated: boolean
  status: 'draft' | 'sent'
  sent_to_parent: boolean
  sent_to_student: boolean
  rehber: string | null
  sent_at: string | null
}

function ReportLoader({ target, onClose }: { target: Target; onClose: () => void }) {
  const kendi = 'kendi' in target
  const q = useQuery({
    queryKey: ['report', target],
    enabled: !kendi,
    queryFn: async () => {
      let r = supabase.from('reports_view').select('*')
      r = 'id' in target ? r.eq('id', target.id) : r.eq('type', 'type' in target ? target.type : 'veli').eq('student_id', target.sid).eq('exam_id', target.eid)
      const { data, error } = await r.maybeSingle()
      if (error) throw error
      return data as Row | null
    },
    // Önbellekteki eski kayıt gösterilmesin: rapor her açılışta güncel hâliyle okunur (kaydedilen rehber yorumu dahil).
    gcTime: 0,
  })
  const students = useStudents()
  const sid0 = q.data?.student_id ?? ('sid' in target ? target.sid : null)
  const eid0 = q.data?.exam_id ?? ('eid' in target ? target.eid : null)
  // Denemenin veri seti: LGS ya da 5–7 / 9–12 genel bağlam (aynı rapor mantığı, ders listesi veri setinden)
  const ds = useDatasetForExam(eid0, students.data?.find((x) => x.id === sid0)?.grade)
  useEffect(() => {
    // Üstte başka bir pencere (ör. görev ata) açıksa Esc onu kapatır, raporu değil
    const k = (e: KeyboardEvent) =>
      e.key === 'Escape' && [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1)?.classList.contains('rwrap') !== false && onClose()
    document.addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', k)
      document.body.style.overflow = ''
    }
  }, [onClose])
  const row = q.data
  const type = row?.type ?? ('type' in target ? target.type : kendi ? 'veli' : null)
  const sid = row?.student_id ?? ('sid' in target ? target.sid : null)
  const eid = row?.exam_id ?? ('eid' in target ? target.eid : null)
  const s = students.data?.find((x) => x.id === sid)
  const ready = (kendi || !q.isLoading) && ds.data && s && type && eid
  return createPortal(
    <div className="rwrap" role="dialog" aria-modal="true" aria-label="Rapor" onMouseDown={(e) => e.target === e.currentTarget && e.clientX < e.currentTarget.clientWidth && onClose()}>
      {!ready ? (
        <div className="rbar">
          <b>{(!kendi && q.isLoading) || ds.isLoading || students.isLoading ? 'Rapor yükleniyor…' : 'Rapor bulunamadı.'}</b>
          <button className="btn sm" onClick={onClose} aria-label="Kapat">
            <Icon name="x" size={16} stroke={2.4} />
          </button>
        </div>
      ) : (
        <ReportView
          key={`${kendi ? 'kendi' : type}${sid}${eid}`}
          type={type}
          student={s}
          eid={eid}
          ds={ds.data!}
          row={kendi ? null : (row ?? null)}
          kendi={kendi}
          otoPdf={'kendi' in target && !!target.pdf}
          onClose={onClose}
        />
      )}
    </div>,
    document.body,
  )
}

function ReportView({
  type,
  student: s,
  eid,
  ds,
  row,
  kendi = false,
  otoPdf = false,
  onClose,
}: {
  type: 'veli' | 'ogretmen'
  student: Student
  eid: string
  ds: Dataset
  row: Row | null
  kendi?: boolean
  otoPdf?: boolean
  onClose: () => void
}) {
  const { role, profile } = useAuth()
  const toast = useToast()
  const refresh = useRefresh()
  const ayar = useAyar()
  // Öğretmenin kendi raporunda kimse düzenlemez/kaydetmez/göndermez (tam yetkili açsa da)
  const E = !kendi && isFullAccess(role!)
  const V = type === 'veli'
  const R = useMemo(() => reportData(ds, s.id, eid), [ds, s.id, eid])
  const allStudents = useStudents()
  const kendiO = useMemo(() => {
    if (!kendi || !R) return null
    const sinif = s.class_id ? (allStudents.data ?? []).filter((x) => x.class_id === s.class_id).map((x) => x.id) : []
    return ogretmenDegerlendirme(ds, R, sinif.length ? sinif : [s.id], bransDersleri(ds.subjects, profile?.branch), profile?.branch)
  }, [kendi, R, ds, s.id, s.class_id, allStudents.data, profile?.branch])
  const exam = ds.exams.find((e) => e.id === eid)!
  const [body, setBody] = useState<VeliBody | OgretmenBody>(() => {
    if (row)
      return V
        ? ({
            ...(row.body as unknown as VeliBody),
            rehber: row.rehber ?? '',
            ai: row.ai_generated,
          } as VeliBody)
        : (row.body as unknown as OgretmenBody)
    if (V && R) return genVeli(R, s.full_name, s.id + eid)
    return V ? ({ genel: '', guclu: '', gelisim: '', oneriler: '', mentor: '', rehber: '', ai: false } as VeliBody) : { toplanti: '' }
  })
  const [ai, setAi] = useState<null | 'run' | { err: string }>(null)
  // Yapay zekâdan önceki metin ("Eski metne dön") ve yeni metnin işaretli olup olmadığı
  const [prevBody, setPrevBody] = useState<VeliBody | null>(null)
  const [yeni, setYeni] = useState(false)
  const [sure, setSure] = useState(0)
  useEffect(() => {
    if (ai !== 'run') return
    setSure(0)
    const i = setInterval(() => setSure((x) => x + 1), 1000)
    return () => clearInterval(i)
  }, [ai])
  const [mentorEdited, setMentorEdited] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const tasks = useTasks(V ? undefined : s.id)
  const notes = useNotes(V ? undefined : s.id)
  const people = usePeople()
  const links = useParentLinks(E)
  const [rec, setRec] = useState({ veli: true, ogrenci: false, users: [] as string[] })
  // İlk sayfa: veliye "Bir Bakışta", öğrenciye "Öğrenci Sürümü"; öğretmen ikisini de önizleyebilir
  const [ozGor, setOzGor] = useState<OzetMod>('veli')
  const [waHazir, setWaHazir] = useState<Blob | null>(null)
  // Öneriden görev (yalnız düzenleyebilen öğretmen): pencere öneriyle dolu açılır, öğretmen değiştirip kaydeder
  const [gorevOneri, setGorevOneri] = useState<OneriGorev | null>(null)
  const oneriG = useMemo(() => (E && V && R ? oneriGorevleri(R) : []), [E, V, R])
  const gDurum = E && V && R && tasks.data ? gorevDurumu(R, tasks.data.filter((t) => t.student_id === s.id)) : null
  const ozMod: OzetMod = role === 'ogrenci' ? 'ogrenci' : role === 'veli' ? 'veli' : ozGor
  // Yayınevi PDF'inde yarım kesilen başlıklar: resmî listede bu başlangıçla tek bir başlık varsa o kullanılır (uydurma yok)
  const eksikDersler = [...new Set((R?.lastWrong ?? []).filter((w) => w.eksik).map((w) => w.subject))].sort()
  const tamam = useQuery({
    queryKey: ['baslik-tamamla', s.grade, eksikDersler.join(',')],
    enabled: eksikDersler.length > 0 && s.grade != null,
    staleTime: 3600_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('learning_outcomes')
        .select('subject_code, title, curriculum_versions!inner(curriculum_type)')
        .in('subject_code', eksikDersler)
        .eq('grade', s.grade!)
        .eq('active', true)
        .neq('curriculum_versions.curriculum_type', 'PDF')
      if (error) throw error
      return (data ?? []) as { subject_code: string; title: string }[]
    },
  })

  if (!R)
    return (
      <div className="rbar">
        <b>Bu öğrencinin bu denemede sonucu yok.</b>
        <button className="btn sm" onClick={onClose} aria-label="Kapat">
          <Icon name="x" size={16} />
        </button>
      </div>
    )
  const lastWrong = R.lastWrong.map((w) => {
    if (!w.eksik) return w
    const t = tekTamamlama(w.title, (tamam.data ?? []).filter((x) => x.subject_code === w.subject).map((x) => x.title))
    return t ? { ...w, title: t, eksik: false } : w
  })
  const vb = body as VeliBody
  const ob = body as OgretmenBody
  const set = (k: string, v: string) => setBody((b) => ({ ...b, [k]: v }))

  async function save(quiet = false): Promise<string | null> {
    setBusy(true)
    const payload = V
      ? // bildirim: gönderimde veliye/öğrenciye giden bildirime eklenen kısa özet (0105)
        { genel: vb.genel, guclu: vb.guclu, gelisim: vb.gelisim, oneriler: vb.oneriler, mentor: vb.mentor, rehber: vb.rehber, bildirim: R ? bildirimOzeti(R) : '' }
      : { toplanti: ob.toplanti }
    // Upsert kullanılmaz: çakışmada güncellenen satırda rehber yorumu (gövdeden ayrılıp şifrelenen alan, 0005) yazılmıyordu.
    // Önce var olan rapor güncellenir, yoksa eklenir; ikisinde de tetikleyici gövdedeki rehber yorumunu şifreleyip saklar.
    const fields = { body: payload, ai_generated: V ? vb.ai : false }
    const upd = await supabase.from('reports').update(fields).eq('type', type).eq('student_id', s.id).eq('exam_id', eid).select('id')
    let id = upd.data?.[0]?.id as string | undefined
    let error = upd.error
    if (!error && !id) {
      const ins = await supabase
        .from('reports')
        .insert({ ...fields, type, student_id: s.id, exam_id: eid, created_by: profile!.id })
        .select('id')
        .single()
      id = ins.data?.id
      error = ins.error
    }
    // Kaydedilen son hâl veritabanından geri okunur; ekrandakiyle birebir aynı değilse "kaydedildi" denmez.
    let mismatch = false
    if (!error && id) {
      const back = await supabase.from('reports_view').select('body, rehber').eq('id', id).single()
      const b = (back.data?.body ?? {}) as Record<string, unknown>
      mismatch =
        !!back.error ||
        Object.entries(payload).some(([k, v]) => (k === 'rehber' ? (back.data?.rehber ?? '') !== (v ?? '').trim() : (b[k] ?? '') !== v))
    }
    setBusy(false)
    if (error || !id || mismatch) {
      toast(error?.message || 'Rapor kaydedilemedi; değişikliklerin ekranda duruyor. Tekrar "Kaydet"e bas.', 'warn')
      if (id) refresh('reports')
      return null
    }
    if (!quiet) toast('Rapor kaydedildi')
    refresh('reports', 'report')
    return id
  }

  async function writeAi() {
    const onceki = body as VeliBody
    setAi('run')
    const { data, error } = await supabase.functions.invoke('ai-veli-raporu', { body: { student_id: s.id, payload: aiPayload(R!) } })
    if (error || !data?.report) {
      const ctx = (error as { context?: Response } | null)?.context
      const st = ctx?.status
      const unavailable =
        st === 503
          ? await ctx!
              .clone()
              .json()
              .then(
                (b: { error?: string }) => b.error,
                () => '',
              )
          : ''
      const why =
        st === 422
          ? await ctx!.json().then(
              (b: { detail?: string[] }) => (b.detail ?? []).map((d) => d.replace(/^yasak:/, '')).join(', '),
              () => '',
            )
          : ''
      setAi({
        err:
          st === 401
            ? 'Oturumun süresi dolmuş; çıkış yapıp yeniden gir. Kural tabanlı taslak duruyor.'
            : st === 400
              ? 'Rapor verisi doğrulanamadı. Sayfayı yenileyip yeniden dene; kural tabanlı taslak duruyor.'
              : st === 403
                ? 'Bu öğrenci için yapay zekâ raporu oluşturma yetkin yok. Kural tabanlı taslak duruyor.'
                : st === 429
                  ? 'Yapay zekâ kotası doldu (günlük ya da aylık sınır). Kural tabanlı taslak duruyor.'
                  : st === 503
                    ? unavailable === 'legal_transfer_pending'
                      ? 'Yapay zekâ için veri aktarım süreci henüz tamamlanmadığından bu özellik kapalı. Kural tabanlı taslağı düzenleyip kullanabilirsin.'
                      : 'Yapay zekâ henüz yapılandırılmadı. Kural tabanlı taslak duruyor.'
                    : st === 422
                      ? `Yapay zekânın metni yazım kurallarına uymadığı için kullanılmadı${why ? ` (${why})` : ''}. Kural tabanlı taslak duruyor.`
                      : 'Yapay zekâ şu an yanıt vermedi; kural tabanlı taslak duruyor. Birazdan tekrar deneyebilirsin.',
      })
      return
    }
    const raw = data.report as { genel: string; guclu: string; gelisim: string; oneriler: string[]; mentorOneri: string }
    // Yapay zekâ denemeleri "Deneme 1…n" olarak gördü; metinde geçerse gerçek adlarına çevir.
    const un = (t: string) => t.replace(/Deneme (\d{1,3})\b/g, (m, n) => R!.exams[Number(n) - 1]?.name ?? m)
    const r = { genel: un(raw.genel), guclu: un(raw.guclu), gelisim: un(raw.gelisim), oneriler: raw.oneriler.map(un), mentorOneri: un(raw.mentorOneri) }
    setBody((b) => ({
      ...(b as VeliBody),
      // Yüzdelik yapay zekâya gönderilmez; cümlesi burada, belgeden okunan değerle eklenir
      genel: [r.genel, raporYuzdelikCumlesi(R!)].filter(Boolean).join(' '),
      guclu: r.guclu,
      gelisim: r.gelisim,
      oneriler: r.oneriler.join('\n'),
      mentor: mentorEdited ? (b as VeliBody).mentor : r.mentorOneri,
      ai: true,
    }))
    setPrevBody(onceki)
    setYeni(true)
    setAi(null)
    // Sayfa kaydırılmaz: öğretmen nerede bıraktıysa orada kalır; değişen bölümler işaretlenir.
    toast('Rapor yapay zekâ ile yazıldı', 'spark')
  }

  function eskiMetin() {
    if (!prevBody) return
    setBody(prevBody)
    setPrevBody(null)
    setYeni(false)
    toast('Önceki metin geri getirildi')
  }

  const hasParent = links.data?.some((l) => l.student_id === s.id) ?? false
  const hasStudent = people.data?.some((p) => p.role === 'ogrenci' && p.student_id === s.id) ?? false
  const teachers = (people.data ?? []).filter((p) => p.role !== 'admin' && isTeacherP(p) && p.id !== profile?.id)

  async function send() {
    const rid = await save(true)
    if (!rid) return
    const { data, error } = V
      ? await supabase.rpc('send_report', { p_report: rid, p_parent: rec.veli, p_student: rec.ogrenci })
      : await supabase.rpc('send_report', { p_report: rid, p_users: rec.users })
    if (error) return toast(error.message || 'Gönderilemedi.', 'warn')
    setSendOpen(false)
    toast(data ? `Gönderildi · ${data} kişi` : 'Kaydedildi; seçilen alıcıların onaylı hesabı yok')
    refresh('reports', 'report')
  }

  // ---------- görünüm verisi ----------
  const x = R.cur
  const P = R.prev
  // Genel bağlamda bu denemede olmayan bölüm satırı gösterilmez (ör. 5. sınıf şablonunda olmayan ders)
  const subjRows = R.subjects
    .filter((d) => R.subjects === SUBJECTS || R.exams.some((e) => e.result.subjects[d.code]))
    .map((d) => {
      const q = x.subjects[d.code]
      const p = P?.subjects[d.code]
      const df = q && p ? q.net - p.net : 0
      return { d, q, p, trend: (q && p ? (df > 1 ? 'up' : df < -1 ? 'down' : null) : null) as 'up' | 'down' | null }
    })
  const info: [string, string][] = [
    ['Ad Soyad', s.full_name],
    ['Şube', s.class_name],
    ['Deneme', `${exam.name}${exam.publisher ? ` · ${exam.publisher}` : ''}`],
    ['Tarih', trDY(exam.exam_date)],
    ['Puan', scoreText(x)],
    ['Toplam Net', fmt(totalNet(x), 2)],
    ...yuzdelikBilgi(R),
  ]
  const name = (uid: string) => people.data?.find((p) => p.id === uid)
  const teacherNotes = (notes.data ?? []).filter((n) => n.visibility !== 'rehber')
  const myTasks = tasks.data ?? []
  const today = todayISO()

  async function pdfOlustur(): Promise<Blob> {
    const { reportPdfBlob } = await import('@/lib/pdf')
    const common = {
      baslik: V ? ayar.text('rapor.veli_baslik') : ayar.text('rapor.ogretmen_baslik'),
      altBilgi: V ? ayar.text('rapor.veli_alt_bilgi') : ayar.text('rapor.ogretmen_alt_bilgi'),
      imza: ayar.text('rapor.imza'),
      logo: ayar.bool('rapor.logo'),
      student: s.full_name,
      className: s.class_name,
      exam: info[2]![1],
      date: info[3]![1],
      score: info[4]![1],
      totalNet: info[5]![1],
      reportDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
      subjects: subjRows.map((r) => ({
        ad: r.d.ad,
        d: String(r.q?.d ?? '—'),
        y: String(r.q?.y ?? '—'),
        b: String(r.q?.b ?? '—'),
        net: r.q ? fmt(r.q.net, 2) : '—',
        prev: r.p ? fmt(r.p.net, 2) : '—',
        trend: r.trend,
      })),
      weaknesses: lastWrong.map((w) => ({
        eksik: !!w.eksik,
        konu: w.title,
        kod: w.code,
        ders: R!.subjects.find((d) => d.code === w.subject)?.ad ?? w.subject,
        source: w.source ?? 'official',
        type: w.outcomeType ?? 'KAZANIM',
      })),
    }
    const data: PdfVeli | PdfOgretmen = V
      ? { ...veliPdfVerisi({ R: R!, student: s, exam, body: vb, ayar, mod: ozMod, lastWrong }), ...(kendi && kendiO ? { kendi: { o: kendiO, brans: profile?.branch ?? null }, baslik: 'Öğretmen değerlendirmesi · ayrıntılar' } : {}) }
      : {
          ...common,
          kind: 'ogretmen',
          history: {
            exams: R!.exams.map((e) => e.name),
            rows: subjRows.map(({ d }) => ({
              ad: d.ad,
              nets: R!.exams.map((e) => (e.result.subjects[d.code] ? fmt(e.result.subjects[d.code]!.net, 2) : '—')),
            })),
            totals: R!.exams.map((e) => fmt(totalNet(e.result), 2)),
          },
          repeats: R!.kzMissing
            ? []
            : R!.rep.map((r) => ({
                konu: r.outcome.title,
                kod: outcomeCode(r.outcome),
                ders: R!.subjects.find((q) => q.code === r.outcome.subject)?.ad ?? r.outcome.subject,
                denemeler: r.examNames.join(', '),
              })),
          repeatsNote: R!.kzMissing ? 'Konu bilgisi okunamadığı için tekrar eden hata analizi yapılamadı.' : 'Tekrar eden hata yok.',
          tasks: myTasks.map((t) => ({
            konu: t.topic,
            son: trD(t.due_date),
            ilerleme: `${t.solved}/${t.question_count}`,
            durum: t.completed_at ? 'Tamamlandı' : t.due_date < today ? 'Gecikti' : 'Devam ediyor',
          })),
          notes: teacherNotes.map((n) => ({
            yazar: `${name(n.author_id)?.full_name ?? 'Öğretmen'}${name(n.author_id)?.branch ? ` (${name(n.author_id)!.branch})` : ''}`,
            metin: n.body ?? '',
          })),
          toplanti: ob.toplanti,
        }
    return reportPdfBlob(data)
  }

  // Raporlar listesindeki PDF düğmesi: rapor açılınca PDF'i bir kez indirir ve pencereyi kapatır
  const otoBasladi = useRef(false)
  useEffect(() => {
    if (!otoPdf || otoBasladi.current || !kendiO) return
    otoBasladi.current = true
    void downloadPdf().finally(onClose)
  }, [otoPdf, kendiO])

  async function downloadPdf() {
    toast('PDF hazırlanıyor…', 'doc')
    try {
      const blob = await pdfOlustur()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = kendi
        ? `Degerlendirme-Raporu_${fold(s.full_name).replace(/\s+/g, '-')}_${exam.name.replace(/[^\p{L}\d-]+/gu, '-')}.pdf`
        : V ? veliPdfDosyaAdi(s.full_name, exam.name) : `Ogretmen-Raporu_${fold(s.full_name).replace(/\s+/g, '-')}_${exam.name.replace(/[^\p{L}\d-]+/gu, '-')}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    }
  }

  // Konu yol haritası (Şablon C): ayrı, tek sayfalık PDF; ekrandaki tamamlanmış başlıklarla
  async function yolPdf() {
    toast('Yol haritası hazırlanıyor…', 'doc')
    try {
      const { yolHaritasiPdfBlob } = await import('@/lib/pdf')
      const blob = await yolHaritasiPdfBlob({
        logo: ayar.bool('rapor.logo'),
        student: s.full_name,
        className: s.class_name,
        exam: info[2]![1],
        date: info[3]![1],
        reportDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        altBilgi: ayar.text('rapor.veli_alt_bilgi'),
        yol: yolHaritasi({ ...R!, lastWrong }),
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = veliPdfDosyaAdi(s.full_name, exam.name).replace(/^Veli-Raporu_/, 'Yol-Haritasi_')
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    }
  }

  // WhatsApp: PDF telefonda paylaşım menüsüyle (kişi orada seçilir); desteklenmezse indirilir ve WhatsApp açılır.
  // Tarayıcı dokunuşu zaman aşımına uğrarsa hazır PDF ikinci dokunuşla paylaşılır.
  async function whatsapp(hazir?: Blob) {
    try {
      const blob = hazir ?? (await pdfOlustur())
      const r = await whatsappPaylas(blob, veliPdfDosyaAdi(s.full_name, exam.name), `${KURUM.ad} · ${exam.name} gelişim raporu`)
      setWaHazir(r === 'izin' ? blob : null)
      if (r === 'izin') toast('PDF hazır; paylaşmak için "WhatsApp"a yeniden bas.', 'doc')
      if (r === 'indirildi') toast('PDF indirildi; WhatsApp’ta kişiyi seçip dosyayı ekle.', 'doc')
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    }
  }

  const tx = (k: 'genel' | 'guclu' | 'gelisim' | 'mentor' | 'rehber' | 'toplanti', rows: number, label: string, placeholder?: string) =>
    E ? (
      <AutoText
        className={`ptxt${yeni && k !== 'rehber' && k !== 'toplanti' ? ' yeni' : ''}`}
        rows={rows}
        aria-label={label}
        placeholder={placeholder}
        readOnly={ai === 'run' && k !== 'rehber'}
        value={((body as unknown as Record<string, string>)[k] ?? '') as string}
        onChange={(e) => {
          if (k === 'mentor') setMentorEdited(true)
          set(k, e.target.value)
        }}
      />
    ) : (
      <p className="tx">{((body as unknown as Record<string, string>)[k] || '—') as string}</p>
    )

  return (
    <>
      <div className="rbar">
        <div className="rbar-ust">
          <div className="rbar-baslik">
            <span className="rbar-tur">
              {kendi ? 'Değerlendirme raporu · yalnız sen görürsün' : V ? 'Veli raporu' : 'Öğretmen raporu'}
              {row?.status === 'sent' && E && <span className="chip up">Gönderildi</span>}
            </span>
            <b title={`${s.full_name} · ${exam.name}`}>{s.full_name}</b>
            <span className="rbar-deneme" title={exam.name}>
              {exam.name}
            </span>
          </div>
          <button className="btn sm rbar-x" onClick={onClose} aria-label="Kapat">
            <Icon name="x" size={18} stroke={2.4} />
          </button>
        </div>
        <div className="rbar-eylem" role="toolbar" aria-label="Rapor işlemleri">
        {E && V && ayar.bool('rapor.ai') && (
          <button className={`btn sm ${ai === 'run' ? '' : 'soft'}`} onClick={writeAi} disabled={ai === 'run'}>
            {ai === 'run' ? (
              <>
                <span className="spinner" aria-hidden="true" /> Yazıyor… {sure} sn
              </>
            ) : (
              <>
                <Icon name="spark" size={16} />
                <span>Yapay zekâ<span className="rbar-uzun"> ile yaz</span></span>
              </>
            )}
          </button>
        )}
        {E && (
          <button className="btn sm" onClick={() => save()} disabled={busy}>
            <Icon name="check" size={16} />
            Kaydet
          </button>
        )}
        <button className="btn sm" onClick={downloadPdf}>
          <Icon name="up" size={16} />
          PDF indir
        </button>
        {V && !kendi && (
          <button className="btn sm" onClick={yolPdf} aria-label="Konu yol haritası PDF indir" title="Önümüzdeki iki hafta için konu çalışma sırası (tek sayfa)">
            <Icon name="flag" size={16} />
            Yol haritası
          </button>
        )}
        {E && V && (
          <button className="btn sm" onClick={() => whatsapp(waHazir ?? undefined)} aria-label="WhatsApp ile PDF paylaş">
            <Icon name="chat" size={16} />
            WhatsApp
          </button>
        )}
        {E && (
          <button className="btn sm pri" onClick={() => setSendOpen(!sendOpen)} aria-expanded={sendOpen}>
            <Icon name="right" size={16} />
            Gönder
          </button>
        )}
        </div>

      {/* Alıcı seçimi üst çubuğa bağlı açılır: sayfanın neresinde olunursa olunsun "Gönder"in hemen altında görünür. */}
      {sendOpen && (
        <div className="card rsend" role="group" aria-label="Alıcılar">
          <b>Kime gönderilsin?</b>
          {V ? (
            <>
              <Check
                on={rec.veli}
                onClick={() => setRec({ ...rec, veli: !rec.veli })}
                label="Veli"
                hint={hasParent ? 'Onaylı hesap var' : 'Onaylı hesap yok'}
              />
              <Check
                on={rec.ogrenci}
                onClick={() => setRec({ ...rec, ogrenci: !rec.ogrenci })}
                label="Öğrenci"
                hint={hasStudent ? 'Onaylı hesap var' : 'Onaylı hesap yok'}
              />
            </>
          ) : (
            <>
              <Check
                on={teachers.length > 0 && rec.users.length === teachers.length}
                onClick={() => setRec({ ...rec, users: rec.users.length === teachers.length ? [] : teachers.map((t) => t.id) })}
                label="Tüm öğretmenler"
                bold
                // Öğretmen listesi gelmeden basılırsa seçilecek kimse yoktur (boş liste "hepsi seçili" sayılırdı)
                disabled={teachers.length === 0}
              />
              {teachers.map((t) => (
                <Check
                  key={t.id}
                  on={rec.users.includes(t.id)}
                  onClick={() => setRec({ ...rec, users: rec.users.includes(t.id) ? rec.users.filter((u) => u !== t.id) : [...rec.users, t.id] })}
                  label={t.full_name}
                  hint={roleOf({ role: 'ogretmen', branch: t.branch }) === 'rehber' ? ROLE_TR.rehber : (t.branch ?? '')}
                />
              ))}
            </>
          )}
          {V && <p className="rsend-not">Gönderince seçilenlerin uygulamasına bildirim gider; raporu uygulamada ve PDF olarak görürler.</p>}
          <div className="btns">
            <button className="btn pri" onClick={send} disabled={busy}>
              <Icon name="right" size={16} />
              Gönder
            </button>
            <button className="btn" onClick={() => setSendOpen(false)}>
              Vazgeç
            </button>
          </div>
        </div>
      )}
      </div>

      {ai === 'run' && (
        <div className="aibox ai-adim" role="status">
          <span className="spinner" aria-hidden="true" />
          <span style={{ flex: 1 }}>
            <b>Yapay zekâ yazıyor · {sure} sn.</b> Metin yazılıp yazım kurallarına göre denetleniyor; genelde 5–15 saniye sürer. Öğrenci adı gönderilmez.
          </span>
        </div>
      )}
      {ai && ai !== 'run' && (
        <div className="aibox" style={{ maxWidth: 840, margin: '0 auto 14px' }} role="status">
          <Icon name="warn" size={18} />
          {ai.err}
        </div>
      )}
      {V && vb.ai && E && ai !== 'run' && (
        <div className="aibox" style={{ maxWidth: 840, margin: '0 auto 14px' }} role="status">
          <Icon name="spark" size={18} />
          <span style={{ flex: 1 }}>
            {yeni ? (
              <>
                <b>Yeni metin hazır.</b> Değişen bölümler sarı çizgiyle işaretli; gözden geçirip düzenleyebilirsin.
              </>
            ) : (
              'Metin yapay zekâ tarafından senin kurallarınla yazıldı. Gözden geçirip düzenleyebilirsin.'
            )}
          </span>
          {yeni && prevBody && (
            <button className="btn sm" onClick={eskiMetin}>
              Eski metne dön
            </button>
          )}
        </div>
      )}

      {V && E && (
        <div className="oz-gecis" role="group" aria-label="İlk sayfa önizlemesi">
          <span>İlk sayfa önizlemesi:</span>
          <button className={`btn sm${ozGor === 'veli' ? ' pri' : ''}`} aria-pressed={ozGor === 'veli'} onClick={() => setOzGor('veli')}>
            Velinin gördüğü
          </button>
          <button className={`btn sm${ozGor === 'ogrenci' ? ' pri' : ''}`} aria-pressed={ozGor === 'ogrenci'} onClick={() => setOzGor('ogrenci')}>
            Öğrencinin gördüğü
          </button>
        </div>
      )}
      {kendi && kendiO && (
        <OgretmenIlkSayfa o={kendiO} ad={s.full_name} sinif={s.class_name} tarih={trDY(exam.exam_date)} brans={profile?.branch ?? null} />
      )}
      {V && !kendi && <RaporOzetKagidi o={raporOzet(R, vb)} mod={ozMod} ad={s.full_name} deneme={exam.name} tarih={trDY(exam.exam_date)} mentor={vb.mentor} />}
      <article className={`paper${ai === 'run' ? ' ai-yaz' : ''}`} data-testid="report-paper">
        <div className="rh">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={okulLogo} alt={`${KURUM.ad} logosu`} width={44} height={44} style={{ borderRadius: '50%' }} />
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 600, lineHeight: 1.2 }}>{KURUM.ad}</div>
              <div style={{ color: '#56636a', fontSize: 13 }}>
                Rehberlik &amp; Mentörlük · {kendi ? 'Değerlendirme ayrıntıları' : V ? ayar.text('rapor.veli_baslik') : ayar.text('rapor.ogretmen_baslik')}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 12.5, color: '#56636a' }}>
            Rapor tarihi
            <br />
            <b style={{ color: '#1b2a2f' }}>
              {new Date(row?.sent_at ?? Date.now()).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </b>
          </div>
        </div>
        {!kendi && (
          <div className="info">
            {info.map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        )}
        {!V && (
          <div className="sec">
            <h3>Net gelişimi</h3>
            <table>
              <thead>
                <tr>
                  <th>Ders</th>
                  {R.exams.map((e) => (
                    <th key={e.result.exam_id} className="pnum">
                      {e.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subjRows.map(({ d }) => (
                  <tr key={d.code}>
                    <td>{d.ad}</td>
                    {R.exams.map((e) => (
                      <td key={e.result.exam_id} className="pnum">
                        {e.result.subjects[d.code] ? fmt(e.result.subjects[d.code]!.net, 2) : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td>
                    <b>Toplam</b>
                  </td>
                  {R.exams.map((e) => (
                    <td key={e.result.exam_id} className="pnum">
                      <b>{fmt(totalNet(e.result), 2)}</b>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {!kendi && <div className="sec">
          <h3>Ders Performansı</h3>
          <table>
            <thead>
              <tr>
                <th>Ders</th>
                <th className="pnum">D</th>
                <th className="pnum">Y</th>
                <th className="pnum">B</th>
                <th className="pnum">Net</th>
                <th className="pnum">Önceki</th>
              </tr>
            </thead>
            <tbody>
              {subjRows.map((r) => (
                <tr key={r.d.code}>
                  <td>{r.d.ad}</td>
                  <td className="pnum">{r.q?.d ?? '—'}</td>
                  <td className="pnum">{r.q?.y ?? '—'}</td>
                  <td className="pnum">{r.q?.b ?? '—'}</td>
                  <td className="pnum">
                    <b>{r.q ? fmt(r.q.net, 2) : '—'}</b>
                  </td>
                  <td className="pnum" style={{ color: r.trend === 'down' ? '#b5541a' : r.trend === 'up' ? '#1f5f5b' : '#56636a' }}>
                    {r.p ? fmt(r.p.net, 2) : '—'}
                    {r.trend === 'up' ? ' ↑' : r.trend === 'down' ? ' ↓' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
        {!V && (
          <>
            {(['official', 'pdf'] as const).map((source) => {
              const tum = lastWrong.filter((w) => (w.source ?? 'official') === source)
              // Veliye yarım başlık yazılmaz; öğretmen yarım başlığı işaretli görür
              const rows = V && !E ? tum.filter((w) => !w.eksik) : tum
              const gizli = tum.length - rows.length
              return tum.length ? (
                <div className="sec" key={source}>
                  <h3>{source === 'pdf' ? 'Okulun PDF’den eklediği çalışma hedefleri' : 'Resmî programdaki çalışma hedefleri'}</h3>
                  <p className="m" style={{ fontSize: 12 }}>
                    {source === 'pdf'
                      ? 'Bu hedefler deneme PDF’sinden okul tarafından eklenmiştir; resmî program eşleşmesi olarak değerlendirilmez.'
                      : 'Bu denemede yanlış yanıtlanan soruların eşleştiği kazanım ve öğrenme çıktıları.'}
                  </p>
                  {rows.length > 0 && <table>
                    <thead>
                      <tr>
                        <th>Ders</th>
                        <th>Hedef</th>
                        <th>Tür</th>
                        {!V && <th>Kod</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((w, i) => (
                        <tr key={`${w.subject}:${w.code}:${i}`}>
                          <td>{R.subjects.find((d) => d.code === w.subject)?.ad ?? w.subject}</td>
                          <td>
                            {w.eksik ? `${w.title}…` : w.title}
                            {w.eksik && <span className="baslik-yarim"> (başlık yayınevi kaynağında yarım)</span>}
                          </td>
                          <td>{w.outcomeType === 'OGRENME_CIKTISI' ? 'Öğrenme çıktısı' : 'Kazanım'}</td>
                          {!V && <td>{w.code}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>}
                  {gizli > 0 && (
                    <p className="m" style={{ fontSize: 12, margin: '6px 0 0' }}>
                      {gizli} hedefin başlığı yayınevinin kaynağında yarım geldiği için burada listelenmedi.
                    </p>
                  )}
                </div>
              ) : null
            })}
          </>
        )}
        {V ? (
          <>
            <div className="sec" id="rapor-genel">
              <h3>Genel Değerlendirme</h3>
              {tx('genel', 6, 'Genel değerlendirme')}
            </div>
            <div className="sec">
              <h3>Güçlü Yönler</h3>
              {tx('guclu', 3, 'Güçlü yönler')}
            </div>
            <div className="sec">
              <h3>Üzerinde Çalışılması Gereken Alanlar</h3>
              {tx('gelisim', 4, 'Üzerinde çalışılması gereken alanlar')}
            </div>
            <div className="sec">
              <h3>Çalışma Önerileri</h3>
              {E ? (
                <>
                  <AutoText
                    className={`ptxt${yeni ? ' yeni' : ''}`}
                    rows={5}
                    readOnly={ai === 'run'}
                    aria-label="Çalışma önerileri (her satıra bir öneri)"
                    value={vb.oneriler}
                    onChange={(e) => set('oneriler', e.target.value)}
                  />
                  <span style={{ fontSize: 11.5, color: '#56636a' }}>Her satır bir öneri olarak yazdırılır.</span>
                  {(oneriG.length > 0 || gDurum) && (
                    <div className="oneri-gorev" data-testid="oneri-gorev">
                      <b>Önerilerden görev</b>
                      <span className="og-not">Yalnız sen görürsün; görev penceresi öneriyle dolu açılır, istersen değiştirip kaydedersin.</span>
                      {oneriG.map((o, i) => (
                        <div className="og-satir" key={i}>
                          <span>{o.metin}</span>
                          <button className="btn sm soft" type="button" onClick={() => setGorevOneri(o)} aria-label={`Görev yap: ${o.metin}`}>
                            <Icon name="plus" size={14} />
                            Görev yap
                          </button>
                        </div>
                      ))}
                      {gDurum && (
                        <div className="og-satir">
                          <span data-testid="gorev-durumu">{gDurum.cumle}</span>
                          {!vb.mentor.includes(gDurum.cumle) && (
                            <button
                              className="btn sm ghost"
                              type="button"
                              onClick={() => set('mentor', `${vb.mentor.trim()}${vb.mentor.trim() ? ' ' : ''}${gDurum.cumle}`)}
                            >
                              Mentör yorumuna ekle
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <ol style={{ margin: 0, paddingLeft: 20 }}>
                  {vb.oneriler
                    .split('\n')
                    .filter(Boolean)
                    .map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                </ol>
              )}
            </div>
            {!kendi && (
              <div className="sec">
                <h3>Mentör Yorumu</h3>
                {tx('mentor', 3, 'Mentör yorumu')}
              </div>
            )}
            {!kendi && (E || vb.rehber) && (
              <div className="sec">
                <h3>Rehber Öğretmen Yorumu</h3>
                {tx('rehber', 3, 'Rehber öğretmen yorumu', 'Rehber öğretmen gözlemi (boş bırakılırsa raporda yer almaz)')}
              </div>
            )}
            {(['official', 'pdf'] as const).map((source) => {
              const tum = lastWrong.filter((w) => (w.source ?? 'official') === source)
              // Veliye yarım başlık yazılmaz; öğretmen yarım başlığı işaretli görür
              const rows = V && !E ? tum.filter((w) => !w.eksik) : tum
              const gizli = tum.length - rows.length
              return tum.length ? (
                <div className="sec" key={source}>
                  <h3>{source === 'pdf' ? 'Okulun PDF’den eklediği çalışma hedefleri' : 'Resmî programdaki çalışma hedefleri'}</h3>
                  <p className="m" style={{ fontSize: 12 }}>
                    {source === 'pdf'
                      ? 'Bu hedefler deneme PDF’sinden okul tarafından eklenmiştir; resmî program eşleşmesi olarak değerlendirilmez.'
                      : 'Bu denemede yanlış yanıtlanan soruların eşleştiği kazanım ve öğrenme çıktıları.'}
                  </p>
                  {rows.length > 0 && <table>
                    <thead>
                      <tr>
                        <th>Ders</th>
                        <th>Hedef</th>
                        <th>Tür</th>
                        {!V && <th>Kod</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((w, i) => (
                        <tr key={`${w.subject}:${w.code}:${i}`}>
                          <td>{R.subjects.find((d) => d.code === w.subject)?.ad ?? w.subject}</td>
                          <td>
                            {w.eksik ? `${w.title}…` : w.title}
                            {w.eksik && <span className="baslik-yarim"> (başlık yayınevi kaynağında yarım)</span>}
                          </td>
                          <td>{w.outcomeType === 'OGRENME_CIKTISI' ? 'Öğrenme çıktısı' : 'Kazanım'}</td>
                          {!V && <td>{w.code}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>}
                  {gizli > 0 && (
                    <p className="m" style={{ fontSize: 12, margin: '6px 0 0' }}>
                      {gizli} hedefin başlığı yayınevinin kaynağında yarım geldiği için burada listelenmedi.
                    </p>
                  )}
                </div>
              ) : null
            })}
            <div className="foot">
              <span>{ayar.text('rapor.veli_alt_bilgi')}</span>
              <span>{KURUM.ad} Rehberlik &amp; Mentörlük</span>
            </div>
          </>
        ) : (
          <>
            <div className="sec">
              <h3>Tekrar eden hatalar</h3>
              {!R.kzMissing && R.rep.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Konu</th>
                      <th>Kod</th>
                      <th>Ders</th>
                      <th>Yanlış olduğu denemeler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {R.rep.map((r) => (
                      <tr key={r.outcome.code}>
                        <td>{r.outcome.title}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{outcomeCode(r.outcome)}</td>
                        <td>{R.subjects.find((q) => q.code === r.outcome.subject)?.ad ?? r.outcome.subject}</td>
                        <td>{r.examNames.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="tx">{R.kzMissing ? 'Konu bilgisi okunamadığı için tekrar eden hata analizi yapılamadı.' : 'Tekrar eden hata yok.'}</p>
              )}
            </div>
            <div className="sec">
              <h3>Görevler</h3>
              {myTasks.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Konu</th>
                      <th>Son gün</th>
                      <th className="pnum">İlerleme</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myTasks.map((t) => (
                      <tr key={t.id}>
                        <td>{t.topic}</td>
                        <td>{trD(t.due_date)}</td>
                        <td className="pnum">
                          {t.solved}/{t.question_count}
                        </td>
                        <td>{t.completed_at ? 'Tamamlandı' : t.due_date < today ? 'Gecikti' : 'Devam ediyor'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="tx">Görev yok.</p>
              )}
            </div>
            <div className="sec">
              <h3>Öğretmen notları</h3>
              {teacherNotes.length ? (
                teacherNotes.map((n) => (
                  <p className="tx" style={{ marginBottom: 6 }} key={n.id}>
                    <b>{name(n.author_id)?.full_name ?? 'Öğretmen'}</b>
                    {name(n.author_id)?.branch ? ` (${name(n.author_id)!.branch})` : ''}: {n.body}
                  </p>
                ))
              ) : (
                <p className="tx">Not yok.</p>
              )}
            </div>
            <div className="sec">
              <h3>Toplantı gündemi / değerlendirme</h3>
              {tx('toplanti', 4, 'Toplantı gündemi')}
            </div>
            <div className="foot">
              <span>{ayar.text('rapor.ogretmen_alt_bilgi')}</span>
              <span>{KURUM.ad} Rehberlik &amp; Mentörlük</span>
            </div>
          </>
        )}
      </article>
      {gorevOneri && R && (
        <TaskModal
          student={s}
          subjects={ds.subjects}
          outcomes={ds.outcomes}
          repeats={R.rep}
          openTasks={(tasks.data ?? []).filter((t) => t.student_id === s.id && !t.completed_at)}
          preset={{ subject: gorevOneri.subject, codes: gorevOneri.codes, konuOther: gorevOneri.konu, note: gorevOneri.not, adet: gorevOneri.adet }}
          onClose={() => setGorevOneri(null)}
        />
      )}
    </>
  )
}

/** Yazı kadar uzayan metin kutusu: içinde ayrıca kaydırma gerekmez, metnin tamamı görünür. */
function AutoText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const t = ref.current
    if (!t) return
    const fit = () => {
      t.style.height = 'auto'
      t.style.height = `${t.scrollHeight + 2}px`
    }
    fit()
    // Genişlik değişince (pencere, telefon döndürme) satır sayısı da değişir; yükseklik değişimi yok sayılır.
    let w = t.clientWidth
    const ro =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (t.clientWidth === w) return
            w = t.clientWidth
            fit()
          })
    ro?.observe(t)
    return () => ro?.disconnect()
  }, [props.value])
  return <textarea ref={ref} {...props} />
}

export function Check({ on, onClick, label, hint, bold, disabled }: { on: boolean; onClick: () => void; label: string; hint?: string; bold?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={on} onClick={onClick} disabled={disabled}>
      <span className={`box ${on ? 'on' : ''}`}>{on && <Icon name="check" size={13} stroke={3} />}</span>
      <span style={{ flex: 1, fontWeight: bold ? 600 : undefined }}>{label}</span>
      {hint && (
        <span className="m" style={{ fontSize: 13 }}>
          {hint}
        </span>
      )}
    </button>
  )
}
