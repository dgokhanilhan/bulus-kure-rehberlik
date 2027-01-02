// Rehberlik: velilerin görüşme istekleri; öğretmenin boş saatini seçip planlama (0146). Öğretmen: kendisine planlanan görüşmeler.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { useBellTimes, useCalendar, useMeetings, usePeople, useRefresh, useStudents } from '@/lib/data'
import { addDays, ago, localDate, localHM, todayISO, toTs, trDW } from '@/lib/format'
import { KONU_TR, NASIL_TR, bosSaatler, cakisma, uygunMetni, type Istek } from '@/lib/gorusmeIstegi'
import { useIstekler, useMesguliyet, useRehberSinif } from '@/lib/gorusmeIstegiData'
import type { Student } from '@/lib/types'
import { Alan } from './GorusmeIstegiVeli'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { useToast } from './Toast'
import { Cip } from './ui'
import './GorusmeIstegi.css'

export function GorusmeIstekleriKarti() {
  const { profile } = useAuth()
  const q = useIstekler(undefined, true)
  const students = useStudents()
  const people = usePeople()
  const rs = useRehberSinif()
  const [hepsi, setHepsi] = useState(false)
  const [sec, setSec] = useState<Istek | null>(null)
  const list = q.data ?? []
  if (!list.length) return null
  const ogr = new Map((students.data ?? []).map((s) => [s.id, s]))
  const kisi = new Map((people.data ?? []).map((p) => [p.id, p]))
  // Sınıf sorumluluğu olan rehber önce kendi sınıflarını görür; ötekiler tek dokunuşla açılır
  const sorumlu = (i: Istek) => rs.data?.find((r) => r.grade === ogr.get(i.student_id)?.grade)?.profile_id
  const benimki = (i: Istek) => !rs.data?.some((r) => r.profile_id === profile?.id) || !sorumlu(i) || sorumlu(i) === profile?.id
  const gorunen = hepsi ? list : list.filter(benimki)
  const gizli = list.length - gorunen.length
  return (
    <section className="card a" style={{ overflow: 'hidden' }} aria-labelledby="gio-b" data-testid="gorusme-istek-karti">
      <h2 id="gio-b" className="gor-bolum">
        Görüşme istekleri ({gorunen.length})
      </h2>
      {gorunen.map((i) => {
        const s = ogr.get(i.student_id)
        const bakan = sorumlu(i)
        return (
          <div key={i.id} className="gi-istek" data-testid="gorusme-istek-satiri">
            <div className="kv" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <span>
                <b style={{ display: 'block' }}>
                  {s?.full_name ?? 'Öğrenci'} {s && <span className="m">· {s.class_name}</span>}
                </b>
                <span style={{ fontSize: 14 }}>
                  Velisi <b>{i.teacher_id ? (kisi.get(i.teacher_id)?.full_name ?? 'öğretmen') : 'rehberlik servisi'}</b> ile görüşmek istiyor
                </span>
              </span>
              <Cip>{ago(i.created_at)}</Cip>
            </div>
            <p className="m">
              {KONU_TR[i.konu]} · {uygunMetni(i)} · {NASIL_TR[i.nasil]}
              {hepsi && bakan && bakan !== profile?.id ? ` · ilgilenen: ${kisi.get(bakan)?.full_name ?? 'rehber öğretmen'}` : ''}
            </p>
            {i.veli_notu && <p style={{ fontSize: 14 }}>Velinin notu: {i.veli_notu}</p>}
            {s && (
              <button className="btn pri" type="button" style={{ justifySelf: 'start' }} onClick={() => setSec(i)}>
                Saat seç ve planla
              </button>
            )}
          </div>
        )
      })}
      {!gorunen.length && <p className="m" style={{ padding: '0 16px 12px' }}>Senin sınıflarından bekleyen istek yok.</p>}
      {(gizli > 0 || hepsi) && (
        <button className="btn sm ghost" type="button" style={{ margin: '4px 12px 12px', minHeight: 44 }} onClick={() => setHepsi(!hepsi)}>
          {hepsi ? 'Yalnız benim sınıflarım' : `Diğer sınıfların istekleri (${gizli})`}
        </button>
      )}
      {sec && ogr.get(sec.student_id) && (
        <PlanlaModal
          istek={sec}
          s={ogr.get(sec.student_id)!}
          ogretmen={sec.teacher_id ? { id: sec.teacher_id, ad: kisi.get(sec.teacher_id)?.full_name ?? 'Öğretmen', brans: kisi.get(sec.teacher_id)?.branch ?? null } : null}
          onClose={() => setSec(null)}
        />
      )}
    </section>
  )
}

