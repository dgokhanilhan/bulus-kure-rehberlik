// 7. sınıf provası: hedef okullar bir yolun durakları; derslere net eklendikçe öğrencinin yeri yolda ilerler. Hesap: lib/hedefYolu.
// Yüzdelikte yer yalnız belgedeki yüzdelikten gelir, net ekleyerek değişmez (CLAUDE.md §3). Sonuçlara ve puan hesabına dokunmaz (§2).
import { useMemo, useState, type CSSProperties } from 'react'
import { fmt } from '@/lib/analiz'
import { dilimYaz } from '@/lib/hedef'
import { YOL_DERSLER, durakAdlari, hazirYollar, provaPuani, yolKonumu, yolMetni, yolPayi, type Rekorlar, type YolDers, type YolNet } from '@/lib/hedefYolu'
import { KURUM } from '@/lib/kurum'
import { trD } from '@/lib/format'
import { ortYuzdelik, yuzdeYaz, type YuzdelikSatir } from '@/lib/yuzdelik'

export interface Durak {
  ad: string
  taban: number | null
  yuzdelik: number | null
}
export const durakYap = (l: { kurum: string; program: string | null; taban_puan: number | null; yuzdelik: number | null }[]): Durak[] => {
  const adlar = durakAdlari(l)
  return l.map((o, i) => ({ ad: adlar[i]!, taban: o.taban_puan, yuzdelik: o.yuzdelik }))
}
type Kim = 'ogrenci' | 'veli' | 'ogretmen'

/** Yolun t (0 alt, 1 üst) noktasındaki yeri, sahnenin yüzdesi olarak. */
const yer = (t: number) => ({ x: 43 + 6 * Math.sin(t * 11), y: 95 - t * 88 })
const cizgi = (son: number) => {
  const p: string[] = []
  for (let t = 0; t < son; t += 0.01) p.push(`${yer(t).x},${yer(t).y}`)
  p.push(`${yer(son).x},${yer(son).y}`)
  return p.join(' ')
}
const netYaz = (n: number) => (Number.isInteger(n) ? String(n) : fmt(n, 2))

