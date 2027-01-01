// Veli / öğrenci Hedefim sayfası (0060, 0095): hedef okullar (LGS) ya da bölümler (YKS). Öğretmenin seçtikleri salt okunur;
// aile en çok 5 hedef ekleyip kendi eklediklerini çıkarabilir (veritabanı fonksiyonlarıyla; tablo aileye açık değil).
// Her hedef öğrencinin son denemelerinin puanıyla (en çok 3 deneme ortalaması) karşılaştırılır; her yerde "tahmini" yazar.
// Yüzdelik dilimle de karşılaştırılabilir (öğrencinin Türkiye yüzdeliği; 0126, YKS 0128). YKS'de her bölüm kendi puan türünün referansıyla (yksRef). Sınıf / okul sıralaması yok (CLAUDE.md §3).
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import { supabase } from '@/lib/supabase'
import { alanTuru, yksReferans } from '@/lib/yksRef'
import { fmt } from '@/lib/analiz'
import { AILE_GRUP_TR, AILE_GRUP_VELI_TR, DURUM_TR, PUAN_TURLERI, TUR_TR, dilimYaz, aileGruplari, aileGruplariYuzde, durum, durumYuzde, referansPuan, type AileGrup, type PuanTuru } from '@/lib/hedef'
import { DilimFark, OLCUTLER, lgsYuzdelikleri, useDenemePuanlari, type HedefOlcut } from './HedefTab'
import { Seg } from './Indicator'
import { KURUM } from '@/lib/kurum'
import { ortYuzdelik, siraYaz, yuzdeYaz } from '@/lib/yuzdelik'
import { sonLgsNetleri } from '@/lib/hedefSim'
import { HedefSimulator } from './HedefSimulator'
import { HedefYolu } from './HedefYolu'
import { hedefDenemesi, hedefSinavi, ornekDuraklar, rekorlar, yolNetleri } from '@/lib/hedefYolu'

const EKLEYEN_TR: Record<string, string> = { ogretmen: 'Öğretmen ekledi', veli: 'Veli ekledi', ogrenci: 'Öğrenci ekledi' }
const AILE_SINIR = 5
const ILK = 4

interface Hedef {
  id: string
  sinav: 'LGS' | 'YKS'
  yil: number
  kurum: string
  il: string | null
  ilce: string | null
  birim: string | null
  program: string | null
  puan_turu: PuanTuru | null
  taban_puan: number | null
  yuzdelik: number | null
  basari_sirasi: number | null
  kontenjan: number | null
  ekleyen: 'ogretmen' | 'veli' | 'ogrenci'
  silinebilir: boolean
}
type Secenek = Pick<Hedef, 'id' | 'yil' | 'kurum' | 'il' | 'ilce' | 'birim' | 'program' | 'puan_turu' | 'taban_puan' | 'yuzdelik' | 'basari_sirasi'>

const sayi = (x: unknown) => (x === null || x === undefined ? null : Number(x))
const ad = (sinav: string, h: Pick<Hedef, 'kurum' | 'program'>) =>
  sinav === 'YKS' ? `${h.program ?? ''} · ${h.kurum}` : `${h.kurum}${h.program ? ` · ${h.program}` : ''}`
const alt = (sinav: string, h: Pick<Hedef, 'il' | 'ilce' | 'birim' | 'puan_turu'>) =>
  [h.il, h.ilce, h.birim, sinav === 'YKS' && h.puan_turu ? TUR_TR[h.puan_turu] : null].filter(Boolean).join(' · ')
const tur = (sinav: string, s: Secenek) => (sinav === 'YKS' ? (s.puan_turu ? TUR_TR[s.puan_turu] : null) : s.birim)

function Fark({ f }: { f: number }) {
  return (
    <span style={{ color: f >= 0 ? 'var(--primary)' : 'var(--signal-ink, var(--signal))', fontWeight: 600, whiteSpace: 'nowrap' }}>
      {f >= 0 ? `↑ ${fmt(f)} puan üstünde` : `↓ ${fmt(-f)} puan gerekli`}
    </span>
  )
}

