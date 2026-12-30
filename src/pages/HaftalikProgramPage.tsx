// Haftalık program: öğrenci bugünün işlerini görür ve işaretler; veli aynı haftayı yalnız izler (yazma yetkisi RPC'de de yok).
// Hitap: öğrenciye "sen", veliye "siz". Suçlayıcı ifade yok; yapılmayan iş "bekliyor"dur.
import { useState } from 'react'
import { useAuth } from '@/auth/AuthProvider'
import { dersStil, gunNo, ProgramPdfDugme } from '@/components/HaftalikProgramParca'
import { Icon } from '@/components/Icon'
import { Seg } from '@/components/Indicator'
import { Modal } from '@/components/Modal'
import { Cozemedim } from '@/components/OgrenciDestek'
import { useToast } from '@/components/Toast'
import { VeriDurumu } from '@/components/VeriDurumu'
import { useAyar } from '@/lib/ayarlar'
import { gen, todayISO, trDayShort, trDW } from '@/lib/format'
import { bitis, bolunmez, guncelProgram, gunleri, haftaAdi, KITAP, ozetle, type ProgramIsi } from '@/lib/haftalikProgram'
import { useHaftalikProgramlar, useIsaretle, type Isaret } from '@/lib/haftalikProgramData'
import { useMyStudent } from './FamilyPages'

