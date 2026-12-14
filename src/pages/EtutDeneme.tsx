// Cumartesi programında deneme (0121): ekle / düzenle penceresi. Giren sınıflar, oturumlar (ders aralığı) ve her oturumda
// salon (sınıf) başına gözetmen. 1. oturumun gözetmeni yoklamayı alır. Hesap: src/lib/denemeYoklama.ts.
import { useState } from 'react'
import { Modal } from '@/components/Modal'
import { Icon } from '@/components/Icon'
import { DERSLER, KADEME_TR, type Kademe, type Saat } from '@/lib/etut'
import { DN_SABLON, type DenemeOturum, type EtutDeneme } from '@/lib/denemeYoklama'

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
        oturumlar: (p.kademe === 'ortaokul' ? DN_SABLON.lgs : DN_SABLON.tek).map((o) => ({ ...o, gozetmen: {} })),
      },
  )
  const [busy, setBusy] = useState(false)
  const [silOnay, setSilOnay] = useState(false)
  const setOt = (i: number, f: (o: DenemeOturum) => DenemeOturum) => setD((x) => ({ ...x, oturumlar: x.oturumlar.map((o, j) => (j === i ? f(o) : o)) }))
  const dolu = p.dolu(d)
  const sinifAd = new Map(p.siniflar.map((s) => [s.id, s.ad]))
  const secili = d.class_ids.filter((id) => sinifAd.has(id))
  const saat = (a: number, b: number) => `${p.saatler[a - 1]?.bas ?? ''}–${p.saatler[b - 1]?.bit ?? ''}`
  // Oturumlar üst üste binmesin; sırayla
  const cakisan = d.oturumlar.some((o, i) => d.oturumlar.some((x, j) => j !== i && o.bas <= x.bit && x.bas <= o.bit))
  const hata = !d.ad.trim()
    ? 'Denemenin adını yaz.'
    : !secili.length
      ? 'En az bir sınıf seç.'
      : d.oturumlar.some((o) => !o.ad.trim())
        ? 'Her oturumun adı olmalı.'
        : cakisan
          ? 'Oturumların ders saatleri üst üste binmesin.'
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
          <p className="es-bas">Oturumlar ve ders saatleri</p>
          <span className="m">Hazır:</span>
          <button type="button" className="btn sm" onClick={() => setD((x) => ({ ...x, oturumlar: DN_SABLON.lgs.map((o, i) => ({ ...o, gozetmen: x.oturumlar[i]?.gozetmen ?? {} })) }))}>
            LGS (Sözel + Sayısal)
          </button>
          <button type="button" className="btn sm" onClick={() => setD((x) => ({ ...x, oturumlar: DN_SABLON.tek.map((o) => ({ ...o, gozetmen: x.oturumlar[0]?.gozetmen ?? {} })) }))}>
            Tek oturum
          </button>
        </div>
        {d.oturumlar.map((o, i) => (
          <div key={i} className="dn-ot" data-testid={`deneme-oturum-${i + 1}`}>
            <div className="dn-ot-bas">
              <b>{i + 1}. oturum</b>
              <input value={o.ad} maxLength={30} aria-label={`${i + 1}. oturum adı`} onChange={(e) => setOt(i, (x) => ({ ...x, ad: e.target.value }))} />
              <select aria-label={`${i + 1}. oturum ilk ders`} value={o.bas} onChange={(e) => setOt(i, (x) => ({ ...x, bas: +e.target.value, bit: Math.max(x.bit, +e.target.value) }))}>
                {DERSLER.map((x) => (
                  <option key={x} value={x}>
                    {x}. ders
                  </option>
                ))}
              </select>
              <span className="m">–</span>
              <select aria-label={`${i + 1}. oturum son ders`} value={o.bit} onChange={(e) => setOt(i, (x) => ({ ...x, bit: +e.target.value, bas: Math.min(x.bas, +e.target.value) }))}>
                {DERSLER.map((x) => (
                  <option key={x} value={x}>
                    {x}. ders
                  </option>
                ))}
              </select>
              <span className="m">{saat(o.bas, o.bit)}</span>
              {d.oturumlar.length > 1 && (
                <button type="button" className="btn sm" aria-label={`${i + 1}. oturumu kaldır`} onClick={() => setD((x) => ({ ...x, oturumlar: x.oturumlar.filter((_, j) => j !== i) }))}>
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
            {secili.length > 0 && (
              <div className="dn-gz">
                <span className="m">Salon</span>
                <span className="m">{i === 0 ? 'Gözetmen (yoklamayı alır)' : 'Gözetmen'}</span>
                {secili.map((cid) => {
                  const tid = o.gozetmen[cid] ?? ''
                  return (
                    <GozetmenSec
                      key={cid}
                      sinif={sinifAd.get(cid) ?? ''}
                      oturum={o}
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
                const son = Math.min(5, (x.oturumlar.at(-1)?.bit ?? 0) + 1)
                return { ...x, oturumlar: [...x.oturumlar, { ad: `${x.oturumlar.length + 1}. oturum`, bas: son, bit: son, gozetmen: {} }] }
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
  oturum: DenemeOturum
  oturumNo: number
  value: string
  teachers: { id: string; name: string }[]
  dolu: Map<string, Map<number, string>>
  ikiSalon: boolean
  onChange: (tid: string) => void
}) {
  const neden = (name: string) => {
    const m = p.dolu.get(kucuk(name))
    for (let x = p.oturum.bas; x <= p.oturum.bit; x++) if (m?.has(x)) return `${x}. ders: ${m.get(x)}`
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
        {p.ikiSalon && <small className="err">Aynı oturumda iki salona yazıldı.</small>}
      </span>
    </>
  )
}