export function HedefYolu(p: {
  kim: Kim
  puan: number
  netler: YolNet
  duraklar: Durak[]
  /** Hedef seçilmediği için örnek okullar gösteriliyor */
  ornek?: boolean
  yuzde: number | null
  yuzdelikler: YuzdelikSatir[]
  olcut: 'puan' | 'yuzde'
  rekor?: Rekorlar
}) {
  const { kim, puan, netler } = p
  const sen = kim === 'ogrenci'
  const yuzdeyle = p.olcut === 'yuzde' && p.yuzde !== null
  const [ek, setEk] = useState<YolNet>({})
  const prova = provaPuani(puan, ek)
  const artis = prova - puan

  const sirali = useMemo(
    () =>
      p.duraklar
        .filter((d) => (yuzdeyle ? d.yuzdelik : d.taban) !== null)
        .sort((a, b) => (yuzdeyle ? b.yuzdelik! - a.yuzdelik! : a.taban! - b.taban!)),
    [p.duraklar, yuzdeyle],
  )
  const deger = (d: Durak) => (yuzdeyle ? -d.yuzdelik! : d.taban!)
  const ben = yuzdeyle ? -p.yuzde! : prova
  const ulasti = (d: Durak) => deger(d) <= ben
  const sira = sirali.find((d) => !ulasti(d)) ?? null
  const n = sirali.length
  const t = (i: number) => (i + 0.6) / (n + 0.1)
  const benT = n ? Math.max(0.02, Math.min(1, t(yolKonumu(sirali.map(deger), ben)))) : 0
  const benYer = yer(benT)
  const uzak = (d: Durak) => (yuzdeyle ? `${fmt(Math.max(0.1, deger(d) - ben))} dilim daha` : `${fmt(Math.max(0.1, deger(d) - ben))} puan daha`)

  // Hazır yollar: başlangıç puanıyla henüz ulaşılmayan bir durak için; ulaşılınca sıradaki durağa geçilir
  const ileride = sirali.filter((d) => d.taban !== null && d.taban > puan)
  const [durakNo, setDurakNo] = useState(0)
  const hedef = ileride[Math.min(durakNo, ileride.length - 1)] ?? null
  const yollar = hedef ? hazirYollar(netler, puan, hedef.taban!) : []
  const ayni = (a: YolNet) => YOL_DERSLER.every((d) => (a[d.kod] ?? 0) === (ek[d.kod] ?? 0))
  const sonraki = hedef && prova >= hedef.taban! ? (ileride[ileride.indexOf(hedef) + 1] ?? null) : null
  const dersler = YOL_DERSLER.filter((d) => netler[d.kod] !== undefined)
  const degistir = (k: YolDers, v: number) => setEk((e) => ({ ...e, [k]: Math.max(0, Math.min(yolPayi(netler, k), (e[k] ?? 0) + v)) }))

  const ulasMetni = sen ? 'tabana ulaşıyorsun' : 'tabana ulaşıyor'
  const trOrt = ortYuzdelik(p.yuzdelikler, 'tr')
  const ilOrt = ortYuzdelik(p.yuzdelikler, 'il')
  const rk = p.rekor

  return (
    <div className="hy" data-testid="hedef-yolu">
      <div className="hy-iki">
        <section className="card a hy-yol" aria-labelledby="hy-yol-baslik">
          <header>
            <h2 className="sec" id="hy-yol-baslik">
              {sen ? 'Hedef yolun' : 'Hedef yolu'}
            </h2>
            <p className="m" data-testid="hy-sira">
              {!n
                ? 'Bu ölçütte gösterilecek okul yok.'
                : sira
                  ? `Sıradaki durak: ${sira.ad}`
                  : sen
                    ? 'Bütün duraklara ulaştın. Aşağıdan yeni bir okul ekleyebilirsin.'
                    : 'Bütün duraklara ulaşılıyor.'}
            </p>
            {p.ornek && n > 0 && (
              <p className="m" data-testid="hy-ornek">
                {KURUM.il} okullarından örnek duraklar.{' '}
                {sen ? 'Aşağıdan kendi hedeflerini seçince yol sana göre kurulur.' : kim === 'veli' ? 'Aşağıdan hedef okul seçtiğinizde yol onlara göre kurulur.' : 'Hedef eklenince yol ona göre kurulur.'}
              </p>
            )}
          </header>
          {n > 0 && (
            <div className="hy-sahne" style={{ '--n': n } as CSSProperties}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path className="t1" d="M0 52 Q20 30 42 40 T78 24 T100 34V100H0Z" />
                <path className="t2" d="M0 74 Q26 56 52 66 T100 58V100H0Z" />
                <path className="t3" d="M0 92 Q30 80 58 88 T100 84V100H0Z" />
                <polyline className="zemin" points={cizgi(1)} />
                <polyline className="kesik" points={cizgi(1)} />
                <polyline className="gecilen" points={cizgi(benT)} />
              </svg>
              <div className="hy-ben" style={{ top: `${benYer.y}%`, left: `${benYer.x}%` }} data-testid="hy-ben">
                <span>
                  <small>
                    {sen ? 'Sen' : 'Şu an'}
                    {yuzdeyle ? ' · ilk' : ''}
                  </small>
                  <b className="num">{yuzdeyle ? `%${yuzdeYaz(p.yuzde!)}` : fmt(prova)}</b>
                </span>
              </div>
              <ol>
                {sirali.map((d, i) => {
                  const q = yer(t(i))
                  const u = ulasti(d)
                  return (
                    <li key={`${d.ad}-${i}`} data-testid="hy-durak" data-ulasti={u}>
                      <span className={`hy-nokta${u ? ' on' : ''}`} style={{ top: `${q.y}%`, left: `${q.x}%` }} aria-hidden="true">
                        {u ? '✓' : ''}
                      </span>
                      <div className={`hy-okul${u ? ' on' : ''}${d === sira ? ' sira' : ''}`} style={{ top: `${q.y}%` }}>
                        <b>{d.ad}</b>
                        <span className="num">
                          {yuzdeyle ? `İlk %${dilimYaz(d.yuzdelik!)}` : fmt(d.taban!, 2)} · {u ? ulasMetni : uzak(d)}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>
          )}
        </section>

        {yuzdeyle ? (
          <section className="card a hy-kart" aria-labelledby="hy-yz-baslik" data-testid="hy-yuzdelik">
            <div className="hy-ust">
              <h2 className="sec" id="hy-yz-baslik">
                {sen ? 'Yüzdelik dilimin' : 'Yüzdelik dilimi'}
              </h2>
            </div>
            <div className="yz-iki">
              {(
                [
                  ['Türkiye', trOrt, 'yz-tr'],
                  [KURUM.il, ilOrt, 'yz-il'],
                ] as const
              ).map(([a, o, k]) => (
                <div key={k} className={`yz-kutu ${k}`}>
                  <span>{a}</span>
                  <b className="num">{o.y === null ? '—' : `İlk %${yuzdeYaz(o.y)}`}</b>
                  {/* İki kutu farklı denemelerden gelebilir: il yüzdeliği her belgede yok */}
                  <em>{o.liste.length ? `${o.liste.map((x) => trD(x.tarih)).join(', ')} ${o.liste.length > 1 ? 'ortalaması' : 'denemesi'}` : 'Belgelerde yazmıyor'}</em>
                </div>
              ))}
            </div>
            <table className="hy-tablo">
              <thead>
                <tr>
                  <th scope="col">Deneme</th>
                  <th scope="col">Türkiye</th>
                  <th scope="col">{KURUM.il}</th>
                </tr>
              </thead>
              <tbody>
                {p.yuzdelikler
                  .slice(-3)
                  .reverse()
                  .map((x, i) => (
                    <tr key={i}>
                      <td>{trD(x.tarih)}</td>
                      <td className="num">{x.d.tr ? `%${yuzdeYaz(x.d.tr.y)}` : '—'}</td>
                      <td className="num">{x.d.il ? `%${yuzdeYaz(x.d.il.y)}` : '—'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="m">
              Yüzdelik, yalnız sonuç belgesinde yazıyorsa gösterilir ve o denemeye giren 7. sınıflara göredir, LGS yüzdeliği değildir. Net ekleyince yüzdelik tahmin edilmez
              {sen ? ', onun için “Puana göre” bölümünü kullan.' : '.'}
            </p>
          </section>
        ) : (
          <div className="hy-sag">
            <section className="card a hy-kart" aria-labelledby="hy-puan-baslik">
              <div className="hy-ust">
                <h2 className="sec" id="hy-puan-baslik">
                  {sen ? 'Prova puanın' : 'Prova puanı'}
                </h2>
                <span className="m num">şu an {fmt(puan)}</span>
              </div>
              <div className="hy-buyuk num" role="status" data-testid="hy-prova">
                {fmt(prova)} {artis > 0.05 && <span>↑ {fmt(artis)}</span>}
              </div>
              <p className="m">{sen ? 'Derslere net ekle, yolda ne kadar ilerlediğini gör.' : 'Derslere net eklendiğinde tahmini puanın nasıl değiştiğini gösterir.'}</p>
              {hedef && dersler.length > 0 && (
                <div className="hy-yollar" role="group" aria-label={`${hedef.ad} için hazır yollar`}>
                  <span className="m">{yollar.length ? `${hedef.ad} için bir yol:` : `${hedef.ad} için hazır yol çıkmadı, netleri tek tek deneyebilir${sen ? 'sin' : kim === 'veli' ? 'siniz' : 'sin'}.`}</span>
                  {yollar.map((y) => (
                    <button key={y.ad} type="button" aria-pressed={ayni(y.ek)} onClick={() => setEk(y.ek)}>
                      <b>{y.ad}</b>
                      <span className="m">{yolMetni(y.ek)}</span>
                    </button>
                  ))}
                  {sonraki && (
                    <button type="button" className="ileri" onClick={() => setDurakNo(ileride.indexOf(sonraki))} data-testid="hy-sonraki">
                      <b>✓ {hedef.ad} tabanına ulaşıldı</b>
                      <span className="m">Sonraki durak için yol göster: {sonraki.ad}</span>
                    </button>
                  )}
                </div>
              )}
            </section>
            {dersler.length > 0 && (
              <div className="hy-kur">
                <section className="card a hy-kart" aria-labelledby="hy-kur-baslik">
                  <h2 className="sec" id="hy-kur-baslik">
                    {sen ? 'Kendi yolunu kur' : 'Ders ders deneme'}
                  </h2>
                  <div>
                    {dersler.map((d) => {
                      const e = ek[d.kod] ?? 0
                      const v = netler[d.kod]!
                      return (
                        <div key={d.kod} className="hy-ders" data-testid={`hy-ders-${d.kod}`}>
                          <div>
                            <b>{d.ad}</b>
                            <div className="hy-cubuk" aria-hidden="true">
                              <i style={{ width: `${(v / d.soru) * 100}%` }} />
                              <i className="ek" style={{ width: `${(e / d.soru) * 100}%` }} />
                            </div>
                          </div>
                          <button type="button" aria-label={`${d.ad} bir net azalt`} disabled={!e} onClick={() => degistir(d.kod, -1)}>
                            −
                          </button>
                          <span className="num">
                            {netYaz(Math.round((v + e) * 100) / 100)}
                            {e > 0 && <small>↑ {e} net</small>}
                          </span>
                          <button type="button" aria-label={`${d.ad} bir net ekle`} disabled={e >= yolPayi(netler, d.kod)} onClick={() => degistir(d.kod, 1)}>
                            +
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        setEk({})
                        setDurakNo(0)
                      }}
                    >
                      Başa dön
                    </button>
                  </div>
                </section>
                {/* Telefonda yol ekranın dışında kalınca puan ve sıradaki durak görünür kalsın */}
                <div className="hy-serit" aria-hidden="true">
                  <span>
                    Tahmini puan <b className="num">{fmt(prova)}</b>
                  </span>
                  <span className="num">{sira ? `Sıradaki durak ${uzak(sira)}` : n ? 'Bütün duraklar ✓' : ''}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {rk && (rk.puan !== null || rk.mat !== null || rk.yukselen) && (
        <div className="hy-rekor" data-testid="hy-rekor">
          {rk.puan !== null && (
            <div className="card a">
              <span className="m">{sen ? 'En yüksek puanın' : 'En yüksek puanı'}</span>
              <b className="num">{fmt(rk.puan)}</b>
            </div>
          )}
          {rk.mat !== null && (
            <div className="card a">
              <span className="m">{sen ? 'Matematikte en iyi netin' : 'Matematikte en iyi neti'}</span>
              <b className="num">{netYaz(Math.round(rk.mat * 100) / 100)}</b>
            </div>
          )}
          {rk.yukselen && (
            <div className="card a">
              <span className="m">
                {sen ? 'En çok yükselen dersin' : 'En çok yükselen dersi'}: {rk.yukselen.ad}
              </span>
              <b className="num art">↑ {fmt(rk.yukselen.fark)} net</b>
            </div>
          )}
        </div>
      )}
      <p className="m hdm-not">
        Puan, son denemelerin (en çok 3) ortalamasıdır. 7. sınıf denemeleri 7. sınıf konularını ölçer, LGS'de 8. sınıf konuları sorulur. <b>Bu sonuç tahminidir, resmî LGS puanı değildir.</b>
      </p>
    </div>
  )
}