export default function HaftalikProgramPage() {
  const { s, list, choose, veli, students } = useMyStudent()
  const { profile } = useAuth()
  const q = useHaftalikProgramlar(s?.id, true)
  const isaretle = useIsaretle(s?.id)
  const toast = useToast()
  const ayar = useAyar()
  const bugun = todayISO()
  const [haftaId, setHaftaId] = useState<string | null>(null)
  const [secGun, setSecGun] = useState<string | null>(null)
  const [ayrinti, setAyrinti] = useState<{ is: ProgramIsi; durum: 'yapti' | 'yarim' } | null>(null)
  const [soruSor, setSoruSor] = useState<ProgramIsi | null>(null)

  if (!s) return students.isLoading || students.isError ? <VeriDurumu sorgular={[students]} /> : <div className="empty">Bağlı öğrenci bulunamadı. Okul rehberlik servisiyle görüşebilirsiniz.</div>
  const ilkAd = s.full_name.split(' ')[0]!
  const l = q.data ?? []
  const p = l.find((x) => x.id === haftaId) ?? guncelProgram(l)
  const secici = list.length > 1 && <Seg label="Çocuk" value={s.id} onChange={(v) => { choose(v); setHaftaId(null); setSecGun(null) }} options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)} style={{ alignSelf: 'flex-start' }} />
  const baslik = veli ? `${gen(ilkAd)} haftası` : 'Haftalık programım'

  if (q.isLoading || q.isError || !p)
    return (
      <>
        <h1 className="hd a">{baslik}</h1>
        {secici}
        {q.isLoading || q.isError ? <VeriDurumu sorgular={[q]} /> : (
          <div className="empty">{veli ? 'Yayınlanmış haftalık program yok. Rehber öğretmen yayınladığında burada görürsünüz.' : 'Yayınlanmış haftalık programın yok. Rehber öğretmenin yayınladığında burada görürsün.'}</div>
        )}
      </>
    )

  const gunler = gunleri(p)
  const gun = secGun && gunler.includes(secGun) ? secGun : gunler.includes(bugun) ? bugun : gunler[0]!
  const gunIsleri = p.isler.filter((x) => x.gun === gun)
  const go = ozetle(gunIsleri)
  const o = ozetle(p.isler)
  const yuzde = o.toplam ? Math.round((o.yapti / o.toplam) * 100) : 0
  const kalanGun = Math.round((Date.parse(bitis(p)) - Date.parse(bugun)) / 86400_000)
  const sirali = [...l].reverse()
  const hi = sirali.indexOf(p)
  const haftaGit = (n: number) => { setHaftaId(sirali[hi + n]!.id); setSecGun(null) }
  const kaydet = (x: Isaret) => isaretle.mutate(x, { onError: (e) => toast((e as Error).message, 'warn') })
  const isaret = (is: ProgramIsi, durum: 'yapti' | 'yarim' | 'yapamadi') => {
    kaydet({ id: is.id, durum, soru: is.soru, zorluk: is.zorluk, kitap: is.kitap, sayfa: is.sayfa })
    if (durum !== 'yapamadi') setAyrinti({ is, durum })
    else toast('Kaydedildi. Rehber öğretmenin bunu sonraki haftaya taşıyabilir.')
  }
  const sorabilir = !veli && ayar.bool('aile.soru_sor')

  return (
    <>
      <div className="a">
        <h1 className="hd">{veli ? baslik : gun === bugun ? (gunIsleri.length ? `Bugün ${gunIsleri.length} işin var` : 'Bugün için iş yok') : trDW(gun)}</h1>
        <span className="m">{veli ? haftaAdi(p) : [gun === bugun && trDW(gun), gunIsleri.length > 0 && `${go.toplam} işten ${go.yapti} tanesi tamam`].filter(Boolean).join(' · ')}</span>
      </div>
      {secici}
      {l.length > 1 && (
        <div className="btns">
          <button type="button" className="btn hp-ok" style={{ minHeight: 44 }} aria-label="Önceki hafta" disabled={hi <= 0} onClick={() => haftaGit(-1)}><Icon name="back" size={18} /></button>
          <b>{haftaAdi(p)}</b>
          <button type="button" className="btn hp-ok" style={{ minHeight: 44 }} aria-label="Sonraki hafta" disabled={hi >= sirali.length - 1} onClick={() => haftaGit(1)}><Icon name="right" size={18} /></button>
        </div>
      )}
      <div className="hp-serit" role="group" aria-label="Günler">
        {gunler.map((g) => {
          const x = ozetle(p.isler.filter((i) => i.gun === g))
          return (
            <button type="button" key={g} className={g === bugun ? 'bugun' : undefined} aria-pressed={g === gun} aria-label={`${trDW(g)}${g === bugun ? ', bugün' : ''}: ${x.toplam} işten ${x.yapti} tamam`} onClick={() => setSecGun(g)}>
              <span>{trDayShort(g)}</span><b>{gunNo(g)}</b><i>{x.toplam > 0 && (g <= bugun || x.yapti > 0) ? `${x.yapti}/${x.toplam}` : ''}</i>
            </button>
          )
        })}
      </div>
      <section className="card hp-ozet" aria-label="Haftanın özeti">
        <div>
          <div className="kv"><b>{veli ? `${o.toplam} işten ${o.yapti} tanesi tamamlandı` : 'Bu haftan'}</b><span className="mono">{veli ? `%${yuzde}` : `${o.yapti} / ${o.toplam}`}</span></div>
          <div className="hdm-cubuk"><i style={{ width: `${yuzde}%` }} /></div>
          {veli && (
            <p className="m" style={{ fontSize: 13, margin: '8px 0 0' }}>
              {bugun < p.baslangic ? 'Bu hafta henüz başlamadı.' : kalanGun > 0 ? `Haftanın bitmesine ${kalanGun} gün var.` : kalanGun === 0 ? 'Bugün haftanın son günü.' : 'Bu hafta bitti.'} İşaretlemeyi {ilkAd} kendisi yapar, siz buradan izleyebilirsiniz.
            </p>
          )}
        </div>
      </section>
      {p.aciklama && <section className="card hp-not"><span className="label">Rehber öğretmenden</span><p>{p.aciklama}</p></section>}
      {veli && <h2 className="sec">{trDW(gun)}</h2>}
      {gunIsleri.length ? (
        <div className="hp-kartlar">
          {gunIsleri.map((x) => (
            <IsKarti key={x.id} x={x} veli={veli} onIsaret={(d) => isaret(x, d)} onKitap={(kitap, sayfa) => kaydet({ id: x.id, durum: 'yapti', kitap, sayfa })} onAyrinti={() => setAyrinti({ is: x, durum: x.durum === 'yarim' ? 'yarim' : 'yapti' })}
              onGeriAl={() => kaydet({ id: x.id, durum: null })} onSor={sorabilir ? () => setSoruSor(x) : undefined} sonKitap={p.isler.findLast((i) => i.kitap)?.kitap ?? ''} />
          ))}
        </div>
      ) : (
        <div className="empty">Bu güne iş yazılmamış.</div>
      )}
      <div><ProgramPdfDugme p={p} ad={s.full_name} metin="Programı PDF olarak indir" /></div>
      {ayrinti && !veli && <Ayrinti {...ayrinti} onClose={() => setAyrinti(null)} onKaydet={(a) => { kaydet({ ...a, id: ayrinti.is.id, durum: ayrinti.durum, kitap: ayrinti.is.kitap, sayfa: ayrinti.is.sayfa }); setAyrinti(null) }}
        onSor={sorabilir ? () => { setSoruSor(ayrinti.is); setAyrinti(null) } : undefined} />}
      {soruSor && profile && (
        <Modal title="Çözemedim" sub={`${soruSor.ders} · ${soruSor.konu}`} width={520} odakPencere onClose={() => setSoruSor(null)}>
          <Cozemedim sid={s.id} veli={false} ilkAcik ilkNot={[soruSor.ders, soruSor.konu, soruSor.kaynak].filter(Boolean).join(' · ').slice(0, 300)} />
        </Modal>
      )}
    </>
  )
}

