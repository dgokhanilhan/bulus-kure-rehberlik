// Cumartesi programında deneme (0121, 0122): ekle / düzenle penceresi. Giren sınıflar, oturumlar (başlangıç saati + süre) ve her oturumda
// salon (sınıf) başına gözetmen. Yoklamayı sınıfın bütün gözetmenleri alır (0123). Hesap: src/lib/denemeYoklama.ts.
import { useState } from 'react'
import { Modal } from '@/components/Modal'
import { Icon } from '@/components/Icon'
import { KADEME_TR, type Kademe, type Saat } from '@/lib/etut'
import { DN_SABLON_AD, dnSablon, oturumBitis, oturumDersleri, type DenemeOturum, type DnSablonAd, type EtutDeneme } from '@/lib/denemeYoklama'
import { addMin, toMin } from '@/lib/gozetmen'

const dersYaz = (l: number[]) => (!l.length ? 'programın ders saatleri dışında' : l.length === 1 ? `${l[0]}. ders` : `${l[0]}–${l.at(-1)}. ders`)

const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr')

export interface DnSinifSecenek {
  id: string
  ad: string
  ogrenci: number
}

export function DenemeModal(p: {
  kademe: Kademe
  tarih: string
  tarihTR: string
  saatler: Saat[]
  deneme: (Omit<EtutDeneme, 'id'> & { id?: string }) | null
  /** Gözetmen Bul'da aynı gün sınav varsa onun oturum saatleri */
  gozetmenBul?: { ad: string; oturumlar: Omit<DenemeOturum, 'gozetmen'>[] } | null
  siniflar: DnSinifSecenek[]
  /** Diğer kademenin sınıfları (ör. lise öğretmeni 8'lere girerken lise programından da eklenebilir) */
  digerSiniflar?: DnSinifSecenek[]
  /** Bu sınıf aynı gün diğer kademenin denemesinde kayıtlıysa o denemenin adı: ikinci liste açılmasın */
  baskaDeneme?: (classId: string) => string | null
  onBaska?: (classId: string) => void
  /** Programda "GÖZETMEN"den gelindi: bu öğretmen, tıklanan derse denk gelen oturuma hazır seçilir */
  onGozetmen?: { id: string; name: string; ders: number } | null
  teachers: { id: string; name: string }[]
  /** Aday denemeye göre: öğretmen adı (küçük) → ders → dolu nedeni (bu denemenin gözetmenliği ve etüt sınıfı hariç) */
  dolu: (d: Omit<EtutDeneme, 'id'> & { id?: string }) => Map<string, Map<number, string>>
  onClose: () => void
  onSave: (d: Omit<EtutDeneme, 'id'> & { id?: string }) => Promise<void>
  onSil?: () => Promise<void>
}) {
  // Tek salon: bütün sınıfların gözetmeni aynı; seçim "*" anahtarında durur, kayıtta sınıflara yazılır
  const [tek, setTek] = useState(() => {
    const ids = p.deneme?.class_ids ?? []
    // Daha önce seçilmiş gözetmen varsa onun yerine yazılmaz; yalnız boş sınıflar doldurulur
    if (p.onGozetmen && !p.deneme?.oturumlar.some((o) => ids.some((c) => o.gozetmen[c]))) return true
    return ids.length > 1 && p.deneme!.oturumlar.some((o) => ids.some((c) => o.gozetmen[c])) && p.deneme!.oturumlar.every((o) => ids.every((c) => (o.gozetmen[c] ?? '') === (o.gozetmen[ids[0]!] ?? '')))
  })
  const [d, setD] = useState<Omit<EtutDeneme, 'id'> & { id?: string }>(() => {
    const x: Omit<EtutDeneme, 'id'> & { id?: string } = p.deneme ?? {
      tarih: p.tarih,
      kademe: p.kademe,
      ad: '',
      takvim_id: null,
      class_ids: [],
      oturumlar: (p.gozetmenBul?.oturumlar ?? dnSablon(p.kademe === 'ortaokul' ? 'lgs' : 'tyt')).map((o) => ({ ...o, gozetmen: {} })),
    }
    // Tıklanan derse denk gelen oturum; iki oturuma da denk geliyorsa gözetmeni boş olan
    const denkler = p.onGozetmen ? x.oturumlar.map((o, i) => ({ o, i })).filter(({ o }) => oturumDersleri(o, p.saatler).includes(p.onGozetmen!.ders)) : []
    const denk = (denkler.find(({ o }) => !Object.values(o.gozetmen).some(Boolean)) ?? denkler[0])?.i ?? -1
    return {
      ...x,
      oturumlar: x.oturumlar.map((o, i) => {
        const hazir = p.onGozetmen && i === Math.max(0, denk) ? p.onGozetmen.id : ''
        const bos = hazir ? Object.fromEntries(x.class_ids.filter((c) => !o.gozetmen[c]).map((c) => [c, hazir])) : {}
        return { ...o, gozetmen: { ...o.gozetmen, ...bos, '*': Object.values(o.gozetmen).find(Boolean) ?? hazir } }
      }),
    }
  })
  const [busy, setBusy] = useState(false)
  const [digerAc, setDigerAc] = useState(() => (p.deneme?.class_ids ?? []).some((c) => p.digerSiniflar?.some((s) => s.id === c)))
  const [silOnay, setSilOnay] = useState(false)
  const setOt = (i: number, f: (o: DenemeOturum) => DenemeOturum) => setD((x) => ({ ...x, oturumlar: x.oturumlar.map((o, j) => (j === i ? f(o) : o)) }))
  // Başlangıç değişince sonraki oturumlar da aynı kadar kayar (aradaki mola korunur)
  const basDegis = (i: number, bas: string) =>
    setD((x) => {
      const fark = toMin(bas) - toMin(x.oturumlar[i]!.bas)
      return { ...x, oturumlar: x.oturumlar.map((o, j) => (j === i ? { ...o, bas } : j > i ? { ...o, bas: addMin(o.bas, fark) } : o)) }
    })
  const sablon = (ad: DnSablonAd) =>
    setD((x) => ({ ...x, oturumlar: dnSablon(ad, x.oturumlar[0]?.bas).map((o, i) => ({ ...o, gozetmen: x.oturumlar[i]?.gozetmen ?? x.oturumlar[0]?.gozetmen ?? {} })) }))
  const dolu = p.dolu(d)
  const tumSiniflar = [...p.siniflar, ...(p.digerSiniflar ?? [])]
  const sinifAd = new Map(tumSiniflar.map((s) => [s.id, s.ad]))
  const secili = d.class_ids.filter((id) => sinifAd.has(id))
  // Ad yazılmazsa seçilen sınıflardan: "12. sınıf denemesi"
  const duzey = (id: string) => /^\d+/.exec(sinifAd.get(id) ?? '')?.[0] ?? ''
  const otoAd = secili.length ? `${[...new Set(secili.map(duzey).filter(Boolean))].join(' ve ')}. sınıf denemesi` : ''
  const sinifSec = (id: string) => {
    const on = d.class_ids.includes(id)
    // Lise programında ilk seçilen sınıf ortaokulsa oturumlar LGS düzenine geçer
    if (!on && !d.id && !d.takvim_id && !d.class_ids.length && p.kademe === 'lise' && Number(duzey(id)) <= 8) sablon('lgs')
    setD((x) => ({ ...x, class_ids: on ? x.class_ids.filter((y) => y !== id) : [...x.class_ids, id] }))
  }
  const baskada = tumSiniflar.filter((s) => !d.class_ids.includes(s.id) && p.baskaDeneme?.(s.id))
  const tekSalon = tek && secili.length > 0
  // Oturumlar üst üste binmesin
  const cakisan = d.oturumlar.some((o, i) => d.oturumlar.some((x, j) => j !== i && toMin(o.bas) < toMin(x.bas) + x.sure && toMin(x.bas) < toMin(o.bas) + o.sure))
  const hata = !d.ad.trim() && secili.length && !otoAd
    ? 'Denemenin adını yaz.'
    : !secili.length
      ? 'En az bir sınıf seç.'
      : d.oturumlar.some((o) => !o.ad.trim())
        ? 'Her oturumun adı olmalı.'
        : d.oturumlar.some((o) => !/^\d{2}:\d{2}$/.test(o.bas) || !(o.sure >= 10 && o.sure <= 300))
          ? 'Her oturumun başlangıç saati ve süresi (10–300 dk) olmalı.'
          : cakisan
            ? 'Oturumların saatleri üst üste binmesin.'
            : null
  // Aynı oturumda bir öğretmen iki sınıfa yazıldıysa listeler birleşir
  const ikiSalon = (i: number, tid: string) => secili.map((c) => d.oturumlar[i]!.gozetmen[c]).filter((x) => x === tid).length > 1

  return (
    <Modal
      title={`Deneme · ${p.tarihTR} · ${KADEME_TR[p.kademe]}`}
      sub="Sınıfları ve gözetmeni seç; yoklama listesi gözetmenin Etüt sayfasında kendiliğinden açılır."
      width={680}
      onClose={p.onClose}
      footer={
        <>
          {p.onSil &&
            (silOnay ? (
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await p.onSil!()
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Evet, denemeyi kaldır
              </button>
            ) : (
              <button className="btn" onClick={() => setSilOnay(true)}>
                Denemeyi kaldır
              </button>
            ))}
          <button className="btn" onClick={p.onClose}>
            Vazgeç
          </button>
          <button
            className="btn pri"
            data-testid="deneme-kaydet"
            disabled={busy || !!hata}
            onClick={async () => {
              setBusy(true)
              try {
                // Seçili olmayan sınıfın gözetmeni tutulmaz
                await p.onSave({
                  ...d,
                  ad: d.ad.trim() || otoAd,
                  class_ids: secili,
                  oturumlar: d.oturumlar.map((o) => ({
                    ...o,
                    ad: o.ad.trim(),
                    gozetmen: Object.fromEntries(secili.map((c) => [c, (tekSalon ? o.gozetmen['*'] : o.gozetmen[c]) ?? '']).filter(([, t]) => t)),
                  })),
                })
              } finally {
                setBusy(false)
              }
            }}
          >
            {d.id ? 'Kaydet' : 'Programa ekle'}
          </button>
        </>
      }
    >
      <div className="es-form dn-form">
        <p className="es-bas">1. Sınava giren sınıflar</p>
        <div className="es-chips" role="group" aria-label="Giren sınıflar">
          {(digerAc ? tumSiniflar : p.siniflar).map((s) => {
            const on = d.class_ids.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                className={`es-chip${on ? ' on' : ''}`}
                aria-pressed={on}
                disabled={!on && !!p.baskaDeneme?.(s.id)}
                onClick={() => sinifSec(s.id)}
              >
                {on && <Icon name="check" size={13} />} {s.ad} · {s.ogrenci}
              </button>
            )
          })}
          {!digerAc && !!p.digerSiniflar?.length && (
            <button type="button" className="es-chip" onClick={() => setDigerAc(true)}>
              <Icon name="plus" size={13} /> {KADEME_TR[p.kademe === 'lise' ? 'ortaokul' : 'lise']} sınıfları
            </button>
          )}
        </div>
        {baskada.length > 0 && (digerAc || baskada.some((s) => p.siniflar.includes(s))) && (
          <p className="dn-baska" data-testid="deneme-baska">
            <span>
              {baskada.map((s) => s.ad).join(', ')} bugün diğer kademenin programındaki "{p.baskaDeneme!(baskada[0]!.id)}" denemesinde kayıtlı. Gözetmenini orada seç; ikinci liste açılmasın.
            </span>
            {p.onBaska && (
              <button type="button" className="btn sm" onClick={() => p.onBaska!(baskada[0]!.id)}>
                O denemeyi aç
              </button>
            )}
          </p>
        )}
        <label className="field dn-ad">
          Denemenin adı
          <input value={d.ad} maxLength={80} placeholder={otoAd || 'ör. TÖDER 1 - LGS'} onChange={(e) => setD({ ...d, ad: e.target.value })} aria-label="Deneme adı" />
          {d.takvim_id && <small className="m">Takvimdeki denemeye bağlı. Takvimde tarihi değişirse burada uyarı çıkar.</small>}
        </label>

        <div className="dn-bas">
          <p className="es-bas">2. Oturumlar ve gözetmen</p>
          <span className="m">Hazır:</span>
          {(p.kademe === 'ortaokul' ? (['lgs'] as DnSablonAd[]) : digerAc ? (['tyt', 'ayt', 'lgs'] as DnSablonAd[]) : (['tyt', 'ayt'] as DnSablonAd[])).map((k) => (
            <button key={k} type="button" className="btn sm" onClick={() => sablon(k)}>
              {DN_SABLON_AD[k]}
            </button>
          ))}
        </div>
        {secili.length > 1 && (
          <label className="et-check dn-tek">
            <input
              type="checkbox"
              checked={tek}
              onChange={(e) => {
                const on = e.target.checked
                setTek(on)
                setD((x) => ({
                  ...x,
                  oturumlar: x.oturumlar.map((o) => {
                    const ilk = secili.map((c) => o.gozetmen[c]).find(Boolean) ?? ''
                    return { ...o, gozetmen: on ? { ...o.gozetmen, '*': ilk || (o.gozetmen['*'] ?? '') } : { ...o.gozetmen, ...Object.fromEntries(secili.map((c) => [c, o.gozetmen['*'] ?? ''])) } }
                  }),
                }))
              }}
            />
            Sınıflar tek salonda (hepsine aynı gözetmen, tek yoklama listesi)
          </label>
        )}
        {p.gozetmenBul && <p className="m dn-not">Saatler Gözetmen Bul'daki "{p.gozetmenBul.ad}" sınavından geldi.</p>}
        {d.oturumlar.map((o, i) => (
          <div key={i} className="dn-ot" data-testid={`deneme-oturum-${i + 1}`}>
            <div className="dn-ot-bas">
              <b>{i + 1}. oturum</b>
              <input value={o.ad} maxLength={30} aria-label={`${i + 1}. oturum adı`} onChange={(e) => setOt(i, (x) => ({ ...x, ad: e.target.value }))} />
              <label className="dn-saat">
                Başlangıç
                <input type="time" aria-label={`${i + 1}. oturum başlangıç`} value={o.bas} onChange={(e) => e.target.value && basDegis(i, e.target.value)} />
              </label>
              <label className="dn-saat">
                Süre
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={5}
                  className="dn-sure"
                  aria-label={`${i + 1}. oturum süresi (dakika)`}
                  value={o.sure}
                  onChange={(e) => setOt(i, (x) => ({ ...x, sure: Math.round(+e.target.value || 0) }))}
                />
                dk
              </label>
              <span className="dn-bitis" data-testid={`deneme-bitis-${i + 1}`}>
                Bitiş <b>{oturumBitis(o)}</b>
              </span>
              {d.oturumlar.length > 1 && (
                <button type="button" className="btn sm" aria-label={`${i + 1}. oturumu kaldır`} onClick={() => setD((x) => ({ ...x, oturumlar: x.oturumlar.filter((_, j) => j !== i) }))}>
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
            <small className="m">Programda {dersYaz(oturumDersleri(o, p.saatler))} ile çakışır; denemedeki öğrenciler bu derslerde etüde yazılmaz.</small>
            {secili.length > 0 && (
              <div className="dn-gz">
                <span className="m">Salon</span>
                <span className="m">Gözetmen (yoklamayı alır)</span>
                {(tekSalon ? ['*'] : secili).map((cid) => {
                  const tid = o.gozetmen[cid] ?? ''
                  return (
                    <GozetmenSec
                      key={cid}
                      sinif={cid === '*' ? secili.map((c) => sinifAd.get(c)).join(', ') : (sinifAd.get(cid) ?? '')}
                      dersler={oturumDersleri(o, p.saatler)}
                      oturumNo={i + 1}
                      value={tid}
                      teachers={p.teachers}
                      dolu={dolu}
                      ikiSalon={cid !== '*' && !!tid && ikiSalon(i, tid)}
                      onChange={(t) => setOt(i, (x) => ({ ...x, gozetmen: { ...x.gozetmen, [cid]: t } }))}
                    />
                  )
                })}
              </div>
            )}
          </div>
        ))}
        {d.oturumlar.length < 4 && (
          <button
            type="button"
            className="btn sm"
            onClick={() =>
              setD((x) => {
                const son = x.oturumlar.at(-1)
                const bas = son ? addMin(oturumBitis(son), 30) : '09:30'
                return { ...x, oturumlar: [...x.oturumlar, { ad: `${x.oturumlar.length + 1}. oturum`, bas, sure: 60, gozetmen: {} }] }
              })
            }
          >
            <Icon name="plus" size={14} /> Oturum ekle
          </button>
        )}
        <p className="m dn-not">
          Listede o saatlerde başka işi olan öğretmen (diğer kademe dahil) "dolu" yazar. Gözetmen sonradan, sabah bile seçilebilir; seçilmezse yoklamayı rehber ya da
          yönetici Program'dan alır. Denemeyle çakışan etütlerden bu öğrenciler bu Cumartesi çıkar; haftalık sabit ders listesi değişmez.
        </p>
        {hata && <p className="err">{hata}</p>}
      </div>
    </Modal>
  )
}

function GozetmenSec(p: {
  sinif: string
  dersler: number[]
  oturumNo: number
  value: string
  teachers: { id: string; name: string }[]
  dolu: Map<string, Map<number, string>>
  ikiSalon: boolean
  onChange: (tid: string) => void
}) {
  const neden = (name: string) => {
    const m = p.dolu.get(kucuk(name))
    for (const x of p.dersler) if (m?.has(x)) return `${x}. ders: ${m.get(x)}`
    return null
  }
  const liste = p.teachers.map((t) => ({ ...t, neden: neden(t.name) })).sort((a, b) => Number(!!a.neden) - Number(!!b.neden) || a.name.localeCompare(b.name, 'tr'))
  const secNeden = liste.find((t) => t.id === p.value)?.neden
  return (
    <>
      <b>{p.sinif}</b>
      <span className="dn-gz-sec">
        <select aria-label={`${p.oturumNo}. oturum ${p.sinif} gözetmeni`} value={p.value} onChange={(e) => p.onChange(e.target.value)}>
          <option value="">Seçilmedi — sonra seç</option>
          {liste.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.neden ? ` — dolu (${t.neden})` : ''}
            </option>
          ))}
        </select>
        {secNeden && <small className="err">Bu öğretmen {secNeden}. Gözetmenlik yazılamaz.</small>}
        {p.ikiSalon && <small className="m">Bu oturumda birden çok sınıfın gözetmeni; öğrenciler tek yoklama listesinde birleşir.</small>}
      </span>
    </>
  )
}
