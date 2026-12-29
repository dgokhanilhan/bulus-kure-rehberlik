// Program → "Yazılı çalışmaları": takvimdeki yaklaşan yazılılardan sınıf sınıf hazır etütler. Eklenen çalışma taslağa yazılır;
// kaydetme, yayın ve bildirim Program ekranının kendi düğmeleriyledir.
import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { useToast } from '@/components/Toast'
import { trD, trDM, trDW } from '@/lib/format'
import type { Hucre, Saat } from '@/lib/etut'
import {
  calismaDurumu,
  cozumOner,
  calismaHucresi,
  calismaKonusu,
  calismaNotu,
  dersiYazilmamis,
  hepsiniYerlestir,
  ogretmenOnerileri,
  saatDurumlari,
  yerlesmemeNedeni,
  type OgretmenOnerisi,
  type YaziliCalisma,
  type YzOgretmen,
  type YzSinif,
} from '@/lib/yaziliCalisma'

/** Sınıfın bu sayının üstünde öğrencisi kaldıysa "ikiye böl" gösterilir (küçük grup sınırı) */
const KUCUK_GRUP = 10

export interface YaziliBaglam {
  calismalar: YaziliCalisma[]
  ogretmenler: YzOgretmen[]
  atamalar: { class_id: string; teacher_id: string; ders: string }[]
  /** Cumartesi gelen öğretmenler; boşsa bilinmiyor */
  gelen: ReadonlySet<string>
  mesgulOgr?: ReadonlySet<string>
  ogretmenDolu: (ad: string, ders: number) => boolean
  /** Haftalık kendi grubu olan sınıf düzeyleri (sabit dersler) */
  gruplu: ReadonlySet<number>
}
export const calismaOnerileri = (b: YaziliBaglam, c: YaziliCalisma) => ogretmenOnerileri(c, b.ogretmenler, b.atamalar, b.gelen)
export const calismaninDurumu = (b: YaziliBaglam, c: YaziliCalisma, hucreler: Hucre[]) =>
  calismaDurumu(c, hucreler, (id) => !!id && ogretmenOnerileri(c, b.ogretmenler, b.atamalar, new Set()).some((o) => o.ogretmen.id === id))

/** Sınıfta kalanlar, uygun öğretmenler ve doluluk: yerleştirme ile çözüm önerisi aynı bağlamı kullanır */
const yerlesimGirdisi = (b: YaziliBaglam, hucreler: Hucre[]) => ({
  hucreler,
  kalan: (c: YaziliCalisma) => calismaninDurumu(b, c, hucreler).kalan,
  adaylar: (c: YaziliCalisma) => calismaOnerileri(b, c).filter((o) => o.geliyor).map((o) => o.ogretmen),
  mesgulOgr: b.mesgulOgr,
  ogretmenDolu: b.ogretmenDolu,
})

/** "Boş saatlere otomatik yerleştir" sonucu; kaydedilince ya da program değişince silinir */
export interface YaziliSonuc {
  /** Yerleştirmeden önceki ve son yazılan taslak: arada başka değişiklik yoksa olduğu gibi geri alınır */
  once: Hucre[]
  sonra: Hucre[]
  eklenen: number
  duran: number
  sigmayan: string[]
  /** "YENİ" işareti konacak hücreler (hucreIzi) */
  yeni: ReadonlySet<string>
  cozum: boolean
}
export const hucreIzi = (h: Hucre) => `${h.ders}|${h.teacher_name}|${h.konu ?? ''}`

const aralik = (l: YaziliCalisma[]) => {
  const t = l.map((c) => c.tarih).sort()
  const [a, z] = [t[0]!, t.at(-1)!]
  if (a === z) return trD(a)
  return a.slice(0, 7) === z.slice(0, 7) ? `${Number(a.slice(8))} – ${trD(z)}` : `${trD(a)} – ${trD(z)}`
}