function IsKarti({ x, veli, onIsaret, onKitap, onAyrinti, onGeriAl, onSor, sonKitap }: {
  x: ProgramIsi; veli: boolean; onIsaret: (d: 'yapti' | 'yarim' | 'yapamadi') => void; onKitap: (kitap: string, sayfa: number) => void; onAyrinti: () => void; onGeriAl: () => void; onSor?: () => void; sonKitap: string
}) {
  const kitapIsi = x.ders === KITAP
  const cip =
    x.durum === 'yapti' ? <span className="chip up"><Icon name="check" size={12} stroke={3} /> {veli ? 'Tamamlandı' : kitapIsi ? 'Okudum' : 'Yaptım'}</span>
    : x.durum === 'yarim' ? <span className="chip n"><i className="hp-yarim" aria-hidden="true" /> {veli ? 'Bir kısmı tamam' : 'Yarım'}</span>
    : x.durum === 'yapamadi' && !veli ? <span className="chip n">Yapamadım</span>
    : veli ? <span className="chip n">Bekliyor</span> : null
  const bilgi = [x.soru != null && `${x.soru} soru${veli ? ' çözdü' : ' çözdün'}`, x.kitap, x.sayfa != null && `${x.sayfa} sayfa`, !veli && x.zorluk && { kolay: 'kolaydı', orta: 'orta', zor: 'zorlandın' }[x.zorluk]].filter(Boolean).join(' · ')
  return (
    <article className="card hp-m" style={dersStil(x.ders)} aria-label={`${x.ders}: ${x.konu}`}>
      <div className="kv"><span className="hp-et">{x.ders}</span>{cip}</div>
      <b className="hp-ko">{x.konu}</b>
      {x.kaynak && <span className="m">{bolunmez(x.kaynak)}</span>}
      {x.aciklama && <span className="m">{x.aciklama}</span>}
      {bilgi && <span className="hp-soru"><Icon name="pen" size={14} /> {bilgi}</span>}
      {!veli && !x.durum && (kitapIsi ? <KitapIsaret hedef={Number(/\d+/.exec(x.konu)?.[0] ?? 0)} ilkKitap={sonKitap} onKaydet={onKitap} /> : (
        <div className="hp-uc">
          <button type="button" className="ana" onClick={() => onIsaret('yapti')}><Icon name="check" size={18} stroke={2.6} />Yaptım</button>
          <button type="button" onClick={() => onIsaret('yarim')}><i className="hp-yarim" aria-hidden="true" />Yarım</button>
          <button type="button" onClick={() => onIsaret('yapamadi')}><Icon name="x" size={16} stroke={2.4} />Yapamadım</button>
        </div>
      ))}
      {!veli && (
        <div className="btns">
          {onSor && !kitapIsi && x.durum !== 'yapti' && <button type="button" className="btn ghost sm" style={{ minHeight: 44 }} onClick={onSor}><Icon name="chat" size={16} /> Takıldın mı? Çözemedim’e gönder</button>}
          {x.durum && !kitapIsi && x.durum !== 'yapamadi' && <button type="button" className="btn ghost sm" style={{ minHeight: 44 }} onClick={onAyrinti}><Icon name="pen" size={16} /> {x.soru == null ? 'Soru sayısı ekle' : 'Düzelt'}</button>}
          {x.durum && <button type="button" className="btn ghost sm" style={{ minHeight: 44 }} onClick={onGeriAl}><Icon name="back" size={16} /> İşareti geri al</button>}
        </div>
      )}
    </article>
  )
}

