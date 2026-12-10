// Etüt → Program'ın en altı: "Boş saati olan öğrenciler". O cumartesi hiç ya da 1–2 etüdü olan öğrencilere boş saatleri
// için öneri: sınıf düzeyine uygun, yeri olan etüt ya da o saatte boş, sınıfının dersine giren öğretmenle yeni etüt.
// Akıllı Etüt planındaki zorlanılan ünite öneriyi öne alır. "Ekle" yalnız taslağı değiştirir; kayıt "Kaydet"le (bildirim gitmez).
import { useEffect, useMemo, useState } from 'react'
import { Icon } from '@/components/Icon'
import { Seg } from '@/components/Indicator'
import { useToast } from '@/components/Toast'
import type { Hucre, Kademe, Saat } from '@/lib/etut'
import { useEtutPlanlari } from '@/lib/akilliEtutData'
import { DERS_AD } from '@/lib/bbts'
import { dersRengi } from '@/lib/ogrenciProgrami'
import { bosSaatOnerileri, enIyileriUygula, kisaDers, oneriUygula, type Oneri, type OneriOgrenci, type OneriOgretmen, type Zorlanma } from '@/lib/etutOneri'

type Filtre = '0' | '1' | '2'
const FILTRE_AD: Record<Filtre, string> = { '0': 'Hiç etüdü yok', '1': '1 etüt', '2': '2 etüt' }
const dersAdi = (kod: string) => DERS_AD[kod] ?? DERS_AD[kod.replace(/\d+$/, '')] ?? kod

