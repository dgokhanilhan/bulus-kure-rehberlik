// Öğrenci dosyası → Hedef: 8. sınıf LGS liseleri, 11–12. sınıf YKS lisans ve ön lisans programları. Öğrencinin son denemelerinin puanı
// (en çok 3 deneme ortalaması) taban puanlarla karşılaştırılır; her yerde "deneme puanına göre tahmini" yazar.
// Liste: Yönetim → Hedef listeleri (YKS yerleşik ÖSYM Tablo-4; LGS okulun yüklediği). Öneri listesi yalnız öğretmen ekranında; seçilen hedefler veli / öğrenci Özeti'nde salt okunur (AileHedefler, 0060).
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/auth/AuthProvider'
import { useAyar } from '@/lib/ayarlar'
import { fmt } from '@/lib/analiz'
import { HedefSimulator } from './HedefSimulator'
import { HedefYolu } from './HedefYolu'
import { hedefDenemesi, hedefSinavi, ornekDuraklar, yolNetleri } from '@/lib/hedefYolu'
import { sonLgsNetleri } from '@/lib/hedefSim'
import { DURUM_TR, PUAN_TURLERI, TUR_TR, dilimYaz, durum, durumYuzde, oneriler, onerilerYuzde, referansPuan, type Durum, type HedefProgram, type PuanTuru, type Sinav } from '@/lib/hedef'
import { ortYuzdelik, yuzdelikListesi, yuzdeYaz, type Derece } from '@/lib/yuzdelik'
import { siraYaz } from '@/lib/yuzdelik'
import { alanTuru, yksReferans } from '@/lib/yksRef'
import { KURUM } from '@/lib/kurum'
import { Seg } from './Indicator'
import { useToast } from './Toast'

const SEC = 'id, sinav, yil, kod, kurum, il, ilce, birim, program, puan_turu, taban_puan, yuzdelik, basari_sirasi, kontenjan'
type Prog = HedefProgram & { id: string }

export function useDenemePuanlari(sid: string) {
  return useQuery({
    queryKey: ['hedef-puanlar', sid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('exam_results')
        .select('score, derece, source, subjects, exams!inner(name, short_name, publisher, exam_date, exam_type, yks_part, grade, status)')
        .eq('student_id', sid)
        .eq('exams.status', 'yayinda')
      if (error) throw new Error(error.message)
      type R = {
        score: number | null
        derece: Derece | null
        source: unknown
        subjects: unknown
        exams: { name: string; short_name: string | null; publisher: string | null; exam_date: string; exam_type: string | null; yks_part: string | null; grade: number | null }
      }
      return ((data ?? []) as unknown as R[]).sort((a, b) => a.exams.exam_date.localeCompare(b.exams.exam_date))
    },
  })
}

type Puanlar = NonNullable<ReturnType<typeof useDenemePuanlari>['data']>
/** LGS hedefiyle karşılaştırılan denemelerin yüzdelikleri (7. sınıfta kendi denemeleri; YKS: yksReferans). */
export const lgsYuzdelikleri = (rs: Puanlar | undefined, grade: number | null | undefined) =>
  yuzdelikListesi(
    (rs ?? []).filter(hedefDenemesi(grade)).map((r) => ({ exam: r.exams, derece: r.derece })),
    50,
  )
export type HedefOlcut = 'puan' | 'yuzde'
export const OLCUTLER = [
  ['puan', 'Puana göre'],
  ['yuzde', 'Yüzdeliğe göre'],
] as const

/** Yüzdelik farkı: okul − öğrenci (pozitif = öğrenci önde). */
export function DilimFark({ f }: { f: number }) {
  return (
    <span style={{ color: f >= 0 ? 'var(--primary)' : 'var(--signal-ink, var(--signal))', fontWeight: 600, whiteSpace: 'nowrap' }}>
      {f >= 0 ? `↑ ${fmt(f)} dilim önde` : `↓ ${fmt(-f)} dilim var`}
    </span>
  )
}

