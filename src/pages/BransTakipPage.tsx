// Branş Bazlı Takip: öğrencinin her dersteki gelişimi deneme deneme, renkli kartlarla; içinde PDF indir.
// Yönetici ve rehber bütün dersleri, branş öğretmeni yalnız kendi branşını (öğrencileri veritabanı sınırlar), veli ve öğrenci
// yalnız kendi öğrencisini görür. Sınıf / okul ortalaması ve sıralama yoktur (kural 3).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Icon } from '@/components/Icon'
import { Seg } from '@/components/Indicator'
import { useToast } from '@/components/Toast'
import { VeriDurumu } from '@/components/VeriDurumu'
import { useAyar } from '@/lib/ayarlar'
import { bransTakip, durumMetni, eksen, netYaz, parcalar, takipDersleri, takipRengi, type TakipDersi } from '@/lib/bransTakip'
import type { KonuStatus } from '@/lib/analiz'
import { useModules, useStudents } from '@/lib/data'
import { fold, trD } from '@/lib/format'
import { ogrenciGoruntulendi } from '@/lib/kvkkData'
import { isFullAccess } from '@/lib/roles'
import { useExamContext } from '@/lib/sinavBaglami'
import type { Student } from '@/lib/types'
import { useMyStudent } from './FamilyPages'
import './BransTakip.css'

/** Öğretmen tarafı: /ogrenciler/:sid/brans */
export function BransTakipOgretmen() {
  const { sid = '' } = useParams()
  const { profile, role } = useAuth()
  const students = useStudents()
  const s = students.data?.find((x) => x.id === sid)
  useEffect(() => {
    if (sid) ogrenciGoruntulendi(sid) // KVKK erişim kaydı (öğrenci sayfasındaki gibi)
  }, [sid])
  if (!s) return students.data ? <div className="empty">Öğrenci bulunamadı.</div> : <VeriDurumu sorgular={[students]} />
  return <Takip key={s.id} s={s} brans={isFullAccess(role!) ? undefined : (profile?.branch ?? null)} geri={`/ogrenciler/${s.id}`} geriAd={s.full_name} />
}

/** Veli / öğrenci: /brans-takip */
export function BransTakipAile() {
  const { s, list, choose, veli, students } = useMyStudent()
  const ayar = useAyar()
  if (!s) return students.data ? <div className="empty">Bağlı öğrenci bulunamadı.</div> : <VeriDurumu sorgular={[students]} />
  return (
    <>
      {list.length > 1 && <Seg label="Çocuk" value={s.id} onChange={choose} options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)} style={{ alignSelf: 'flex-start' }} />}
      <Takip key={s.id} s={s} geri="/ozet" geriAd="Özet" konular={ayar.bool('aile.yanlis_defteri')} aile={veli ? 'veli' : 'ogrenci'} />
    </>
  )
}

const KARE: Record<KonuStatus, [string, string]> = { d: ['✓', 'doğru'], y: ['✕', 'yanlış'], b: ['–', 'boş'], o: ['?', 'okunamadı'], n: ['·', 'sorulmadı'], x: ['·', 'girmedi'] }

