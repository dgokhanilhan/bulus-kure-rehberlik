// Haftalık programın ortak parçaları: hafta tablosu, durum etiketi, iş formu, PDF indirme düğmesi.
import { Fragment, useState, type CSSProperties } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { useToast } from './Toast'
import { dosyaIndir, useOkulAdi } from './GorevTakip'
import { dersRengi } from '@/lib/dersProgramiCizim'
import { bolunmez, dersSatirlari, DERSLER, gunleri, haftaAdi, isHatasi, KITAP, renkDersi, type HaftalikProgram, type IsDurumu, type YeniIs } from '@/lib/haftalikProgram'
import { GUN, isoDow, todayISO, trDayShort, trDW } from '@/lib/format'
import './HaftalikProgram.css'

export const dersStil = (ders: string) => {
  const c = dersRengi(renkDersi(ders))
  return { ['--z' as string]: c.zemin, ['--v' as string]: c.vurgu, ['--t' as string]: c.metin } as CSSProperties
}
export const gunNo = (iso: string) => String(Number(iso.slice(8)))
const ayAdi = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('tr-TR', { month: 'long', timeZone: 'UTC' })

export function DurumEtiketi({ d }: { d: IsDurumu | null | undefined }) {
  if (!d) return null
  return (
    <span className={`hp-du ${d}`}>
      {d === 'yarim' ? <i className="hp-yarim" aria-hidden="true" /> : <Icon name={d === 'yapti' ? 'check' : 'right'} size={12} stroke={2.8} />}
      {d === 'yapti' ? 'Yaptı' : d === 'yarim' ? 'Yarım' : 'Kaldı'}
    </span>
  )
}

