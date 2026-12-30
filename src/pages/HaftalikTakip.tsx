// Öğrenciler → Haftalık programlar (yalnız rehberlik ve yönetim): bu hafta kimin programı ne durumda. Öğrenciler karşılaştırılmaz,
// sıralama ada göredir; "kalan" işler taşınabilir ya da görüşmede konuşulabilir.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { VeriDurumu } from '@/components/VeriDurumu'
import { useStudents } from '@/lib/data'
import { addDays, ago, fold, initials, todayISO, trD } from '@/lib/format'
import { bitis, ozetle, tasinacaklar, type ProgramIsi } from '@/lib/haftalikProgram'
import { useHaftalikTakip, type TakipSatiri } from '@/lib/haftalikProgramData'
import '@/components/HaftalikProgram.css'

export default function HaftalikTakip({ onBack }: { onBack: () => void }) {
  const bugun = todayISO()
  const q = useHaftalikTakip(bugun, addDays(bugun, -13))
  const students = useStudents()
  const nav = useNavigate()
  const [yeni, setYeni] = useState(false)
  const [ara, setAra] = useState('')
  const ac = (sid: string) => nav(`/ogrenciler/${sid}?sekme=haftalik`)
  const adlar = new Map((students.data ?? []).map((s) => [s.id, s]))
  // Öğrenci başına tek satır: bu hafta için son başlayan, ileride başlayacaklar için en yakın program
  const sec = (l: TakipSatiri[]) => {
    const gorulen = new Set<string>()
    return l
      .filter((p) => adlar.has(p.student_id) && !gorulen.has(p.student_id) && gorulen.add(p.student_id))
      .sort((a, b) => adlar.get(a.student_id)!.full_name.localeCompare(adlar.get(b.student_id)!.full_name, 'tr'))
  }
  const programlar = q.data ?? []
  const satirlar = sec(programlar.filter((p) => p.baslangic <= bugun && bitis(p) >= bugun))
  const gelecek = sec(programlar.filter((p) => p.baslangic > bugun).reverse())
  const bulunan = ara.trim().length > 1 ? (students.data ?? []).filter((s) => fold(s.full_name).includes(fold(ara))).slice(0, 8) : []
  return (
    <>
      <div className="head a">
        <button type="button" className="btn hp-ok" aria-label="Öğrencilere dön" onClick={onBack}><Icon name="back" size={18} /></button>
        <div style={{ flex: 1 }}>
          <h1 className="hd">Haftalık programlar</h1>
          <span className="m">Bu hafta programı olan {satirlar.length} öğrenci</span>
        </div>
        <button type="button" className="btn pri" style={{ minHeight: 44 }} onClick={() => setYeni(true)}><Icon name="plus" size={18} /> Yeni program</button>
      </div>
      {q.isLoading || q.isError || students.isLoading ? (
        <VeriDurumu sorgular={[q, students]} />
      ) : !satirlar.length && !gelecek.length ? (
        <div className="empty">Bu hafta için program yok. “Yeni program” ile bir öğrenci seçip başlayabilirsin.</div>
      ) : (
        <>
        {([['Bu hafta', satirlar], ['Yaklaşan', gelecek]] as const).map(([baslik, liste]) => liste.length > 0 && (
        <section key={baslik} className="card a" style={{ ['--d' as string]: 1 }} aria-label={`${baslik} programları`}>
          {gelecek.length > 0 && <h2 className="bgun">{baslik}</h2>}
          {liste.map((p) => {
            const s = adlar.get(p.student_id)!
            const o = ozetle(p.isler as ProgramIsi[])
            const kalan = tasinacaklar(p.isler as ProgramIsi[], bugun).length
            const son = p.isler.map((x) => x.isaret_at).filter(Boolean).sort().at(-1)
            return (
              <div key={p.id} className="hp-tk" data-testid="hp-takip">
                <span className="av s">{initials(s.full_name)}</span>
                <div><b>{s.full_name}</b><span className="m">{s.class_name} · {p.baslangic > bugun ? `${trD(p.baslangic)} başlıyor` : son ? `son işaret ${ago(son)}` : 'henüz işaret yok'}</span></div>
                <div className="hp-tk-cubuk"><div className="hdm-cubuk"><i style={{ width: `${o.toplam ? (o.yapti / o.toplam) * 100 : 0}%` }} /></div></div>
                <span className="mono" aria-label={`${o.toplam} işin ${o.yapti} tanesi tamam`}>{o.yapti} / {o.toplam}</span>
                <span className="hp-tk-cip">{p.durum === 'taslak' ? <span className="chip gold">Taslak</span> : kalan > 0 && <span className="chip n">{kalan} iş kaldı</span>}</span>
                <button type="button" className="btn" aria-label={`${s.full_name} programını aç`} onClick={() => ac(s.id)}>Programı aç <Icon name="right" size={16} /></button>
              </div>
            )
          })}
        </section>
        ))}
        </>
      )}
      {yeni && (
        <Modal title="Yeni program" sub="Öğrenciyi seç" width={460} onClose={() => setYeni(false)}>
          <label className="field">Öğrenci adı<input type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="En az iki harf yaz" /></label>
          {bulunan.map((s) => <button key={s.id} type="button" className="srow" style={{ minHeight: 52 }} onClick={() => ac(s.id)}><b style={{ flex: 1 }}>{s.full_name}</b><span className="m">{s.class_name}</span></button>)}
          {ara.trim().length > 1 && !bulunan.length && <p className="m">Bu adla öğrenci bulunamadı.</p>}
        </Modal>
      )}
    </>
  )
}