/** brans: undefined = bütün dersler; dolu/null = yalnız o branş */
function Takip({ s, brans, geri, geriAd, konular = true, aile }: { s: Student; brans?: string | null; geri: string; geriAd: string; konular?: boolean; aile?: 'veli' | 'ogrenci' }) {
  const mods = useModules()
  const ayar = useAyar()
  const toast = useToast()
  const q = useExamContext(s.grade, mods.lgs)
  const ds = q.data
  const [sec, setSec] = useState<string | null>(null)
  const [mesgul, setMesgul] = useState(false)
  const dersler = useMemo(() => (ds ? bransTakip(ds, s.id, brans === undefined ? null : takipDersleri(ds.subjects, brans), konular) : []), [ds, s.id, brans, konular])
  // Matematik açık gelir; yoksa ilk ders
  const d = dersler.find((x) => x.code === sec) ?? dersler.find((x) => x.code === 'MAT') ?? dersler[0]
  const yks = q.kind === 'YKS'

  async function pdf() {
    if (!d) return
    setMesgul(true)
    try {
      const { bransTakipPdfBlob } = await import('@/lib/pdf')
      const blob = await bransTakipPdfBlob({
        logo: ayar.bool('rapor.logo'),
        student: s.full_name,
        className: s.class_name ?? '',
        reportDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        altBilgi: ayar.text('rapor.veli_alt_bilgi'),
        oturum: yks ? q.fam : undefined,
        ders: d,
        diger: dersler.filter((x) => x !== d),
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Brans-Takip_${fold(`${s.full_name} ${d.ad}`).replace(/[^\p{L}\d]+/gu, '-')}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch {
      toast('PDF oluşturulamadı', 'warn')
    } finally {
      setMesgul(false)
    }
  }

  return (
    <div className="bt">
      <Link className="btn ghost" to={geri} style={{ justifySelf: 'start' }}>
        <Icon name="back" size={16} stroke={2} />
        {geriAd}
      </Link>
      <header className="bt-ust">
        <div>
          <span className="m">
            {s.full_name} · {s.class_name}
          </span>
          <h1 className="hd">Branş Bazlı Takip</h1>
          <span className="m">
            {aile ? 'Her dersin netleri, deneme deneme.' : brans ? `Yalnız kendi branşın: ${brans}.` : 'Her dersin netleri deneme deneme; ayrıntı için bir derse dokun.'}
          </span>
        </div>
        {yks && <Seg label="Oturum" value={q.fam} onChange={(f) => (q.setFam(f), setSec(null))} options={(['TYT', 'AYT'] as const).map((x) => [x, x] as const)} />}
        {d && (
          <button className="btn pri" onClick={pdf} disabled={mesgul}>
            <Icon name="doc" size={18} /> {mesgul ? 'Hazırlanıyor…' : 'PDF indir'}
          </button>
        )}
      </header>
      {!mods.lgs ? (
        <div className="empty">Deneme analizi bu okulda kapalı.</div>
      ) : !ds ? (
        <VeriDurumu sorgular={[q]} />
      ) : !d ? (
        <div className="empty">{brans === undefined ? `Henüz yayınlanmış ${yks ? `${q.fam} ` : ''}deneme sonucu yok.` : `Bu öğrencinin denemelerinde ${brans ?? 'branşın'} dersi yok.`}</div>
      ) : (
        <>
          {dersler.length > 1 && (
            <div className="bt-kartlar" role="group" aria-label="Dersler">
              {dersler.map((x) => (
                <Kart key={x.code} d={x} secili={x === d} onClick={() => setSec(x.code)} />
              ))}
            </div>
          )}
          <Detay d={d} konular={konular} />
        </>
      )}
    </div>
  )
}

const renk = (code: string) => ({ ['--c' as string]: takipRengi(code) }) as CSSProperties

function Kart({ d, secili, onClick }: { d: TakipDersi; secili: boolean; onClick: () => void }) {
  const e = eksen(d)
  const n = d.satirlar.length
  const x = (i: number) => (n > 1 ? 5 + (i * 190) / (n - 1) : 100)
  const y = (v: number) => 41 - ((v - e.alt) / (e.ust - e.alt)) * 36
  const nets = d.satirlar.map((r) => r.sonuc?.net ?? null)
  const son = nets.findLastIndex((v) => v != null)
  return (
    <button className="bt-kart" style={renk(d.code)} aria-pressed={secili} onClick={onClick} data-testid="brans-kart">
      <span className="bt-kbas">
        <span className="bt-harf" aria-hidden="true">
          {d.ad.replace(/^(TYT|AYT|T\.C\.)\s*/, '')[0]}
        </span>
        <b>{d.ad}</b>
      </span>
      <span className="bt-net">
        <span>
          {netYaz(d.son)} <small>/ {d.q} net</small>
        </span>
        <span className={`bt-rozet ${d.durum}`}>{durumMetni(d)}</span>
      </span>
      <svg className="bt-mini" viewBox="0 0 200 46" preserveAspectRatio="none" aria-hidden="true">
        <path d={parcalar(nets, x, y)} fill="none" stroke="var(--cl)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d={`M${x(son)} ${y(nets[son]!)}h.01`} stroke="var(--cl)" strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </button>
  )
}

function Detay({ d, konular }: { d: TakipDersi; konular: boolean }) {
  const [hepsi, setHepsi] = useState(false)
  const liste = hepsi ? d.konular : d.konular.slice(0, 6)
  return (
    <section className="bt-detay" style={renk(d.code)} aria-label={`${d.ad} gelişimi`} data-testid="brans-detay">
      <div className="bt-kutu bt-soz" aria-live="polite">
        <h2>{d.ad}</h2>
        <p>{d.cumle}</p>
      </div>
      {(
        [
          ['Son deneme', netYaz(d.son)],
          ['En yüksek', netYaz(d.enYuksek)],
          ['Kendi ortalaması', netYaz(d.ortalama, 1)],
          ['Girilen deneme', String(d.giren)],
        ] as const
      ).map(([k, v]) => (
        <div key={k} className="bt-kutu bt-sayi">
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      <div className="bt-kutu">
        <h3>Deneme deneme net</h3>
        <Grafik d={d} />
        {d.ilk != null && <p className="bt-aciklama">Kesikli çizgiler: ilk 3 ve son 3 denemenin ortalaması.</p>}
      </div>
      <div className={`bt-kutu bt-yari ${konular ? '' : 'tam'}`}>
        <h3>Denemeler</h3>
        <table className="bt-tablo">
          <thead>
            <tr>
              <th>Deneme</th>
              <th>Doğru</th>
              <th>Yanlış</th>
              <th>Boş</th>
              <th>Net</th>
              <th>Değişim</th>
            </tr>
          </thead>
          <tbody>
            {[...d.satirlar].reverse().map((r) => (
              <tr key={r.id}>
                <td>
                  {r.ad}
                  <span className="m">
                    {trD(r.tarih)}
                    {r.q && r.q !== d.q ? ` · ${r.q} soru` : ''}
                  </span>
                </td>
                {r.sonuc ? (
                  <>
                    <td>{r.sonuc.d}</td>
                    <td>{r.sonuc.y}</td>
                    <td>{r.sonuc.b}</td>
                    <td>
                      <b>{netYaz(r.sonuc.net)}</b>
                    </td>
                    <td className={r.degisim == null || Math.abs(r.degisim) < 0.005 ? '' : r.degisim > 0 ? 'up' : 'down'}>
                      {r.degisim == null ? '—' : Math.abs(r.degisim) < 0.005 ? 'Aynı' : `${r.degisim > 0 ? '↑' : '↓'} ${netYaz(Math.abs(r.degisim))}`}
                    </td>
                  </>
                ) : (
                  <td colSpan={5} className="m">
                    Bu derste sonuç yok
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {konular && (
        <div className="bt-kutu bt-yari">
          <h3>Tekrar eden konular</h3>
          {liste.length ? (
            <>
              {liste.map((k) => (
                <div key={k.konu} className="bt-konu">
                  <div>
                    <b>{k.konu}</b>
                    <span className="m">{k.kez} denemede yanlış</span>
                  </div>
                  <div className="bt-kareler">
                    {k.hist.map((h, i) => (
                      <span key={i} className={`bt-kare ${h}`} role="img" aria-label={`${d.satirlar[i]!.gun}: ${KARE[h][1]}`} title={`${d.satirlar[i]!.ad} (${d.satirlar[i]!.gun}): ${KARE[h][1]}`}>
                        {KARE[h][0]}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {d.konular.length > 6 && (
                <button className="btn" style={{ marginTop: 10, minHeight: 44 }} onClick={() => setHepsi(!hepsi)}>
                  {hepsi ? 'Daha az göster' : `${d.konular.length - 6} konu daha`}
                </button>
              )}
              <p className="bt-aciklama">Kutular eskiden yeniye denemeler: ✓ doğru, ✕ yanlış, – boş, ? okunamadı, · sorulmadı.</p>
            </>
          ) : (
            <p className="m">Birden çok denemede yanlış çıkan konu yok.</p>
          )}
        </div>
      )}
    </section>
  )
}

function Grafik({ d }: { d: TakipDersi }) {
  const kap = useRef<HTMLDivElement>(null)
  const [gen, setGen] = useState(640)
  useEffect(() => {
    const el = kap.current
    if (!el) return
    const o = new ResizeObserver(() => setGen(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const n = d.satirlar.length
  const W = Math.max(gen, n * 40 + 40)
  const H = 280
  const [sol, sag, ust, alt] = [30, 14, 26, 44]
  const adim = (W - sol - sag) / n
  const e = eksen(d)
  const x = (i: number) => sol + adim * (i + 0.5)
  const y = (v: number) => H - alt - ((v - e.alt) / (e.ust - e.alt)) * (H - alt - ust)
  const nets = d.satirlar.map((r) => r.sonuc?.net ?? null)
  const dolu = nets.flatMap((v, i) => (v == null ? [] : [i]))
  // İlk 3 / son 3 bandı: 6'dan az denemede iki grup çakışır, o zaman yalnız ortalama çizgileri konur
  const gruplar = d.ilk != null ? ([[dolu.slice(0, 3), d.ilk, 'İlk 3'], [dolu.slice(-3), d.sonOrt!, 'Son 3']] as const) : []
  useEffect(() => {
    if (kap.current) kap.current.scrollLeft = kap.current.scrollWidth
  }, [d.code, W])
  return (
    <div className="bt-grafik" ref={kap} tabIndex={W > gen ? 0 : undefined}>
      <svg width={W} height={H} role="img" aria-label={`${d.ad} netleri: ${d.satirlar.map((r) => `${r.gun} ${r.sonuc ? netYaz(r.sonuc.net) : 'sonuç yok'}`).join(', ')}`}>
        {e.cizgiler.map((g) => (
          <g key={g}>
            <path d={`M${sol} ${y(g)}H${W - sag}`} stroke="var(--line)" />
            <text x={sol - 8} y={y(g) + 4} fontSize="12" textAnchor="end" fill="var(--ink-muted)">
              {g}
            </text>
          </g>
        ))}
        {gruplar.map(([k, o, ad], j) => {
          const [a, z] = [x(k[0]!) - adim * 0.42, x(k[2]!) + adim * 0.42]
          return (
            <g key={ad}>
              {dolu.length >= 6 && <rect x={a} y={ust - 18} width={z - a} height={H - alt - ust + 18} rx="12" fill="var(--c)" opacity={j ? 0.16 : 0.08} />}
              <path d={`M${a} ${y(o)}H${z}`} stroke="var(--cl)" strokeWidth="2" strokeDasharray="5 5" opacity=".8" />
              <text x={(a + z) / 2} y={ust - 3} fontSize="12.5" fontWeight="600" textAnchor="middle" fill="var(--ink-2)">
                {dolu.length >= 6 ? `${ad}: ort. ${netYaz(o, 1)}` : ''}
              </text>
            </g>
          )
        })}
        <path d={parcalar(nets, x, y)} fill="none" stroke="var(--cl)" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
        {d.satirlar.map((r, i) => {
          const [gun, ay] = r.gun.split(' ')
          return (
            <g key={r.id}>
              <text x={x(i)} y={H - alt + 19} fontSize="12" textAnchor="middle" fill="var(--ink-muted)">
                {gun}
                <tspan x={x(i)} dy="15">
                  {ay}
                </tspan>
              </text>
              {r.sonuc ? (
                <>
                  <circle cx={x(i)} cy={y(r.sonuc.net)} r="5.5" fill="var(--surface)" stroke="var(--cl)" strokeWidth="3" />
                  <text x={x(i)} y={y(r.sonuc.net) + (y(r.sonuc.net) < ust + 24 ? 21 : -11)} fontSize="13" fontWeight="600" textAnchor="middle" fill="var(--ink)" stroke="var(--surface)" strokeWidth="3" paintOrder="stroke">
                    {netYaz(r.sonuc.net, 1)}
                  </text>
                </>
              ) : (
                <text x={x(i)} y={y(e.alt) - 8} fontSize="12" textAnchor="middle" fill="var(--ink-muted)">
                  yok
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
