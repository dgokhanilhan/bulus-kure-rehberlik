// Etüt → Öğrenci Programı (rehber/yönetici): seçilen cumartesinin programı öğrenci öğrenci. Sınıflar açılır; her öğrenci
// için görsel (PNG) ve PDF indirilir ya da veliye WhatsApp'tan gönderilir. Sistemi kullanmayan veliler (ör. 5-6. sınıf)
// için. Veri yalnız okunur; yetki veritabanında (RLS). Görsel/PDF kodu yalnız düğmeye basılınca yüklenir.
import { useMemo, useRef, useState } from 'react'
import { usePeople, useStudents } from '@/lib/data'
import { useSchoolInfo } from '@/lib/files'
import { useAyar } from '@/lib/ayarlar'
import { useToast } from '@/components/Toast'
import { Icon } from '@/components/Icon'
import { trDW, todayISO } from '@/lib/format'
import { KURUM } from '@/lib/kurum'
import { KADEME_TR, type Kademe } from '@/lib/etut'
import { useEtutGunler, useEtutHucreler } from '@/lib/etutData'
import { whatsappPaylas } from '@/lib/paylas'
import { ogrenciProgramlari, programDosyaAdi, programOzeti, uzunTarih, type OgrenciProgram } from '@/lib/ogrenciProgrami'

const kademeOf = (grade?: number | null): Kademe | null => (!grade ? null : grade >= 9 ? 'lise' : grade >= 5 ? 'ortaokul' : null)

interface Satir {
  id: string
  ad: string
  sinif: string
  program?: OgrenciProgram
}