export default function HedefTab({ sid, grade, sinif }: { sid: string; grade: number | null | undefined; sinif?: string | null }) {
  const sinav: Sinav = hedefSinavi(grade)
  const toast = useToast()
  const qc = useQueryClient()
  const { profile, role } = useAuth()
  const ayar = useAyar()
  const iller = ayar.list('hedef.iller')
  const puanlar = useDenemePuanlari(sid)
  const [il, setIl] = useState<string>('hepsi')
  const [ara, setAra] = useState('')
  const [elle, setElle] = useState('')

  // Deneme puanları: LGS → LGS denemelerinin puanı; YKS → karnedeki SAY / EA / SÖZ / DİL puanları
  type Nokta = { v: number | null; ad: string; t: string }
  const [turSec, setTur] = useState<PuanTuru | null>(null)
  const tur: PuanTuru | null = sinav === 'YKS' ? (turSec ?? alanTuru(sinif)) : null
  // YKS: her puan türünün kendi referansı (AYT varsa alan puanı, yoksa TYT)
  const yksRef = useMemo(() => Object.fromEntries(PUAN_TURLERI.map((t) => [t, yksReferans(puanlar.data ?? [], t)])) as Record<PuanTuru, ReturnType<typeof yksReferans>>, [puanlar.data])
  const yks = tur ? yksRef[tur] : null
  const dizi = useMemo(
    (): Nokta[] =>
      yks ? yks.seri : (puanlar.data ?? []).filter(hedefDenemesi(grade)).map((r) => ({ v: r.score, ad: r.exams.name, t: r.exams.exam_date })),
    [puanlar.data, yks, grade],
  )
  const ref = referansPuan(dizi.map((x) => x.v))
  const elleSayi = Number(elle.replace(',', '.'))
  const puan = elle.trim() && Number.isFinite(elleSayi) && elleSayi > 0 ? elleSayi : ref
  const netler = useMemo(() => sonLgsNetleri(puanlar.data ?? []), [puanlar.data])
  // Yüzdelik: okulların LGS yüzdeliği öğrencinin Türkiye yüzdeliğiyle (son 3 deneme) karşılaştırılır; il yüzdeliği bilgi olarak durur
  const yz = useMemo(() => {
    if (yks) return { tr: yks.tr, il: yks.il }
    const l = lgsYuzdelikleri(puanlar.data, grade)
    return { tr: ortYuzdelik(l, 'tr'), il: ortYuzdelik(l, 'il') }
  }, [puanlar.data, yks, grade])
  const [olcutSec, setOlcut] = useState<HedefOlcut>('puan')
  const olcut: HedefOlcut = yz.tr.y === null ? 'puan' : olcutSec
  const yuzdeyle = olcut === 'yuzde'

  const progs = useQuery({
    queryKey: ['hedef-programlar', sinav, tur, iller.join(',')],
    queryFn: async () => {
      // En güncel yıl: önce okulun listesi, yoksa yerleşik (YKS)
      const son = await supabase.from('hedef_programlar').select('yil').eq('sinav', sinav).order('yil', { ascending: false }).limit(1)
      const yil = son.data?.[0]?.yil as number | undefined
      if (!yil) return { yil: null, list: [] as Prog[] }
      let q = supabase.from('hedef_programlar').select(SEC).eq('sinav', sinav).eq('yil', yil).not('taban_puan', 'is', null)
      if (tur) q = q.eq('puan_turu', tur)
      if (iller.length) q = q.in('il', iller)
      const all: Prog[] = []
      for (let a = 0; ; a += 1000) {
        const { data, error } = await q.range(a, a + 999)
        if (error) throw new Error(error.message)
        all.push(...((data ?? []) as Prog[]))
        if (!data || data.length < 1000) break
      }
      return { yil, list: all.map((p) => ({ ...p, taban_puan: p.taban_puan === null ? null : Number(p.taban_puan), yuzdelik: p.yuzdelik === null ? null : Number(p.yuzdelik) })) }
    },
  })
  const hedefler = useQuery({
    queryKey: ['ogrenci-hedefleri', sid],
    queryFn: async () => {
      const { data, error } = await supabase.from('ogrenci_hedefleri').select(`id, program_id, hedef_programlar(${SEC})`).eq('student_id', sid).order('created_at')
      if (error) throw new Error(error.message)
      return ((data ?? []) as unknown as { id: string; program_id: string; hedef_programlar: Prog }[]).map((h) => ({
        ...h,
        p: {
          ...h.hedef_programlar,
          taban_puan: h.hedef_programlar.taban_puan === null ? null : Number(h.hedef_programlar.taban_puan),
          yuzdelik: h.hedef_programlar.yuzdelik === null ? null : Number(h.hedef_programlar.yuzdelik),
        },
      }))
    },
  })
  const secili = new Set((hedefler.data ?? []).map((h) => h.program_id))

  const liste = useMemo(() => {
    const n = ara.trim().toLocaleLowerCase('tr')
    const ps = (progs.data?.list ?? []).filter(
      (p) => (il === 'hepsi' || p.il === il) && (!n || `${p.kurum} ${p.birim ?? ''} ${p.program ?? ''} ${p.ilce ?? ''}`.toLocaleLowerCase('tr').includes(n)),
    )
    if (yuzdeyle) return onerilerYuzde(ps, yz.tr.y!)
    return puan === null ? null : oneriler(ps, puan)
  }, [progs.data, il, ara, puan, yuzdeyle, yz])

  async function ekle(p: Prog) {
    const { error } = await supabase.from('ogrenci_hedefleri').insert({ school_id: profile?.school_id, student_id: sid, program_id: p.id })
    if (error) return toast(/en çok 10/.test(error.message) ? 'Bir öğrencinin en çok 10 hedefi olabilir.' : 'Hedef eklenemedi.', 'warn')
    toast('Hedef eklendi.')
    qc.invalidateQueries({ queryKey: ['ogrenci-hedefleri', sid] })
  }
  async function kaldir(id: string) {
    const { error } = await supabase.from('ogrenci_hedefleri').delete().eq('id', id)
    if (error) return toast('Kaldırılamadı.', 'warn')
    qc.invalidateQueries({ queryKey: ['ogrenci-hedefleri', sid] })
  }

  const ad = (p: HedefProgram) => (sinav === 'YKS' ? `${p.program ?? ''} · ${p.kurum}` : `${p.kurum}${p.program ? ` · ${p.program}` : ''}`)
  const alt = (p: HedefProgram) => [p.il, p.ilce, sinav === 'YKS' ? p.birim : p.birim, p.kontenjan != null ? `${p.kontenjan} kontenjan` : null].filter(Boolean).join(' · ')
  // Seçili hedefler farklı puan türünden olabilir: her biri kendi türünün referansıyla karşılaştırılır
  const hedefRef = (p: Prog) => {
    const r = sinav === 'YKS' ? yksRef[p.puan_turu ?? 'SAY'] : null
    return { puan: r && p.puan_turu !== tur ? r.puan : puan, yuzde: r ? r.tr.y : yz.tr.y }
  }
  const sira = (p: Prog) => (p.basari_sirasi ? `başarı sırası ${siraYaz(p.basari_sirasi)}` : null)
  const fark = (f: number) => (
    <span style={{ color: f >= 0 ? 'var(--primary)' : 'var(--signal-ink, var(--signal))', fontWeight: 600, whiteSpace: 'nowrap' }}>
      {f >= 0 ? `↑ ${fmt(f)} puan üstünde` : `↓ ${fmt(-f)} puan gerekli`}
    </span>
  )
  const Satir = ({ p, f }: { p: Prog; f: number }) => (
    <li className="hd-satir" data-testid="hedef-oneri">
      <div style={{ minWidth: 0 }}>
        <b>{ad(p)}</b>
        <div className="m" style={{ fontSize: 12 }}>
          {alt(p)}
        </div>
      </div>
      <div className="num" style={{ textAlign: 'right', fontSize: 13 }}>
        {yuzdeyle ? <b>İlk %{dilimYaz(p.yuzdelik!)}</b> : <>Taban {fmt(p.taban_puan!, 2)}</>}
        {yuzdeyle ? <div className="m">taban {p.taban_puan === null ? '—' : fmt(p.taban_puan, 2)}</div> : p.yuzdelik !== null ? <div className="m">ilk %{dilimYaz(p.yuzdelik)}</div> : null}
        {sira(p) && <div className="m" style={{ fontSize: 12 }}>{sira(p)}</div>}
      </div>
      <div style={{ fontSize: 13 }}>{yuzdeyle ? <DilimFark f={f} /> : fark(f)}</div>
      <button type="button" className="btn sm" disabled={secili.has(p.id)} onClick={() => ekle(p)} aria-label={`${ad(p)} hedef olarak ekle`}>
        {secili.has(p.id) ? '✓ Hedefte' : '+ Hedef'}
      </button>
    </li>
  )
  const GRUP: [Durum, number][] = [
    ['yakin', 40],
    ['ulasilabilir', 15],
    ['zorlayici', 15],
  ]

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14 }} data-testid="hedef-sekme">
      <section className="card a" style={{ padding: '16px 20px', display: 'grid', gap: 10 }} aria-label="Karşılaştırma">
        {yz.tr.y !== null && (
          <>
            <div className="yz-bas">
              <b>Karşılaştırma</b>
              <Seg label="Karşılaştırma ölçütü" value={olcut} onChange={setOlcut} options={OLCUTLER} />
            </div>
            <div className="yz-iki" data-testid="hedef-yuzdelik">
              {(
                [
                  ['Türkiye', yz.tr, 'yz-tr'],
                  [KURUM.il, yz.il, 'yz-il'],
                ] as const
              ).map(([a, o, k]) => (
                <div key={k} className={`yz-kutu ${k}`}>
                  <span>
                    {a} yüzdeliği (son {o.liste.length || 3} deneme)
                  </span>
                  <b className="num">{o.y === null ? '—' : `İlk %${yuzdeYaz(o.y)}`}</b>
                  <em>{o.liste.map((x) => `${x.ad} %${yuzdeYaz(x.y)}`).join(' · ') || 'Denemelere ilden yalnız okulumuz katılmış'}</em>
                </div>
              ))}
            </div>
          </>
        )}
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <div className="m" style={{ fontSize: 13 }}>
              {grade === 7 ? '7. sınıf deneme puanı' : sinav === 'LGS' ? 'LGS deneme puanı' : yks?.kaynak === 'AYT' ? `AYT ${TUR_TR[tur!].toLocaleLowerCase('tr')} deneme puanı` : 'TYT deneme puanı'} (son {Math.min(3, dizi.length)} deneme ortalaması)
            </div>
            <div className="big">{ref === null ? '—' : fmt(ref, 2)}</div>
            <div className="m" style={{ fontSize: 12 }}>
              {dizi.slice(-3).map((x) => `${x.ad} ${fmt(x.v ?? 0, 1)}`).join(' · ') || 'Bu türde deneme puanı yok.'}
              {yks?.kaynak === 'TYT' && tur !== 'TYT' ? ' · Puanlı AYT denemesi olmadığı için TYT puanı kullanılıyor.' : ''}
            </div>
          </div>
          {sinav === 'YKS' && (
            <div className="seg" role="group" aria-label="Puan türü">
              {PUAN_TURLERI.map((k) => (
                <button key={k} type="button" className={tur === k ? 'on' : ''} aria-pressed={tur === k} onClick={() => setTur(k)}>
                  {TUR_TR[k]}
                </button>
              ))}
            </div>
          )}
          <label className="field" htmlFor="hdElle" style={{ maxWidth: 200 }}>
            <span className="label">Başka bir puanla dene</span>
            <input id="hdElle" inputMode="decimal" placeholder={ref === null ? 'ör. 420' : fmt(ref, 2)} value={elle} onChange={(e) => setElle(e.target.value)} />
          </label>
        </div>
        {yuzdeyle && (
          <p className="m" style={{ fontSize: 13, margin: 0 }}>
            {sinav === 'YKS' ? 'Bölümlerin' : 'Okulların'} {progs.data?.yil ? `${sinav} ${progs.data.yil} ` : ''}yüzdeliği{sinav === 'YKS' ? ' (başarı sırasının o puan türündeki adaylara oranı)' : ' (yaklaşık)'}, öğrencinin <b>Türkiye</b>{' '}
            yüzdeliğiyle karşılaştırılır; tahminidir. Deneme yüzdeliği yalnız o denemeye girenlere göredir.
          </p>
        )}
        <p className="m" style={{ fontSize: 13, margin: 0 }} hidden={yuzdeyle}>
          Karşılaştırma <b>deneme puanına göre tahminidir</b>; deneme puanı {sinav} puanıyla birebir aynı değildir. Taban puanlar{' '}
          {progs.data?.yil ? `${progs.data.yil} yerleştirmesinin` : 'yüklenen listenin'} en düşük puanıdır{sinav === 'LGS' ? ' (yüzdelik dilim de gösterilir)' : ' (ÖSYM, genel kontenjan) ve okul puanını (OBP) da içerir; deneme puanında okul puanı yoktur'}.
        </p>
      </section>

      <section className="card a" style={{ padding: '16px 20px' }} aria-label="Hedefler">
        <b>Hedefler</b>
        {hedefler.data?.length ? (
          <ul className="hd-liste" data-testid="hedefler">
            {hedefler.data.map((h) => {
              const r = hedefRef(h.p)
              const f = r.puan !== null && h.p.taban_puan !== null ? r.puan - h.p.taban_puan : null
              const fy = yuzdeyle && h.p.yuzdelik !== null && r.yuzde !== null ? h.p.yuzdelik - r.yuzde : null
              return (
                <li key={h.id} className="hd-satir">
                  <div style={{ minWidth: 0 }}>
                    <b>{ad(h.p)}</b>
                    <div className="m" style={{ fontSize: 12 }}>
                      {alt(h.p)}{sinav === 'YKS' && h.p.puan_turu ? ` · ${TUR_TR[h.p.puan_turu]}` : ''} · {h.p.yil} tabanı {h.p.taban_puan === null ? '—' : fmt(h.p.taban_puan, 2)}
                      {h.p.yuzdelik !== null ? ` · ilk %${dilimYaz(h.p.yuzdelik)}` : ''}
                      {sira(h.p) ? ` · ${sira(h.p)}` : ''}
                    </div>
                  </div>
                  <div style={{ fontSize: 13 }}>{yuzdeyle ? (fy === null ? 'Yüzdeliği listede yok' : <>{DURUM_TR[durumYuzde(r.yuzde!, h.p.yuzdelik!)]} · <DilimFark f={fy} /></>) : f === null ? '—' : <>{DURUM_TR[durum(r.puan!, h.p.taban_puan!)]} · {fark(f)}</>}</div>
                  <button type="button" className="btn sm ghost" onClick={() => kaldir(h.id)} aria-label={`${ad(h.p)} hedefini kaldır`}>
                    Kaldır
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="m" style={{ margin: '6px 0 0' }}>
            Henüz hedef seçilmedi. Aşağıdaki listeden "+ Hedef" ile ekle.
          </p>
        )}
      </section>

      {/* 7. sınıf: öğrencinin Hedefim sayfasındaki prova */}
      {grade === 7 && puan !== null && (
        <HedefYolu
          key={`y${puan}`}
          kim="ogretmen"
          puan={puan}
          netler={yolNetleri((puanlar.data ?? []).filter(hedefDenemesi(7)))}
          duraklar={(hedefler.data?.length ? hedefler.data.map((h) => h.p) : ornekDuraklar((progs.data?.list ?? []).filter((x) => x.il === KURUM.il), puan)).map((x) => ({ ad: ad(x), taban: x.taban_puan, yuzdelik: x.yuzdelik }))}
          ornek={!hedefler.data?.length}
          yuzde={yz.tr.y}
          yuzdelikler={lgsYuzdelikleri(puanlar.data, grade)}
          olcut={olcut}
        />
      )}
      {grade !== 7 && sinav === 'LGS' && puan !== null && (
        <HedefSimulator
          key={puan}
          kim="ogretmen"
          puan={puan}
          netler={netler}
          hedefler={(hedefler.data ?? []).filter((h) => h.p.taban_puan !== null).map((h) => ({ ad: ad(h.p), taban: h.p.taban_puan! }))}
        />
      )}

      <section className="card a" style={{ padding: '16px 20px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 10 }} aria-label="Öneriler">
        <div className="btns" style={{ alignItems: 'flex-end' }}>
          <div className="seg" role="group" aria-label="İl" style={{ maxWidth: '100%', overflowX: 'auto' }}>
            {['hepsi', ...iller].map((x) => (
              <button key={x} type="button" className={il === x ? 'on' : ''} aria-pressed={il === x} onClick={() => setIl(x)}>
                {x === 'hepsi' ? 'Tüm iller' : x}
              </button>
            ))}
          </div>
          <label className="field" htmlFor="hdAra" style={{ flex: 1, minWidth: 200 }}>
            <span className="label">{sinav === 'YKS' ? 'Bölüm / üniversite ara' : 'Okul ara'}</span>
            <input id="hdAra" type="search" value={ara} placeholder={sinav === 'YKS' ? 'ör. Bilgisayar Mühendisliği' : 'ör. Fen Lisesi'} onChange={(e) => setAra(e.target.value)} />
          </label>
        </div>
        {progs.isLoading || puanlar.isLoading ? (
          <p className="m">
            <span className="spinner" aria-hidden="true" /> Yükleniyor…
          </p>
        ) : !progs.data?.list.length ? (
          <p className="m">
            {sinav} listesi yok ya da seçili illerde kayıt yok.{' '}
            {sinav === 'LGS' ? (
              <>
                Yönetici{' '}
                {role === 'admin' ? <Link to="/yonetim?sekme=hedefler">Yönetim → Hedef listeleri</Link> : 'Yönetim → Hedef listeleri'}'nden e-Okul'daki taban puan
                listesini yükler.
              </>
            ) : null}
          </p>
        ) : yuzdeyle && !progs.data.list.some((p) => p.yuzdelik !== null) ? (
          <p className="m">Bu listede okulların yüzdelik dilimi yok. Yönetici, Yönetim → Hedef listeleri'nden ekleyebilir.</p>
        ) : puan === null && !yuzdeyle ? (
          <p className="m">Öğrencinin bu türde deneme puanı yok; karşılaştırma için "Başka bir puanla dene" alanına bir puan yaz.</p>
        ) : (
          GRUP.map(([k, max]) => {
            const g = liste![k]
            return (
              <div key={k}>
                <b>
                  {DURUM_TR[k]} <span className="m">({g.length})</span>
                </b>
                <div className="m" style={{ fontSize: 12 }}>
                  {yuzdeyle
                    ? k === 'yakin'
                      ? 'Yüzdeliği öğrencininkine yakın olanlar (dörtte bir pay içinde): hedef için en anlamlı liste.'
                      : k === 'ulasilabilir'
                        ? 'Öğrencinin yüzdeliği belirgin önde.'
                        : 'Tabanın yüzdeliği belirgin önde (en yakın olanlar).'
                    : k === 'yakin'
                    ? 'Taban puanı öğrencinin puanına 15 puan yakın: hedef için en anlamlı liste.'
                    : k === 'ulasilabilir'
                      ? 'Taban puanı öğrencinin puanının en az 15 puan altında (en yüksek tabanlılar).'
                      : 'Taban puanı 15 puandan fazla üstte (en yakın olanlar).'}
                </div>
                {g.length ? (
                  <ul className="hd-liste">
                    {g.slice(0, max).map((p) => (
                      <Satir key={p.id} p={p as Prog} f={p.fark} />
                    ))}
                  </ul>
                ) : (
                  <p className="m" style={{ margin: '4px 0 0' }}>
                    Yok.
                  </p>
                )}
              </div>
            )
          })
        )}
        {progs.data?.yil && (
          <p className="m" style={{ fontSize: 12, margin: 0 }}>
            Liste: {sinav} {progs.data.yil}
            {sinav === 'YKS' ? tur === 'TYT' ? ' · ÖSYM Tablo-3 (ön lisans, genel kontenjan) · başarı sırası YÖK Atlas' : ' · ÖSYM Tablo-4 (lisans, genel kontenjan) · başarı sırası YÖK Atlas' : ` · okulun yüklediği MEB listesi${yuzdeyle ? '; yüzdelikler yaklaşıktır' : ''}`}
          </p>
        )}
      </section>
    </div>
  )
}
