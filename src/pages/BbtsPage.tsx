// Branş Başarı Takip Sistemi (BBTS, 0110): yöneticiler Hız Yayınları denemelerinde (kurumsal / Türkiye geneli) kademe kademe,
// ders ders okul ortalamasını ve bir önceki denemeye göre değişimi izler. Kurum / okul karnesi yüklenirse Türkiye sırası eklenir.
// Yalnız yönetici (menü + RLS). Öğrenci adı yok; yalnız okul ortalamaları.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '@/components/Icon'
import { denemeKisaAd } from '@/lib/denemeAd'
import { Modal } from '@/components/Modal'
import { useToast } from '@/components/Toast'
import {
  DERS_AD, dersSirasi, degisim, degisimMetni, karneEslestir, karneOku, ondalik, SERI_TR, yon,
  type Degisim, type Karne, type Seri,
} from '@/lib/bbts'
import { karneMetni, sha256, useBbts, useBbtsKaydet, useBbtsOgretmenler, type BbtsSatir } from '@/lib/bbtsData'
import './Bbts.css'

const tarihKisa = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const tarihUzun = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const dersAdi = (k: string) => DERS_AD[k] ?? k

export default function BbtsPage() {
  const q = useBbts()
  const [sp, setSp] = useSearchParams()
  const [yukle, setYukle] = useState<File[] | null>(null)
  const dosya = useRef<HTMLInputElement>(null)
  const satirlar = q.data ?? []
  const takip = satirlar.filter((s) => s.takipte && s.grade != null)
  const kademeler = [...new Set(takip.map((s) => s.grade!))].sort((a, b) => a - b)
  const enSon = [...takip].sort((a, b) => b.exam_date.localeCompare(a.exam_date))[0]?.grade ?? null
  const istenen = Number(sp.get('sinif'))
  const sinif = kademeler.includes(istenen) ? istenen : enSon

  return (
    <>
      <div className="head a">
        <div style={{ minWidth: 0 }}>
          <h1 className="hd">Branş Başarı Takip Sistemi</h1>
          <p className="m" style={{ margin: '4px 0 0', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name="lock" size={14} /> Yalnız yöneticiler görür · Hız Yayınları kurumsal ve Türkiye geneli denemeleri
          </p>
        </div>
        <button className="btn pri" onClick={() => dosya.current?.click()}>
          <Icon name="plus" size={16} /> Karne yükle
        </button>
        <input
          ref={dosya}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          data-testid="bbts-karne-dosya"
          onChange={(e) => {
            const f = [...(e.target.files ?? [])]
            e.target.value = ''
            if (f.length) setYukle(f)
          }}
        />
      </div>

      {q.isError && <p className="card" style={{ padding: 16, color: 'var(--signal)' }}>Veriler yüklenemedi: {(q.error as Error).message}</p>}
      {q.isLoading && <p className="m">Yükleniyor…</p>}

      {!q.isLoading && !kademeler.length && (
        <p className="card bbts-bos">
          Takipte deneme yok. Yayını Hız Yayınları olan denemeler kendiliğinden buraya gelir; aşağıdaki listeden başka denemeleri de takibe alabilirsin.
        </p>
      )}

      {kademeler.length > 0 && (
        <div className="seg a" role="group" aria-label="Kademe" style={{ ['--d' as string]: 1 }}>
          {kademeler.map((k) => (
            <button key={k} aria-pressed={k === sinif} className={k === sinif ? 'hwon' : ''} onClick={() => setSp({ sinif: String(k) }, { replace: true })}>
              {k}. sınıf
            </button>
          ))}
        </div>
      )}

      {sinif != null && <Kademe sinif={sinif} denemeler={takip.filter((s) => s.grade === sinif).sort((a, b) => a.exam_date.localeCompare(b.exam_date))} />}

      {!q.isLoading && <DenemeSecimi satirlar={satirlar} sinif={sinif} />}

      {yukle && <KarneYukle dosyalar={yukle} satirlar={satirlar} onClose={() => setYukle(null)} />}
    </>
  )
}

// ---------------------------------------------------------------- kademe görünümü

function Kademe({ sinif, denemeler }: { sinif: number; denemeler: BbtsSatir[] }) {
  const ogretmen = useBbtsOgretmenler()
  const dersler = [...new Set(denemeler.flatMap((d) => d.dersler.map((x) => x.kod)))].sort(dersSirasi)
  return (
    <>
      <section className="a" style={{ ['--d' as string]: 2 }} aria-label={`${sinif}. sınıf denemeleri`}>
        <h2 className="bbts-baslik">Denemeler <small className="m">· {denemeler.length} deneme, eskiden yeniye</small></h2>
        <ol className="bbts-denemeler" data-testid="bbts-denemeler">
          {denemeler.map((d) => (
            <DenemeKart key={d.id} d={d} />
          ))}
        </ol>
      </section>
      <section className="a" style={{ ['--d' as string]: 3 }} aria-label={`${sinif}. sınıf branşları`}>
        <h2 className="bbts-baslik">Branşlar <small className="m">· okul ortalaması (net) ve bir önceki denemeye göre değişim</small></h2>
        {!dersler.length ? (
          <p className="card bbts-bos">Bu kademedeki denemelerde henüz sonuç yok.</p>
        ) : (
          <div className="bbts-dersler" data-testid="bbts-dersler">
            {dersler.map((k) => (
              <DersKart key={k} kod={k} denemeler={denemeler} ogretmenler={ogretmen(sinif, k)} />
            ))}
          </div>
        )}
        <p className="m bbts-not">
          Netler sistemdeki deneme sonuçlarından hesaplanır. İki denemede dersin soru sayısı farklıysa netler karşılaştırılamaz; değişim başarı yüzdesi
          farkı olarak gösterilir. Türkiye sırası yüklenen kurum karnesinden gelir.
        </p>
      </section>
    </>
  )
}

function SeriEtiket({ s }: { s: Seri }) {
  return <span className={`chip ${s === 'tg' ? 'gold' : 'n'}`}>{SERI_TR[s]}</span>
}

function DenemeKart({ d }: { d: BbtsSatir }) {
  const k = d.secim?.karne ?? null
  return (
    <li className="card bbts-deneme">
      <div className="bbts-deneme-ust">
        <span className="m">{tarihUzun(d.exam_date)}</span>
        <SeriEtiket s={d.seri} />
      </div>
      <b className="bbts-deneme-ad" title={d.name}>{denemeKisaAd(d)}</b>
      <dl className="bbts-kv">
        <div>
          <dt>Öğrenci</dt>
          <dd>{d.n}</dd>
        </div>
        <div>
          <dt>Okul puanı</dt>
          <dd>{d.puan != null ? ondalik(d.puan, 3) : '—'}</dd>
        </div>
        {k?.genel && (
          <>
            <div>
              <dt>Türkiye sırası</dt>
              <dd>
                {k.genel.sira} <small className="m">/ {k.genel.katilim} kurum</small>
              </dd>
            </div>
            <div>
              <dt>Türkiye ort. puan</dt>
              <dd>{ondalik(k.genel.ortalama, 3)}</dd>
            </div>
          </>
        )}
      </dl>
      <span className="m bbts-karne-durum">
        {k ? (
          <>
            <Icon name="check" size={14} /> Karne yüklü{d.secim?.karne_dosya ? ` · ${d.secim.karne_dosya}` : ''}
          </>
        ) : (
          'Karne yüklenmedi'
        )}
      </span>
    </li>
  )
}

function DegisimEtiket({ g }: { g: Degisim | null }) {
  if (!g) return <span className="chip n">İlk deneme</span>
  const y = yon(g)
  return (
    <span className={`chip ${y}`}>
      {y === 'up' && <Icon name="up" size={12} />}
      {y === 'down' && <Icon name="down" size={12} />}
      {degisimMetni(g)}
    </span>
  )
}

function Cizgi({ degerler, ad }: { degerler: (number | null)[]; ad: string }) {
  const v = degerler.map((x, i) => [i, x] as const).filter((p): p is readonly [number, number] => p[1] != null)
  if (v.length < 2) return null
  const w = 120, h = 36, n = degerler.length - 1
  // Ölçek verinin aralığına göre (en az 20 puanlık pencere): küçük değişimler de görünür, düz çizgi yanıltmaz
  const ps = v.map(([, p]) => p)
  const orta = (Math.max(...ps) + Math.min(...ps)) / 2
  const yari = Math.max(10, (Math.max(...ps) - Math.min(...ps)) / 2 + 3)
  const x = (i: number) => 4 + (i / n) * (w - 8)
  const yv = (p: number) => h - 4 - ((p - (orta - yari)) / (2 * yari)) * (h - 8)
  const yol = v.map(([i, p], j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)},${yv(p).toFixed(1)}`).join(' ')
  return (
    <svg className="bbts-cizgi" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`${ad} başarı yüzdesi: ${v.map(([, p]) => `%${ondalik(p, 0)}`).join(', ')}`}>
      <line x1="4" x2={w - 4} y1={yv(v[0]![1])} y2={yv(v[0]![1])} className="bbts-cizgi-orta" />
      <path d={yol} />
      {v.map(([i, p]) => (
        <circle key={i} cx={x(i)} cy={yv(p)} r="2.6" />
      ))}
    </svg>
  )
}

function DersKart({ kod, denemeler, ogretmenler }: { kod: string; denemeler: BbtsSatir[]; ogretmenler: string[] }) {
  const satir = denemeler.map((d, i) => {
    const o = d.dersler.find((x) => x.kod === kod)
    const onceki = denemeler.slice(0, i).reverse().find((p) => p.dersler.some((x) => x.kod === kod))
    const g = o ? degisim(onceki?.dersler.find((x) => x.kod === kod), o) : null
    const kd = d.secim?.karne?.dersler.find((x) => x.kod === kod) ?? null
    return { d, o, g, kd, ilk: !onceki }
  })
  const son = [...satir].reverse().find((s) => s.o)
  return (
    <article className="card bbts-ders" data-testid={`bbts-ders-${kod}`}>
      <header className="bbts-ders-ust">
        <div style={{ minWidth: 0 }}>
          <h3>{dersAdi(kod)}</h3>
          <p className="m bbts-ogretmen">{ogretmenler.length ? ogretmenler.join(', ') : 'Ders ataması yok'}</p>
        </div>
        <Cizgi degerler={satir.map((s) => s.o?.basari ?? null)} ad={dersAdi(kod)} />
      </header>
      {son?.o && (
        <div className="bbts-son">
          <b>{ondalik(son.o.net)}</b>
          <span className="m">net{son.o.soru ? ` / ${son.o.soru} soru` : ''}{son.o.basari != null ? ` · %${ondalik(son.o.basari, 1)}` : ''}</span>
          {!son.ilk && <DegisimEtiket g={son.g} />}
        </div>
      )}
      <table className="bbts-tablo">
        <caption className="sr-only">{dersAdi(kod)} deneme deneme okul ortalaması</caption>
        <thead>
          <tr>
            <th scope="col">Deneme</th>
            <th scope="col">Net</th>
            <th scope="col">Değişim</th>
            <th scope="col">Türkiye</th>
          </tr>
        </thead>
        <tbody>
          {satir.map(({ d, o, g, kd, ilk }) => (
            <tr key={d.id}>
              <th scope="row">
                <span className="bbts-t-tarih">{tarihKisa(d.exam_date)}</span>
                <span className="bbts-t-ad" title={d.name}>
                  {denemeKisaAd(d)}
                </span>
              </th>
              <td>
                {o ? (
                  <>
                    <b>{ondalik(o.net)}</b>
                    {o.basari != null && <small className="m"> %{ondalik(o.basari, 0)}</small>}
                    {kd && Math.abs(kd.net - o.net) >= 0.1 && <small className="m bbts-karne-net">karnede {ondalik(kd.net)}</small>}
                  </>
                ) : (
                  <span className="m">—</span>
                )}
              </td>
              <td>{o ? ilk ? <span className="m">ilk</span> : <DegisimEtiket g={g} /> : null}</td>
              <td>
                {kd?.genelSira ? (
                  <span>
                    {kd.genelSira}
                    {d.secim?.karne?.genel ? <small className="m"> / {d.secim.karne.genel.katilim}</small> : null}
                  </span>
                ) : (
                  <span className="m">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  )
}

// ---------------------------------------------------------------- hangi denemeler takipte

function DenemeSecimi({ satirlar, sinif }: { satirlar: BbtsSatir[]; sinif: number | null }) {
  const kaydet = useBbtsKaydet()
  const toast = useToast()
  const [hepsi, setHepsi] = useState(false)
  const liste = satirlar
    .filter((s) => hepsi || sinif == null || s.grade === sinif)
    .sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0) || a.exam_date.localeCompare(b.exam_date))
  const yaz = (p: Parameters<typeof kaydet.mutate>[0]) => kaydet.mutate(p, { onError: (e) => toast((e as Error).message, 'warn') })
  return (
    <details className="card bbts-secim a" style={{ ['--d' as string]: 4 }}>
      <summary>
        <span>
          <b>Takip edilen denemeler</b>
          <small className="m"> · yayını Hız Yayınları olanlar kendiliğinden takipte; buradan ekleyip çıkarabilirsin</small>
        </span>
      </summary>
      <label className="bbts-hepsi">
        <input type="checkbox" checked={hepsi} onChange={(e) => setHepsi(e.target.checked)} /> Bütün kademeleri göster
      </label>
      <ul className="bbts-secim-liste" data-testid="bbts-secim">
        {liste.map((s) => (
          <li key={s.id}>
            <label className="bbts-secim-ad">
              <input
                type="checkbox"
                checked={s.takipte}
                disabled={kaydet.isPending}
                onChange={(e) => yaz({ exam_id: s.id, dahil: e.target.checked })}
                aria-label={`${s.name} takipte`}
              />
              <span style={{ minWidth: 0 }}>
                <b>{s.name}</b>
                <small className="m">
                  {s.grade ? `${s.grade}. sınıf · ` : ''}
                  {tarihUzun(s.exam_date)} · {s.publisher || 'yayın seçilmemiş'}
                  {s.secim?.karne ? ' · karne yüklü' : ''}
                </small>
              </span>
            </label>
            <select
              aria-label={`${s.name} serisi`}
              value={s.seri}
              disabled={kaydet.isPending}
              onChange={(e) => yaz({ exam_id: s.id, seri: e.target.value as Seri, dahil: s.takipte })}
            >
              <option value="kurumsal">Kurumsal</option>
              <option value="tg">Türkiye geneli</option>
            </select>
            {s.secim?.karne && (
              <button className="btn sm ghost" disabled={kaydet.isPending} onClick={() => yaz({ exam_id: s.id, karne: null })}>
                Karneyi kaldır
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

// ---------------------------------------------------------------- karne yükleme

interface Okunan {
  dosya: File
  karne: Karne | null
  hata: string | null
  examId: string
  sha: string
}

function KarneYukle({ dosyalar, satirlar, onClose }: { dosyalar: File[]; satirlar: BbtsSatir[]; onClose: () => void }) {
  const toast = useToast()
  const kaydet = useBbtsKaydet()
  const [okunan, setOkunan] = useState<Okunan[] | null>(null)
  const [kayit, setKayit] = useState(false)
  useEffect(() => {
    let iptal = false
    void Promise.all(
      dosyalar.map(async (dosya): Promise<Okunan> => {
        try {
          const [sayfalar, sha] = await Promise.all([karneMetni(dosya), sha256(dosya)])
          const karne = karneOku(sayfalar)
          const es = karneEslestir(karne, satirlar, (e) => e.soru)
          return { dosya, karne, hata: null, examId: es?.id ?? '', sha }
        } catch (e) {
          return { dosya, karne: null, hata: (e as Error).message, examId: '', sha: '' }
        }
      }),
    ).then((l) => {
      if (!iptal) setOkunan(l)
    })
    return () => {
      iptal = true
    }
    // Dosyalar pencere açılırken bir kez okunur; deneme listesi yenilense de baştan okunmaz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dosyalar])
  const secenekler = useMemo(() => [...satirlar].sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0) || a.exam_date.localeCompare(b.exam_date)), [satirlar])
  const hazir = (okunan ?? []).filter((o) => o.karne && o.examId)
  const ayni = new Set(hazir.map((o) => o.examId)).size !== hazir.length

  const kaydetHepsi = async () => {
    setKayit(true)
    try {
      for (const o of hazir) {
        const s = satirlar.find((x) => x.id === o.examId)
        await kaydet.mutateAsync({ exam_id: o.examId, dahil: true, seri: s?.secim?.seri ?? null, karne: o.karne, karne_dosya: o.dosya.name.slice(0, 200), karne_sha256: o.sha })
      }
      toast(`${hazir.length} karne kaydedildi.`, 'check')
      onClose()
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setKayit(false)
    }
  }

  return (
    <Modal
      title="Karne yükle"
      sub="PDF bu cihazda okunur; yalnız okunan özet (kurum ortalamaları ve sıralar) kaydedilir."
      width={720}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn pri" disabled={!hazir.length || ayni || kayit} onClick={kaydetHepsi}>
            {kayit ? 'Kaydediliyor…' : `${hazir.length} karneyi kaydet`}
          </button>
        </>
      }
    >
      {!okunan ? (
        <p className="m">Karneler okunuyor…</p>
      ) : (
        <ul className="bbts-yukle" data-testid="bbts-yukle">
          {okunan.map((o, i) => {
            const s = satirlar.find((x) => x.id === o.examId)
            return (
              <li key={i} className={o.hata ? 'hata' : ''}>
                <b className="bbts-yukle-dosya">{o.dosya.name}</b>
                {o.hata ? (
                  <p className="bbts-yukle-hata">
                    <Icon name="warn" size={14} /> {o.hata}
                  </p>
                ) : (
                  o.karne && (
                    <>
                      <p className="m" style={{ margin: 0 }}>
                        {o.karne.baslik || 'Başlık okunamadı'} · {o.karne.dersler.length} ders
                        {o.karne.puan != null ? ` · kurum puanı ${ondalik(o.karne.puan, 3)}` : ''}
                        {o.karne.genel ? ` · Türkiye sırası ${o.karne.genel.sira} / ${o.karne.genel.katilim}` : ''}
                      </p>
                      <label className="field">
                        Deneme
                        <select
                          value={o.examId}
                          onChange={(e) => setOkunan((l) => l!.map((x, j) => (j === i ? { ...x, examId: e.target.value } : x)))}
                        >
                          <option value="">Deneme seç…</option>
                          {secenekler.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.grade ? `${x.grade}. sınıf · ` : ''}
                              {x.name} · {tarihKisa(x.exam_date)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {s?.secim?.karne && <p className="m bbts-yukle-not">Bu denemenin karnesi zaten var; kaydedersen yenisiyle değişir.</p>}
                      {!o.examId && <p className="m bbts-yukle-not">Sistemde aynı adlı deneme bulunamadı; listeden seç.</p>}
                      {o.karne.uyarilar.map((u) => (
                        <p key={u} className="bbts-yukle-hata">
                          <Icon name="warn" size={14} /> {u}
                        </p>
                      ))}
                    </>
                  )
                )}
              </li>
            )
          })}
        </ul>
      )}
      {ayni && <p className="bbts-yukle-hata">İki karne aynı denemeye eşleşmiş; birini değiştir.</p>}
    </Modal>
  )
}