/** Hafta tablosu: satırlar dersler, sütunlar günler. `onEkle` verilirse boş hücreden iş eklenir. */
export function HaftaTablosu<T extends YeniIs & { durum?: IsDurumu | null }>({
  hafta, isler, anahtar, onIs, onEkle,
}: {
  hafta: Pick<HaftalikProgram, 'baslangic' | 'gun_sayisi'>
  isler: T[]
  anahtar: (x: T) => string
  onIs: (x: T) => void
  onEkle?: (gun: string, ders: string) => void
}) {
  const gunler = gunleri(hafta)
  const bugun = todayISO()
  return (
    <div className="card hp-kart" tabIndex={0} role="group" aria-label="Hafta tablosu">
      <div className="hp-tablo" style={{ ['--gun' as string]: gunler.length }}>
        <span />
        {gunler.map((g) => (
          <div key={g} className={`hp-g${g === bugun ? ' bugun' : ''}`}>
            <b>{gunNo(g)}</b>
            <span>
              {ayAdi(g)}
              <br />
              {GUN[isoDow(g)]}
            </span>
          </div>
        ))}
        {dersSatirlari(isler).map((ders) => (
          <Fragment key={ders}>
            <div className="hp-d" style={dersStil(ders)}>
              {ders}
            </div>
            {gunler.map((g) => {
              const l = isler.filter((x) => x.ders === ders && x.gun === g)
              return (
                <div key={g} className="hp-hucre">
                  {l.map((x) => (
                    <button type="button" key={anahtar(x)} className={`hp-is${ders === KITAP ? ' kisa' : ''}`} style={dersStil(ders)} aria-label={`${ders}, ${trDW(g)}: ${x.konu}. Düzenle`} onClick={() => onIs(x)}>
                      <b>{x.konu}</b>
                      {x.kaynak && <span className="hp-kay">{bolunmez(x.kaynak)}</span>}
                      {x.aciklama && <span className="hp-kay">{x.aciklama}</span>}
                      <DurumEtiketi d={x.durum} />
                    </button>
                  ))}
                  {!l.length &&
                    (onEkle ? (
                      <button type="button" className="hp-bos" aria-label={`${ders}, ${trDW(g)}: iş ekle`} onClick={() => onEkle(g, ders)}>
                        <Icon name="plus" size={16} />
                      </button>
                    ) : (
                      <span className="hp-bos" />
                    ))}
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}

/** İş ekleme / düzenleme formu. Eklerken birden çok gün seçilebilir; düzenlerken tek gün (gün değişince iş taşınır). */
export function IsFormu({
  hafta, is, gun, ders: ilkDers, onKaydet, onSil, onClose,
}: {
  hafta: Pick<HaftalikProgram, 'baslangic' | 'gun_sayisi'>
  is?: YeniIs
  gun?: string
  ders?: string
  onKaydet: (l: YeniIs[]) => Promise<void> | void
  onSil?: () => Promise<void> | void
  onClose: () => void
}) {
  const [ders, setDers] = useState(is?.ders ?? ilkDers ?? '')
  const bilinen = DERSLER.includes(ders)
  const [baska, setBaska] = useState(!!ders && !bilinen)
  const [konu, setKonu] = useState(is?.konu ?? '')
  const [kaynak, setKaynak] = useState(is?.kaynak ?? '')
  const [aciklama, setAciklama] = useState(is?.aciklama ?? '')
  const gunler = gunleri(hafta)
  const [secili, setSecili] = useState<string[]>(is ? [is.gun] : gun ? [gun] : [])
  const [hata, setHata] = useState<string | null>(null)
  const [mesgul, setMesgul] = useState(false)
  const kitap = ders === KITAP
  const calistir = async (f: () => Promise<void> | void) => {
    setMesgul(true)
    setHata(null)
    try {
      await f()
      onClose()
    } catch (e) {
      setHata((e as Error).message)
      setMesgul(false)
    }
  }
  const kaydet = () => {
    const l = secili.map((g) => ({ gun: g, ders: ders.trim(), konu: konu.trim(), kaynak: kaynak.trim() || null, aciklama: aciklama.trim() || null }))
    const h = l.length ? isHatasi(l[0]!) : (isHatasi({ gun: '', ders, konu, kaynak, aciklama }) ?? 'En az bir gün seç.')
    if (h) return setHata(h)
    void calistir(() => onKaydet(l))
  }
  return (
    <Modal
      title={is ? 'İşi düzenle' : 'İş ekle'}
      sub={is ? trDW(is.gun) : gun ? trDW(gun) : haftaAdi(hafta)}
      width={600}
      odakPencere
      onClose={onClose}
      footer={
        <>
          {onSil && (
            <button type="button" className="btn tehlike" style={{ marginRight: 'auto' }} disabled={mesgul} onClick={() => void calistir(onSil)}>
              <Icon name="trash" size={18} /> Sil
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Vazgeç
          </button>
          <button type="button" className="btn pri" disabled={mesgul} onClick={kaydet}>
            <Icon name="check" size={18} /> Kaydet
          </button>
        </>
      }
    >
      <div className="field" role="group" aria-label="Ders">
        Ders
        <div className="hp-sec">
          {DERSLER.map((d) => (
            <button type="button" key={d} aria-pressed={!baska && d === ders} onClick={() => (setBaska(false), setDers(d))}>
              {d}
            </button>
          ))}
          <button type="button" aria-pressed={baska} onClick={() => (setBaska(true), setDers(bilinen ? '' : ders))}>
            Başka
          </button>
        </div>
      </div>
      {baska && (
        <label className="field">
          Dersin adı
          <input value={ders} maxLength={60} onChange={(e) => setDers(e.target.value)} />
        </label>
      )}
      <label className="field">
        {kitap ? 'Hedef' : 'Konu'}
        <input value={konu} maxLength={300} placeholder={kitap ? 'Örnek: 15 sayfa' : 'Örnek: Sözcükte anlam'} onChange={(e) => setKonu(e.target.value)} />
      </label>
      <label className="field">
        Kaynak, sayfa, test
        <input value={kaynak} maxLength={300} placeholder="İsteğe bağlı. Örnek: Mozaik · s. 45 · Test 2-3" onChange={(e) => setKaynak(e.target.value)} />
      </label>
      <div className="field" role="group" aria-label={is ? 'Gün' : 'Günler'}>
        {is ? 'Gün' : 'Günler'}
        <div className="hp-gunler">
          {gunler.map((g) => (
            <button
              type="button"
              key={g}
              aria-label={trDW(g)}
              aria-pressed={secili.includes(g)}
              onClick={() => setSecili((l) => (is ? [g] : l.includes(g) ? l.filter((x) => x !== g) : [...l, g].sort()))}
            >
              {trDayShort(g)}
              <b>{gunNo(g)}</b>
            </button>
          ))}
        </div>
        <span className="m" style={{ fontWeight: 400 }}>
          {is ? 'Başka gün seçersen iş o güne taşınır.' : 'Birden çok gün seçersen her güne eklenir.'}
        </span>
      </div>
      <label className="field">
        Öğrenciye not
        <input value={aciklama} maxLength={300} placeholder="İsteğe bağlı" onChange={(e) => setAciklama(e.target.value)} />
      </label>
      {hata && (
        <p className="err" role="alert">
          {hata}
        </p>
      )}
    </Modal>
  )
}

/** Haftanın çıktısı: A4 yatay, işaret kutulu tablo. */
export function ProgramPdfDugme({ p, ad, metin = 'PDF' }: { p: HaftalikProgram; ad: string; metin?: string }) {
  const okul = useOkulAdi()
  const toast = useToast()
  const [mesgul, setMesgul] = useState(false)
  return (
    <button
      type="button"
      className="btn"
      style={{ minHeight: 44 }}
      disabled={mesgul || !p.isler.length}
      onClick={async () => {
        setMesgul(true)
        try {
          const { haftalikProgramPdf } = await import('@/lib/haftalikProgramPdf')
          dosyaIndir(await haftalikProgramPdf({ okul, ad, p }), `${ad} - haftalık program ${haftaAdi(p)}.pdf`)
        } catch {
          toast('PDF hazırlanamadı. Yeniden dene.', 'warn')
        } finally {
          setMesgul(false)
        }
      }}
    >
      <Icon name="doc" size={18} /> {mesgul ? 'Hazırlanıyor…' : metin}
    </button>
  )
}
