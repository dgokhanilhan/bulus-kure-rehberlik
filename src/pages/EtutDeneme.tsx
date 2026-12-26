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
  teachers: { id: string; name: string }[]
  /** Aday denemeye göre: öğretmen adı (küçük) → ders → dolu nedeni (bu denemenin gözetmenliği ve etüt sınıfı hariç) */
  dolu: (d: Omit<EtutDeneme, 'id'> & { id?: string }) => Map<string, Map<number, string>>
  onClose: () => void
  onSave: (d: Omit<EtutDeneme, 'id'> & { id?: string }) => Promise<void>
  onSil?: () => Promise<void>
}) {
  const [d, setD] = useState<Omit<EtutDeneme, 'id'> & { id?: string }>(
    () =>
      p.deneme ?? {
        tarih: p.tarih,
        kademe: p.kademe,
        ad: '',
        takvim_id: null,
        class_ids: [],
        oturumlar: (p.gozetmenBul?.oturumlar ?? dnSablon(p.kademe === 'ortaokul' ? 'lgs' : 'tyt')).map((o) => ({ ...o, gozetmen: {} })),
      },
  )
  const [busy, setBusy] = useState(false)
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
  const sinifAd = new Map(p.siniflar.map((s) => [s.id, s.ad]))
  const secili = d.class_ids.filter((id) => sinifAd.has(id))
  // Oturumlar üst üste binmesin
  const cakisan = d.oturumlar.some((o, i) => d.oturumlar.some((x, j) => j !== i && toMin(o.bas) < toMin(x.bas) + x.sure && toMin(x.bas) < toMin(o.bas) + o.sure))
  const hata = !d.ad.trim()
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
  // Aynı oturumda bir öğretmen iki salona yazılmasın
  const ikiSalon = (i: number, tid: string) => Object.values(d.oturumlar[i]!.gozetmen).filter((x) => x === tid).length > 1

  return (
    <Modal
      title={`Deneme · ${p.tarihTR} · ${KADEME_TR[p.kademe]}`}
      sub="Denemedeki öğrenciler bu saatlerde meşgul sayılır. 1. oturumun gözetmeni o salonun yoklamasını alır."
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
                  class_ids: secili,
                  oturumlar: d.oturumlar.map((o) => ({ ...o, ad: o.ad.trim(), gozetmen: Object.fromEntries(Object.entries(o.gozetmen).filter(([c, t]) => secili.includes(c) && t)) })),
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
        <label className="field">
          Deneme
          <input value={d.ad} maxLength={80} placeholder="ör. TÖDER 1 - LGS" onChange={(e) => setD({ ...d, ad: e.target.value })} aria-label="Deneme adı" />
          {d.takvim_id && <small className="m">Takvimdeki denemeye bağlı. Takvimde tarihi değişirse burada uyarı çıkar.</small>}
        </label>
        <p className="es-bas">Giren sınıflar</p>
        <div className="es-chips" role="group" aria-label="Giren sınıflar">
          {p.siniflar.map((s) => {
            const on = d.class_ids.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                className={`es-chip${on ? ' on' : ''}`}
                aria-pressed={on}
                onClick={() => setD((x) => ({ ...x, class_ids: on ? x.class_ids.filter((y) => y !== s.id) : [...x.class_ids, s.id] }))}
              >
                {on && <Icon name="check" size={13} />} {s.ad} · {s.ogrenci}
              </button>
            )
          })}
        </div>

        <div className="dn-bas">
          <p className="es-bas">Oturumlar</p>
          <span className="m">Hazır:</span>
          {(p.kademe === 'ortaokul' ? (['lgs'] as DnSablonAd[]) : (['tyt', 'ayt'] as DnSablonAd[])).map((k) => (
            <button key={k} type="button" className="btn sm" onClick={() => sablon(k)}>
              {DN_SABLON_AD[k]}
            </button>
          ))}
        </div>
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
                {secili.map((cid) => {
                  const tid = o.gozetmen[cid] ?? ''
                  return (
                    <GozetmenSec
                      key={cid}
                      sinif={sinifAd.get(cid) ?? ''}
                      dersler={oturumDersleri(o, p.saatler)}
                      oturumNo={i + 1}
                      value={tid}
                      teachers={p.teachers}
                      dolu={dolu}
                      ikiSalon={!!tid && ikiSalon(i, tid)}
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