function PlanlaModal({ istek, s, ogretmen, onClose }: { istek: Istek; s: Student; ogretmen: { id: string; ad: string; brans: string | null } | null; onClose: () => void }) {
  const { profile } = useAuth()
  const toast = useToast()
  const refresh = useRefresh()
  const bugun = todayISO()
  // Rehberlik servisi istendiyse planlayan rehberin kendi boş saatleri
  const m = useMesguliyet(ogretmen?.id ?? profile?.id)
  const zil = useBellTimes()
  const takvim = useCalendar(bugun, addDays(bugun, 14))
  const oneri = useMemo(() => {
    const tatil = (takvim.data ?? []).filter((e) => e.type === 'tatil' && !e.taslak)
    return m.data && zil.data ? bosSaatler(istek, bugun, m.data, zil.data, (t) => tatil.some((e) => e.starts_on <= t && t <= (e.ends_on ?? e.starts_on))) : []
  }, [m.data, zil.data, takvim.data, istek, bugun])
  const [secim, setSecim] = useState<string | null>(null)
  const [tarih, setTarih] = useState(addDays(bugun, 1))
  const [saat, setSaat] = useState('14:00')
  const [note, setNote] = useState([ogretmen ? `${ogretmen.ad}${ogretmen.brans ? ` (${ogretmen.brans})` : ''}` : 'Rehberlik servisi', KONU_TR[istek.konu], NASIL_TR[istek.nasil]].join(' · '))
  const [kapat, setKapat] = useState(false)
  const [yanit, setYanit] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const elle = secim === 'elle'
  const engel = elle && tarih && saat && m.data ? cakisma(tarih, saat, m.data, zil.data ?? []) : null

  async function calistir(ad: string, arg: Record<string, unknown>, tamam: string) {
    setErr(null)
    setBusy(true)
    const { error } = await supabase.rpc(ad, arg)
    setBusy(false)
    if (error) return setErr(error.message || 'Kaydedilemedi.')
    toast(tamam)
    refresh('gorusme_istegi', 'meetings')
    onClose()
  }
  function planla() {
    if (!secim) return setErr('Önce bir saat seç.')
    const [t, h] = elle ? [tarih, saat] : (secim.split(' ') as [string, string])
    if (!t || !h) return setErr('Gün ve saati gir.')
    void calistir('gorusme_istegi_planla', { p_id: istek.id, p_starts: toTs(t, h), p_note: note.trim() }, ogretmen ? 'Görüşme planlandı · öğretmene ve veliye bildirildi' : 'Görüşme planlandı · veliye bildirildi')
  }
  const hazir = !m.isLoading && !zil.isLoading

  return (
    <Modal
      title={kapat ? 'İsteği yanıtla' : 'Saat seç'}
      sub={`${s.full_name} · ${s.class_name}`}
      avatar={s.full_name}
      odakPencere
      onClose={onClose}
      footer={
        kapat ? (
          <>
            <button className="btn" type="button" onClick={() => (setKapat(false), setErr(null))}>
              Geri
            </button>
            <button
              className="btn pri"
              type="button"
              disabled={busy}
              onClick={() => (yanit.trim().length < 3 ? setErr('Veliye kısa bir yanıt yaz.') : void calistir('gorusme_istegi_kapat', { p_id: istek.id, p_yanit: yanit.trim() }, 'Yanıtın veliye gönderildi'))}
            >
              Yanıtı gönder
            </button>
          </>
        ) : (
          <>
            <button className="btn" type="button" onClick={() => (setKapat(true), setErr(null))}>
              Planlamadan yanıtla
            </button>
            <button className="btn pri" type="button" disabled={busy} onClick={planla}>
              {busy ? 'Kaydediliyor…' : 'Planla ve bildir'}
            </button>
          </>
        )
      }
    >
      <p style={{ margin: 0 }}>
        <b>{ogretmen?.ad ?? 'Rehberlik servisi'}</b>
        {ogretmen?.brans ? ` · ${ogretmen.brans}` : ''}
        <span className="m" style={{ display: 'block', fontSize: 13 }}>
          Velinin isteği: {KONU_TR[istek.konu]} · {uygunMetni(istek)} · {NASIL_TR[istek.nasil]}
        </span>
      </p>
      {istek.veli_notu && <p style={{ margin: 0, fontSize: 14 }}>Velinin notu: {istek.veli_notu}</p>}
      {kapat ? (
        <label className="field" htmlFor="gioYanit">
          Veliye yanıt
          <textarea id="gioYanit" maxLength={300} value={yanit} placeholder="Ör. Sizi bugün telefonla arayacağız." onChange={(e) => setYanit(e.target.value)} />
        </label>
      ) : (
        <>
          <Alan baslik={ogretmen ? 'Öğretmenin boş saatleri' : 'Boş saatlerin'} ek="(velinin istediği günlerde)">
            {!hazir && <p className="m">Ders programı okunuyor…</p>}
            {m.isError && <p className="err">Ders programı okunamadı. Günü ve saati elle girebilirsin.</p>}
            {hazir && m.data && !oneri.length && <p className="m">İki hafta içinde bu aralıkta boş saat bulunamadı. Başka gün ve saat seçebilirsin.</p>}
            {m.data && !m.data.dersler.length && <p className="m">Bu kişinin ders programında dersi yok, bütün saatler boş görünüyor.</p>}
            <div className="gi-sec">
              {oneri.map((o) => {
                const k = `${o.tarih} ${o.saat}`
                return (
                  <button key={k} type="button" aria-pressed={secim === k} onClick={() => (setSecim(k), setErr(null))}>
                    {trDW(o.tarih)} {o.saat}
                  </button>
                )
              })}
              <button type="button" aria-pressed={elle} onClick={() => (setSecim('elle'), setErr(null))}>
                Başka gün ve saat
              </button>
            </div>
          </Alan>
          {elle && (
            <div className="grid2">
              <label className="field" htmlFor="gioGun">
                Gün
                <input id="gioGun" type="date" min={bugun} value={tarih} onChange={(e) => setTarih(e.target.value)} />
              </label>
              <label className="field" htmlFor="gioSaat">
                Saat
                <input id="gioSaat" type="time" value={saat} onChange={(e) => setSaat(e.target.value)} />
              </label>
            </div>
          )}
          {engel && (
            <p className="gi-uyari" role="status">
              ! Bu saatte {ogretmen ? 'öğretmenin' : 'senin'} {engel === 'ders' ? 'dersi' : engel === 'etüt' ? 'etüdü' : 'başka bir görüşmesi'} var.
            </p>
          )}
          <label className="field" htmlFor="gioNot">
            {ogretmen ? 'Öğretmene ve veliye giden not' : 'Veliye giden not'}
            <input id="gioNot" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </>
      )}
      {err && (
        <div className="err" role="alert">
          {err}
        </div>
      )}
      {!kapat && (
        <div className="aibox">
          <Icon name="bell" size={18} />
          <span>Kaydedince {ogretmen ? 'öğretmene ve veliye' : 'veliye'} bildirim gider.</span>
        </div>
      )}
    </Modal>
  )
}