function gizliOku(anahtar: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(anahtar) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function BosSaatOnerileri(p: {
  tarih: string
  kademe: Kademe
  saatler: Saat[]
  hucreler: Hucre[]
  ogrenciler: OneriOgrenci[]
  ogretmenler: OneriOgretmen[]
  sinifOgretmen: Map<string, Set<string>> | undefined
  onChange: (hucreler: Hucre[]) => void
}) {
  const toast = useToast()
  const planlar = useEtutPlanlari()
  const anahtar = `etut-onerme:${p.tarih}:${p.kademe}`
  const [gizli, setGizli] = useState<Set<string>>(() => gizliOku(anahtar))
  useEffect(() => setGizli(gizliOku(anahtar)), [anahtar])
  const [filtre, setFiltre] = useState<Filtre | null>(null)
  const [sinif, setSinif] = useState('')
  const [acik, setAcik] = useState<Set<string> | null>(null)
  // Ekle'ye basılan öğrenci, etüt sayısı değişse de bulunduğu listede açık kalır (birden fazla derse eklenebilsin)
  const [tutulan, setTutulan] = useState<Map<string, Filtre>>(new Map())
  useEffect(() => setTutulan(new Map()), [anahtar])

  // Zorlanılan üniteler: her sınıf düzeyi için bu cumartesinin Akıllı Etüt planı, yoksa en yenisi
  const zorlanma = useMemo(() => {
    const m = new Map<string, Zorlanma[]>()
    const secilen = new Map<number, (typeof planlar.data & object)[number]>()
    for (const pl of planlar.data ?? []) {
      if (pl.kademe !== p.kademe) continue
      const v = secilen.get(pl.grade)
      if (!v || (pl.tarih === p.tarih && v.tarih !== p.tarih)) secilen.set(pl.grade, pl)
    }
    for (const pl of secilen.values())
      for (const g of pl.gruplar ?? [])
        for (const o of [...(g.ogrenciler ?? []), ...(g.yedek ?? []), ...(g.karsi ?? [])]) {
          const z = { dersAd: dersAdi(g.ders), unite: g.unite }
          const l = m.get(o.id) ?? []
          if (!l.some((x) => x.dersAd === z.dersAd && x.unite === z.unite)) l.push(z)
          m.set(o.id, l)
        }
    return m
  }, [planlar.data, p.kademe, p.tarih])

  const girdi = { hucreler: p.hucreler, ogrenciler: p.ogrenciler, ogretmenler: p.ogretmenler, sinifOgretmen: p.sinifOgretmen ?? new Map(), zorlanma }
  const satirlar = useMemo(() => {
    const tum = bosSaatOnerileri(girdi)
    // Tutulan öğrenciler 2 etüdü geçse de listede kalır
    const ekstra = tutulan.size ? bosSaatOnerileri({ ...girdi, enFazlaEtut: 5, hedef: new Set(tutulan.keys()) }) : []
    const ek = new Map(ekstra.map((s) => [s.ogrenci.id, s]))
    const sonuc = tum.filter((s) => !ek.has(s.ogrenci.id))
    for (const s of ekstra) sonuc.push(s)
    const sira = new Map(p.ogrenciler.map((s, i) => [s.id, i]))
    const idx = new Map(tum.map((s, i) => [s.ogrenci.id, i]))
    sonuc.sort((a, b) => (idx.get(a.ogrenci.id) ?? sira.get(a.ogrenci.id) ?? 0) - (idx.get(b.ogrenci.id) ?? sira.get(b.ogrenci.id) ?? 0))
    return sonuc.filter((s) => !gizli.has(s.ogrenci.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.hucreler, p.ogrenciler, p.ogretmenler, p.sinifOgretmen, zorlanma, gizli, tutulan])
  const grubu = (s: (typeof satirlar)[number]): string => tutulan.get(s.ogrenci.id) ?? String(s.etutSayisi)
  const sayi = (f: Filtre) => satirlar.filter((s) => grubu(s) === f).length
  const aktif: Filtre = filtre ?? (sayi('0') ? '0' : sayi('1') ? '1' : '2')
  const siniflar = [...new Set(satirlar.map((s) => s.ogrenci.class_name))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))
  const liste = satirlar.filter((s) => grubu(s) === aktif && (!sinif || s.ogrenci.class_name === sinif))
  const acikSet = acik ?? new Set(liste.slice(0, 2).map((s) => s.ogrenci.id))
  const eklenebilir = liste.filter((s) => s.oneriler.length)

  if (!p.hucreler.some((h) => h.tur === 'etut')) return null

  const saatYazi = (d: number) => p.saatler[d - 1]?.bas ?? ''
  const gizle = (id: string) => {
    const g = new Set(gizli).add(id)
    setGizli(g)
    localStorage.setItem(anahtar, JSON.stringify([...g]))
  }
  const tut = (ids: string[]) => {
    const t = new Map(tutulan)
    for (const id of ids) if (!t.has(id)) t.set(id, aktif)
    setTutulan(t)
    setFiltre(aktif)
  }
  const uygula = (o: Oneri, s: OneriOgrenci) => {
    tut([s.id])
    setAcik(new Set(acikSet).add(s.id))
    p.onChange(oneriUygula(p.hucreler, o, s.id))
    toast(`${s.full_name}: ${o.ders}. ders ${o.brans} ${o.tur === 'ac' ? 'etüdü açıldı' : 'etüdüne eklendi'}. Kontrol edip "Kaydet"e bas.`, 'spark')
  }
  const hepsi = () => {
    const ids = eklenebilir.map((s) => s.ogrenci.id)
    const r = enIyileriUygula(girdi, ids)
    tut(ids)
    setAcik(new Set(acikSet))
    p.onChange(r.hucreler)
    toast(`${r.eklenen} öğrenciye birer etüt eklendi. Programda kontrol edip "Kaydet"e bas.`, 'spark')
  }
  const toggle = (id: string) => {
    const s = new Set(acikSet)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setAcik(s)
  }

  return (
    <section className="card et-card et-bs" aria-label="Boş saati olan öğrenciler">
      <h2 className="sec" style={{ margin: 0 }}>
        Boş saati olan öğrenciler <span className="chip n">{satirlar.length}</span>
      </h2>
      <p className="m" style={{ fontSize: 13 }}>
        Bu cumartesi hiç etüdü olmayan ya da 1–2 etüdü olan öğrenciler. Boş saatleri için sınıf düzeyine uygun, yeri olan etütler ve o gün okulda olup o saatte
        boş, sınıfının dersine giren öğretmenler önerilir; Akıllı Etüt’e göre zorlandığı ders öne çıkar. <b>Ekle</b> taslağa yazar; "Kaydet"e basınca programa
        girer (veliye bildirim gitmez).
      </p>
      <div className="et-bs-bar">
        <Seg
          value={aktif}
          options={(['0', '1', '2'] as Filtre[]).map((f) => [f, `${FILTRE_AD[f]} · ${sayi(f)}`] as const)}
          onChange={(f) => {
            setFiltre(f)
            setTutulan(new Map())
            setAcik(null)
          }}
          label="Etüt sayısı"
        />
        <label className="field et-bs-sinif">
          Sınıf
          <select
            value={sinif}
            onChange={(e) => {
              setSinif(e.target.value)
              setTutulan(new Map())
              setAcik(null)
            }}
          >
            <option value="">Tümü</option>
            {siniflar.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <span style={{ flex: 1 }} />
        <button className="btn" disabled={!eklenebilir.length} onClick={hepsi}>
          <Icon name="spark" size={16} /> Listedekilere en iyi öneriyi ekle ({eklenebilir.length})
        </button>
      </div>

      {liste.length ? (
        <ul className="et-bs-liste">
          {liste.map((s) => {
            const ac = acikSet.has(s.ogrenci.id)
            const bos = s.dolu.filter((x) => !x).length
            return (
              <li key={s.ogrenci.id} className={ac ? 'open' : ''}>
                <div className="et-bs-bas">
                  <button className="et-bs-ac" aria-expanded={ac} onClick={() => toggle(s.ogrenci.id)}>
                    <Icon name={ac ? 'down' : 'right'} size={16} />
                    <span>
                      <span className="et-bs-ad">
                        <b>{s.ogrenci.full_name}</b>
                        <span className="chip">{s.ogrenci.class_name}</span>
                      </span>
                      <span className="m">
                        {s.etutSayisi ? `${s.etutSayisi} etüt · ${bos} boş saat` : 'Hiç etüdü yok'}
                        {!ac ? ` · ${s.oneriler.length ? `${s.oneriler.length} öneri` : 'uygun öneri yok'}` : ''}
                      </span>
                    </span>
                  </button>
                  <span className="et-bs-serit" aria-label={`Ders saatleri: ${s.dolu.map((x, i) => `${i + 1}. ${x ?? 'boş'}`).join(', ')}`}>
                    {s.dolu.map((x, i) =>
                      x ? (
                        <span key={i} style={{ background: dersRengi(x).koyu }} title={x}>
                          {kisaDers(x)}
                        </span>
                      ) : (
                        <span key={i} className="bos">
                          {i + 1}
                        </span>
                      ),
                    )}
                  </span>
                  <button className="btn sm ghost" onClick={() => gizle(s.ogrenci.id)} aria-label={`${s.ogrenci.full_name} için bu hafta önerme`}>
                    Bu hafta önerme
                  </button>
                </div>
                {ac &&
                  (s.oneriler.length ? (
                    <ul className="et-bs-oneriler">
                      {s.oneriler.map((o) => (
                        <li key={`${o.ders}|${o.teacher_name}`}>
                          <div className="et-bs-saat">
                            <b>{o.ders}. ders</b>
                            <span className="m">{saatYazi(o.ders)}</span>
                          </div>
                          <div className="et-bs-govde">
                            <div className="et-bs-baslik">
                              <span className="dot" style={{ background: dersRengi(o.brans).koyu }} />
                              {o.brans} · {o.teacher_name}
                              {o.tur === 'ac' && <span className="et-bs-yeni">Yeni etüt</span>}
                            </div>
                            <div className="m">
                              {o.tur === 'var'
                                ? `“${o.konu}” · ${o.kisi} öğrenci${o.sinifArkadasi ? ` · sınıfından ${o.sinifArkadasi} öğrenci` : ''}`
                                : 'Sınıfının dersine giriyor; bu saatte etüdü yok'}
                            </div>
                            {o.neden && <div className="et-bs-neden">★ {o.neden}</div>}
                          </div>
                          <button
                            className={`btn sm ${o.tur === 'var' ? 'pri' : ''}`}
                            onClick={() => uygula(o, s.ogrenci)}
                            aria-label={`${s.ogrenci.full_name}: ${o.ders}. ders ${o.brans} ${o.tur === 'var' ? 'etüdüne ekle' : 'etüdü aç'}`}
                          >
                            {o.tur === 'var' ? 'Ekle' : 'Etüt aç'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="m et-bs-yok">{bos ? 'Boş saatleri için uygun etüt ya da boş öğretmen yok.' : 'Boş saati kalmadı.'}</p>
                  ))}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="m">Bu listede öğrenci yok.</p>
      )}
      {gizli.size > 0 && (
        <p className="m" style={{ fontSize: 13 }}>
          {gizli.size} öğrenci bu cumartesi için önerilmiyor.{' '}
          <button
            className="btn sm ghost"
            onClick={() => {
              setGizli(new Set())
              localStorage.removeItem(anahtar)
            }}
          >
            Yeniden göster
          </button>
        </p>
      )}
    </section>
  )
}

