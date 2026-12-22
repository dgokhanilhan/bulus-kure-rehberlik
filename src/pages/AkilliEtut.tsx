// Akıllı Etüt (0113): kademenin deneme sonuçlarından aynı ünitede zorlanan öğrencileri en çok 16 kişilik Cumartesi
// "pekiştirme etüdü" gruplarında toplar. Rehber öğretmen / yönetici: kapsam → ortak eksikler → gruplar → öğretmen, saat,
// salon → programa aktar → etki. Branş öğretmeni: girdiği sınıfların ortak eksikleri, salt okunur.
// Hesap kural tabanlıdır (akilliEtut.ts); yetki veritabanında (RLS + akilli_etut_aktar). Öğrenci/veli "pekiştirme" görür.
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthProvider'
import { usePeople, useStudents } from '@/lib/data'
import { useExamContext } from '@/lib/sinavBaglami'
import { useAyar } from '@/lib/ayarlar'
import { salonAdlari } from '@/lib/etutSalon'
import { isTeacherP } from '@/lib/roles'
import { todayISO, trD, trDW } from '@/lib/format'
import { useToast } from '@/components/Toast'
import { Icon } from '@/components/Icon'
import { denemeKisaAd } from '@/lib/denemeAd'
import { Modal } from '@/components/Modal'
import { Confirm } from '@/components/Confirm'
import { bransDersleri, dersSuz } from '@/lib/denemeSecimi'
import { cumartesiler, VARSAYILAN_SAATLER, type Kademe, type Saat } from '@/lib/etut'
import { etutGrupEkle, etutTalepEkle, useEtutGruplari, useEtutRefresh, useKademeOgretmenleri } from '@/lib/etutData'
import {
  AKILLI_SINIFLAR,
  VARSAYILAN_AYAR,
  cakismaCoz,
  dolulukHesapla,
  etkiHesapla,
  grupOner,
  kapanisEtkisi,
  islenenler,
  kucukGrupKur,
  grupBol,
  sabitGrup,
  sabitPlanla,
  varsayilanKaydir,
  type SabitDers,
  ogretmenAta,
  ogretmenCakismaGider,
  saatAta,
  tekSaatSec,
  type DoluKayit,
  type CakismaKarari,
  ihtiyacTablosu,
  ogrenciCumlesi,
  type AkilliAyar,
  type IhtiyacTablosu,
  type OgrenciUnite,
  type PlanGrup,
  type UniteSatir,
} from '@/lib/akilliEtut'
import { uniteleriBul, type KazanimGirdi, type UniteKaynak } from '@/lib/etutUnite'
import {
  anaOgretmenKaydet,
  dersOgretmenineBilgi,
  planAktar,
  planArsivle,
  planKaydet,
  uniteEslemeKaydet,
  useAkilliYenile,
  useAnaOgretmenler,
  useEtutPlanlari,
  useGunDoluluk,
  useKatalog,
  useProgramHucreleri,
  useSabitDersler,
  useSabitYerlesim,
  sabitKaydet,
  sabitSil,
  sabitYerlestir,
  useUniteEsleme,
  type EtutPlani,
} from '@/lib/akilliEtutData'
import { supabase } from '@/lib/supabase'
import { DERS_AD } from '@/lib/bbts'
import { useQuery } from '@tanstack/react-query'
import type { Dataset, Subject } from '@/lib/analiz'
import './AkilliEtut.css'

type Kapsam = 'son1' | 'son2' | 'son3' | 'tum'
const KAPSAM_TR: Record<Kapsam, string> = { son1: 'Son deneme', son2: 'Son 2 deneme', son3: 'Son 3 deneme', tum: 'Bu yılın tüm denemeleri' }
const KAYNAK_TR: Record<UniteKaynak, string> = { elle: 'okulun eşlemesi', kural: 'başlıktan', kod: 'ünite kodundan', benzer: 'benzer kazanımdan', baslik: 'ünite bulunamadı' }
const yuzde = (x: number) => `%${Math.round(x * 100)}`
const kademeOf = (g: number): Kademe => (g >= 9 ? 'lise' : 'ortaokul')

/** Veri setindeki her kazanım kodu → ünite (okulun eşlemesi, kural, kod, benzerlik, başlık). */
function useUniteHaritasi(ds: Dataset | undefined, grade: number | null) {
  const katalog = useKatalog(grade, !!ds)
  const esleme = useUniteEsleme(!!ds)
  return useMemo(() => {
    if (!ds || !katalog.data) return null
    const byId = new Map(katalog.data.map((k) => [k.id, k]))
    const base = (sec: string) => ds.subjects.find((s) => s.code === sec)?.base ?? sec
    const girdi: (KazanimGirdi & { kod: string })[] = []
    for (const o of ds.outcomes) {
      const k = o.outcomeId ? byId.get(o.outcomeId) : undefined
      girdi.push(
        k
          ? { ...k, kod: o.code }
          : { id: o.outcomeId ?? o.code, kod: o.code, subject: base(o.subject), grade, unit: null, theme: null, code: null, title: o.fullTitle ?? o.rawTitle ?? o.title },
      )
    }
    const sonuc = uniteleriBul(girdi, katalog.data, esleme.data)
    const harita = new Map<string, { ad: string; kaynak: UniteKaynak; id: string; title: string; ders: Subject }>()
    for (const g of girdi) {
      const r = sonuc.get(g.id)
      const o = ds.outcomes.find((x) => x.code === g.kod)
      if (r && o) harita.set(g.kod, { ...r, id: g.id, title: g.title, ders: o.subject })
    }
    return harita
  }, [ds, katalog.data, esleme.data, grade])
}

export function AkilliEtut({ salt = false }: { salt?: boolean }) {
  const { profile } = useAuth()
  const students = useStudents()
  const today = todayISO()
  const siniflar = useMemo(() => {
    const var_ = new Set((students.data ?? []).map((s) => s.grade ?? 0))
    return AKILLI_SINIFLAR.filter((g) => var_.has(g))
  }, [students.data])
  const [grade, setGrade] = useState<number | null>(null)
  useEffect(() => {
    if (grade == null && siniflar.length) setGrade(siniflar[0]!)
  }, [siniflar, grade])
  const dsq = useExamContext(grade, grade != null)
  const [kapsam, setKapsam] = useState<Kapsam>('son3')
  const [ayar, setAyar] = useState<AkilliAyar>(VARSAYILAN_AYAR)
  const [ayarAcik, setAyarAcik] = useState(false)

  const ogr = useMemo(() => (students.data ?? []).filter((s) => s.grade === grade), [students.data, grade])
  const ad = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s])), [students.data])
  // Branş öğretmeni yalnız kendi dersini görür (eşleşen ders yoksa hepsini)
  const ds = useMemo(() => {
    if (!dsq.data) return undefined
    if (!salt) return dsq.data
    const codes = bransDersleri(dsq.data.subjects, profile?.branch ?? null)
    return codes.length ? dersSuz(dsq.data, codes) : dsq.data
  }, [dsq.data, salt, profile?.branch])
  const denemeler = useMemo(() => {
    if (!ds) return []
    const ids = new Set(ogr.map((s) => s.id))
    const var_ = new Set(ds.results.filter((r) => ids.has(r.student_id)).map((r) => r.exam_id))
    return ds.exams.filter((e) => var_.has(e.id))
  }, [ds, ogr])
  const secili = useMemo(() => {
    const n = kapsam === 'son1' ? 1 : kapsam === 'son2' ? 2 : kapsam === 'son3' ? 3 : 999
    return denemeler.slice(-n)
  }, [denemeler, kapsam])
  const harita = useUniteHaritasi(ds, grade)
  const tablo = useMemo(() => {
    if (!ds || !harita || !secili.length) return null
    return ihtiyacTablosu(
      ds,
      secili.map((e) => e.id),
      ogr.map((s) => s.id),
      (_d, kod) => harita.get(kod)?.ad ?? null,
      ayar,
    )
  }, [ds, harita, secili, ogr, ayar])

  const dersAd = (c: Subject) => {
    const d = ds?.subjects.find((s) => s.code === c)
    return d?.ad && d.ad !== d.code ? d.ad : (DERS_AD[d?.base ?? c] ?? DERS_AD[c] ?? c)
  }
  const yukleniyor = students.isLoading || (grade != null && (dsq.isLoading || !harita))

  if (!siniflar.length && !students.isLoading)
    return (
      <section className="card et-card">
        <p className="m">Akıllı Etüt 5–12. sınıflar için çalışır; bu sınıflarda {salt ? 'girdiğin' : 'kayıtlı'} öğrenci yok.</p>
      </section>
    )

  return (
    <div className="ak" data-testid="akilli-etut">
      <section className="card et-card" aria-label="Kapsam">
        <div className="kv" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <h2 className="sec">
            <Icon name="spark" size={18} /> Akıllı Etüt {salt && <span className="chip n">salt okunur</span>}
          </h2>
        </div>
        <p className="m ak-not">
          {salt
            ? 'Girdiğin sınıflardaki öğrencilerin denemelerinden, aynı ünitede zorlanan öğrenci sayısı. Grupları rehber öğretmen kurar.'
            : 'Kademenin denemelerinden aynı ünitede zorlanan öğrencileri en çok 16 kişilik Cumartesi pekiştirme etüdü gruplarında toplar. Öneriyi istediğin gibi düzenleyip programa aktarabilirsin.'}
        </p>
        <div className="et-bar">
          <div className="seg" role="group" aria-label="Sınıf düzeyi">
            {siniflar.map((g) => (
              <button key={g} aria-pressed={grade === g} className={grade === g ? 'hwon' : ''} onClick={() => setGrade(g)}>
                {g}. sınıf
              </button>
            ))}
          </div>
          {dsq.kind === 'YKS' && (
            <div className="seg" role="group" aria-label="Sınav türü">
              {(['TYT', 'AYT'] as const).map((f) => (
                <button key={f} aria-pressed={dsq.fam === f} className={dsq.fam === f ? 'hwon' : ''} onClick={() => dsq.setFam(f)}>
                  {f}
                </button>
              ))}
            </div>
          )}
          <label className="field">
            Deneme kapsamı
            <select value={kapsam} onChange={(e) => setKapsam(e.target.value as Kapsam)}>
              {(Object.keys(KAPSAM_TR) as Kapsam[]).map((k) => (
                <option key={k} value={k}>
                  {KAPSAM_TR[k]}
                </option>
              ))}
            </select>
          </label>
          <button className="btn sm" aria-expanded={ayarAcik} onClick={() => setAyarAcik(!ayarAcik)}>
            <Icon name="more" size={15} /> Hesap ayarları
          </button>
        </div>
        {ayarAcik && <AyarPaneli ayar={ayar} setAyar={setAyar} />}
        {secili.length > 0 && (
          <p className="m ak-not">
            Kapsam: {secili.map(denemeKisaAd).join(' · ')}
            {tablo && tablo.disarida > 0 && ` · ${tablo.disarida} soru okunamadığı ya da konu eşleşmesi güvenilir olmadığı için hesaba katılmadı`}
            {tablo && tablo.veriYok.length > 0 && ` · ${tablo.veriYok.length} öğrenci bu denemelere girmedi`}
          </p>
        )}
        {secili.length === 1 && (
          <p className="ak-uyari" role="status">
            <Icon name="warn" size={16} /> Tek denemeye dayanıyor; öneriyi dikkatle kullan. Etki takibi ilk işaret olarak okunmalı.
          </p>
        )}
      </section>

      {yukleniyor ? (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      ) : !denemeler.length ? (
        <section className="card et-card">
          <p className="m">Bu sınıf düzeyinde {dsq.kind === 'YKS' ? `${dsq.fam} ` : ''}yayımlanmış deneme sonucu yok.</p>
        </section>
      ) : tablo && grade != null ? (
        <>
          <OrtakEksikler tablo={tablo} dersAd={dersAd} ad={ad} grade={grade} salt={salt} ayar={ayar} />
          {!salt && (
            <PlanBolumu
              key={`${grade}-${dsq.fam}`}
              grade={grade}
              fam={dsq.kind === 'YKS' ? dsq.fam : undefined}
              ds={ds!}
              tablo={tablo}
              ayar={ayar}
              secili={secili.map((e) => e.id)}
              sonDeneme={denemeler.at(-1)!}
              dersAd={dersAd}
              ad={ad}
              ogrIds={ogr.map((s) => s.id)}
              harita={harita!}
              today={today}
            />
          )}
          {!salt && harita && <UniteEslemeleri harita={harita} tablo={tablo} dersAd={dersAd} />}
        </>
      ) : null}
    </div>
  )
}

