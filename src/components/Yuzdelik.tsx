// Yüzdelik dilim kartları (0126): Türkiye ve il yan yana, eşit ağırlıkta. Sınıf / okul sıralaması gösterilmez.
import { trD, trDM } from '@/lib/format'
import { KURUM } from '@/lib/kurum'
import { dereceVar, ilkYuzde, siraMetni, yuzdelikListesi, yuzdelikNotu, yuzdeYaz, type Derece, type Dilim } from '@/lib/yuzdelik'

export function IkiYuzde({ d, tr = 'Türkiye', il = KURUM.il }: { d: Derece; tr?: string; il?: string }) {
  const k = (ad: string, x: Dilim | null, sinif: string) => (
    <div className={`yz-kutu ${sinif}`}>
      <span>{ad}</span>
      <b className="num">{ilkYuzde(x)}</b>
      <em>{x ? siraMetni(x) : d.tek ? 'Denemeye ilden yalnız okulumuz katılmış' : 'Belgede yok'}</em>
    </div>
  )
  return (
    <div className="yz-iki">
      {k(tr, d.tr, 'yz-tr')}
      {k(il, d.il, 'yz-il')}
    </div>
  )
}

/** Son denemelerin kartı: büyük iki kutu son yüzdelikli deneme; altında en çok dört deneme. Yüzdelik yoksa hiçbir şey çizmez. */
export function YuzdelikKart({
  l,
  lgs,
  delay = 3,
}: {
  l: { exam: { name: string; short_name?: string | null; publisher?: string | null; exam_date: string }; derece: Derece | null | undefined }[]
  lgs: boolean
  delay?: number
}) {
  const liste = yuzdelikListesi(l)
  const son = liste.at(-1)
  if (!son) return null
  const v = (x: Dilim | null) => (x ? `ilk %${yuzdeYaz(x.y)}` : '—')
  return (
    <section className="card a yz-kart" style={{ ['--d' as string]: delay }} aria-label="Yüzdelik dilim" data-testid="yuzdelik-kart">
      <div className="yz-bas">
        <h2 className="sec">Yüzdelik dilim</h2>
        <span className="m">
          {son.ad} · {trD(son.tarih)}
        </span>
      </div>
      <IkiYuzde d={son.d} />
      {liste.length > 1 && (
        <ul className="yz-son" aria-label="Son denemelerde yüzdelik dilim">
          {liste.map((x, i) => (
            <li key={i} className={i === liste.length - 1 ? 'son' : ''}>
              <span className="m">
                {x.ad} · {trDM(x.tarih)}
              </span>
              <span>
                Türkiye <b className="num">{v(x.d.tr)}</b>
              </span>
              <span>
                {KURUM.il} <b className="num">{v(x.d.il)}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="m yz-not">{yuzdelikNotu(liste.map((x) => x.d), lgs)}</p>
    </section>
  )
}

/** Tek satır: "Türkiye ilk %21,4 · Bartın ilk %8,6" (pencere ve özetlerde). */
export const yuzdeSatiri = (d: Derece | null | undefined) =>
  dereceVar(d) ? [d.tr && `Türkiye ilk %${yuzdeYaz(d.tr.y)}`, d.il && `${KURUM.il} ilk %${yuzdeYaz(d.il.y)}`].filter(Boolean).join(' · ') : ''
