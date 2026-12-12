// Denemeler → "Deneme oturma planı": seçilen sınıflar için rastgele, tekli sıralı oturma planı ve kitapçık dağıtımı.
// Veritabanına yazılmaz; plan ekranda oluşur, görsel (PNG) ya da PDF olarak iner. Mantık: lib/oturmaPlani.ts, çıktı: lib/oturmaPlaniCikti.tsx.
import { useMemo, useState } from 'react'
import { useClasses, useStudents } from '@/lib/data'
import { useSchoolInfo } from '@/lib/files'
import { useAyar } from '@/lib/ayarlar'
import { todayISO } from '@/lib/format'
import { KURUM } from '@/lib/kurum'
import { oturmaPlaniOlustur, sutunSayisi, type OturmaPlani } from '@/lib/oturmaPlani'
import { useToast } from '@/components/Toast'
import { Icon } from '@/components/Icon'
import './OturmaPlani.css'

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
const dosyaAdi = (t: string) =>
  t
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'Deneme'

export default function OturmaPlaniBolumu() {
  const classes = useClasses()
  const students = useStudents()
  const school = useSchoolInfo()
  const ayar = useAyar()
  const toast = useToast()
  const [ad, setAd] = useState('')
  const [tarih, setTarih] = useState(todayISO())
  const [secili, setSecili] = useState<string[]>([])
  const [kitapcik, setKitapcik] = useState(true)
  const [planlar, setPlanlar] = useState<OturmaPlani[]>([])
  const [sutun, setSutun] = useState<Record<string, number>>({})
  const [mesgul, setMesgul] = useState<string | null>(null)

  const sinifOgr = useMemo(() => {
    const m = new Map<string, { id: string; full_name: string }[]>()
    for (const s of students.data ?? []) if (s.class_id) m.set(s.class_id, [...(m.get(s.class_id) ?? []), s])
    return m
  }, [students.data])
  const siniflar = useMemo(
    () => (classes.data ?? []).filter((c) => c.active !== false && (sinifOgr.get(c.id)?.length ?? 0) > 0),
    [classes.data, sinifOgr],
  )
  const ad_ = (id: string) => siniflar.find((c) => c.id === id)?.name ?? ''
  const duzeyler = [...new Set(siniflar.map((c) => c.grade))]

  function olustur(ids: string[], eski: OturmaPlani[] = planlar, sut = sutun) {
    const yeni = ids.map((id) => oturmaPlaniOlustur(ad_(id), sinifOgr.get(id) ?? [], { kitapcik, sutun: sut[id] }))
    const yer = new Map(ids.map((id, i) => [ad_(id), yeni[i]!]))
    const kalan = eski.filter((p) => !yer.has(p.sinif))
    return [...kalan, ...yeni].sort((a, b) => {
      const ia = siniflar.findIndex((c) => c.name === a.sinif)
      const ib = siniflar.findIndex((c) => c.name === b.sinif)
      return ia - ib
    })
  }
  const idOf = (sinif: string) => siniflar.find((c) => c.name === sinif)?.id ?? ''
  const bilgi = () => ({ okul: school.data?.name ?? KURUM.ad, deneme: ad.trim() || 'Deneme', tarih, logo: ayar.bool('rapor.logo') })

  async function indir(tur: 'png' | 'pdf', ps: OturmaPlani[], anahtar: string) {
    if (!ps.length) return
    setMesgul(anahtar)
    try {
      const m = await import('@/lib/oturmaPlaniCikti')
      const ek = ps.length === 1 ? `_${ps[0]!.sinif.replace(/[^\p{L}\p{N}]+/gu, '')}` : ''
      const blob = tur === 'png' ? await m.oturmaPng(ps[0]!, bilgi()) : await m.oturmaPdf(ps, bilgi())
      saveBlob(blob, `Oturma-Plani_${dosyaAdi(ad || 'Deneme')}${ek}_${tarih}.${tur}`)
    } catch {
      toast(tur === 'pdf' ? 'PDF oluşturulamadı.' : 'Görsel oluşturulamadı.', 'warn')
    } finally {
      setMesgul(null)
    }
  }

  const toggle = (id: string) => setSecili((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const duzeyTumu = (g: number) => {
    const ids = siniflar.filter((c) => c.grade === g).map((c) => c.id)
    setSecili((s) => (ids.every((i) => s.includes(i)) ? s.filter((x) => !ids.includes(x)) : [...new Set([...s, ...ids])]))
  }

  if (classes.isLoading || students.isLoading) return <p className="m">Yükleniyor…</p>
  if (!siniflar.length) return <p className="m">Öğrencisi olan sınıf yok.</p>

  return (
    <div className="op">
      <div className="op-ust">
        <label className="field" htmlFor="opAd">
          Deneme adı
          <input id="opAd" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Ör. TG-1" maxLength={80} />
        </label>
        <label className="field" htmlFor="opTarih">
          Tarih
          <input id="opTarih" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} />
        </label>
      </div>
      <div className="field" role="group" aria-labelledby="opSinifEt">
        <span id="opSinifEt">Sınıflar</span>
        <div className="op-chips">
          {siniflar.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`op-chip${secili.includes(c.id) ? ' on' : ''}`}
              aria-pressed={secili.includes(c.id)}
              aria-label={`${c.name} (${sinifOgr.get(c.id)?.length} öğrenci)`}
              onClick={() => toggle(c.id)}
            >
              {secili.includes(c.id) && <Icon name="check" size={14} />}
              {c.name}
              <small>{sinifOgr.get(c.id)?.length}</small>
            </button>
          ))}
        </div>
        {duzeyler.length > 1 && (
          <div className="op-chips op-duzey">
            {duzeyler.map((g) => (
              <button key={g} type="button" className="btn ghost" onClick={() => duzeyTumu(g)}>
                Tüm {g}. sınıflar
              </button>
            ))}
          </div>
        )}
      </div>
      <label className="op-onay">
        <input type="checkbox" checked={kitapcik} onChange={(e) => setKitapcik(e.target.checked)} />
        Kitapçık A/B dağıt (yan yana ve arka arkaya oturanlar farklı kitapçık alır)
      </label>
      <div className="op-btns">
        <button
          type="button"
          className="btn pri"
          style={{ minHeight: 44 }}
          disabled={!secili.length}
          onClick={() => setPlanlar(olustur(secili, []))}
        >
          <Icon name="repeat" size={16} /> {planlar.length ? 'Yeniden oluştur' : 'Plan oluştur'}
        </button>
        {planlar.length > 0 && (
          <button type="button" className="btn" style={{ minHeight: 44 }} disabled={!!mesgul} onClick={() => indir('pdf', planlar, 'hepsi')}>
            {mesgul === 'hepsi' ? <span className="spinner" aria-hidden="true" /> : <Icon name="doc" size={16} />}
            {planlar.length > 1 ? `Tümünü PDF indir (${planlar.length} sınıf)` : 'PDF indir'}
          </button>
        )}
        <span className="m op-not">Sıralar tekli; yerler her oluşturmada rastgele değişir.</span>
      </div>

      {planlar.length > 0 && (
        <div className="op-kartlar">
          {planlar.map((p) => {
            const id = idOf(p.sinif)
            const n = p.koltuklar.flat().filter(Boolean).length
            return (
              <section key={p.sinif} className="op-kart" data-testid="oturma-kart" aria-label={`${p.sinif} oturma planı`}>
                <div className="op-kh">
                  <h4>{p.sinif}</h4>
                  <span className="m">
                    {n} öğrenci · {p.sutun} sütun · {p.satir} sıra
                  </span>
                  <label className="op-sutun">
                    Sütun
                    <select
                      value={sutun[id] ?? 0}
                      onChange={(e) => {
                        const s = { ...sutun, [id]: Number(e.target.value) }
                        setSutun(s)
                        setPlanlar(olustur([id], planlar, s))
                      }}
                    >
                      <option value={0}>Otomatik ({sutunSayisi(n)})</option>
                      {[2, 3, 4, 5, 6].filter((x) => x <= n).map((x) => (
                        <option key={x} value={x}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="op-mini">
                  <div className="op-tahta">TAHTA</div>
                  <div className="op-izgara" style={{ gridTemplateColumns: `repeat(${p.sutun}, 1fr)` }}>
                    {p.koltuklar.flat().map((k, i) =>
                      k ? (
                        <div key={k.id} className={`op-sira${k.kitapcik ? ` k${k.kitapcik}` : ''}`} title={`${k.ad} ${k.soyad}`}>
                          {k.kitapcik && <b aria-label={`${k.kitapcik} kitapçığı`}>{k.kitapcik}</b>}
                          <span>
                            {k.ad} {k.soyad ? `${k.soyad[0]}.` : ''}
                          </span>
                        </div>
                      ) : (
                        <div key={`bos${i}`} className="op-sira bos" aria-hidden="true" />
                      ),
                    )}
                  </div>
                </div>
                <div className="op-btns">
                  <button type="button" className="btn" style={{ minHeight: 44 }} onClick={() => setPlanlar(olustur([id]))}>
                    <Icon name="repeat" size={16} /> Yeniden karıştır
                  </button>
                  <button type="button" className="btn" style={{ minHeight: 44 }} disabled={!!mesgul} onClick={() => indir('png', [p], `png${p.sinif}`)}>
                    {mesgul === `png${p.sinif}` ? <span className="spinner" aria-hidden="true" /> : <Icon name="image" size={16} />} Görsel indir
                  </button>
                  <button type="button" className="btn" style={{ minHeight: 44 }} disabled={!!mesgul} onClick={() => indir('pdf', [p], `pdf${p.sinif}`)}>
                    {mesgul === `pdf${p.sinif}` ? <span className="spinner" aria-hidden="true" /> : <Icon name="doc" size={16} />} PDF indir
                  </button>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