function AyarPaneli({ ayar, setAyar }: { ayar: AkilliAyar; setAyar: (a: AkilliAyar) => void }) {
  const set = (p: Partial<AkilliAyar>) => setAyar({ ...ayar, ...p })
  return (
    <div className="ak-ayar">
      <label className="field">
        Zorlanma eşiği
        <select value={ayar.esik} onChange={(e) => set({ esik: Number(e.target.value) })}>
          {[0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((v) => (
            <option key={v} value={v}>
              {yuzde(v)} ve üstü yanlış/boş
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Öğrencide en az soru
        <select value={ayar.enAzSoru} onChange={(e) => set({ enAzSoru: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map((v) => (
            <option key={v} value={v}>
              {v} soru
            </option>
          ))}
        </select>
      </label>
      <label className="et-check">
        <input type="checkbox" checked={ayar.bosZorlanma} onChange={(e) => set({ bosZorlanma: e.target.checked })} /> Boş bırakılan soru zorlanma sayılsın
      </label>
      <label className="et-check">
        <input type="checkbox" checked={ayar.agirlik} onChange={(e) => set({ agirlik: e.target.checked })} /> Son deneme daha ağır sayılsın (1 · 0,8 · 0,6)
      </label>
      <label className="et-check">
        <input type="checkbox" checked={ayar.yalnizTekrar} onChange={(e) => set({ yalnizTekrar: e.target.checked })} /> Yalnız en az 2 denemede zorlananlar
      </label>
      <label className="et-check">
        <input type="checkbox" checked={ayar.karma} onChange={(e) => set({ karma: e.target.checked })} /> Küçük iki ihtiyaç karma grup olsun (2 ünite × 20 dk)
      </label>
      <button className="btn sm" onClick={() => setAyar(VARSAYILAN_AYAR)}>
        Varsayılana dön
      </button>
    </div>
  )
}

// ── Ortak eksikler ──────────────────────────────────────────────────────────

type Ogr = { id: string; full_name: string; class_name: string | null; grade: number | null }

// Ders kartı rengi (yalnız ayırt etmek için; anlam taşımaz). Yükseliş/düşüş renkleri (primary/signal) kullanılmaz.
const DERS_RENK = ['#3d7590', '#7a5aa6', '#b8862a', '#2f7d6b', '#a24d6b', '#5a6fb0', '#8a6d3b', '#4f7d3a']

function OrtakEksikler(p: { tablo: IhtiyacTablosu; dersAd: (c: Subject) => string; ad: Map<string, Ogr>; grade: number; salt: boolean; ayar: AkilliAyar }) {
  const [hepsi, setHepsi] = useState<Record<string, boolean>>({})
  const [acik, setAcik] = useState<string | null>(null)
  const [bilgi, setBilgi] = useState<UniteSatir | null>(null)
  const [talep, setTalep] = useState<UniteSatir | null>(null)
  const dersler = [...new Set(p.tablo.satirlar.map((s) => s.ders))]
  if (!dersler.length)
    return (
      <section className="card et-card">
        <p className="m">Kapsamdaki denemelerde konu eşleşmesi güvenilir soru yok; ortak eksik hesaplanamadı.</p>
      </section>
    )
  return (
    <section className="card et-card" aria-label="Ortak eksikler">
      <h2 className="sec">Ortak eksikler</h2>
      <p className="m ak-not">
        Her ünitede, sorusu olan öğrencilerden kaçının yanlış/boş oranı {yuzde(p.ayar.esik)} ve üstünde. Üniteye dokun: zorlanan öğrenciler ve cümlesi açılır. Sınıf sıralaması yapılmaz.
      </p>
      <div className="ak-dersler">
        {dersler.map((d, di) => {
          const satirlar = p.tablo.satirlar.filter((s) => s.ders === d)
          const gor = hepsi[d] ? satirlar : satirlar.slice(0, 5)
          const toplamZor = new Set(satirlar.flatMap((s) => s.zorlanan.map((o) => o.sid))).size
          return (
            <div key={d} className="ak-ders-kart" style={{ ['--ders' as string]: DERS_RENK[di % DERS_RENK.length] }}>
              <header>
                <h3>{p.dersAd(d)}</h3>
                <span>
                  {satirlar.length} ünite · {toplamZor} öğrenci
                </span>
              </header>
              <ul className="ak-unite-liste">
                {gor.map((s) => {
                  const verili = s.ogrenciler.filter((o) => o.soru >= p.ayar.enAzSoru).length
                  const n = s.zorlanan.length
                  const key = `${d}|${s.unite}`
                  const ac = acik === key
                  return (
                    <li key={s.unite} className={s.azSoru ? 'ak-gri' : ''}>
                      <button className="ak-unite" aria-expanded={ac} onClick={() => setAcik(ac ? null : key)} disabled={!n}>
                        <span className="ak-unite-ad">
                          <b>{s.unite}</b>
                          <small>
                            {s.soru} soru{s.tekrarEden > 0 ? ` · ${s.tekrarEden} öğrenci en az 2 denemede` : ''}
                          </small>
                        </span>
                        <span className="ak-unite-sayi">
                          <span className="ak-cubuk" aria-hidden="true">
                            <i style={{ width: `${verili ? (n / verili) * 100 : 0}%` }} />
                          </span>
                          <span className="pnum">
                            <b>{n}</b>/{verili} öğrenci
                          </span>
                        </span>
                        <span className="ak-unite-oneri">
                          {s.azSoru ? (
                            <span className="chip n">az soru</span>
                          ) : s.kademeGeneli ? (
                            <span className="chip gold">ders içi tekrar</span>
                          ) : n >= p.ayar.grupMin ? (
                            <span className="chip up">grup önerilir</span>
                          ) : n > 0 ? (
                            <span className="chip n">birebir</span>
                          ) : null}
                        </span>
                      </button>
                      {ac && (
                        <div className="ak-unite-detay">
                          <ul>
                            {s.zorlanan.map((o) => {
                              const ogr = p.ad.get(o.sid)
                              return (
                                <li key={o.sid}>
                                  <span>
                                    {ogr?.full_name ?? 'Öğrenci'} <small className="m">{ogr?.class_name ?? ''}</small>
                                  </span>
                                  <small className="m">{ogrenciCumlesi(o, p.ayar.bosZorlanma)}</small>
                                </li>
                              )
                            })}
                          </ul>
                          <div className="ak-cipler">
                            {p.salt ? (
                              <button className="btn sm pri" onClick={() => setTalep(s)}>
                                <Icon name="cal" size={14} /> Etüt talep et
                              </button>
                            ) : (
                              s.kademeGeneli && (
                                <button className="btn sm" onClick={() => setBilgi(s)}>
                                  <Icon name="chat" size={14} /> Ders öğretmenine bilgi
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {satirlar.length > 5 && (
                <button className="btn sm ak-tumu" onClick={() => setHepsi({ ...hepsi, [d]: !hepsi[d] })}>
                  {hepsi[d] ? 'Daha az göster' : `Tüm üniteler (${satirlar.length})`}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {bilgi && <BilgiModal satir={bilgi} dersAd={p.dersAd(bilgi.ders)} grade={p.grade} enAz={p.ayar.enAzSoru} onClose={() => setBilgi(null)} />}
      {talep && <TalepModal satir={talep} dersAd={p.dersAd(talep.ders)} ad={p.ad} onClose={() => setTalep(null)} />}
    </section>
  )
}

/** Branş öğretmeni: ünitede zorlanan öğrenciler için etüt talebi (rehber öğretmen programa yerleştirir). */
function TalepModal(p: { satir: UniteSatir; dersAd: string; ad: Map<string, Ogr>; onClose: () => void }) {
  const toast = useToast()
  const [secili, setSecili] = useState<Set<string>>(() => new Set(p.satir.zorlanan.slice(0, 16).map((o) => o.sid)))
  const [tarih, setTarih] = useState(() => cumartesiler(todayISO(), 1)[0]!)
  const [not, setNot] = useState('')
  const sats = cumartesiler(todayISO(), 6)
  return (
    <Confirm
      title="Etüt talep et"
      action="Talep gönder"
      onClose={p.onClose}
      onConfirm={async () => {
        if (!secili.size) return 'En az bir öğrenci seç.'
        try {
          await etutTalepEkle({ konu: `Pekiştirme · ${p.satir.unite}`.slice(0, 120), aciklama: [`Akıllı Etüt · ${p.dersAd}`, not.trim()].filter(Boolean).join(' · '), ogrenciler: [...secili], istenen_tarih: tarih, istenen_ders: null })
          toast('Etüt talebin rehber öğretmene iletildi')
          p.onClose()
        } catch (e) {
          return (e as Error).message
        }
      }}
    >
      <p className="m">
        {p.dersAd} · {p.satir.unite}. Rehber öğretmen talebi Cumartesi programına yerleştirir.
      </p>
      <label className="field">
        İstenen Cumartesi
        <select value={tarih} onChange={(e) => setTarih(e.target.value)}>
          {sats.map((t) => (
            <option key={t} value={t}>
              {trDW(t)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="ak-talep-ogr">
        <legend>Öğrenciler ({secili.size})</legend>
        {p.satir.zorlanan.map((o) => (
          <label key={o.sid} className="et-check">
            <input
              type="checkbox"
              checked={secili.has(o.sid)}
              onChange={(e) => {
                const n = new Set(secili)
                if (e.target.checked) n.add(o.sid)
                else n.delete(o.sid)
                setSecili(n)
              }}
            />
            {p.ad.get(o.sid)?.full_name ?? 'Öğrenci'} <small className="m">%{Math.round(o.ihtiyac * 100)}</small>
          </label>
        ))}
      </fieldset>
      <label className="field">
        Not (isteğe bağlı)
        <input maxLength={200} value={not} onChange={(e) => setNot(e.target.value)} />
      </label>
    </Confirm>
  )
}

function BilgiModal(p: { satir: UniteSatir; dersAd: string; grade: number; enAz: number; onClose: () => void }) {
  const toast = useToast()
  const people = usePeople()
  const ogretmenler = useMemo(
    () =>
      (people.data ?? [])
        .filter(isTeacherP)
        .map((x) => ({ id: x.id, ad: x.full_name, brans: x.branch ?? '' }))
        .sort((a, b) => Number(eslesir(b.brans, p.dersAd)) - Number(eslesir(a.brans, p.dersAd)) || a.ad.localeCompare(b.ad, 'tr')),
    [people.data, p.dersAd],
  )
  const verili = p.satir.ogrenciler.filter((o) => o.soru >= p.enAz).length
  const [tid, setTid] = useState('')
  const [metin, setMetin] = useState(
    `${p.grade}. sınıflarda ${p.dersAd} dersinin “${p.satir.unite}” ünitesinde öğrencilerin yarısından fazlası (${p.satir.zorlanan.length}/${verili}) zorlanıyor. Bu ünite etüt yerine ders içinde tekrar edilirse daha çok öğrenciye ulaşır.`,
  )
  useEffect(() => {
    if (!tid && ogretmenler[0] && eslesir(ogretmenler[0].brans, p.dersAd)) setTid(ogretmenler[0].id)
  }, [ogretmenler, tid, p.dersAd])
  return (
    <Confirm
      title="Ders öğretmenine bilgi"
      action="Gönder"
      onClose={p.onClose}
      onConfirm={async () => {
        if (!tid) return 'Bir öğretmen seç.'
        try {
          await dersOgretmenineBilgi(tid, metin)
          toast('Bilgi gönderildi')
          p.onClose()
        } catch (e) {
          return (e as Error).message
        }
      }}
    >
      <label className="field">
        Öğretmen
        <select value={tid} onChange={(e) => setTid(e.target.value)}>
          <option value="">Seç…</option>
          {ogretmenler.map((o) => (
            <option key={o.id} value={o.id}>
              {o.ad}
              {o.brans ? ` · ${o.brans}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Metin (öğrenci adı içermez)
        <textarea rows={4} maxLength={400} value={metin} onChange={(e) => setMetin(e.target.value)} />
      </label>
    </Confirm>
  )
}

const kucukHarf = (s: string) => s.toLocaleLowerCase('tr')
function eslesir(brans: string, dersAd: string) {
  const b = kucukHarf(brans)
  const d = kucukHarf(dersAd)
  return !!b && (b.includes(d.slice(0, 4)) || d.includes(b.slice(0, 4)))
}

// ── Plan: gruplar, öğretmen/saat, aktarım, etki ─────────────────────────────

function PlanBolumu(p: {
  grade: number
  fam?: string
  ds: Dataset
  tablo: IhtiyacTablosu
  ayar: AkilliAyar
  secili: string[]
  sonDeneme: { id: string; exam_date: string; name: string; publisher?: string | null; short_name?: string | null }
  dersAd: (c: Subject) => string
  ad: Map<string, Ogr>
  ogrIds: string[]
  harita: Map<string, { ad: string; kaynak: UniteKaynak; id: string; title: string; ders: Subject }>
  today: string
}) {
  const { profile } = useAuth()
  const toast = useToast()
  const yenile = useAkilliYenile()
  const etutYenile = useEtutRefresh()
  const ayarlar = useAyar()
  const planlar = useEtutPlanlari()
  const people = usePeople()
  const kademeOgr = useKademeOgretmenleri()
  const kademe = kademeOf(p.grade)
  const saatler: Saat[] = (() => {
    const s = ayarlar.saatler(`etut.saatler_${kademe}`)
    return s.length === 5 ? s : VARSAYILAN_SAATLER[kademe]
  })()
  const benim = (planlar.data ?? []).filter((x) => x.grade === p.grade && (x.ayarlar.fam ?? null) === (p.fam ?? null))
  const acik = benim.find((x) => x.durum === 'taslak') ?? null
  const gecmis = benim.filter((x) => x.durum === 'aktarildi')
  const [planId, setPlanId] = useState<string | null>(null)
  const [gruplar, setGruplar] = useState<PlanGrup[] | null>(null)
  const [kucuk, setKucuk] = useState<{ ders: Subject; unite: string; ogrenciler: OgrenciUnite[] }[]>([])
  const [acikta, setAcikta] = useState<{ ders: Subject; unite: string; ogrenciler: OgrenciUnite[] }[]>([])
  const [tarih, setTarih] = useState(() => cumartesiler(p.today, 1)[0]!)
  const [degisti, setDegisti] = useState(false)
  const [busy, setBusy] = useState(false)
  const [aktarOnay, setAktarOnay] = useState(false)
  const [yeniden, setYeniden] = useState(false)
  const [birebir, setBirebir] = useState<{ sid: string; unite: string; ders: Subject } | null>(null)
  const [kararlar, setKararlar] = useState<CakismaKarari[]>([])
  const sats = cumartesiler(p.today, 8)
  const program = useGunDoluluk(tarih)
  const anaOgr = useAnaOgretmenler()
  const sabit = useSabitDersler()
  const yerlesim = useSabitYerlesim(tarih)
  const etutGruplari = useEtutGruplari()
  // Kapanış: geçmiş Cumartesilerde programda (son haliyle) Akıllı Etüt pekiştirmesine yazılan öğrenci × ünite işlendi sayılır
  // (gelip gelmemesine bakılmaz). O tarihe kadarki denemeler o üçlüde sayılmaz; yeni deneme gelince yalnız yeni yanlış/boş
  // yeni eksik olur, kapanan eksik geri gelmez. Kapsamın en eski denemesinden önceki etütler zaten etkisizdir.
  const ilkDeneme = useMemo(() => {
    const t = p.ds.exams.filter((e) => p.secili.includes(e.id)).map((e) => e.exam_date).sort()
    return t[0] ?? null
  }, [p.ds.exams, p.secili])
  const programHucre = useProgramHucreleri(ilkDeneme, tarih)
  const islenen = useMemo(() => {
    const kapanis = islenenler({
      planlar: benim,
      hucreler: programHucre.data ?? [],
      oncesi: tarih,
      grade: p.grade,
      uniteler: p.tablo.satirlar.map((s) => ({ ders: s.ders, unite: s.unite })),
    })
    if (!kapanis.size) return { tablo: p.tablo, cikan: 0, uniteler: 0, yeniden: 0, kapanis }
    const kapali = ihtiyacTablosu(p.ds, p.secili, p.ogrIds, (_d, kod) => p.harita.get(kod)?.ad ?? null, p.ayar, kapanis)
    return { tablo: kapali, ...kapanisEtkisi(p.tablo, kapali, kapanis), kapanis }
  }, [p.tablo, p.ds, p.secili, p.ogrIds, p.harita, p.ayar, p.grade, benim, programHucre.data, tarih])
  // O Cumartesi dolu saatler: etüt programındaki her şey (ortaokul + lise) ve başka sınıfların kaydedilmiş taslakları.
  // Kademe saatleri farklı olabileceği için zaman örtüşmesiyle bu kademenin ders saatlerine çevrilir.
  const dolu = useMemo(() => {
    const saatOf = (k: Kademe) => {
      const x = ayarlar.saatler(`etut.saatler_${k}`)
      return x.length === 5 ? x : VARSAYILAN_SAATLER[k]
    }
    const taslak: DoluKayit[] = (planlar.data ?? [])
      .filter((x) => x.durum === 'taslak' && x.tarih === tarih && x.id !== planId)
      .flatMap((x) =>
        x.gruplar
          .filter((g) => g.ogrenciler.length && g.ders_saati && !g.hucre_id)
          .map((g) => ({ saat: saatOf(x.kademe)[g.ders_saati! - 1]!, teacher_id: g.teacher_id, ogrenciler: g.ogrenciler.map((o) => o.id), nerede: `${x.grade}. sınıf taslağında (${g.ad})` }))
          .filter((k) => k.saat),
      )
    return dolulukHesapla([...(program.data ?? []), ...taslak], saatler)
  }, [program.data, planlar.data, tarih, planId, saatler.map((x) => x.bas + x.bit).join(), ayarlar])

  // Açık taslak varsa ondan devam edilir
  useEffect(() => {
    if (acik && planId !== acik.id && !degisti) {
      setPlanId(acik.id)
      setGruplar(acik.gruplar)
      if (acik.tarih >= p.today) setTarih(acik.tarih)
    }
  }, [acik, planId, degisti, p.today])

  const ogretmenler = useMemo(() => {
    const kad = kademeOgr.data?.[kademe]
    return (people.data ?? [])
      .filter(isTeacherP)
      .map((x) => ({ id: x.id, ad: x.full_name, brans: x.branch ?? '', kademede: !kad || kad.has(x.id) }))
      .sort((a, b) => Number(b.kademede) - Number(a.kademede) || a.ad.localeCompare(b.ad, 'tr'))
  }, [people.data, kademeOgr.data, kademe])

  const dersKod = (c: Subject) => ({ kisa: p.dersAd(c).slice(0, 3), kod: p.ds.subjects.find((s) => s.code === c)?.base ?? c })
  // Öğretmen adayları: önce okulun bu ders × sınıf için belirlediği ana öğretmen ve yedekleri, sonra branşı uyanlar
  // (kademede derse girenler önce). Ana öğretmenin o Cumartesi saati dolarsa sıradakine geçilir.
  const adaylar = (g: PlanGrup): string[] => {
    const var_ = new Set(ogretmenler.map((t) => t.id))
    const ana = (anaOgr.data?.get(`${p.grade}|${g.ders}`) ?? []).filter((id) => var_.has(id))
    const uyan = ogretmenler.filter((t) => eslesir(t.brans, p.dersAd(g.ders)))
    return [...new Set([...ana, ...uyan.filter((t) => t.kademede).map((t) => t.id), ...uyan.map((t) => t.id)])]
  }
  function oner() {
    const o = grupOner(islenen.tablo, p.ayar, dersKod)
    saatleriDagit(ogretmenAta(o.gruplar, adaylar, saatler.length, dolu))
    setKucuk(o.kucuk)
    setAcikta(o.acikta)
    if (o.sinirAsan.length) toast(`${o.sinirAsan.length} öğrenci 3 etüt sınırını aştığı için bir grubunda yedeğe alındı.`, 'warn')
  }
  // Birebir önerisindeki 2+ öğrenci: küçük grup kartı (öğretmen ve saat diğer gruplara dokunmadan seçilir)
  function kucukGrup(k: (typeof kucuk)[number], liste: 'kucuk' | 'acikta' = 'kucuk') {
    const mevcut = gruplar ?? []
    const g = kucukGrupKur(k, dersKod(k.ders), mevcut, p.ayar.grupMax)
    const aday = adaylar(g)
    let enIyi: PlanGrup = { ...g, teacher_id: aday[0] ?? null }
    for (const t of aday.length ? aday : [null]) {
      const x = { ...g, teacher_id: t }
      const h = tekSaatSec(x, mevcut, saatler.length, dolu)
      const mesgul = !!t && (dolu.ogretmen?.get(t)?.has(h) || mevcut.some((y) => y.ogrenciler.length && y.teacher_id === t && y.ders_saati === h))
      enIyi = { ...x, ders_saati: h }
      if (!mesgul) break
    }
    setGruplar([...mevcut, enIyi])
    if (liste === 'kucuk') setKucuk((ks) => ks.filter((x) => x !== k))
    else setAcikta((ks) => ks.filter((x) => x !== k))
    setDegisti(true)
  }
  // Grubu böl: yeni yarıya en az grubu olan (boşta kalan) uygun öğretmen; öğrenciler o saatte zaten boş olduğu için
  // önce aynı saat denenir, olmazsa öğretmenin boş olduğu en uygun saat.
  function bol(g: PlanGrup) {
    const mevcut = gruplar ?? []
    const r = grupBol(g, mevcut)
    if (!r) return toast('Bölmek için grupta en az 4 öğrenci olmalı.', 'warn')
    const [a, yeni] = r
    const diger = [...mevcut.filter((x) => x.id !== g.id), a]
    const yuk = (t: string) => diger.filter((x) => x.ogrenciler.length && x.teacher_id === t).length
    const bos = (t: string, h: number) => !dolu.ogretmen?.get(t)?.has(h) && !diger.some((y) => y.ogrenciler.length && y.teacher_id === t && y.ders_saati === h)
    const aday = adaylar(g)
      .filter((t) => t !== g.teacher_id)
      .sort((x, y) => yuk(x) - yuk(y))
    let b: PlanGrup = { ...yeni, teacher_id: null, ders_saati: g.ders_saati }
    const ayniSaat = g.ders_saati ? aday.find((t) => bos(t, g.ders_saati!)) : undefined
    if (ayniSaat) b = { ...b, teacher_id: ayniSaat }
    else
      for (const t of aday) {
        const h = tekSaatSec({ ...yeni, teacher_id: t }, diger, saatler.length, dolu)
        if (bos(t, h)) {
          b = { ...yeni, teacher_id: t, ders_saati: h }
          break
        }
      }
    setGruplar(mevcut.flatMap((x) => (x.id === g.id ? [a, b] : [x])))
    setDegisti(true)
    const ad = ogretmenler.find((t) => t.id === b.teacher_id)?.ad
    toast(
      `${g.ad} ikiye bölündü: ${a.ogrenciler.length} + ${b.ogrenciler.length} öğrenci. ${ad ? `${b.ad} grubuna ${ad} yazıldı.` : `${b.ad} için boş öğretmen bulunamadı; öğretmeni sen seç.`}`,
      ad ? 'spark' : 'warn',
    )
  }
  // Ders saatleri: öğretmen ve öğrenci çakışmasını en aza indirir (o Cumartesi programdaki dolu saatler dahil);
  // kaçınılmaz çakışmada öğrenci ihtiyacı yüksek grupta kalır, diğerinde yedeğe geçer (tavsiye olarak gösterilir).
  function saatleriDagit(gs: PlanGrup[]) {
    const a = saatAta(
      gs.map((g) => ({ ...g, ders_saati: null })),
      saatler.length,
      dolu,
    )
    // Saat dağıtımından sonra hâlâ öğretmeni çakışan grup kalırsa o saatte boş olan sıradaki öğretmene verilir
    const c = cakismaCoz(ogretmenCakismaGider(a, adaylar, dolu))
    setGruplar(c.gruplar)
    setKararlar(c.kararlar)
    setDegisti(true)
  }
  // Tavsiyeyi geri al: öğrenci çıkarıldığı gruba(lara) da geri girer (çocuk hangisine gireceğine kendisi karar verir)
  function ikisindeTut(k: CakismaKarari) {
    setGruplar((gs) =>
      (gs ?? []).map((g) => {
        const c = k.cikan.find((x) => x.grup === g.id)
        if (!c || g.ogrenciler.some((o) => o.id === k.sid)) return g
        return { ...g, ogrenciler: [...g.ogrenciler, { id: k.sid, kaynak: 'elle', once: c.ihtiyac }], yedek: g.yedek.filter((o) => o.id !== k.sid) }
      }),
    )
    setKararlar((ks) => ks.filter((x) => x !== k))
    setDegisti(true)
  }
  const guncelle = (id: string, f: (g: PlanGrup) => PlanGrup) => {
    setGruplar((gs) => (gs ?? []).map((g) => (g.id === id ? f(g) : g)))
    setDegisti(true)
  }
  const ihtiyacOf = (ders: Subject, uniteler: string[], sid: string) => {
    const vs = p.tablo.satirlar.filter((s) => s.ders === ders && uniteler.includes(s.unite)).flatMap((s) => s.ogrenciler.filter((o) => o.sid === sid))
    return vs.length ? Math.max(...vs.map((o) => o.ihtiyac)) : null
  }

  // Engeller (aktarımı durdurur): 16'yı aşan grup, aynı öğretmen aynı saatte iki yerde (programdaki dersleri dahil).
  // Öğrenci çakışması engel değildir: uyarı olarak gösterilir; aktarımda öğrenci o saatte yalnız bir etüde yazılır.
  const { sorunlar, ogrCakisma } = useMemo(() => {
    const out: string[] = []
    const ogr: string[] = []
    const gs = gruplar ?? []
    const ts = new Map<string, string>()
    const os = new Map<string, PlanGrup>()
    for (const g of gs) {
      if (!g.ogrenciler.length) continue
      if (g.ogrenciler.length > 16) out.push(`${g.ad}: 16'dan fazla öğrenci var.`)
      if (g.teacher_id && g.ders_saati) {
        const k = `${g.teacher_id}|${g.ders_saati}`
        if (ts.has(k)) out.push(`${g.ad} ve ${ts.get(k)} aynı öğretmenle aynı saatte.`)
        else if (dolu.ogretmen?.get(g.teacher_id)?.has(g.ders_saati)) {
          const t = ogretmenler.find((x) => x.id === g.teacher_id)?.ad ?? 'Öğretmen'
          out.push(`${g.ad}: ${t} ${g.ders_saati}. ders saatinde ${dolu.neden?.get(k) ?? 'etüt programında'} başka bir etütte. Saatleri yeniden dağıt ya da başka öğretmen seç.`)
        }
        ts.set(k, g.ad)
      }
      if (g.ders_saati)
        for (const o of g.ogrenciler) {
          const k = `${o.id}|${g.ders_saati}`
          const ad = p.ad.get(o.id)?.full_name ?? 'Bir öğrenci'
          const once = os.get(k)
          if (once) {
            const a = once.ogrenciler.find((x) => x.id === o.id)?.once ?? null
            const b = o.once
            const tavsiye = a != null && b != null && a !== b ? ` İhtiyacı ${a > b ? once.ad : g.ad} grubunda daha yüksek (%${Math.round(Math.max(a, b) * 100)}); oraya girmesi tavsiye edilir.` : ''
            ogr.push(`${ad} ${g.ders_saati}. derste hem ${once.ad} hem ${g.ad} grubunda.${tavsiye}`)
          } else if (dolu.ogrenci?.get(o.id)?.has(g.ders_saati)) ogr.push(`${ad}: ${g.ders_saati}. derste programda zaten başka bir etütte (${g.ad} grubuna yazılmaz).`)
          else os.set(k, g)
        }
    }
    return { sorunlar: out, ogrCakisma: ogr }
  }, [gruplar, p.ad, dolu, ogretmenler])
  const bekleyen = (gruplar ?? []).filter((g) => g.ogrenciler.length && (!g.teacher_id || !g.ders_saati)).length
  const hazir = (gruplar ?? []).filter((g) => g.ogrenciler.length && g.teacher_id && g.ders_saati)

  async function kaydet(): Promise<string | null> {
    if (!gruplar || !profile?.school_id) return null
    setBusy(true)
    try {
      const id = await planKaydet({
        id: planId,
        school_id: profile.school_id,
        grade: p.grade,
        kademe,
        tarih,
        exam_ids: p.secili,
        ayarlar: { ...p.ayar, ...(p.fam ? { fam: p.fam } : {}) },
        gruplar: gruplar.filter((g) => g.ogrenciler.length || g.yedek.length),
      })
      setPlanId(id)
      setDegisti(false)
      await yenile()
      return id
    } catch (e) {
      toast((e as Error).message, 'warn')
      return null
    } finally {
      setBusy(false)
    }
  }

  // Yeni deneme hatırlatması: son plandan sonra yayımlanmış deneme varsa
  const sonPlan = benim[0]
  const yeniDeneme = !!sonPlan && p.sonDeneme.exam_date > sonPlan.created_at.slice(0, 10) && !acik

  return (
    <>
      <section className="card et-card" aria-label="Akıllı Etüt grupları">
        <div className="kv" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <h2 className="sec">
            Gruplar {gruplar && <span className="chip n">{gruplar.filter((g) => g.ogrenciler.length).length}</span>}
            {planId && !degisti && <span className="chip up">taslak kaydedildi</span>}
            {degisti && <span className="chip gold">kaydedilmemiş değişiklik</span>}
          </h2>
          <label className="field ak-tarih">
            Cumartesi
            <select
              value={tarih}
              onChange={(e) => {
                setTarih(e.target.value)
                setDegisti(true)
              }}
            >
              {sats.map((t) => (
                <option key={t} value={t}>
                  {trDW(t)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <AnaOgretmenPaneli
          grade={p.grade}
          dersler={p.ds.subjects.map((d) => ({ code: d.code, ad: p.dersAd(d.code) }))}
          ogretmenler={ogretmenler}
          harita={anaOgr.data}
          onKaydet={async (ders, ids) => {
            if (!profile?.school_id) return
            try {
              await anaOgretmenKaydet(profile.school_id, p.grade, ders, ids)
              await anaOgr.refetch()
              toast('Ana öğretmen kaydedildi')
            } catch (e) {
              toast((e as Error).message, 'warn')
            }
          }}
        />
        <SabitProgramKarti
          grade={p.grade}
          kademe={kademe}
          satirlar={(sabit.data ?? []).filter((r) => r.grade === p.grade)}
          gruplar={(etutGruplari.data ?? []).filter((g) => g.kademe === kademe)}
          ogretmenler={ogretmenler}
          saatler={saatler}
          tarih={tarih}
          yerlesen={yerlesim.data}
          ogretmenDolu={(t, h) => !!dolu.ogretmen?.get(t)?.has(h)}
          onDegisti={async () => {
            await Promise.all([yenile(), etutYenile()])
          }}
        />
        <SabitDerslerPaneli
          grade={p.grade}
          kademe={kademe}
          satirlar={(sabit.data ?? []).filter((r) => r.grade === p.grade)}
          gruplar={(etutGruplari.data ?? []).filter((g) => g.kademe === kademe)}
          ogretmenler={ogretmenler}
          saatler={saatler}
          sats={sats}
          tarih={tarih}
          yerlesen={yerlesim.data}
          onDegisti={async () => {
            await Promise.all([yenile(), etutYenile()])
          }}
        />
        {islenen.cikan > 0 && (
          <p className="m ak-not" data-testid="islenen-not">
            Önceki Cumartesilerde işlenen {islenen.uniteler} ünitedeki {islenen.cikan} öğrenci eksiği kapandı; öneriye girmez (gelip gelmemesine bakılmaz). Yeni
            deneme gelince yalnız yeni yanlışlar eklenir, kapanan eksik geri gelmez.
            {islenen.yeniden > 0 && ` Etütten sonraki denemede yine zorlanan ${islenen.yeniden} kayıt yeni eksik olarak öneride.`}
          </p>
        )}
        {yeniDeneme && (
          <p className="ak-uyari ak-yeni" role="status">
            <Icon name="bell" size={16} /> {denemeKisaAd(p.sonDeneme)} yayımlandı; bu sonuçlarla yeni bir öneri hazır.
          </p>
        )}
        {!gruplar ? (
          <div className="ak-bos">
            <p className="m">Öneri, seçili denemelerden ve ayarlardan hesaplanır. Oluşturduktan sonra öğrencileri taşıyabilir, çıkarabilir, ekleyebilirsin.</p>
            <button className="btn pri" onClick={oner} data-testid="akilli-oner">
              <Icon name="spark" size={16} /> Grupları öner
            </button>
          </div>
        ) : (
          <>
            {!gruplar.some((g) => g.ogrenciler.length) &&
              (islenen.cikan > 0 && !kucuk.length && !acikta.length ? (
                <p className="m" data-testid="eksik-kalmadi">
                  Denemelerdeki ortak eksikler işlendi. Yeni deneme gelince yeni yanlışlarla öneri yeniden çıkar; o zamana kadar etütleri Etüt programından elle yazabilirsin.
                </p>
              ) : (
                <p className="m">Bu ayarlarla grup kurulacak kadar ortak zorlanma yok. Eşiği düşürebilir ya da küçük ihtiyaçları birebir etüde yönlendirebilirsin.</p>
              ))}
            <div className="ak-gruplar">
              {gruplar.map((g) => (
                <GrupKarti
                  key={g.id}
                  g={g}
                  gruplar={gruplar}
                  dersAd={p.dersAd}
                  ad={p.ad}
                  saatler={saatler}
                  ogretmenler={ogretmenler}
                  ogrIds={p.ogrIds}
                  tablo={p.tablo}
                  onChange={(f) => guncelle(g.id, f)}
                  onTasi={(sid, hedef) => {
                    setGruplar((gs) =>
                      (gs ?? []).map((x) => {
                        if (x.id === g.id) return { ...x, ogrenciler: x.ogrenciler.filter((o) => o.id !== sid) }
                        if (x.id === hedef) return { ...x, ogrenciler: [...x.ogrenciler, { id: sid, kaynak: 'elle', once: ihtiyacOf(x.ders, x.uniteler, sid) }] }
                        return x
                      }),
                    )
                    setDegisti(true)
                  }}
                  onEkle={(sid) => guncelle(g.id, (x) => ({ ...x, ogrenciler: [...x.ogrenciler, { id: sid, kaynak: 'elle', once: ihtiyacOf(x.ders, x.uniteler, sid) }], yedek: x.yedek.filter((o) => o.id !== sid) }))}
                  onBirebir={(sid) => setBirebir({ sid, unite: g.unite, ders: g.ders })}
                  onBol={() => bol(g)}
                  onSil={() => {
                    setGruplar((gs) => (gs ?? []).filter((x) => x.id !== g.id))
                    setDegisti(true)
                  }}
                />
              ))}
            </div>
            {acikta.length > 0 && (
              <div className="ak-kucuk ak-acikta" data-testid="acikta">
                <h3>
                  Grup sınırı dolduğu için bu hafta açıkta · {new Set(acikta.flatMap((k) => k.ogrenciler.map((o) => o.sid))).size} öğrenci
                </h3>
                <p className="m">Ders başına {p.ayar.dersBasinaGrup} grup önerilir. Bu üniteler sonraki haftaya kalır; istersen şimdi de grup kurabilirsin.</p>
                <ul>
                  {acikta.map((k) => (
                    <li key={`${k.ders}|${k.unite}`}>
                      <b>
                        {p.dersAd(k.ders)} · {k.unite}
                      </b>
                      <span className="ak-cipler">
                        <button className="btn sm soft ak-kucuk-btn" onClick={() => kucukGrup(k, 'acikta')} aria-label={`${p.dersAd(k.ders)} · ${k.unite}: ${k.ogrenciler.length} öğrenciyle grup oluştur`}>
                          <Icon name="plus" size={13} /> Grup oluştur ({Math.min(k.ogrenciler.length, p.ayar.grupMax)})
                        </button>
                        <span className="m">{k.ogrenciler.map((o) => p.ad.get(o.sid)?.full_name ?? '—').join(', ')}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {kucuk.length > 0 && (
              <div className="ak-kucuk">
                <h3>Küçük ihtiyaçlar · birebir ya da küçük grup önerilir</h3>
                <ul>
                  {kucuk.map((k) => (
                    <li key={`${k.ders}|${k.unite}`}>
                      <b>
                        {p.dersAd(k.ders)} · {k.unite}
                      </b>
                      <span className="ak-cipler">
                        {k.ogrenciler.length > 1 && (
                          <button className="btn sm soft ak-kucuk-btn" onClick={() => kucukGrup(k)} aria-label={`${p.dersAd(k.ders)} · ${k.unite}: ${k.ogrenciler.length} öğrenciyle küçük grup oluştur`}>
                            <Icon name="plus" size={13} /> Küçük grup oluştur ({k.ogrenciler.length})
                          </button>
                        )}
                        {k.ogrenciler.map((o) => (
                          <button key={o.sid} className="chip n ak-cip-btn" title={`${ogrenciCumlesi(o, p.ayar.bosZorlanma)} · birebir etüde gönder`} onClick={() => setBirebir({ sid: o.sid, unite: k.unite, ders: k.ders })}>
                            {p.ad.get(o.sid)?.full_name ?? '—'} <Icon name="right" size={12} />
                          </button>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {kararlar.length > 0 && (
              <div className="ak-tavsiye" role="status" data-testid="akilli-tavsiye">
                <h3>
                  <Icon name="spark" size={15} /> Saat önerisi · {kararlar.length} öğrenci ihtiyacı yüksek gruba yerleştirildi
                </h3>
                <ul>
                  {kararlar.map((k, i) => {
                    const ad = p.ad.get(k.sid)?.full_name ?? 'Öğrenci'
                    const gAd = (id: string) => gruplar.find((g) => g.id === id)?.ad ?? ''
                    return (
                      <li key={i}>
                        <span>
                          <b>{ad}</b>: {k.saat}. derste {[k.kalan, ...k.cikan.map((c) => c.grup)].map(gAd).join(' ve ')} çakışıyordu. İhtiyacı daha yüksek olan <b>{gAd(k.kalan)}</b>
                          {k.kalanIhtiyac != null ? ` (%${Math.round(k.kalanIhtiyac * 100)})` : ''} grubunda kaldı; {k.cikan.map((c) => `${gAd(c.grup)}${c.ihtiyac != null ? ` (%${Math.round(c.ihtiyac * 100)})` : ''}`).join(', ')} için yedekte.
                        </span>
                        <button className="btn sm" onClick={() => ikisindeTut(k)}>
                          İkisinde de tut
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
            {(sorunlar.length > 0 || ogrCakisma.length > 0 || bekleyen > 0) && (
              <div className="et-issues ak-sorun" role="status">
                {sorunlar.map((s, i) => (
                  <p key={i} className="bad">
                    <Icon name="warn" size={15} /> {s}
                  </p>
                ))}
                {ogrCakisma.map((s, i) => (
                  <p key={`o${i}`}>
                    <Icon name="warn" size={15} /> {s}
                  </p>
                ))}
                {ogrCakisma.length > 0 && (
                  <p className="info">Öğrenci çakışması aktarımı durdurmaz: öğrenci o saatte listede önce gelen gruba yazılır, diğerinde görünmez. İstersen öğrenciyi taşı ya da saati değiştir.</p>
                )}
                {bekleyen > 0 && (
                  <p>
                    <Icon name="warn" size={15} /> {bekleyen} grubun öğretmeni ya da ders saati seçilmedi; bu gruplar aktarılmaz, taslakta bekler.
                  </p>
                )}
              </div>
            )}
            <div className="ak-eylem">
              <button className="btn" disabled={busy || !degisti} onClick={() => void kaydet().then((id) => id && toast('Taslak kaydedildi'))}>
                Taslağı kaydet
              </button>
              <button className="btn pri" disabled={busy || !hazir.length || sorunlar.length > 0} onClick={() => setAktarOnay(true)} data-testid="akilli-aktar">
                <Icon name="cal" size={15} /> Programa aktar
              </button>
              <button className="btn sm" onClick={() => saatleriDagit(gruplar)} title="Öğretmen ve öğrenci çakışmasını en aza indirecek biçimde saatleri yeniden dağıtır">
                <Icon name="repeat" size={14} /> Saatleri yeniden dağıt
              </button>
              <button className="btn sm" onClick={() => setYeniden(true)}>
                Öneriyi yeniden oluştur
              </button>
              {planId && (
                <button
                  className="btn sm"
                  onClick={async () => {
                    if (!window.confirm('Bu taslak plan kaldırılsın mı? Etüt programındaki kayıtlar değişmez.')) return
                    try {
                      await planArsivle(planId)
                      await yenile()
                      setPlanId(null)
                      setGruplar(null)
                      setDegisti(false)
                    } catch (e) {
                      toast((e as Error).message, 'warn')
                    }
                  }}
                >
                  <Icon name="trash" size={14} /> Taslağı kaldır
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {aktarOnay && (
        <Confirm
          title="Programa aktar"
          action="Aktar"
          onClose={() => setAktarOnay(false)}
          onConfirm={async () => {
            const id = await kaydet()
            if (!id) return 'Plan kaydedilemedi.'
            try {
              const r = await planAktar(id, saatler)
              await Promise.all([yenile(), etutYenile()])
              setGruplar(null)
              setPlanId(null)
              setAktarOnay(false)
              const cak = r.cakisan.reduce((a, c) => a + c.adlar.length, 0)
              toast(
                `${r.aktarilan} grup, ${r.ogrenci} öğrenci ${trD(tarih)} programına eklendi${r.odev ? `; ${r.odev} ısınma ödevi verildi` : ''}${cak ? `. ${cak} öğrenci o saatte başka etütte olduğu için eklenmedi` : ''}.`,
                'spark',
              )
            } catch (e) {
              return (e as Error).message
            }
          }}
        >
          <p>
            {hazir.length} grup ({hazir.reduce((a, g) => a + g.ogrenciler.length, 0)} öğrenci) <b>{trDW(tarih)}</b> etüt programına eklenir. Var olan etütler silinmez, üstüne
            yazılmaz.
          </p>
          {bekleyen > 0 && <p className="m">{bekleyen} grup öğretmen ya da saat seçilmediği için aktarılmaz.</p>}
          <p className="m">Program henüz yayında değilse taslak olarak açılır; yayınladığında öğrencilere ve velilerine “pekiştirme etüdü” olarak bildirim gider. Yayındaysa eklenen öğrencilere hemen bildirim gider.</p>
          {hazir.some((g) => g.isinma_soru > 0) && <p className="m">Isınma ödevi seçilen gruplara etütten bir gün önce son gün olacak biçimde görev verilir.</p>}
        </Confirm>
      )}
      {yeniden && (
        <Confirm
          title="Öneriyi yeniden oluştur"
          action="Yeniden oluştur"
          warn
          onClose={() => setYeniden(false)}
          onConfirm={async () => {
            oner()
            setYeniden(false)
          }}
        >
          <p>Gruplar seçili denemelere ve ayarlara göre baştan hesaplanır; yaptığın elle değişiklikler, öğretmen ve saat seçimleri kaybolur.</p>
        </Confirm>
      )}
      {birebir && <BirebirModal {...birebir} ad={p.ad.get(birebir.sid)?.full_name ?? ''} dersAd={p.dersAd(birebir.ders)} tarih={tarih} kademe={kademe} saatler={saatler} ogretmenler={ogretmenler} onClose={() => setBirebir(null)} />}
      {gecmis.length > 0 && <GecmisPlanlar planlar={gecmis} ds={p.ds} harita={p.harita} dersAd={p.dersAd} ad={p.ad} />}
    </>
  )
}

function GrupKarti(p: {
  g: PlanGrup
  gruplar: PlanGrup[]
  dersAd: (c: Subject) => string
  ad: Map<string, Ogr>
  saatler: Saat[]
  ogretmenler: { id: string; ad: string; brans: string; kademede: boolean }[]
  ogrIds: string[]
  tablo: IhtiyacTablosu
  onChange: (f: (g: PlanGrup) => PlanGrup) => void
  onTasi: (sid: string, hedef: string) => void
  onEkle: (sid: string) => void
  onBirebir: (sid: string) => void
  onBol: () => void
  onSil: () => void
}) {
  const { g } = p
  const [ekle, setEkle] = useState('')
  const salonlar = salonAdlari(useAyar().list('etut.salonlar'))
  const ayni = p.gruplar.filter((x) => x.id !== g.id && x.ders === g.ders)
  const icinde = new Set(p.gruplar.filter((x) => x.ders === g.ders).flatMap((x) => x.ogrenciler.map((o) => o.id)))
  // Eklenebilecekler: yedekler önce, sonra bu ünitede zorlananlar, sonra kademedeki diğer öğrenciler
  const satirlar = p.tablo.satirlar.filter((s) => s.ders === g.ders && g.uniteler.includes(s.unite))
  const zor = satirlar.flatMap((s) => s.zorlanan.map((o) => o.sid))
  const aday = [...new Set([...g.yedek.map((o) => o.id), ...zor, ...p.ogrIds])].filter((id) => !icinde.has(id))
  const cumle = (sid: string) => {
    const o = satirlar.flatMap((s) => s.ogrenciler).find((x) => x.sid === sid)
    return o ? ogrenciCumlesi(o) : 'Bu ünitede verisi yok (elle eklendi)'
  }
  const dolu = g.ogrenciler.length
  return (
    <article className={`ak-grup${dolu ? '' : ' ak-grup-bos'}${g.kucuk ? ' ak-grup-kucuk' : ''}`} aria-label={`${g.ad} grubu`} data-testid="akilli-grup">
      <header>
        <div>
          <b>{g.ad}</b> · {p.dersAd(g.ders)} {g.karma && <span className="chip n">karma</span>} {g.kucuk && <span className="chip gold">küçük grup</span>}
          <h4>{g.unite}</h4>
        </div>
        <span className={`chip ${dolu > 16 ? 'gold' : 'n'} pnum`}>{dolu}/16</span>
      </header>
      <p className="m ak-neden">{g.neden}</p>
      <div className="ak-secim">
        <label className="field">
          Öğretmen
          <select value={g.teacher_id ?? ''} onChange={(e) => p.onChange((x) => ({ ...x, teacher_id: e.target.value || null }))}>
            <option value="">Öğretmen bekliyor</option>
            {p.ogretmenler.map((t) => (
              <option key={t.id} value={t.id}>
                {t.ad}
                {t.brans ? ` · ${t.brans}` : ''}
                {t.kademede ? '' : ' (kademe dışı)'}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Ders saati
          <select value={g.ders_saati ?? ''} onChange={(e) => p.onChange((x) => ({ ...x, ders_saati: e.target.value ? Number(e.target.value) : null }))}>
            <option value="">Seç…</option>
            {p.saatler.map((s, i) => (
              <option key={i} value={i + 1}>
                {i + 1}. ders · {s.bas}–{s.bit}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Salon
          <input list="ak-salonlar" maxLength={40} value={g.salon} onChange={(e) => p.onChange((x) => ({ ...x, salon: e.target.value }))} placeholder="Ör. 7A" />
          <datalist id="ak-salonlar">
            {salonlar.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="field">
          Isınma ödevi
          <select value={g.isinma_soru} onChange={(e) => p.onChange((x) => ({ ...x, isinma_soru: Number(e.target.value) }))}>
            <option value={0}>Yok</option>
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n} soru
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="ak-ogr">
        {g.ogrenciler.map((o) => {
          const s = p.ad.get(o.id)
          return (
            <li key={o.id} title={cumle(o.id)}>
              <span>
                {s?.full_name ?? 'Öğrenci'} <small className="m">{s?.class_name ?? ''}</small>
                {o.kaynak === 'elle' && <small className="chip n">elle</small>}
              </span>
              <span className="ak-ogr-eylem">
                {o.once != null && <small className="pnum m">{yuzde(o.once)}</small>}
                {ayni.length > 0 && (
                  <select aria-label={`${s?.full_name ?? 'Öğrenci'} taşı`} value="" onChange={(e) => e.target.value && p.onTasi(o.id, e.target.value)}>
                    <option value="">Taşı…</option>
                    {ayni.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.ad} · {x.unite}
                      </option>
                    ))}
                  </select>
                )}
                <button className="btn sm" title="Birebir etüde gönder" aria-label={`${s?.full_name ?? 'Öğrenci'} birebir etüde gönder`} onClick={() => p.onBirebir(o.id)}>
                  Birebir
                </button>
                <button
                  className="btn sm"
                  aria-label={`${s?.full_name ?? 'Öğrenci'} gruptan çıkar`}
                  onClick={() => p.onChange((x) => ({ ...x, ogrenciler: x.ogrenciler.filter((y) => y.id !== o.id) }))}
                >
                  <Icon name="x" size={14} />
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      {g.yedek.length > 0 && (
        <p className="m ak-yedek">
          Yedek ({g.yedek.length}): {g.yedek.slice(0, 6).map((o) => p.ad.get(o.id)?.full_name ?? '').join(', ')}
          {g.yedek.length > 6 ? '…' : ''}
        </p>
      )}
      <div className="ak-ekle">
        <select aria-label={`${g.ad} grubuna öğrenci ekle`} value={ekle} onChange={(e) => setEkle(e.target.value)}>
          <option value="">Öğrenci ekle…</option>
          {aday.map((id) => (
            <option key={id} value={id}>
              {p.ad.get(id)?.full_name ?? id}
              {g.yedek.some((o) => o.id === id) ? ' (yedek)' : zor.includes(id) ? ' (zorlanıyor)' : ''}
            </option>
          ))}
        </select>
        <button
          className="btn sm"
          disabled={!ekle || dolu >= 16}
          onClick={() => {
            p.onEkle(ekle)
            setEkle('')
          }}
        >
          <Icon name="plus" size={14} /> Ekle
        </button>
        <button className="btn sm" disabled={dolu < 4} onClick={p.onBol} title="Aynı üniteden daha az öğrencili iki grup; yeni gruba boşta kalan öğretmen yazılır">
          <Icon name="users" size={14} /> Grubu böl
        </button>
        <button className="btn sm" onClick={p.onSil}>
          <Icon name="trash" size={14} /> Grubu kaldır
        </button>
      </div>
    </article>
  )
}

function BirebirModal(p: {
  sid: string
  ad: string
  unite: string
  ders: Subject
  dersAd: string
  tarih: string
  kademe: Kademe
  saatler: Saat[]
  ogretmenler: { id: string; ad: string; brans: string; kademede: boolean }[]
  onClose: () => void
}) {
  const toast = useToast()
  const refresh = useEtutRefresh()
  const [tid, setTid] = useState(() => {
    const uyan = p.ogretmenler.filter((t) => eslesir(t.brans, p.dersAd))
    return (uyan.find((t) => t.kademede) ?? uyan[0])?.id ?? ''
  })
  const [saat, setSaat] = useState<number | ''>('')
  const [konu, setKonu] = useState(`Pekiştirme · ${p.unite}`.slice(0, 120))
  return (
    <Confirm
      title={`Birebir etüt · ${p.ad}`}
      action="Programa ekle"
      onClose={p.onClose}
      onConfirm={async () => {
        if (!tid || !saat) return 'Öğretmen ve ders saati seç.'
        try {
          const r = await etutGrupEkle({ tarih: p.tarih, kademe: p.kademe, ders: saat, teacher_id: tid, konu, aciklama: 'Birebir · Akıllı Etüt', saatler: p.saatler, ogrenciler: [p.sid] })
          await refresh()
          if (r.cakisan.length) return `${p.ad} o saatte başka bir etütte. Başka bir saat seç.`
          toast(`${p.ad} ${trD(p.tarih)} ${saat}. derse eklendi`)
          p.onClose()
        } catch (e) {
          return (e as Error).message
        }
      }}
    >
      <p className="m">
        {trDW(p.tarih)} · {p.dersAd}
      </p>
      <label className="field">
        Öğretmen
        <select value={tid} onChange={(e) => setTid(e.target.value)}>
          <option value="">Seç…</option>
          {p.ogretmenler.map((t) => (
            <option key={t.id} value={t.id}>
              {t.ad}
              {t.brans ? ` · ${t.brans}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Ders saati
        <select value={saat} onChange={(e) => setSaat(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Seç…</option>
          {p.saatler.map((s, i) => (
            <option key={i} value={i + 1}>
              {i + 1}. ders · {s.bas}–{s.bit}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Konu
        <input maxLength={120} value={konu} onChange={(e) => setKonu(e.target.value)} />
      </label>
    </Confirm>
  )
}

// ── Etki takibi ─────────────────────────────────────────────────────────────

function GecmisPlanlar(p: {
  planlar: EtutPlani[]
  ds: Dataset
  harita: Map<string, { ad: string }>
  dersAd: (c: Subject) => string
  ad: Map<string, Ogr>
}) {
  const [acik, setAcik] = useState<string | null>(p.planlar[0]?.id ?? null)
  const hucreler = p.planlar.flatMap((x) => x.gruplar.map((g) => g.hucre_id).filter((h): h is string => !!h))
  // Yoklama: etüde gelmeyen öğrenci grubun sonucunu bozmasın
  const yoklama = useQuery({
    queryKey: ['akilli-etut', 'yoklama', hucreler.join(',')],
    enabled: hucreler.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_ogrenciler').select('hucre_id, student_id, yoklama').in('hucre_id', hucreler)
      if (error) throw new Error(error.message)
      return new Map((data ?? []).map((r) => [`${r.hucre_id}|${r.student_id}`, r.yoklama as string | null]))
    },
  })
  return (
    <section className="card et-card" aria-label="Geçmiş planlar ve etki">
      <h2 className="sec">Geçmiş planlar · etki</h2>
      <p className="m ak-not">
        Plan tarihinden sonraki denemelerde aynı ünitelerdeki başarı (doğru oranı). Gruba girmeyen benzer öğrencilerin değişimi yan sütunda; grup daha çok yükseldiyse etkinin işareti
        güçlüdür. Etüde gelmeyenler hesaba katılmaz.
      </p>
      {p.planlar.map((pl) => {
        const sonra = p.ds.exams.filter((e) => e.exam_date > pl.tarih).map((e) => e.id)
        const ac = acik === pl.id
        return (
          <div key={pl.id} className="ak-gecmis">
            <button className="ak-gecmis-bas" aria-expanded={ac} onClick={() => setAcik(ac ? null : pl.id)}>
              <b>{trDW(pl.tarih)}</b>
              <span className="m">
                {pl.gruplar.filter((g) => g.hucre_id).length} grup · {pl.gruplar.reduce((a, g) => a + (g.hucre_id ? g.ogrenciler.length : 0), 0)} öğrenci
              </span>
              <span className={`chip ${sonra.length ? 'up' : 'n'}`}>{sonra.length ? `${sonra.length} deneme sonrası` : 'sonraki deneme bekleniyor'}</span>
            </button>
            {ac && <EtkiTablosu plan={pl} sonra={sonra} ds={p.ds} harita={p.harita} dersAd={p.dersAd} yoklama={yoklama.data} />}
          </div>
        )
      })}
    </section>
  )
}

function EtkiTablosu(p: { plan: EtutPlani; sonra: string[]; ds: Dataset; harita: Map<string, { ad: string }>; dersAd: (c: Subject) => string; yoklama?: Map<string, string | null> }) {
  const gruplar = p.plan.gruplar.filter((g) => g.hucre_id)
  const gelmeyen = (g: PlanGrup) => g.ogrenciler.filter((o) => p.yoklama?.get(`${g.hucre_id}|${o.id}`) === 'gelmedi').map((o) => o.id)
  const etki = useMemo(() => {
    if (!p.sonra.length) return null
    const ids = [...new Set(gruplar.flatMap((g) => [...g.ogrenciler, ...g.karsi, ...g.yedek].map((o) => o.id)))]
    const t = ihtiyacTablosu(p.ds, p.sonra, ids, (_d, kod) => p.harita.get(kod)?.ad ?? null, { ...VARSAYILAN_AYAR, ...p.plan.ayarlar })
    const temiz = gruplar.map((g) => {
      const yok = new Set(gelmeyen(g))
      return { ...g, ogrenciler: g.ogrenciler.filter((o) => !yok.has(o.id)) }
    })
    return etkiHesapla(temiz, t)
  }, [p.sonra.join(','), p.ds, p.harita, p.plan.id, p.yoklama])
  if (!etki) return <p className="m ak-not">Plan tarihinden sonra bu kademede deneme yapılınca etki burada görünür.</p>
  const basari = (v: number | null) => (v == null ? null : 1 - v)
  const Degisim = ({ a, b }: { a: number | null; b: number | null }) => {
    if (a == null || b == null) return <span className="m">—</span>
    const d = Math.round((b - a) * 100)
    if (d === 0) return <span className="m">aynı</span>
    return <span className={d > 0 ? 'ak-up' : 'ak-down'}>{d > 0 ? `↑ ${d}` : `↓ ${-d}`} puan</span>
  }
  return (
    <div className="ak-tablo-kap">
      <table className="ak-tbl">
        <thead>
          <tr>
            <th>Grup</th>
            <th>Başarı (önce → sonra)</th>
            <th>Değişim</th>
            <th>Gruba girmeyenler</th>
          </tr>
        </thead>
        <tbody>
          {gruplar.map((g, i) => {
            const e = etki[i]!
            const gm = gelmeyen(g).length
            return (
              <tr key={g.id}>
                <td>
                  <b>{g.ad}</b> · {p.dersAd(g.ders)}
                  <small className="m"> {g.unite}</small>
                </td>
                <td className="pnum">
                  {e.olculen ? `${yuzde(basari(e.once)!)} → ${yuzde(basari(e.sonra)!)}` : '—'}
                  <small className="m">
                    {' '}
                    ({e.olculen} öğrenci{gm ? `, ${gm} gelmeyen hariç` : ''})
                  </small>
                </td>
                <td>
                  <Degisim a={basari(e.once)} b={basari(e.sonra)} />
                  {e.ilkIsaret && <small className="m"> · ilk işaret</small>}
                </td>
                <td>
                  {e.karsiOlculen ? (
                    <>
                      <Degisim a={basari(e.karsiOnce)} b={basari(e.karsiSonra)} />
                      <small className="m"> ({e.karsiOlculen} öğrenci)</small>
                    </>
                  ) : (
                    <span className="m">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Katalog tamamlama: ünite eşlemeleri ─────────────────────────────────────

function UniteEslemeleri(p: { harita: Map<string, { ad: string; kaynak: UniteKaynak; id: string; title: string; ders: Subject }>; tablo: IhtiyacTablosu; dersAd: (c: Subject) => string }) {
  const { profile } = useAuth()
  const toast = useToast()
  const yenile = useAkilliYenile()
  const [acik, setAcik] = useState(false)
  const [yalniz, setYalniz] = useState(true)
  const [duzen, setDuzen] = useState<{ id: string; title: string; ad: string } | null>(null)
  const kullanilan = new Set(p.tablo.satirlar.map((s) => `${s.ders}|${s.unite}`))
  const satirlar = [...p.harita.values()]
    .filter((h, i, arr) => arr.findIndex((x) => x.id === h.id) === i)
    .filter((h) => kullanilan.has(`${h.ders}|${h.ad}`))
    .filter((h) => !yalniz || h.kaynak === 'benzer' || h.kaynak === 'baslik')
    .sort((a, b) => a.ders.localeCompare(b.ders) || a.ad.localeCompare(b.ad, 'tr'))
  const uniteler = [...new Set([...p.harita.values()].map((h) => h.ad))].sort((a, b) => a.localeCompare(b, 'tr'))
  return (
    <section className="card et-card" aria-label="Ünite eşlemeleri">
      <button className="ak-gecmis-bas" aria-expanded={acik} onClick={() => setAcik(!acik)}>
        <h2 className="sec">Ünite eşlemeleri</h2>
        <span className="m">Katalogda ünitesi boş kazanımlar için önerilen ünite; istersen düzelt.</span>
      </button>
      {acik && (
        <>
          <label className="et-check">
            <input type="checkbox" checked={yalniz} onChange={(e) => setYalniz(e.target.checked)} /> Yalnız benzerlikten ya da başlıktan önerilenler
          </label>
          {satirlar.length ? (
            <div className="ak-tablo-kap">
              <table className="ak-tbl">
                <thead>
                  <tr>
                    <th>Ders</th>
                    <th>Kazanım</th>
                    <th>Ünite</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {satirlar.map((h) => (
                    <tr key={h.id}>
                      <td>{p.dersAd(h.ders)}</td>
                      <td style={{ fontSize: 13 }}>{h.title}</td>
                      <td>
                        <b>{h.ad}</b>
                        <small className="m"> · {KAYNAK_TR[h.kaynak]}</small>
                      </td>
                      <td>
                        <button className="btn sm" onClick={() => setDuzen({ id: h.id, title: h.title, ad: h.ad })}>
                          <Icon name="pen" size={14} /> Düzelt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="m">Bu kapsamda düzeltilecek eşleme yok.</p>
          )}
        </>
      )}
      {duzen && (
        <Modal
          title="Ünite eşlemesi"
          sub={duzen.title}
          onClose={() => setDuzen(null)}
          footer={
            <>
              {p.harita.get(duzen.id) == null && null}
              <button
                className="btn"
                onClick={async () => {
                  try {
                    await uniteEslemeKaydet(profile!.school_id!, duzen.id, null)
                    await yenile()
                    setDuzen(null)
                    toast('Önerilen üniteye dönüldü')
                  } catch (e) {
                    toast((e as Error).message, 'warn')
                  }
                }}
              >
                Öneriye dön
              </button>
              <button
                className="btn pri"
                disabled={!duzen.ad.trim()}
                onClick={async () => {
                  try {
                    await uniteEslemeKaydet(profile!.school_id!, duzen.id, duzen.ad)
                    await yenile()
                    setDuzen(null)
                    toast('Ünite kaydedildi')
                  } catch (e) {
                    toast((e as Error).message, 'warn')
                  }
                }}
              >
                Kaydet
              </button>
            </>
          }
        >
          <label className="field">
            Ünite adı
            <input list="ak-uniteler" maxLength={80} value={duzen.ad} onChange={(e) => setDuzen({ ...duzen, ad: e.target.value })} />
            <datalist id="ak-uniteler">
              {uniteler.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </label>
        </Modal>
      )}
    </section>
  )
}

/** 8'lerin sabit grup dersleri: o Cumartesinin önizlemesi ve tek tıkla programa ekleme (0117). */
function SabitProgramKarti(p: {
  grade: number
  kademe: Kademe
  satirlar: SabitDers[]
  gruplar: { id: string; ad: string }[]
  ogretmenler: { id: string; ad: string }[]
  saatler: Saat[]
  tarih: string
  yerlesen: Set<string> | undefined
  ogretmenDolu: (tid: string, saat: number) => boolean
  onDegisti: () => Promise<void>
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const aktif = p.satirlar.filter((r) => r.aktif && r.baslangic <= p.tarih)
  const varsayilan = varsayilanKaydir(aktif, p.tarih)
  const [secim, setSecim] = useState<{ tarih: string; k: number } | null>(null)
  const kaydir = secim?.tarih === p.tarih ? secim.k : varsayilan
  if (!aktif.length) return null
  const yerlesik = aktif.filter((r) => p.yerlesen?.has(r.id)).length
  const plan = sabitPlanla(aktif, p.tarih, kaydir, yerlesik ? undefined : p.ogretmenDolu)
  const hedefler = [...new Set(plan.map((x) => x.hedef))]
  const hedefAd = (h: string) => (h.startsWith('sinif:') ? `${p.grade}. sınıflar` : (p.gruplar.find((g) => g.id === h)?.ad ?? 'Grup'))
  const ogrAd = (id: string) => (p.ogretmenler.find((t) => t.id === id)?.ad ?? 'Öğretmen').split(' ')[0]
  async function ekle() {
    setBusy(true)
    try {
      const r = await sabitYerlestir(p.tarih, p.kademe, p.saatler, p.grade, kaydir)
      await p.onDegisti()
      toast(
        r.eklenen
          ? `${r.yerlesen.length} sabit ders ${trD(p.tarih)} programına eklendi${r.atlanan.length ? `. Eklenemeyen: ${r.atlanan.map((a) => `${a.ad} (${a.neden})`).join(', ')}` : ''}.`
          : r.atlanan.length
            ? `Eklenemedi: ${r.atlanan.map((a) => `${a.ad} (${a.neden})`).join(', ')}.`
            : `Sabit dersler ${trD(p.tarih)} programında zaten var.`,
        r.atlanan.length ? 'warn' : 'spark',
      )
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="ak-sabit-kart" data-testid="sabit-program" aria-label="Sabit grup dersleri">
      <div className="ak-sabit-bas">
        <h3>
          <Icon name="repeat" size={16} /> {p.grade}. sınıf sabit grup dersleri · {trDW(p.tarih)}
        </h3>
        {yerlesik > 0 && (
          <span className="chip up">
            {yerlesik === aktif.length ? 'programda' : `${yerlesik}/${aktif.length} ders programda`}
          </span>
        )}
      </div>
      <div className="ak-sabit-tablo" role="table" aria-label="Sabit ders önizlemesi">
        <div role="row" className="ak-st-r ak-st-bas">
          <span role="columnheader">Grup</span>
          {p.saatler.map((x, i) => (
            <span role="columnheader" key={i}>
              {i + 1}. ders <small>{x.bas}</small>
            </span>
          ))}
        </div>
        {hedefler.map((h) => (
          <div role="row" className="ak-st-r" key={h}>
            <b role="rowheader">{hedefAd(h)}</b>
            {p.saatler.map((_, i) => {
              const x = plan.find((y) => y.hedef === h && y.saat === i + 1)
              return (
                <span role="cell" key={i} className={x ? 'dolu' : ''}>
                  {x ? (
                    <>
                      <b>{x.r.ad}</b> <small>{x.r.teacher_ids.map(ogrAd).join(' / ')}</small>
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      {plan.some((x) => !x.saat) && (
        <p className="m">Boş saat bulunamayan: {plan.filter((x) => !x.saat).map((x) => `${hedefAd(x.hedef)} · ${x.r.ad}`).join(', ')}</p>
      )}
      <div className="ak-sabit-eylem">
        <span className="ak-kaydir" role="group" aria-label="Saat kaydırma">
          <button className="btn sm" aria-label="Saatleri bir ders öne al" onClick={() => setSecim({ tarih: p.tarih, k: (kaydir + 4) % 5 })}>
            <Icon name="back" size={13} />
          </button>
          <span className="m">Saatler {kaydir ? `${kaydir} ders kaydırıldı` : 'ilk haftadaki gibi'}</span>
          <button className="btn sm" aria-label="Saatleri bir ders sonraya al" onClick={() => setSecim({ tarih: p.tarih, k: (kaydir + 1) % 5 })}>
            <Icon name="right" size={13} />
          </button>
        </span>
        <button className="btn pri sm" disabled={busy || yerlesik === aktif.length} onClick={() => void ekle()} data-testid="sabit-ekle">
          <Icon name="cal" size={13} /> {yerlesik ? 'Eksikleri' : 'Bu dersleri'} {trD(p.tarih)} programına ekle
        </button>
      </div>
      <p className="m">Öğretmen o saatte programda doluysa ders grubun sıradaki boş saatine geçer. Ekledikten sonra Etüt programından elle değiştirebilirsin.</p>
    </section>
  )
}

/** Ders × sınıf için etüt öğretmeni sırası: grup önerisi önce 1. öğretmeni yazar, saati dolarsa yedeğe geçer. */
// Haftalık sabit dersler (0116, 0117): 8'lerin grup dersleri. Programa "programa ekle" düğmesiyle girer; saatler haftalık kayar.
type SabitTaslak = Omit<SabitDers, 'id'> & { id?: string }
function SabitDerslerPaneli(p: {
  grade: number
  kademe: Kademe
  satirlar: SabitDers[]
  gruplar: { id: string; ad: string; ogrenciler: string[] }[]
  ogretmenler: { id: string; ad: string }[]
  saatler: Saat[]
  sats: string[]
  tarih: string
  yerlesen: Set<string> | undefined
  onDegisti: () => Promise<void>
}) {
  const toast = useToast()
  const [form, setForm] = useState<SabitTaslak | null>(null)
  const [busy, setBusy] = useState(false)
  const bos = (): SabitTaslak => ({
    kademe: p.kademe,
    grade: p.grade,
    ad: '',
    hedef: 'grup',
    grup_ids: p.gruplar[0] ? [p.gruplar[0].id] : [],
    teacher_ids: [],
    ders_saati: 1,
    baslangic: p.sats[0]!,
    aktif: true,
  })
  const ogrAd = (id: string) => p.ogretmenler.find((t) => t.id === id)?.ad ?? 'Öğretmen'
  const grupAd = (id: string | null) => p.gruplar.find((g) => g.id === id)?.ad ?? 'Grup'
  const kimler = (r: SabitTaslak) => (r.hedef === 'sinif' ? `${r.grade}. sınıfın tamamı` : r.grup_ids.map(grupAd).join(' ↔ '))
  async function kaydet() {
    if (!form) return
    if (form.ad.trim().length < 2) return toast('Ders adını yaz (ör. Türkçe ya da Din / İngilizce).', 'warn')
    if (!form.teacher_ids.filter(Boolean).length) return toast('Öğretmen seç.', 'warn')
    if (form.hedef === 'grup' && !form.grup_ids.filter(Boolean).length) return toast('Etüt grubu seç.', 'warn')
    setBusy(true)
    try {
      await sabitKaydet(form)
      await p.onDegisti()
      setForm(null)
      toast('Sabit ders kaydedildi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setBusy(false)
    }
  }
  const aktifler = p.satirlar.filter((r) => r.aktif)
  return (
    <details className="ak-ana ak-sabit" data-testid="sabit-dersler" open={p.satirlar.length > 0 || undefined}>
      <summary>
        <Icon name="repeat" size={15} /> Haftalık sabit dersler · {p.grade}. sınıf <span className="chip n">{aktifler.length}</span>
      </summary>
      <p className="m">
        Her hafta aynı gruba giren dersler (Türkçe, Matematik…) ve haftalık sırayla dönenler (Din / İngilizce gibi: 1. hafta bir gruba, ertesi hafta diğerine). Ders saati ilk haftanın
        saatidir; sonraki haftalarda saatler kayar. Programa yukarıdaki düğmeyle eklenir.
      </p>
      {p.satirlar.length > 0 && (
        <ul className="ak-sabit-liste">
          {p.satirlar.map((r) => {
            const buHafta = r.hedef === 'grup' && r.grup_ids.length > 1 ? sabitGrup(r, p.tarih) : null
            return (
              <li key={r.id} className={r.aktif ? '' : 'pasif'}>
                <span>
                  <b>
                    {r.ders_saati}. ders · {r.ad}
                  </b>{' '}
                  · {kimler(r)} · {r.teacher_ids.map(ogrAd).join(' / ')}
                  {buHafta && <span className="chip n"> {trD(p.tarih)}: {grupAd(buHafta)}</span>}
                  {r.aktif && p.yerlesen?.has(r.id) && <span className="chip up"> bu Cumartesi programda</span>}
                  {!r.aktif && <span className="chip n"> durduruldu</span>}
                </span>
                <span className="ak-sabit-eylem">
                  <button className="btn sm" onClick={() => setForm({ ...r })} aria-label={`${r.ad} sabit dersini düzenle`}>
                    <Icon name="pen" size={13} />
                  </button>
                  <button
                    className="btn sm"
                    aria-label={`${r.ad} sabit dersini sil`}
                    onClick={async () => {
                      if (!window.confirm(`${r.ad} sabit dersi silinsin mi? Programa yazılmış geçmiş etütler değişmez.`)) return
                      try {
                        await sabitSil(r.id)
                        await p.onDegisti()
                      } catch (e) {
                        toast((e as Error).message, 'warn')
                      }
                    }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {form ? (
        <div className="ak-sabit-form" role="group" aria-label="Sabit ders">
          <label className="field">
            Ders
            <input value={form.ad} maxLength={60} placeholder="Türkçe" onChange={(e) => setForm({ ...form, ad: e.target.value })} aria-label="Sabit ders adı" />
          </label>
          <label className="field">
            Kimlere
            <select
              aria-label="Kimlere"
              value={form.grup_ids[0] ?? ''}
              onChange={(e) => setForm({ ...form, hedef: 'grup', grup_ids: [e.target.value, ...form.grup_ids.slice(1)] })}
            >
              <option value="">Grup seç</option>
              {p.gruplar.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.ad} ({g.ogrenciler.length} öğrenci)
                </option>
              ))}
            </select>
          </label>
          {form.hedef === 'grup' && (
            <label className="field">
              Ertesi hafta (sırayla)
              <select aria-label="Ertesi hafta grubu" value={form.grup_ids[1] ?? ''} onChange={(e) => setForm({ ...form, grup_ids: [form.grup_ids[0]!, ...(e.target.value ? [e.target.value] : [])] })}>
                <option value="">Her hafta aynı grup</option>
                {p.gruplar
                  .filter((g) => g.id !== form.grup_ids[0])
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.ad}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="field">
            Öğretmen
            <select aria-label="Sabit ders öğretmeni" value={form.teacher_ids[0] ?? ''} onChange={(e) => setForm({ ...form, teacher_ids: [e.target.value, ...form.teacher_ids.slice(1)].filter(Boolean) })}>
              <option value="">Seç</option>
              {p.ogretmenler.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.ad}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            2. öğretmen (öğrenci seçer)
            <select aria-label="İkinci öğretmen" value={form.teacher_ids[1] ?? ''} onChange={(e) => setForm({ ...form, teacher_ids: [form.teacher_ids[0] ?? '', ...(e.target.value ? [e.target.value] : [])].filter(Boolean) })}>
              <option value="">Yok</option>
              {p.ogretmenler
                .filter((t) => t.id !== form.teacher_ids[0])
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.ad}
                  </option>
                ))}
            </select>
          </label>
          <label className="field">
            İlk haftaki saati
            <select aria-label="Sabit ders saati" value={form.ders_saati} onChange={(e) => setForm({ ...form, ders_saati: Number(e.target.value) })}>
              {p.saatler.map((x, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}. ders · {x.bas}–{x.bit}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Başlangıç
            <select aria-label="Başlangıç Cumartesisi" value={form.baslangic} onChange={(e) => setForm({ ...form, baslangic: e.target.value })}>
              {[...new Set([form.baslangic, ...p.sats])].map((t) => (
                <option key={t} value={t}>
                  {trDW(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="et-check">
            <input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} /> Etkin
          </label>
          <div className="ak-sabit-eylem">
            <button className="btn pri sm" disabled={busy} onClick={() => void kaydet()}>
              Kaydet
            </button>
            <button className="btn sm" onClick={() => setForm(null)}>
              Vazgeç
            </button>
          </div>
        </div>
      ) : (
        <div className="ak-sabit-eylem">
          <button className="btn sm" onClick={() => setForm(bos())}>
            <Icon name="plus" size={13} /> Sabit ders ekle
          </button>
        </div>
      )}
    </details>
  )
}

function AnaOgretmenPaneli(p: {
  grade: number
  dersler: { code: Subject; ad: string }[]
  ogretmenler: { id: string; ad: string; brans: string; kademede: boolean }[]
  harita: Map<string, string[]> | undefined
  onKaydet: (ders: Subject, ids: string[]) => Promise<void>
}) {
  const tanimli = p.dersler.filter((d) => (p.harita?.get(`${p.grade}|${d.code}`) ?? []).length).length
  const secenek = (ders: string) =>
    [...p.ogretmenler].sort((a, b) => Number(eslesir(b.brans, ders)) - Number(eslesir(a.brans, ders)) || Number(b.kademede) - Number(a.kademede) || a.ad.localeCompare(b.ad, 'tr'))
  return (
    <details className="ak-ana" data-testid="ana-ogretmen">
      <summary>
        <Icon name="users" size={15} /> Ana öğretmenler · {p.grade}. sınıf <span className="chip n">{tanimli}/{p.dersler.length} ders</span>
      </summary>
      <p className="m">Grupları önerirken her derse önce 1. öğretmen yazılır. O Cumartesi saati dolarsa (başka sınıfların taslakları ve lise programı dahil) yedek öğretmene geçilir. Seçim okul geneli kaydedilir.</p>
      <div className="ak-ana-liste">
        {p.dersler.map((d) => {
          const ids = p.harita?.get(`${p.grade}|${d.code}`) ?? []
          const sec = (i: number, v: string) => {
            const yeni = [...ids]
            yeni[i] = v
            void p.onKaydet(d.code, yeni.filter(Boolean))
          }
          const opts = secenek(d.ad)
          return (
            <div className="ak-ana-satir" key={d.code}>
              <b>{d.ad}</b>
              <label className="field">
                1. öğretmen
                <select value={ids[0] ?? ''} onChange={(e) => sec(0, e.target.value)} aria-label={`${d.ad} 1. öğretmen`}>
                  <option value="">Branşa göre otomatik</option>
                  {opts.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.ad}
                      {t.brans ? ` · ${t.brans}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Yedek
                <select value={ids[1] ?? ''} onChange={(e) => sec(1, e.target.value)} aria-label={`${d.ad} yedek öğretmen`} disabled={!ids[0]}>
                  <option value="">Yok</option>
                  {opts
                    .filter((t) => t.id !== ids[0])
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.ad}
                        {t.brans ? ` · ${t.brans}` : ''}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )
        })}
      </div>
    </details>
  )
}