/** Program ekranındaki kutu: gelecek haftanın yazılıları ders ders; tek dokunuşla boş saatlere yerleşir. */
export function YaziliKutusu(p: {
  baglam: YaziliBaglam
  siniflar: YzSinif[]
  gorunen: Hucre[]
  taslak: Hucre[]
  sonuc: YaziliSonuc | null
  onChange: (hucreler: Hucre[], sonuc: YaziliSonuc | null) => void
  onListe: () => void
}) {
  const [kapali, setKapali] = useState<ReadonlySet<string>>(new Set())
  const b = p.baglam
  const { sonuc } = p
  const hepsi = b.calismalar.filter((c) => c.buHafta && !b.gruplu.has(c.sinif.grade))
  const kalan = hepsi.filter((c) => calismaninDurumu(b, c, p.gorunen).durum !== 'ekli')
  if (!hepsi.length || (!kalan.length && !sonuc)) return null
  const dersler = [...new Set(hepsi.map((c) => c.ders))]
  const denenen = new Set(sonuc?.sigmayan)
  const secili = kalan.filter((c) => !kapali.has(c.ders) && !denenen.has(c.id))
  const sigmayan = kalan.filter((c) => denenen.has(c.id))
  const girdi = yerlesimGirdisi(b, p.gorunen)
  const gruplu = [...new Set(b.calismalar.filter((c) => b.gruplu.has(c.sinif.grade)).map((c) => c.sinif.grade))].sort((x, y) => x - y)
  const geriAlinir = !!sonuc && (p.taslak === sonuc.sonra || !sonuc.cozum)

  function yerlestir() {
    const r = hepsiniYerlestir({ ...girdi, calismalar: secili })
    const sonra = [...p.taslak, ...r.eklenen]
    p.onChange(r.eklenen.length ? sonra : p.taslak, {
      once: sonuc?.once ?? p.taslak,
      sonra: r.eklenen.length ? sonra : p.taslak,
      eklenen: (sonuc?.eklenen ?? 0) + r.eklenen.length,
      duran: sonuc?.duran ?? p.taslak.filter((h) => h.tur === 'etut').length,
      sigmayan: [...sigmayan.map((c) => c.id), ...r.sigmayan.map((x) => x.calisma.id)],
      yeni: new Set([...(sonuc?.yeni ?? []), ...r.eklenen.map(hucreIzi)]),
      cozum: sonuc?.cozum ?? false,
    })
  }
  function geriAl() {
    if (!sonuc) return
    p.onChange(p.taslak === sonuc.sonra ? sonuc.once : p.taslak.filter((h) => !sonuc.yeni.has(hucreIzi(h))), null)
  }
  return (
    <section className="yz-kutu" data-testid="yazili-oneri" aria-label="Bu haftanın yazılıları">
      <div className="yz-kbas">
        <Icon name="book" size={22} />
        <div>
          <h2>Bu haftanın yazılıları</h2>
          <span className="m">Takvimden geldi · {aralik(hepsi)}. İstemediğin dersin işaretini kaldır.</span>
        </div>
      </div>
      <div className="yz-dersler" role="group" aria-label="Yerleştirilecek dersler">
        {dersler.map((d) => {
          const n = kalan.filter((c) => c.ders === d).length
          const acik = !kapali.has(d)
          const gunler = [...new Set(hepsi.filter((c) => c.ders === d).map((c) => trDM(c.tarih)))].join(', ')
          return n ? (
            <button key={d} className="yz-ders" aria-pressed={acik} onClick={() => setKapali((k) => new Set(acik ? [...k, d] : [...k].filter((x) => x !== d)))}>
              <span className="yz-tik">{acik && <Icon name="check" size={14} />}</span>
              <span>
                <b>{d}</b>
                <span className="m">
                  {gunler} · {n} kaldı
                </span>
              </span>
            </button>
          ) : (
            <span key={d} className="yz-ders tamam">
              <span>
                <b>{d}</b>
                <span className="m">{gunler} · hepsi programda</span>
              </span>
            </span>
          )
        })}
      </div>
      <div className="yz-eylem">
        {(secili.length > 0 || !sonuc) && (
          <button className="btn pri" disabled={!secili.length} onClick={yerlestir}>
            <Icon name="spark" size={18} /> Boş saatlere otomatik yerleştir ({secili.length})
          </button>
        )}
        <button className="btn" onClick={p.onListe}>
          Listeyi aç
        </button>
        <span className="m">
          Dolu hücrelere dokunmaz.{gruplu.length ? ` ${gruplu.map((g) => `${g}.`).join(' ve ')} sınıfların kendi grupları olduğu için eklenmez.` : ''}
        </span>
      </div>
      {sonuc && (
        <div className="yz-sonuc" role="status">
          <div className="yz-ozet">
            <div>
              <b>{sonuc.eklenen ? `✓ ${sonuc.eklenen} yazılı çalışması boş saatlere yerleşti` : 'Boş saatlere sığan çalışma bulunamadı'}</b>
              <span className="m">
                {sonuc.duran ? `Hazır olan ${sonuc.duran} etüde dokunulmadı. ` : ''}
                {p.taslak !== sonuc.once ? "Kaydet'e basana kadar program değişmez." : ''}
              </span>
            </div>
            {geriAlinir && p.taslak !== sonuc.once && (
              <button className="btn" onClick={geriAl}>
                Geri al
              </button>
            )}
          </div>
          {sigmayan.length > 0 && (
            <ul className="yz-sigmaz" aria-label="Sığmayan çalışmalar">
              {sigmayan.map((c) => {
                const o = cozumOner(c, { ...girdi, siniflar: p.siniflar })
                const ogr = girdi.kalan(c)
                return (
                  <li key={c.id}>
                    <div>
                      <b>
                        {c.sinif.ad} · {c.ders}
                      </b>
                      <span className="m">{yerlesmemeNedeni(girdi.adaylar(c).map((t) => ({ ad: t.name, saatler: saatDurumlari(ogr, t.name, p.gorunen, b.mesgulOgr, b.ogretmenDolu) })), ogr.length)}</span>
                      {o && <span>Öneri: {o.metin}</span>}
                    </div>
                    {o && (
                      <button
                        className="btn soft"
                        aria-label={`${c.sinif.ad} ${c.ders}: ${o.dugme}`}
                        onClick={() => {
                          const yeni = o.uygula(p.taslak)
                          if (yeni === p.taslak) return
                          const eski = new Set(p.taslak.map(hucreIzi))
                          p.onChange(yeni, { ...sonuc, sonra: yeni, cozum: true, yeni: new Set([...sonuc.yeni, ...yeni.map(hucreIzi).filter((x) => !eski.has(x))]) })
                        }}
                      >
                        {o.dugme}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

export function YaziliCalismalariModal(p: {
  tarihTR: string
  saatler: Saat[]
  baglam: YaziliBaglam
  /** Programın görünen hâli (deneme uygulanmış, etüt sınıfı hariç): doluluk bundan bakılır */
  gorunen: Hucre[]
  /** Taslak: değişiklik buna yazılır */
  taslak: Hucre[]
  onChange: (hucreler: Hucre[]) => void
  onClose: () => void
}) {
  const toast = useToast()
  const [gecmis, setGecmis] = useState<Hucre[][]>([])
  const [sigmayan, setSigmayan] = useState<{ calisma: YaziliCalisma; neden: string }[]>([])
  const b = p.baglam
  const yaz = (h: Hucre[]) => {
    setGecmis((g) => [...g, p.taslak])
    p.onChange(h)
  }
  const buHafta = b.calismalar.filter((c) => c.buHafta && !b.gruplu.has(c.sinif.grade))
  const gruplu = b.calismalar.filter((c) => c.buHafta && b.gruplu.has(c.sinif.grade))
  const sonra = b.calismalar.filter((c) => !c.buHafta && !b.gruplu.has(c.sinif.grade))
  const bekleyen = buHafta.filter((c) => calismaninDurumu(b, c, p.gorunen).durum !== 'ekli')

  function hepsi() {
    const r = hepsiniYerlestir({ ...yerlesimGirdisi(b, p.gorunen), calismalar: bekleyen })
    setSigmayan(r.sigmayan)
    if (r.eklenen.length) yaz([...p.taslak, ...r.eklenen])
    toast(
      `${r.eklenen.length} yazılı çalışması yerleştirildi${r.sigmayan.length ? `, ${r.sigmayan.length} tanesi sığmadı` : ''}.${r.eklenen.length ? ' Kontrol edip "Kaydet"e bas.' : ''}`,
      r.sigmayan.length ? 'warn' : 'spark',
    )
  }
  const liste = (l: YaziliCalisma[]) => {
    const siniflar = [...new Map(l.map((c) => [c.sinif.id, c.sinif])).values()].sort((x, y) => x.ad.localeCompare(y.ad, 'tr', { numeric: true }))
    return siniflar.map((s) => (
      <section key={s.id} className="yz-sinif" aria-label={`${s.ad} yazılı çalışmaları`}>
        <h3>
          {s.ad} <span className="m">{s.ogrenciler.length} öğrenci</span>
        </h3>
        {l
          .filter((c) => c.sinif.id === s.id)
          .map((c) => (
            <Satir key={c.id} c={c} b={b} gorunen={p.gorunen} taslak={p.taslak} saatler={p.saatler} yaz={yaz} sigmama={sigmayan.find((x) => x.calisma.id === c.id)?.neden} />
          ))}
      </section>
    ))
  }
  return (
    <Modal
      title="Yazılı çalışmaları"
      sub={`${p.tarihTR} · takvimdeki yaklaşan yazılılardan`}
      width={760}
      odakPencere
      onClose={p.onClose}
      footer={
        <>
          {gecmis.length > 0 && (
            <button
              className="btn"
              onClick={() => {
                p.onChange(gecmis.at(-1)!)
                setGecmis((g) => g.slice(0, -1))
                setSigmayan([])
              }}
            >
              Son eklemeyi geri al
            </button>
          )}
          {bekleyen.length > 1 && (
            <button className="btn" onClick={hepsi}>
              <Icon name="spark" size={16} /> Kalan {bekleyen.length} çalışmayı yerleştir
            </button>
          )}
          <button className="btn pri" onClick={p.onClose}>
            Tamam
          </button>
        </>
      }
    >
      <p className="m">Eklediğin çalışma, sınıfın tamamıyla programa yazılır. Program ekranında "Kaydet"e basana kadar kaydedilmez, kimseye bildirim gitmez.</p>
      {sigmayan.length > 0 && (
        <div className="yz-sigmayan" role="status">
          <b>Sığmayan {sigmayan.length} çalışma</b>
          <ul>
            {sigmayan.map((x) => (
              <li key={x.calisma.id}>
                {x.calisma.sinif.ad} · {x.calisma.ders}: {x.neden}
              </li>
            ))}
          </ul>
        </div>
      )}
      {buHafta.length ? liste(buHafta) : <p className="m">Sonraki 7 günde bu listeye giren yazılı yok.</p>}
      {gruplu.length > 0 && (
        <details className="yz-ek">
          <summary>
            {[...new Set(gruplu.map((c) => c.sinif.ad))].join(', ')} · {gruplu.length} çalışma
          </summary>
          <p className="m">Bu sınıfların her Cumartesi kendi grupları var. İstersen buradan elle ekle.</p>
          {liste(gruplu)}
        </details>
      )}
      {sonra.length > 0 && (
        <details className="yz-ek">
          <summary>Ondan sonraki haftanın yazılıları · {sonra.length} çalışma</summary>
          {liste(sonra)}
        </details>
      )}
    </Modal>
  )
}

const NEDEN = (o: OgretmenOnerisi) => (!o.geliyor ? 'sınıfın öğretmeni, Cumartesi programında yok' : o.neden === 'sinif' ? 'sınıfın öğretmeni' : 'aynı branş')

function Satir({ c, b, gorunen, taslak, saatler, yaz, sigmama }: { c: YaziliCalisma; b: YaziliBaglam; gorunen: Hucre[]; taslak: Hucre[]; saatler: Saat[]; yaz: (h: Hucre[]) => void; sigmama?: string }) {
  const toast = useToast()
  const [ogrSec, setOgrSec] = useState('')
  const [dersSec, setDersSec] = useState(0)
  const [bol, setBol] = useState(false)
  const d = calismaninDurumu(b, c, gorunen)
  const oneriler = calismaOnerileri(b, c)
  const hedef = bol && d.kalan.length > KUCUK_GRUP ? d.kalan.slice(0, Math.ceil(c.sinif.ogrenciler.length / 2)) : d.kalan
  const saat = (ad: string) => saatDurumlari(hedef, ad, gorunen, b.mesgulOgr, b.ogretmenDolu)
  const tamBos = (ad: string) => saat(ad).find((s) => s.ogretmenBos && s.bos.length === hedef.length)
  const ogr = b.ogretmenler.find((t) => t.id === ogrSec) ?? oneriler.find((o) => o.geliyor && tamBos(o.ogretmen.name))?.ogretmen ?? oneriler[0]?.ogretmen ?? null
  const durumlar = ogr ? saat(ogr.name) : []
  const olur = (x: (typeof durumlar)[number]) => x.ogretmenBos && x.bos.length > 0
  const sec = durumlar.find((x) => x.ders === dersSec && olur(x)) ?? durumlar.find((x) => olur(x) && x.bos.length === hedef.length) ?? null
  const adsiz = d.hucreler.filter((h) => dersiYazilmamis(h.konu))
  const ad = `${c.sinif.ad} ${c.ders}`

  function ekle() {
    if (!ogr || !sec) return
    yaz([...taslak, calismaHucresi(c, ogr, sec.ders, sec.bos)])
    setDersSec(0)
    const eksik = hedef.length - sec.bos.length
    toast(`${c.sinif.ad} · ${c.ders}: ${sec.ders}. derse ${sec.bos.length} öğrenciyle eklendi${eksik ? `; ${eksik} öğrenci o saatte dolu` : ''}.`, 'spark')
  }
  return (
    <div className={`yz-satir ${d.durum}`} data-testid="yazili-satir" aria-label={`${ad} yazılı çalışması`} role="group">
      <div className="yz-ad">
        <b>{c.ders}</b>
        <span className="m">
          {trDW(c.tarih)}
          {/ülke geneli/i.test(c.yazili) ? ' · ülke geneli' : ''}
        </span>
        {d.hucreler.length > 0 && (
          <span className="chip up">
            <Icon name="check" size={13} /> {d.durum === 'ekli' ? 'Eklendi' : `${c.sinif.ogrenciler.length - d.kalan.length}/${c.sinif.ogrenciler.length} öğrenci`} ·{' '}
            {d.hucreler.map((h) => `${h.ders}. ders ${h.teacher_name}`).join(', ')}
          </span>
        )}
        {adsiz.length > 0 && (
          <button
            className="btn sm"
            aria-label={`${ad}: dersin adını başlığa yaz`}
            onClick={() => {
              const anahtar = new Set(adsiz.map((h) => `${h.ders}|${h.teacher_name}`))
              yaz(taslak.map((h) => (h.tur === 'etut' && dersiYazilmamis(h.konu) && anahtar.has(`${h.ders}|${h.teacher_name}`) ? { ...h, konu: calismaKonusu(c), aciklama: h.aciklama || calismaNotu(c) } : h)))
              toast(`Başlık "${calismaKonusu(c)}" oldu.`, 'spark')
            }}
          >
            Dersin adını yaz
          </button>
        )}
      </div>
      {d.durum !== 'ekli' && (
        <>
          <div className="yz-sec">
            <select aria-label={`${ad} öğretmeni`} value={ogr?.id ?? ''} onChange={(e) => (setOgrSec(e.target.value), setDersSec(0))}>
              {!ogr && <option value="">Öğretmen seç…</option>}
              {oneriler.map((o) => (
                <option key={o.ogretmen.id} value={o.ogretmen.id}>
                  {o.ogretmen.name} ({NEDEN(o)})
                </option>
              ))}
              <optgroup label="Diğer öğretmenler">
                {b.ogretmenler
                  .filter((t) => !oneriler.some((o) => o.ogretmen.id === t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
            </select>
            <select aria-label={`${ad} ders saati`} value={sec?.ders ?? ''} onChange={(e) => setDersSec(Number(e.target.value))}>
              {!sec && <option value="">Saat seç…</option>}
              {durumlar.map((x) => (
                <option key={x.ders} value={x.ders} disabled={!olur(x)}>
                  {x.ders}. ders {saatler[x.ders - 1]?.bas}
                  {!x.ogretmenBos ? ' · öğretmen dolu' : !x.bos.length ? ' · sınıf dolu' : x.bos.length < hedef.length ? ` · ${hedef.length - x.bos.length} öğrenci dolu` : ''}
                </option>
              ))}
            </select>
            <button className="btn soft" onClick={ekle} disabled={!sec} aria-label={`${ad} yazılı çalışmasını ekle`}>
              <Icon name="plus" size={16} /> {d.durum === 'kismi' ? `Kalan ${hedef.length} öğrenciyi ekle` : 'Ekle'}
            </button>
          </div>
          {d.kalan.length > KUCUK_GRUP && (
            <label className="et-check">
              <input type="checkbox" checked={bol} onChange={(e) => setBol(e.target.checked)} /> Sınıfı ikiye böl (önce ilk {Math.ceil(c.sinif.ogrenciler.length / 2)} öğrenci)
            </label>
          )}
          {!sec && <span className="yz-neden">{sigmama ?? yerlesmemeNedeni(ogr ? [{ ad: ogr.name, saatler: durumlar }] : [], hedef.length)}</span>}
        </>
      )}
    </div>
  )
}
