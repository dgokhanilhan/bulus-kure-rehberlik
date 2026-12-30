// Ana sayfadaki haftalık program kartı: öğrenci bugünün işlerini görür ve tek dokunuşla işaretler; veli yalnız izler.
// Bu haftayı kapsayan yayınlanmış program yoksa hiç gösterilmez (boş kart yok).
import { Link } from 'react-router-dom'
import { todayISO, trDayShort } from '@/lib/format'
import { bitis, bolunmez, gunleri, KITAP, ozetle, type ProgramIsi } from '@/lib/haftalikProgram'
import { useHaftalikProgramlar, useIsaretle } from '@/lib/haftalikProgramData'
import type { Student } from '@/lib/types'
import { dersStil } from './HaftalikProgramParca'
import { Icon } from './Icon'
import { useToast } from './Toast'

const EN_COK = 4

export function HaftalikProgramWidget({ s, veli }: { s: Pick<Student, 'id' | 'full_name'>; veli: boolean }) {
  const q = useHaftalikProgramlar(s.id, true)
  const isaretle = useIsaretle(s.id)
  const toast = useToast()
  const bugun = todayISO()
  const p = q.data?.find((x) => x.baslangic <= bugun && bitis(x) >= bugun)
  if (!p) return null

  const bugunku = p.isler.filter((x) => x.gun === bugun)
  const g = ozetle(bugunku)
  const o = ozetle(p.isler)
  const yuzde = o.toplam ? Math.round((o.yapti / o.toplam) * 100) : 0
  // Öğrencide yapılacaklar önce; işaretlenen aşağı iner. Velide programdaki sıra korunur.
  const sirali = veli ? bugunku : [...bugunku.filter((x) => !x.durum), ...bugunku.filter((x) => x.durum)]
  // Tek iş için “1 iş daha” denmez, o da gösterilir
  const gorunen = sirali.slice(0, sirali.length === EN_COK + 1 ? EN_COK + 1 : EN_COK)
  const kalan = sirali.length - gorunen.length
  const yaptim = (x: ProgramIsi) =>
    isaretle.mutate({ id: x.id, durum: 'yapti', soru: x.soru, zorluk: x.zorluk, kitap: x.kitap, sayfa: x.sayfa }, { onError: (e) => toast((e as Error).message, 'warn') })
  const kalanIs = bugunku.filter((x) => !x.durum).length
  const baslik = veli
    ? 'Bugünün programı'
    : !g.toplam ? 'Bugün için iş yok' : g.yapti === g.toplam ? 'Bugünün işleri tamam' : kalanIs === g.toplam ? `Bugün ${g.toplam} işin var` : kalanIs ? `Bugün ${kalanIs} işin kaldı` : 'Bugünün işlerini işaretledin'

  return (
    <section className="card a hp-w" aria-label="Haftalık program" data-testid="haftalik-widget">
      <div className="kv">
        <div>
          <span className="label">Haftalık program</span>
          <h2 className="pcard-title">{baslik}</h2>
        </div>
        <Link to="/haftalik-program" className="btn soft sm">Tüm hafta</Link>
      </div>
      <div className="hp-w-hafta" aria-hidden="true">
        {gunleri(p).map((gun) => {
          const x = ozetle(p.isler.filter((i) => i.gun === gun))
          return (
            <span key={gun} className={gun === bugun ? 'bugun' : undefined}>
              <i><b style={{ height: `${x.toplam ? (x.yapti / x.toplam) * 100 : 0}%` }} /></i>
              {trDayShort(gun)}
            </span>
          )
        })}
      </div>
      <p className="m hp-w-ozet">{veli ? `Bu hafta ${o.toplam} işten ${o.yapti} tanesi tamamlandı (%${yuzde})` : `Bu hafta ${o.toplam} işten ${o.yapti} tanesi tamam`}</p>
      {gorunen.length > 0 ? (
        <ul className="hp-w-liste">
          {gorunen.map((x) => (
            <li key={x.id} style={dersStil(x.ders)} className={x.durum === 'yapti' ? 'tamam' : undefined}>
              <span className="hp-w-is">
                <span className="hp-w-ders">{x.ders}</span>
                <b>{x.konu}</b>
                {x.kaynak && <span className="m">{bolunmez(x.kaynak)}</span>}
              </span>
              <Durum x={x} veli={veli} onYaptim={() => yaptim(x)} />
            </li>
          ))}
        </ul>
      ) : veli && <p className="m" style={{ margin: 0 }}>Bugün için iş yazılmamış.</p>}
      {kalan > 0 && <Link className="hp-w-daha" to="/haftalik-program">{kalan} iş daha <Icon name="right" size={16} /></Link>}
    </section>
  )
}

function Durum({ x, veli, onYaptim }: { x: ProgramIsi; veli: boolean; onYaptim: () => void }) {
  if (x.durum === 'yapti') return <span className="chip up"><Icon name="check" size={12} stroke={3} /> {veli ? 'Tamamlandı' : x.ders === KITAP ? 'Okudum' : 'Yaptım'}</span>
  if (x.durum === 'yarim') return <span className="chip n"><i className="hp-yarim" aria-hidden="true" /> {veli ? 'Bir kısmı tamam' : 'Yarım'}</span>
  if (veli) return <span className="chip n">Bekliyor</span>
  if (x.durum === 'yapamadi') return <span className="chip n">Yapamadım</span>
  return (
    <button type="button" className="btn hp-w-yap" aria-label={`${x.ders}, ${x.konu}: ${x.ders === KITAP ? 'Okudum' : 'Yaptım'}`} onClick={onYaptim}>
      <Icon name="check" size={16} stroke={2.6} /> {x.ders === KITAP ? 'Okudum' : 'Yaptım'}
    </button>
  )
}
