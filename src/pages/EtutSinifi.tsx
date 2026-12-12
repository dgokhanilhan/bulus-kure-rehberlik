// Etüt sınıfı (0120) pencereleri: ayar (sınıf, öğretmen havuzu, hangi boş saatler, kalabalık sınırı) ve saat ayrıntısı
// (o saatin öğretmeni, öğrenci listesi, elle çıkarma). Hesap: src/lib/etutSinifi.ts; Program ekranı her kayıtta uygular.
import { useMemo, useState } from 'react'
import { Modal } from '@/components/Modal'
import { Icon } from '@/components/Icon'
import { KADEME_TR, type Kademe, type Saat } from '@/lib/etut'
import { ES_NEDEN_TR, ES_VARSAYILAN, type EsAyar, type EsPlan } from '@/lib/etutSinifi'

const kucuk = (s: string) => s.trim().toLocaleLowerCase('tr')

export function EsAyarModal(p: {
  kademe: Kademe
  ayar: EsAyar | null
  teachers: { id: string; name: string }[]
  /** Kademede derse giren öğretmenler (önce gösterilir) */
  kademeOgretmen?: Set<string>
  salonlar: string[]
  onClose: () => void
  onSave: (a: EsAyar) => Promise<void>
}) {
  const [a, setA] = useState<EsAyar>(() => ({ ...ES_VARSAYILAN, aktif: true, ...(p.ayar ?? {}) }))
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const secili = new Set(a.ogretmenler)
  const liste = useMemo(
    () =>
      [...p.teachers]
        .filter((t) => !q.trim() || kucuk(t.name).includes(kucuk(q)))
        .sort((x, y) => Number(secili.has(y.id)) - Number(secili.has(x.id)) || Number(!!p.kademeOgretmen?.has(y.id)) - Number(!!p.kademeOgretmen?.has(x.id)) || x.name.localeCompare(y.name, 'tr')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.teachers, q, p.kademeOgretmen, a.ogretmenler.length],
  )
  const toggle = (id: string) => setA((x) => ({ ...x, ogretmenler: x.ogretmenler.includes(id) ? x.ogretmenler.filter((y) => y !== id) : [...x.ogretmenler, id] }))
  const hata = a.aktif && !a.salon.trim() ? 'Etüt sınıfını yaz.' : a.aktif && !a.ogretmenler.length ? 'En az bir öğretmen seç.' : null
  return (
    <Modal
      title={`Etüt sınıfı · ${KADEME_TR[p.kademe]}`}
      sub="Boş saati olan öğrenciler bu sınıfa yazılır; o saatte boş olan havuz öğretmenlerinden yükü en az olana verilir."
      width={640}
      onClose={p.onClose}
      footer={
        <>
          <button className="btn" onClick={p.onClose}>
            Vazgeç
          </button>
          <button
            className="btn pri"
            disabled={busy || !!hata}
            data-testid="es-ayar-kaydet"
            onClick={async () => {
              setBusy(true)
              try {
                await p.onSave(a)
              } finally {
                setBusy(false)
              }
            }}
          >
            Kaydet ve dağıt
          </button>
        </>
      }
    >
      <div className="es-form">
        <label className="es-tg">
          <input type="checkbox" checked={a.aktif} onChange={(e) => setA({ ...a, aktif: e.target.checked })} />
          <span>
            <b>Etüt sınıfını kullan</b>
            <small>Kapatırsan bir sonraki kayıtta etüt sınıfı programdan kalkar.</small>
          </span>
        </label>
        <div className="es-iki">
          <label className="field">
            Etüt sınıfı
            <input list="es-salonlar" value={a.salon} maxLength={40} placeholder="ör. 11-A" onChange={(e) => setA({ ...a, salon: e.target.value })} aria-label="Etüt sınıfı" />
          </label>
          <label className="field">
            Kalabalıkta ikinci sınıf (isteğe bağlı)
            <input list="es-salonlar" value={a.salon2 ?? ''} maxLength={40} placeholder="boşsa aynı sınıf" onChange={(e) => setA({ ...a, salon2: e.target.value || null })} />
          </label>
          <datalist id="es-salonlar">
            {p.salonlar.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>

        <div className="es-bas">
          Her hafta gelen öğretmenler <span className="chip n">{a.ogretmenler.length} seçili</span>
        </div>
        <p className="m">Yalnız bu öğretmenler etüt sınıfına atanır. O Cumartesi izinli/meşgul yazılan ya da o saatte etüdü olan (diğer kademe dahil) öğretmen atanmaz.</p>
        <input className="es-ara" placeholder="Öğretmen ara" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Öğretmen ara" />
        <div className="es-chips">
          {liste.map((t) => (
            <button key={t.id} type="button" className={`es-chip${secili.has(t.id) ? ' on' : ''}`} aria-pressed={secili.has(t.id)} onClick={() => toggle(t.id)}>
              {secili.has(t.id) && <Icon name="check" size={13} />} {t.name}
            </button>
          ))}
        </div>

        <div className="es-bas">Hangi boş saatler etüt sınıfına yazılsın?</div>
        <label className="es-tg">
          <input type="checkbox" checked={a.once} onChange={(e) => setA({ ...a, once: e.target.checked })} />
          <span>
            <b>İlk etüdünden önceki saatler</b>
            <small>3. saatte ilk etüdü olan öğrenci 09:00'da gelmiş olabilir; 1. ve 2. saatte etüt sınıfında olur.</small>
          </span>
        </label>
        <label className="es-tg">
          <input type="checkbox" checked={a.ara} onChange={(e) => setA({ ...a, ara: e.target.checked })} />
          <span>
            <b>Etütleri arasındaki boş saatler</b>
            <small>Örn. 1. ve 3. saatte etüdü olan öğrencinin 2. saati.</small>
          </span>
        </label>
        <label className="es-tg">
          <input type="checkbox" checked={a.sonra} onChange={(e) => setA({ ...a, sonra: e.target.checked })} />
          <span>
            <b>Son etüdünden sonraki saatler</b>
            <small>Kapalı önerilir: etüdü biten öğrenci eve gider.</small>
          </span>
        </label>
        <label className="field es-kap">
          Kalabalık sınırı (öğrenci)
          <input type="number" min={1} max={200} value={a.kapasite} onChange={(e) => setA({ ...a, kapasite: Number(e.target.value) })} />
        </label>
        <p className="m">Bir saatte bu sayı aşılırsa ikinci öğretmen de atanır ve öğrenciler sınıf sırasıyla ikiye bölünür.</p>
        {hata && <p className="err">{hata}</p>}
      </div>
    </Modal>
  )
}

export function EsSaatModal(p: {
  ders: number
  saat: Saat | undefined
  salon: string
  plan: EsPlan
  havuz: { id: string; name: string }[]
  /** "ders|sid" */
  haric: Set<string>
  ogrenciAdi: (id: string) => { ad: string; sinif: string }
  onSec: (secilen: { id: string | null; name: string }[]) => void
  onHaric: (sid: string, haric: boolean) => Promise<void>
  onClose: () => void
}) {
  const s = p.plan.saatler[p.ders - 1]!
  const [sec, setSec] = useState<string[]>(s.ogretmenler)
  const [busy, setBusy] = useState<string | null>(null)
  const yuk = (n: string) => p.plan.yuk.get(kucuk(n)) ?? { etut: 0, es: 0 }
  const dolu = (n: string) => p.plan.dolu.get(kucuk(n))?.get(p.ders) ?? null
  const adaylar = [...p.havuz].sort((a, b) => Number(!!dolu(a.name)) - Number(!!dolu(b.name)) || yuk(a.name).etut + yuk(a.name).es - (yuk(b.name).etut + yuk(b.name).es))
  // Havuz dışından elle seçilmiş öğretmen de listede görünsün
  for (const n of s.ogretmenler) if (!adaylar.some((t) => kucuk(t.name) === kucuk(n))) adaylar.unshift({ id: '', name: n })
  const gruplar = new Map<string, { id: string; ad: string; neden: string }[]>()
  for (const o of s.ogrenciler) {
    const x = p.ogrenciAdi(o.id)
    const g = gruplar.get(x.sinif) ?? []
    g.push({ id: o.id, ad: x.ad, neden: ES_NEDEN_TR(o.neden, o.ilk) })
    gruplar.set(x.sinif, g)
  }
  const cikan = [...p.haric].filter((k) => k.startsWith(`${p.ders}|`)).map((k) => k.slice(k.indexOf('|') + 1))
  const degisti = sec.join('|') !== s.ogretmenler.join('|')
  async function haric(sid: string, h: boolean) {
    setBusy(sid)
    try {
      await p.onHaric(sid, h)
    } finally {
      setBusy(null)
    }
  }
  return (
    <Modal
      title={`Etüt sınıfı · ${p.ders}. ders${p.saat ? ` · ${p.saat.bas}–${p.saat.bit}` : ''} · ${p.salon}`}
      sub={`${s.ogrenciler.length} öğrenci · öğretmen: ${s.ogretmenler.join(', ') || 'yok'}${s.elle ? ' (elle seçildi)' : ''}`}
      width={760}
      onClose={p.onClose}
      footer={
        <>
          <button className="btn" onClick={() => p.onSec([])} title="Bu saatin öğretmenini yükü en az olan boş öğretmen alır">
            Otomatik seç
          </button>
          <button className="btn pri" disabled={!degisti || !sec.length} onClick={() => p.onSec(sec.map((n) => ({ id: p.havuz.find((t) => kucuk(t.name) === kucuk(n))?.id ?? null, name: n })))}>
            Öğretmeni uygula
          </button>
        </>
      }
    >
      <div className="es-saat">
        <div>
          <div className="es-bas">Öğretmen</div>
          <p className="m">O saatte boş olanlar seçilebilir; yükü az olan üstte. Elle seçtiğin öğretmen, boş kaldıkça sonraki kayıtlarda da korunur.</p>
          {adaylar.map((t) => {
            const d = dolu(t.name)
            const on = sec.some((x) => kucuk(x) === kucuk(t.name))
            const yk = yuk(t.name)
            return (
              <label key={t.name} className={`es-ad${on ? ' on' : ''}${d ? ' dis' : ''}`}>
                <input type="checkbox" disabled={!!d} checked={on} onChange={() => setSec((x) => (on ? x.filter((y) => kucuk(y) !== kucuk(t.name)) : [...x, t.name]))} />
                <span className="es-ad-ad">{t.name}</span>
                <small>{d ?? `${yk.etut} etüt · ${yk.es} etüt sınıfı`}</small>
              </label>
            )
          })}
          {s.eksik > 0 && (
            <p className="err">
              <Icon name="warn" size={14} /> Bu saatte boş havuz öğretmeni yetmiyor ({s.eksik} eksik). Havuza öğretmen ekle ya da birini boşalt.
            </p>
          )}
        </div>
        <div>
          <div className="es-bas">Öğrenciler · {s.ogrenciler.length}</div>
          <p className="m">Kendiliğinden yazılır. Öğrenci başka etüde yazılınca buradan düşer. Çıkardığın öğrenci bu Cumartesi bu saatte yeniden eklenmez.</p>
          <div className="es-liste">
            {[...gruplar].map(([sinif, ls]) => (
              <div key={sinif} className="es-grp">
                <h4>
                  {sinif || 'Sınıfsız'} <small>{ls.length}</small>
                </h4>
                {ls.map((o) => (
                  <div key={o.id} className="es-st">
                    <span>
                      {o.ad}
                      <small>{o.neden}</small>
                    </span>
                    <button className="btn sm" disabled={busy === o.id} onClick={() => haric(o.id, true)} aria-label={`${o.ad} etüt sınıfından çıkar`}>
                      Çıkar
                    </button>
                  </div>
                ))}
              </div>
            ))}
            {!s.ogrenciler.length && <p className="m">Bu saatte boş öğrenci yok.</p>}
          </div>
          {cikan.length > 0 && (
            <>
              <div className="es-bas">Çıkarılanlar · {cikan.length}</div>
              {cikan.map((sid) => {
                const x = p.ogrenciAdi(sid)
                return (
                  <div key={sid} className="es-st">
                    <span>
                      {x.ad}
                      <small>{x.sinif}</small>
                    </span>
                    <button className="btn sm" disabled={busy === sid} onClick={() => haric(sid, false)}>
                      Geri ekle
                    </button>
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