function indir(blob: Blob, dosya: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = dosya
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

export function OgrenciProgrami() {
  const toast = useToast()
  const ayar = useAyar()
  const school = useSchoolInfo()
  const people = usePeople()
  const students = useStudents()
  const gunler = useEtutGunler()
  const today = todayISO()
  const [kademe, setKademe] = useState<Kademe>('ortaokul')
  const tarihler = useMemo(
    () => [...new Set((gunler.data ?? []).filter((g) => g.kademe === kademe).map((g) => g.tarih))].sort(),
    [gunler.data, kademe],
  )
  const gelecek = tarihler.filter((t) => t >= today)
  const gecmis = tarihler.filter((t) => t < today).reverse()
  const [secili, setSecili] = useState<string | null>(null)
  // Varsayılan: en yakın gelecek cumartesi; yoksa en son program
  const tarih = secili && tarihler.includes(secili) ? secili : (gelecek[0] ?? gecmis[0] ?? null)
  const gun = (gunler.data ?? []).find((g) => g.tarih === tarih && g.kademe === kademe) ?? null
  const hucreler = useEtutHucreler(gun?.id)
  const [ara, setAra] = useState('')
  const [acik, setAcik] = useState<Set<string>>(new Set())
  const [mesgul, setMesgul] = useState<string | null>(null)
  // WhatsApp: tarayıcı dokunuş isterse ('izin') hazır görsel saklanır; ikinci basışta hemen paylaşılır
  const waHazir = useRef<{ key: string; blob: Blob } | null>(null)

  const programlar = useMemo(() => {
    if (!gun) return new Map<string, OgrenciProgram>()
    const branslar = new Map((people.data ?? []).map((p) => [p.id, p.branch]))
    return ogrenciProgramlari(hucreler.data ?? [], gun.saatler, branslar)
  }, [gun, hucreler.data, people.data])

  // Sınıflar: kademedeki öğrenciler + programda olup listede bulunmayanlar (ör. arşivlenmiş)
  const siniflar = useMemo(() => {
    const satirlar: Satir[] = (students.data ?? [])
      .filter((s) => kademeOf(s.grade) === kademe || programlar.has(s.id))
      .map((s) => ({ id: s.id, ad: s.full_name, sinif: s.class_name || 'Sınıfsız', program: programlar.get(s.id) }))
    const bilinen = new Set(satirlar.map((s) => s.id))
    for (const h of hucreler.data ?? [])
      for (const o of h.etut_ogrenciler)
        if (!bilinen.has(o.student_id)) {
          bilinen.add(o.student_id)
          satirlar.push({ id: o.student_id, ad: o.student_name, sinif: o.class_name || 'Sınıfsız', program: programlar.get(o.student_id) })
        }
    const m = new Map<string, Satir[]>()
    for (const s of satirlar) m.set(s.sinif, [...(m.get(s.sinif) ?? []), s])
    return [...m.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'tr', { numeric: true }))
      .map(([sinif, l]) => ({ sinif, ogrenciler: l.sort((a, b) => a.ad.localeCompare(b.ad, 'tr')) }))
  }, [students.data, hucreler.data, programlar, kademe])

  const q = ara.trim().toLocaleLowerCase('tr-TR')
  const gorunen = q
    ? siniflar.map((c) => ({ ...c, ogrenciler: c.ogrenciler.filter((s) => s.ad.toLocaleLowerCase('tr-TR').includes(q)) })).filter((c) => c.ogrenciler.length)
    : siniflar
  const toplam = siniflar.reduce((n, c) => n + c.ogrenciler.length, 0)
  const etutlu = siniflar.reduce((n, c) => n + c.ogrenciler.filter((s) => s.program).length, 0)

  const ortak = () => ({
    okul: school.data?.name ?? KURUM.ad,
    alanAdi: KURUM.alanAdi,
    kademe: KADEME_TR[kademe],
    tarih: gun!.tarih,
    saatler: gun!.saatler,
    hazirlanma: new Date().toLocaleDateString('tr-TR'),
    logo: ayar.bool('rapor.logo'),
  })
  async function gorsel(s: Satir): Promise<Blob> {
    const { programGorseli } = await import('@/lib/ogrenciProgramiGorsel')
    return programGorseli({ ...ortak(), ad: s.ad, sinif: s.sinif, program: s.program! })
  }
  async function pdfOlustur(l: Satir[]): Promise<Blob> {
    const { programPdf } = await import('@/lib/ogrenciProgramiPdf')
    return programPdf({ ...ortak(), ogrenciler: l.map((s) => ({ ad: s.ad, sinif: s.sinif, program: s.program! })) })
  }
  async function calis(key: string, f: () => Promise<void>, hata: string) {
    if (mesgul) return
    setMesgul(key)
    try {
      await f()
    } catch {
      toast(hata, 'warn')
    } finally {
      setMesgul(null)
    }
  }
  const gorselIndir = (s: Satir) => calis(`g-${s.id}`, async () => indir(await gorsel(s), programDosyaAdi(s.ad, gun!.tarih, 'png')), 'Görsel oluşturulamadı.')
  const pdfIndir = (s: Satir) => calis(`p-${s.id}`, async () => indir(await pdfOlustur([s]), programDosyaAdi(s.ad, gun!.tarih, 'pdf')), 'PDF oluşturulamadı.')
  const sinifPdf = (sinif: string, l: Satir[]) =>
    calis(
      `c-${sinif}`,
      async () => indir(await pdfOlustur(l), `Etut-Programi_${sinif.replace(/[^\w-]+/g, '-')}_${gun!.tarih}.pdf`),
      'PDF oluşturulamadı.',
    )
  async function whatsapp(s: Satir) {
    const key = `w-${s.id}-${gun!.id}`
    const hazir = waHazir.current?.key === key ? waHazir.current.blob : null
    await calis(
      key,
      async () => {
        const blob = hazir ?? (await gorsel(s))
        const r = await whatsappPaylas(blob, programDosyaAdi(s.ad, gun!.tarih, 'png'), `${s.ad} · ${uzunTarih(gun!.tarih)} etüt programı`)
        waHazir.current = r === 'izin' ? { key, blob } : null
        if (r === 'izin') toast('Görsel hazır; paylaşmak için "WhatsApp"a yeniden bas.', 'doc')
        if (r === 'indirildi') toast('Görsel indirildi; WhatsApp’ta veliyi seçip görseli ekle.', 'doc')
      },
      'Görsel oluşturulamadı.',
    )
  }
  const ac = (sinif: string) =>
    setAcik((a) => {
      const n = new Set(a)
      if (n.has(sinif)) n.delete(sinif)
      else n.add(sinif)
      return n
    })

  const yukleniyor = gunler.isLoading || students.isLoading || (!!gun && hucreler.isLoading)
  return (
    <>
      <header className="page-intro">
        <span className="label">Rehberlik · Cumartesi</span>
        <h1 className="hd">Etüt</h1>
        <p className="m">Her öğrencinin cumartesi etüt programını görsel ya da PDF olarak indir, veliye WhatsApp'tan gönder.</p>
      </header>
      <section className="card et-card">
        <div className="et-bar">
          <label className="field">
            Cumartesi
            <select value={tarih ?? ''} onChange={(e) => setSecili(e.target.value)} disabled={!tarihler.length}>
              {!tarihler.length && <option value="">Program yok</option>}
              {gelecek.map((t) => (
                <option key={t} value={t}>
                  {trDW(t)}
                </option>
              ))}
              {gecmis.length > 0 && (
                <optgroup label="Geçmiş">
                  {gecmis.map((t) => (
                    <option key={t} value={t}>
                      {trDW(t)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <div className="seg" role="group" aria-label="Kademe">
            {(['ortaokul', 'lise'] as Kademe[]).map((k) => (
              <button key={k} aria-pressed={kademe === k} className={kademe === k ? 'hwon' : ''} onClick={() => setKademe(k)}>
                {KADEME_TR[k]}
              </button>
            ))}
          </div>
          <label className="field et-op-ara">
            Öğrenci ara
            <input type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ad yaz…" />
          </label>
        </div>
      </section>

      {yukleniyor ? (
        <p className="m">Yükleniyor…</p>
      ) : !gun ? (
        <p className="m">{KADEME_TR[kademe]} için hazırlanmış cumartesi programı yok. Programı "Program" sekmesinde hazırla.</p>
      ) : (
        <>
          <div className="et-op-ozet">
            <div className="card">
              <b>{etutlu}</b>
              <span className="m">öğrencinin bu cumartesi etüdü var</span>
            </div>
            <div className="card">
              <b>{toplam - etutlu}</b>
              <span className="m">öğrencinin etüdü yok</span>
            </div>
            <div className="card">
              <b>{siniflar.length}</b>
              <span className="m">sınıf</span>
            </div>
          </div>
          {!gorunen.length && <p className="m">Aramaya uyan öğrenci yok.</p>}
          <div className="et-op-siniflar">
            {gorunen.map((c) => {
              const ac_ = !!q || acik.has(c.sinif)
              const etutluler = c.ogrenciler.filter((s) => s.program)
              return (
                <section key={c.sinif} className={`card et-op-sinif${ac_ ? ' open' : ''}`}>
                  <div className="et-op-bas">
                    <button className="et-op-ac" aria-expanded={ac_} onClick={() => ac(c.sinif)}>
                      <Icon name={ac_ ? 'down' : 'right'} size={16} />
                      <b>{c.sinif}</b>
                      <span className="m">
                        {c.ogrenciler.length} öğrenci · {etutluler.length} öğrencinin etüdü var
                      </span>
                    </button>
                    {etutluler.length > 0 && (
                      <button className="btn sm" disabled={!!mesgul} onClick={() => sinifPdf(c.sinif, etutluler)} aria-label={`${c.sinif} sınıfının tüm programlarını PDF indir`}>
                        <Icon name="doc" size={15} /> {mesgul === `c-${c.sinif}` ? 'Hazırlanıyor…' : 'Sınıfın tüm PDF’i'}
                      </button>
                    )}
                  </div>
                  {ac_ && (
                    <ul className="et-op-liste">
                      {c.ogrenciler.map((s) => (
                        <li key={s.id}>
                          <div className="et-op-ad">
                            <b>{s.ad}</b>
                            <span className="m">{programOzeti(s.program)}</span>
                          </div>
                          {s.program && (
                            <div className="et-op-btn">
                              <button className="btn sm" disabled={!!mesgul} onClick={() => gorselIndir(s)} aria-label={`${s.ad} programını görsel indir`}>
                                <Icon name="image" size={15} /> {mesgul === `g-${s.id}` ? 'Hazırlanıyor…' : 'Görsel'}
                              </button>
                              <button className="btn sm" disabled={!!mesgul} onClick={() => pdfIndir(s)} aria-label={`${s.ad} programını PDF indir`}>
                                <Icon name="doc" size={15} /> {mesgul === `p-${s.id}` ? 'Hazırlanıyor…' : 'PDF'}
                              </button>
                              <button className="btn sm pri" disabled={!!mesgul} onClick={() => whatsapp(s)} aria-label={`${s.ad} programını WhatsApp ile gönder`}>
                                <Icon name="chat" size={15} /> {mesgul?.startsWith(`w-${s.id}`) ? 'Hazırlanıyor…' : 'WhatsApp'}
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