function KitapIsaret({ hedef, ilkKitap, onKaydet }: { hedef: number; ilkKitap: string; onKaydet: (kitap: string, sayfa: number) => void }) {
  const [kitap, setKitap] = useState(ilkKitap)
  const [sayfa, setSayfa] = useState(Math.min(hedef || 10, 1000))
  return (
    <>
      <label className="field">Hangi kitabı okuyorsun?<input value={kitap} maxLength={120} placeholder="Kitabın adını yaz" onChange={(e) => setKitap(e.target.value)} /></label>
      <div className="hp-sayfa">
        <button type="button" aria-label="Sayfa azalt" onClick={() => setSayfa((n) => Math.max(0, n - 5))}>−</button>
        <b className="mono" aria-live="polite">{sayfa} sayfa</b>
        <button type="button" aria-label="Sayfa artır" onClick={() => setSayfa((n) => Math.min(1000, n + 5))}>+</button>
        <button type="button" className="btn soft" onClick={() => onKaydet(kitap, sayfa)}>Okudum</button>
      </div>
    </>
  )
}

const NASIL = [['kolay', 'Kolaydı'], ['orta', 'Orta'], ['zor', 'Zorlandım']] as const
function Ayrinti({ is, durum, onKaydet, onSor, onClose }: { is: ProgramIsi; durum: 'yapti' | 'yarim'; onKaydet: (a: { soru: number | null; zorluk: ProgramIsi['zorluk'] }) => void; onSor?: () => void; onClose: () => void }) {
  const [soru, setSoru] = useState(is.soru == null ? '' : String(is.soru))
  const [zorluk, setZorluk] = useState(is.zorluk)
  const n = Math.min(1000, Number(soru) || 0)
  return (
    <Modal title={durum === 'yapti' ? 'Eline sağlık' : 'Yarım olarak kaydedildi'} sub={`${is.ders} · ${is.konu}`} width={420} odakPencere onClose={onClose}
      footer={<button type="button" className="btn pri" style={{ width: '100%', minHeight: 54, fontSize: 16 }} onClick={() => onKaydet({ soru: soru === '' ? null : n, zorluk })}><Icon name="check" size={18} /> Kaydet</button>}>
      <div className="field">Kaç soru çözdün?
        <div className="hp-sayfa buyuk">
          <button type="button" aria-label="Soru azalt" onClick={() => setSoru(String(Math.max(0, n - 1)))}>−</button>
          <input inputMode="numeric" aria-label="Çözdüğün soru sayısı" value={soru} placeholder="–" onChange={(e) => setSoru(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <button type="button" aria-label="Soru artır" onClick={() => setSoru(String(Math.min(1000, n + 1)))}>+</button>
        </div>
        <span className="m" style={{ fontWeight: 400 }}>İstemezsen boş bırakabilirsin.</span>
      </div>
      <div className="field" role="group" aria-label="Nasıl geçti?">Nasıl geçti?
        <div className="hp-uc">{NASIL.map(([k, ad]) => <button type="button" key={k} aria-pressed={zorluk === k} onClick={() => setZorluk((z) => (z === k ? null : k))}>{ad}</button>)}</div>
      </div>
      {onSor && <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start', minHeight: 44 }} onClick={onSor}><Icon name="chat" size={18} /> Takıldığım soru var, sormak istiyorum</button>}
    </Modal>
  )
}