/** Öğretmen ana sayfası: rehberliğin kendisine planladığı veli görüşmeleri. Yoksa hiç görünmez. */
export function OgretmenGorusmeleri() {
  const { profile } = useAuth()
  const q = useMeetings()
  const students = useStudents()
  const bugun = todayISO()
  const l = (q.data ?? []).filter((g) => g.teacher_id === profile?.id && localDate(g.starts_at) >= bugun).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  if (!l.length) return null
  return (
    <section className="card a" style={{ overflow: 'hidden' }} aria-labelledby="ogg-b" data-testid="ogretmen-gorusmeleri">
      <h2 id="ogg-b" className="gor-bolum">
        Veli görüşmelerin
      </h2>
      {l.map((g) => {
        const s = students.data?.find((x) => x.id === g.student_id)
        return (
          <Link key={g.id} to={`/ogrenciler/${g.student_id}`} className="srow" style={{ color: 'inherit', textDecoration: 'none', minHeight: 56 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block' }}>
                {trDW(localDate(g.starts_at))} {localHM(g.starts_at)}
              </b>
              <span style={{ display: 'block', fontSize: 14 }}>
                {s ? `${s.full_name} · ${s.class_name}` : 'Öğrenci'} velisi
              </span>
              {g.note && (
                <span className="m" style={{ fontSize: 13 }}>
                  {g.note}
                </span>
              )}
            </span>
            {g.reply && <Cip tur={g.reply === 'ok' ? 'bilgi' : 'notr'}>{g.reply === 'ok' ? 'Veli katılacak' : 'Veli başka zaman istedi'}</Cip>}
          </Link>
        )
      })}
    </section>
  )
}

/** Yönetim → Sınıflar: hangi sınıf düzeyine hangi rehber öğretmen bakıyor. */
export function RehberSinifAyari({ rehberler }: { rehberler: { id: string; full_name: string }[] }) {
  const { profile } = useAuth()
  const q = useRehberSinif()
  const toast = useToast()
  const refresh = useRefresh()
  const [busy, setBusy] = useState(false)
  async function kaydet(grade: number, id: string) {
    setBusy(true)
    const { error } = id
      ? await supabase.from('rehber_sinif').upsert({ school_id: profile!.school_id, grade, profile_id: id })
      : await supabase.from('rehber_sinif').delete().eq('grade', grade)
    setBusy(false)
    if (error) return toast('Kaydedilemedi.', 'warn')
    toast(`${grade}. sınıf kaydedildi`)
    refresh('rehber_sinif')
  }
  return (
    <section className="card stack" style={{ padding: 20 }} data-testid="rehber-sinif">
      <h3>Rehber öğretmenlerin sınıfları</h3>
      <p className="m">Veli görüşme isteği, öğrencinin sınıfına bakan rehber öğretmene gider. Seçilmeyen sınıfın isteği bütün rehber öğretmenlere gider.</p>
      <div className="gi-sinif">
        {[5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
          <label className="field" key={g}>
            {g}. sınıf
            <select value={q.data?.find((r) => r.grade === g)?.profile_id ?? ''} disabled={busy || !q.data} onChange={(e) => void kaydet(g, e.target.value)}>
              <option value="">Bütün rehber öğretmenler</option>
              {rehberler.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.full_name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </section>
  )
}