export function AileHedefler({ sid, grade, sinif, veli }: { sid: string; grade: number | null | undefined; sinif?: string | null; veli: boolean }) {
  const sinav = hedefSinavi(grade)
  const qc = useQueryClient()
  const hedefler = useQuery({
    queryKey: ['aile-hedefleri', sid],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aile_hedef_listesi', { p_student: sid })
      if (error) throw new Error(error.message)
      return ((data ?? []) as Hedef[]).map((h) => ({ ...h, taban_puan: sayi(h.taban_puan), yuzdelik: sayi(h.yuzdelik) }))
    },
  })
  const puanlar = useDenemePuanlari(sid)

  // YKS puan türü: sınıfın alanıyla açılır; özet, yüzdelik ve bölüm listesi bu türe göredir
  const [turSec, setTur] = useState<PuanTuru | null>(null)
  const tur = turSec ?? alanTuru(sinif)
  const yks = useMemo(() => Object.fromEntries(PUAN_TURLERI.map((t) => [t, yksReferans(puanlar.data ?? [], t)])) as Record<PuanTuru, ReturnType<typeof yksReferans>>, [puanlar.data])
  // LGS → LGS denemelerinin puanı; YKS → hedefin puan türünün referansı (AYT alan puanı, yoksa TYT)
  const ref = useMemo(() => {
    const lgs = (puanlar.data ?? []).filter(hedefDenemesi(grade)).map((r) => r.score)
    return (t: 'LGS' | PuanTuru) => {
      const p = t === 'LGS' ? lgs : yks[t].seri.map((x) => x.v)
      return { puan: referansPuan(p), adet: Math.min(3, p.filter((x) => typeof x === 'number').length) }
    }
  }, [puanlar.data, yks, grade])

  const list = (hedefler.data ?? []).filter((h) => h.sinav === sinav)
  const aileSayi = list.filter((h) => h.ekleyen !== 'ogretmen').length
  const lgsRef = ref('LGS')
  const netler = useMemo(() => sonLgsNetleri(puanlar.data ?? []), [puanlar.data])
  const [hata, setHata] = useState<string | null>(null)

  const yz = useMemo(() => {
    if (sinav === 'YKS') return { tr: yks[tur].tr, il: yks[tur].il }
    const l = lgsYuzdelikleri(puanlar.data, grade)
    return { tr: ortYuzdelik(l, 'tr'), il: ortYuzdelik(l, 'il') }
  }, [puanlar.data, grade, sinav, yks, tur])
  const [olcutSec, setOlcut] = useState<HedefOlcut>('puan')
  const yzRef = olcutSec === 'yuzde' ? yz.tr.y : null
  const yuzdeyle = yzRef !== null
  const hedefYuzde = (h: Hedef) => (sinav === 'YKS' ? yks[h.puan_turu ?? 'SAY'].tr.y : yzRef)

  const sil = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('aile_hedef_sil', { p_student: sid, p_hedef: id })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['aile-hedefleri', sid] })
      qc.invalidateQueries({ queryKey: ['aile-hedefleri-kart', sid] })
    },
    onError: (e: Error) => setHata(e.message),
  })

  const simHedefler = list.filter((h) => h.taban_puan !== null).map((h) => ({ ad: ad(sinav, h), taban: h.taban_puan! }))
  // Özet kutuları (LGS): son 3 denemenin ortalaması ve ondan önceki (en çok 3) denemeye göre değişim; en yakın hedef
  const lgsSeri = useMemo(
    () =>
      (puanlar.data ?? [])
        .filter(hedefDenemesi(grade))
        .map((r) => r.score)
        .filter((x): x is number => typeof x === 'number'),
    [puanlar.data, grade],
  )
  const onceki = lgsSeri.length >= 4 ? referansPuan(lgsSeri.slice(0, -3)) : null
  const degisim = lgsRef.puan !== null && onceki !== null ? lgsRef.puan - onceki : null
  const farklar = list
    .map((h) => {
      const r = ref(sinav === 'LGS' ? 'LGS' : (h.puan_turu ?? 'SAY'))
      return r.puan !== null && h.taban_puan !== null ? r.puan - h.taban_puan : null
    })
    .filter((f): f is number => f !== null)
  const ulasilmayan = farklar.filter((f) => f < 0)
  const enYakin = ulasilmayan.length ? Math.max(...ulasilmayan) : null
  const birim = sinav === 'LGS' ? 'okul' : 'bölüm'

  // 7. sınıf provası (HedefYolu): hedef yoksa kurumun ilindeki okullar örnek durak olur
  const prova = grade === 7
  const provaDenemeleri = useMemo(() => (prova ? (puanlar.data ?? []).filter(hedefDenemesi(7)) : []), [puanlar.data, prova])
  const ornekler = useQuery({
    queryKey: ['aile-hedef-secenek', sid, 'LGS', null, KURUM.il, ''],
    enabled: prova && hedefler.isSuccess && !list.length && lgsRef.puan !== null,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aile_hedef_secenekleri', { p_student: sid, p_sinav: 'LGS', p_il: KURUM.il, p_ara: null, p_tur: null })
      if (error) throw new Error(error.message)
      return ((data ?? []) as Secenek[]).map((s) => ({ ...s, taban_puan: sayi(s.taban_puan), yuzdelik: sayi(s.yuzdelik) }))
    },
  })
  const olcutSeg = yz.tr.y !== null && <Seg label="Karşılaştırma ölçütü" value={olcutSec} onChange={setOlcut} options={OLCUTLER} style={{ justifySelf: 'start' }} />

  const yuzdeOzet = (
    <div className="yz-iki" data-testid="hedefim-yuzdelik">
      {(
        [
          ['Türkiye', yz.tr, 'yz-tr'],
          [KURUM.il, yz.il, 'yz-il'],
        ] as const
      ).map(([a, o, k]) => (
        <div key={k} className={`yz-kutu ${k}`}>
          <span>
            {a} · son {o.liste.length || 3} deneme
          </span>
          <b className="num">{o.y === null ? '—' : `İlk %${yuzdeYaz(o.y)}`}</b>
        </div>
      ))}
    </div>
  )
  const yksKutu = (kaynak: 'TYT' | 'AYT') => {
    const r = yks[kaynak === 'TYT' ? 'TYT' : tur]
    const p = kaynak === 'TYT' || r.kaynak === 'AYT' ? r.puan : null
    const n = Math.min(3, r.seri.length)
    return (
      <div className="card hdm-kutu a" style={{ ['--d' as string]: kaynak === 'TYT' ? 1 : 2 }}>
        <span className="m">{kaynak === 'TYT' ? 'TYT deneme puanı' : `AYT ${TUR_TR[tur].toLocaleLowerCase('tr')} puanı`}</span>
        <b className="num">{p === null ? '—' : fmt(p, 2)}</b>
        <span className="m">{p === null ? `Puanlı ${kaynak} denemesi henüz yok` : `Son ${n} denemenin ortalaması`}</span>
      </div>
    )
  }
  const ozet = (
    <div className="hdm-ozet" data-testid="hedefim-ozet">
      {sinav === 'YKS' ? (
        <>
          {yksKutu('TYT')}
          {tur !== 'TYT' && yksKutu('AYT')}
        </>
      ) : (
      <div className="card hdm-kutu a" style={{ ['--d' as string]: 2 }}>
        <span className="m">Deneme puanı (son {lgsRef.adet || 3} deneme)</span>
        <b className="num">{lgsRef.puan === null ? '—' : fmt(lgsRef.puan, 2)}</b>
        {degisim !== null && Math.abs(degisim) >= 0.05 ? (
          <span className={`hdm-deg ${degisim >= 0 ? 'up' : 'down'}`}>
            {degisim >= 0 ? '↑' : '↓'} {fmt(Math.abs(degisim), 1)} önceki denemelere göre
          </span>
        ) : (
          <span className="m">{lgsRef.puan === null ? 'Henüz deneme puanı yok' : 'Değişim için en az 4 deneme gerekir'}</span>
        )}
      </div>
      )}
      <div className="card hdm-kutu a" style={{ ['--d' as string]: 3 }}>
        <span className="m">Hedef {birim}</span>
        <b className="num">{list.length}</b>
        <span className="m">
          {!list.length
            ? 'Henüz seçilmedi'
            : enYakin !== null
              ? `En yakını ${fmt(-enYakin, 1)} puan uzakta`
              : farklar.length
                ? 'Hepsinin tabanına ulaşılıyor'
                : 'Karşılaştırma için deneme puanı yok'}
        </span>
      </div>
    </div>
  )

  const kart = (
    <section
      className="card a hdm-kart"
      style={{ ['--d' as string]: 4 }}
      aria-label={sinav === 'LGS' ? 'Hedef okullar' : 'Hedef bölümler'}
      data-testid="aile-hedefler"
    >
      <h2 className="sec">{sinav === 'LGS' ? 'Hedef okullar' : 'Hedef bölümler'}</h2>
      {hedefler.isLoading || puanlar.isLoading ? (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      ) : hedefler.isError ? (
        <p className="m">Hedefler yüklenemedi. Sayfayı yenileyip tekrar deneyin.</p>
      ) : !list.length ? (
        <p className="m" style={{ margin: 0 }}>
          {veli
            ? `Henüz hedef ${birim} yok. Aşağıdan ekleyebilir ya da öğretmenle birlikte belirleyebilirsiniz.`
            : `Henüz hedef ${sinav === 'LGS' ? 'okulun' : 'bölümün'} yok. Aşağıdan ekleyebilir ya da öğretmeninle birlikte belirleyebilirsin.`}
        </p>
      ) : (
        <ul className="hdm-liste">
          {list.map((h) => {
            const r = ref(sinav === 'LGS' ? 'LGS' : (h.puan_turu ?? 'SAY'))
            const fp = r.puan !== null && h.taban_puan !== null ? r.puan - h.taban_puan : null
            const hy = hedefYuzde(h)
            const fy = yuzdeyle && h.yuzdelik !== null && hy !== null ? h.yuzdelik - hy : null
            const f = yuzdeyle ? null : fp
            const dr = yuzdeyle ? (fy === null ? null : durumYuzde(hy!, h.yuzdelik!)) : f === null ? null : durum(r.puan!, h.taban_puan!)
            // Çubuk: tabana kalan puan (100 puanlık ölçek); tabana ulaşılınca dolu. Puan / taban oranı yanıltıcı olurdu (20 puan eksik = %95).
            const oran = f === null ? 0 : f >= 0 ? 100 : Math.max(4, 100 + f)
            return (
              <li key={h.id} className="hdm-hedef" data-testid="aile-hedef">
                <div className="hdm-ust">
                  <b>{ad(sinav, h)}</b>
                  {dr && !(prova && dr === 'zorlayici') && <span className={`chip hdm-d ${dr}`}>{DURUM_TR[dr]}</span>}
                </div>
                <div className="m hdm-alt">
                  <span>{alt(sinav, h)}</span>
                  <span className="chip n">{EKLEYEN_TR[h.ekleyen]}</span>
                </div>
                {f !== null && (
                  <div
                    className={`hdm-cubuk${f >= 0 ? ' tam' : ''}`}
                    role="img"
                    aria-label={f >= 0 ? 'Taban puana ulaşılıyor' : `Taban puana ${fmt(-f, 1)} puan kaldı`}
                  >
                    <i style={{ width: `${oran}%` }} />
                  </div>
                )}
                <div className="hdm-satir">
                  <span>
                    {yuzdeyle && h.yuzdelik !== null ? (
                      <>
                        <b>İlk %{dilimYaz(h.yuzdelik)}</b> · taban {h.taban_puan === null ? '—' : fmt(h.taban_puan, 2)}
                      </>
                    ) : (
                      <>
                        {h.yil} tabanı {h.taban_puan === null ? '—' : fmt(h.taban_puan, 2)}
                        {h.yuzdelik !== null ? ` · ilk %${dilimYaz(h.yuzdelik)}` : ''}
                      </>
                    )}
                    {sinav === 'YKS' && r.puan !== null ? ` · ${yks[h.puan_turu ?? 'SAY'].kaynak} deneme ${fmt(r.puan, 2)}` : ''}
                    {h.basari_sirasi ? ` · başarı sırası ${siraYaz(h.basari_sirasi)}` : ''}
                  </span>
                  {yuzdeyle ? (
                    fy === null ? (
                      <span className="m">{h.yuzdelik === null ? 'Yüzdeliği listede yok' : 'Bu puan türünde deneme yüzdeliği yok'}</span>
                    ) : (
                      <DilimFark f={fy} />
                    )
                  ) : f === null ? (
                    <span className="m">Deneme puanı yok</span>
                  ) : (
                    <Fark f={f} />
                  )}
                </div>
                {h.silinebilir && (
                  <button
                    type="button"
                    className="btn sm ghost hdm-cikar"
                    disabled={sil.isPending}
                    aria-label={`${ad(sinav, h)} hedefini çıkar`}
                    onClick={() => {
                      setHata(null)
                      sil.mutate(h.id)
                    }}
                  >
                    Çıkar
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {hata && (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--signal-ink, var(--signal))' }}>
          {hata}
        </p>
      )}
      {hedefler.isSuccess && (
        <OkulEkle
          sid={sid}
          sinav={sinav}
          veli={veli}
          secili={new Set(list.map((h) => `${h.kurum}|${h.program ?? ''}|${h.il ?? ''}|${h.ilce ?? ''}`))}
          kalan={AILE_SINIR - aileSayi}
          yuzde={yzRef}
          tur={sinav === 'YKS' ? tur : null}
          puan={(t) => ref(sinav === 'LGS' ? 'LGS' : (t ?? 'SAY')).puan}
          onHata={setHata}
        />
      )}
    </section>
  )
  if (prova)
    return (
      <div className="hdm" data-testid="hedefim">
        {lgsRef.puan !== null && hedefler.isSuccess ? (
          <>
            {olcutSeg}
            <HedefYolu
              key={lgsRef.puan}
              kim={veli ? 'veli' : 'ogrenci'}
              puan={lgsRef.puan}
              netler={yolNetleri(provaDenemeleri)}
              duraklar={(list.length ? list : ornekDuraklar(ornekler.data ?? [], lgsRef.puan)).map((h) => ({ ad: ad(sinav, h), taban: h.taban_puan, yuzdelik: h.yuzdelik }))}
              ornek={!list.length}
              yuzde={yz.tr.y}
              yuzdelikler={lgsYuzdelikleri(puanlar.data, grade)}
              olcut={yuzdeyle ? 'yuzde' : 'puan'}
              rekor={rekorlar(provaDenemeleri)}
            />
          </>
        ) : (
          puanlar.isSuccess && lgsRef.puan === null && <p className="empty">Bu yıl puanlı deneme sonucu girilince prova burada açılır.</p>
        )}
        {kart}
      </div>
    )
  return (
    <div className="hdm" data-testid="hedefim">
      {sinav === 'YKS' && (
        <label className="field" style={{ maxWidth: 260 }}>
          Puan türü
          <select value={tur} onChange={(e) => setTur(e.target.value as PuanTuru)} data-testid="hedefim-tur">
            {PUAN_TURLERI.map((t) => (
              <option key={t} value={t}>
                {TUR_TR[t]}
              </option>
            ))}
          </select>
        </label>
      )}
      {olcutSeg}
      {yuzdeyle ? yuzdeOzet : ozet}
      {kart}
      {sinav === 'LGS' && lgsRef.puan !== null && simHedefler.length > 0 && (
        <HedefSimulator key={lgsRef.puan} kim={veli ? 'veli' : 'ogrenci'} puan={lgsRef.puan} netler={netler} hedefler={simHedefler} />
      )}
      <p className="m hdm-not">
        {yuzdeyle ? (
          <>
            Karşılaştırma <b>tahminidir</b>; {veli ? 'öğrencinin' : 'senin'} Türkiye yüzdeliği yalnız o denemelere girenlere göredir, {sinav} yüzdeliği değildir.{' '}
            {sinav === 'YKS' ? 'Bölümün yüzdeliği, yerleşen son adayın başarı sırasının o puan türündeki bütün adaylara oranıdır.' : 'Okulların yüzdelikleri yaklaşıktır.'}
          </>
        ) : (
          <>
            Karşılaştırma <b>deneme puanına göre tahminidir</b>; deneme puanı {sinav} puanıyla birebir aynı değildir. Taban puan, o yılki yerleştirmenin en düşük puanıdır
            {sinav === 'YKS' ? ' ve okul puanını (OBP) da içerir; deneme puanında okul puanı yoktur' : ''}.
            {sinav === 'YKS' && tur !== 'TYT' && yks[tur].kaynak === 'TYT' ? ' Puanlı AYT denemesi olmadığı için şimdilik TYT puanı kullanılıyor.' : ''}
          </>
        )}
      </p>
    </div>
  )
}

/** LGS özeti / Özet: Hedefim sayfasına kısa bağlantı (hedef sayısı). */
export function HedefimOzetKart({ sid, grade, veli }: { sid: string; grade: number | null | undefined; veli: boolean }) {
  const sinav = hedefSinavi(grade)
  const hedefler = useQuery({
    queryKey: ['aile-hedefleri', sid],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aile_hedef_listesi', { p_student: sid })
      if (error) throw new Error(error.message)
      return ((data ?? []) as Hedef[]).map((h) => ({ ...h, taban_puan: sayi(h.taban_puan), yuzdelik: sayi(h.yuzdelik) }))
    },
  })
  const n = (hedefler.data ?? []).filter((h) => h.sinav === sinav).length
  const birim = sinav === 'LGS' ? 'okul' : 'bölüm'
  return (
    <Link to="/hedefim" className="card a hdm-link" style={{ ['--d' as string]: 4 }} data-testid="hedefim-baglanti">
      <span className="hdm-ikon" aria-hidden="true">
        <Icon name="target" size={22} />
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <b>Hedefim</b>
        <span className="m" style={{ display: 'block', fontSize: 13 }}>
          {hedefler.isLoading
            ? 'Yükleniyor…'
            : n
              ? `${n} hedef ${birim} · ${grade === 7 ? 'LGS provası' : sinav === 'LGS' ? 'puan karşılaştırması ve simülatör' : 'puan ve yüzdelik karşılaştırması'}`
              : veli
                ? `Henüz hedef ${birim} yok · ${birim} ekleyebilirsiniz`
                : `Henüz hedef ${birim} yok · ${birim} ekleyebilirsin`}
        </span>
      </span>
      <Icon name="right" size={18} />
    </Link>
  )
}

function OkulEkle(p: {
  sid: string
  sinav: 'LGS' | 'YKS'
  veli: boolean
  secili: Set<string>
  kalan: number
  /** YKS: seçili puan türü; liste sunucudan bu türle gelir */
  tur: PuanTuru | null
  puan: (tur: PuanTuru | null) => number | null
  /** Yüzdeliğe göre karşılaştırma seçiliyse öğrencinin Türkiye yüzdeliği */
  yuzde: number | null
  onHata: (m: string | null) => void
}) {
  const { sid, sinav } = p
  const qc = useQueryClient()
  const [acik, setAcik] = useState(false)
  const [il, setIl] = useState('')
  const [turSec, setTurSec] = useState('')
  const [ara, setAra] = useState('')
  const [araQ, setAraQ] = useState('')
  const [tumu, setTumu] = useState<Record<string, boolean>>({})
  useEffect(() => {
    const t = setTimeout(() => setAraQ(ara.trim()), 300)
    return () => clearTimeout(t)
  }, [ara])

  const iller = useQuery({
    queryKey: ['aile-hedef-iller', sid, sinav, p.tur],
    enabled: acik,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aile_hedef_iller', { p_student: sid, p_sinav: sinav, p_tur: p.tur })
      if (error) throw new Error(error.message)
      return (data ?? []) as { il: string; adet: number; yil: number }[]
    },
  })
  useEffect(() => {
    if (!il && iller.data?.length) setIl(iller.data.find((x) => x.il === 'Bartın')?.il ?? iller.data[0]!.il)
  }, [iller.data, il])

  const aramada = araQ.length >= 3
  const secenek = useQuery({
    queryKey: ['aile-hedef-secenek', sid, sinav, p.tur, aramada ? '' : il, aramada ? araQ : ''],
    enabled: acik && (aramada || !!il),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aile_hedef_secenekleri', {
        p_student: sid,
        p_sinav: sinav,
        p_il: aramada ? null : il,
        p_ara: aramada ? araQ : null,
        p_tur: p.tur,
      })
      if (error) throw new Error(error.message)
      return ((data ?? []) as Secenek[]).map((s) => ({ ...s, taban_puan: sayi(s.taban_puan), yuzdelik: sayi(s.yuzdelik) }))
    },
  })
  const ekle = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('aile_hedef_ekle', { p_student: sid, p_program: id })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['aile-hedefleri', sid] })
      qc.invalidateQueries({ queryKey: ['aile-hedefleri-kart', sid] })
    },
    onError: (e: Error) => p.onHata(e.message),
  })

  const hepsi = secenek.data ?? []
  const turler = useMemo(
    () => [...new Set(hepsi.map((s) => tur(sinav, s)).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'tr')),
    [hepsi, sinav],
  )
  const l = hepsi.filter((s) => !turSec || tur(sinav, s) === turSec).filter((s) => !p.secili.has(`${s.kurum}|${s.program ?? ''}|${s.il ?? ''}|${s.ilce ?? ''}`))
  const ilBilgi = iller.data?.find((x) => x.il === il)
  const tekPuan = p.puan(p.tur)

  if (!acik)
    return (
      <div>
        <button type="button" className="btn sm" onClick={() => setAcik(true)} aria-expanded="false" data-testid="okul-ekle-ac">
          {sinav === 'LGS' ? 'Okul ekle' : 'Bölüm ekle'}
        </button>
      </div>
    )

  const satir = (s: Secenek) => {
    const pu = tekPuan
    const f = pu !== null && s.taban_puan !== null ? pu - s.taban_puan : null
    return (
      <li key={s.id} className="hd-satir aile ekle" data-testid="okul-secenek">
        <div style={{ minWidth: 0 }}>
          <b>{ad(sinav, s)}</b>
          <div className="m" style={{ fontSize: 12 }}>
            {alt(sinav, s)}
          </div>
        </div>
        <div className="num" style={{ textAlign: 'right', fontSize: 13 }}>
          {p.yuzde !== null && s.yuzdelik !== null ? (
            <>
              <b>İlk %{dilimYaz(s.yuzdelik)}</b>
              <div className="m">taban {s.taban_puan === null ? '—' : fmt(s.taban_puan, 2)}</div>
            </>
          ) : (
            <>
              Taban {s.taban_puan === null ? '—' : fmt(s.taban_puan, 2)}
              {s.yuzdelik !== null ? <div className="m">ilk %{dilimYaz(s.yuzdelik)}</div> : null}
            </>
          )}
          {s.basari_sirasi ? <div className="m" style={{ fontSize: 12 }}>sıra {siraYaz(s.basari_sirasi)}</div> : null}
        </div>
        <div style={{ fontSize: 13 }}>
          {p.yuzde !== null ? s.yuzdelik === null ? <span className="m">—</span> : <DilimFark f={s.yuzdelik - p.yuzde} /> : f === null ? <span className="m">—</span> : <Fark f={f} />}
        </div>
        <div>
          <button
            type="button"
            className="btn sm"
            disabled={ekle.isPending || p.kalan <= 0}
            aria-label={`${ad(sinav, s)} hedeflere ekle`}
            onClick={() => {
              p.onHata(null)
              ekle.mutate(s.id)
            }}
          >
            Ekle
          </button>
        </div>
      </li>
    )
  }
  const grupListe = (key: string, baslik: string, g: Secenek[]) => {
    if (!g.length) return null
    const ac = !!tumu[key] || key === 'ara'
    return (
      <div key={key} data-testid="okul-grup" data-grup={key}>
        <h3 style={{ fontSize: 14, margin: '8px 0 0' }}>
          {baslik} <span className="m">({g.length})</span>
        </h3>
        <ul className="hd-liste">{(ac ? g : g.slice(0, ILK)).map(satir)}</ul>
        {g.length > ILK && key !== 'ara' && (
          <button type="button" className="btn sm ghost" aria-expanded={ac} onClick={() => setTumu((t) => ({ ...t, [key]: !ac }))}>
            {ac ? 'Daha az göster' : `Tümünü gör (${g.length})`}
          </button>
        )}
      </div>
    )
  }
  const puanVar = tekPuan !== null
  const gruplar =
    aramada ? null : p.yuzde !== null ? aileGruplariYuzde(l, p.yuzde) : tekPuan !== null ? aileGruplari(l, tekPuan) : null

  return (
    <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }} data-testid="okul-ekle">
      <div className="kv">
        <h3 style={{ fontSize: 15, margin: 0 }}>{sinav === 'LGS' ? 'Okul ekle' : 'Bölüm ekle'}</h3>
        <button type="button" className="btn sm ghost" aria-expanded="true" onClick={() => setAcik(false)}>
          Kapat
        </button>
      </div>
      <p className="m" style={{ margin: 0, fontSize: 13 }}>
        {p.kalan > 0
          ? `${p.veli ? 'Ekleyebileceğiniz' : 'Ekleyebileceğin'} ${p.kalan} hedef daha var (aile en çok ${AILE_SINIR}). Eklenen hedef rehber öğretmene bildirilir.`
          : `${AILE_SINIR} hedef sınırına ulaşıldı. Yeni hedef için önce ${p.veli ? 'eklediğiniz' : 'eklediğin'} birini çıkar${p.veli ? 'ın' : ''}.`}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <label className="field" style={{ flex: '0 1 180px' }}>
          İl
          <select value={il} onChange={(e) => setIl(e.target.value)} disabled={aramada}>
            {(iller.data ?? []).map((x) => (
              <option key={x.il} value={x.il}>
                {x.il}
              </option>
            ))}
          </select>
        </label>
        {sinav === 'LGS' && (
        <label className="field" style={{ flex: '0 1 200px' }}>
          Okul türü
          <select value={turSec} onChange={(e) => setTurSec(e.target.value)}>
            <option value="">Tümü</option>
            {turler.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        )}
        <label className="field" style={{ flex: '1 1 200px' }}>
          Ada göre ara (tüm Türkiye)
          <input type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="En az 3 harf" />
        </label>
      </div>
      {!aramada && ilBilgi && (
        <p className="m" style={{ margin: 0, fontSize: 12 }} data-testid="okul-kapsam">
          {ilBilgi.il}: listede {ilBilgi.adet} {sinav === 'LGS' ? 'okul' : `${TUR_TR[p.tur!].toLocaleLowerCase('tr').replace('tyt', 'TYT')} bölümü`} · {ilBilgi.yil} yerleştirme verisi. Aradığın{p.veli ? 'ız' : ''}{' '}
          {sinav === 'LGS' ? 'okul' : 'bölüm'} yoksa rehber öğretmene bildir{p.veli ? 'in' : ''}.
        </p>
      )}
      {secenek.isLoading || iller.isLoading ? (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      ) : secenek.isError || iller.isError ? (
        <p className="m">Liste yüklenemedi. Sayfayı yenileyip tekrar deneyin.</p>
      ) : !l.length ? (
        <p className="m">{aramada ? 'Bu adla eşleşen kayıt yok.' : 'Bu seçimde kayıt yok.'}</p>
      ) : gruplar ? (
        (Object.keys(AILE_GRUP_TR) as AileGrup[]).map((k) => grupListe(k, (p.veli ? AILE_GRUP_VELI_TR : AILE_GRUP_TR)[k], gruplar[k]))
      ) : (
        <>
          {!puanVar && (
            <p className="m" style={{ margin: 0, fontSize: 12 }}>
              Deneme puanı olmadığı için gruplama yapılmadı.
            </p>
          )}
          {grupListe(aramada ? 'ara' : 'hepsi', aramada ? `“${araQ}” için sonuçlar` : sinav === 'LGS' ? 'Okullar' : 'Bölümler', l)}
        </>
      )}
    </div>
  )
}
