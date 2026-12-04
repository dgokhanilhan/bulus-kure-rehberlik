// Öğretmenin kendi raporunun ilk sayfası (kural tabanlı). Kaydedilmez, gönderilmez; yalnız açan öğretmen görür.
// Görsel dil veli/öğrenci ilk sayfasıyla (RaporOzet) aynı: renkli kutular, ders çubukları. Renk tek başına anlam taşımaz:
// yükseliş ↑, düşüş ↓ ile birlikte yazılır.
import { fmt } from '@/lib/analiz'
import type { DersSatiri, OgretmenDegerlendirme } from '@/lib/ogretmenDegerlendirme'
import { KURUM } from '@/lib/kurum'

const oran = (v: number, q: number) => Math.round(Math.max(0, Math.min(1, v / (q || 1))) * 100)

function FarkMetni({ v, bos = '—' }: { v: number | null; bos?: string }) {
  if (v == null) return <em>{bos}</em>
  if (Math.abs(v) < 0.005) return <em>aynı</em>
  return (
    <em className={v > 0 ? 'oz-up' : 'oz-down'}>
      {v > 0 ? '↑' : '↓'} {fmt(Math.abs(v), 2)} net
    </em>
  )
}

/** Ders çubuğu: öğrencinin neti (dolgu) ve sınıf ortalaması (ince çizgi) soru sayısına göre. */
function DersCubuklari({ satirlar, sinifVar }: { satirlar: DersSatiri[]; sinifVar: boolean }) {
  return (
    <div className="oz-ders">
      {satirlar.map((d) => (
        <div key={d.code} className="oz-ders-satir og-ders-satir">
          <span className="oz-ders-ad" title={d.ad}>
            {d.ad}
          </span>
          <span className="oz-bar og-bar" aria-hidden="true">
            <i style={{ width: `${oran(d.net, d.q)}%` }} />
            {sinifVar && d.sinifOrt != null && <s style={{ left: `${oran(d.sinifOrt, d.q)}%` }} />}
          </span>
          <b className={`pnum${d.yon === 'yukselis' ? ' oz-up' : d.yon === 'dusus' ? ' oz-down' : ''}`}>
            {fmt(d.net, 2)}
            {d.yon === 'yukselis' ? ' ↑' : d.yon === 'dusus' ? ' ↓' : ''}
          </b>
        </div>
      ))}
      {sinifVar && (
        <p className="og-lejant">
          <span>
            <i aria-hidden="true" /> öğrencinin neti
          </span>
          <span>
            <s aria-hidden="true" /> sınıf ortalaması
          </span>
          <span>↑ ↓ önceki denemeye göre</span>
        </p>
      )}
    </div>
  )
}

export function OgretmenIlkSayfa({ o, ad, sinif, tarih, brans }: { o: OgretmenDegerlendirme; ad: string; sinif: string; tarih: string; brans: string | null }) {
  const sinifVar = o.sinifOrt != null
  const b = o.brans
  const seriMax = b ? Math.max(1, ...b.seri.flatMap((x) => [x.net ?? 0, x.sinifOrt ?? 0])) : 1
  const bq = b ? b.satirlar.reduce((a, d) => a + d.q, 0) : 0
  // Seri çubukları dersin soru sayısına göre (biliniyorsa), yoksa en yüksek nete göre ölçeklenir
  const olcek = bq || seriMax
  return (
    <article className="paper oz og" data-testid="ogretmen-ilk-sayfa" aria-label="Öğretmene özel ilk sayfa">
      <header className="oz-bas og-bas">
        <span className="og-etiket">Öğretmen değerlendirmesi · yalnız öğretmen içindir</span>
        <h2>
          {ad} · {o.deneme}
        </h2>
        <p>
          {KURUM.ad} · {sinif} · {tarih}
        </p>
      </header>

      <div className="oz-ust">
        <div className="oz-net">
          <span>Toplam net</span>
          <b className="pnum">{fmt(o.net, 2)}</b>
          <FarkMetni v={o.fark} bos="İlk deneme" />
          <em>{o.denemeSayisi}. denemesi</em>
        </div>
        <section className="oz-ust-ders">
          <h3>Dersler</h3>
          <DersCubuklari satirlar={o.dersler} sinifVar={sinifVar} />
        </section>
      </div>

      <div className="og-kutular">
        <div className="og-kart og-k1">
          <span>Önceki deneme</span>
          <b className="pnum">{o.onceki == null ? '—' : fmt(o.onceki, 2)}</b>
          <FarkMetni v={o.fark} />
        </div>
        <div className="og-kart og-k2">
          <span>Kendi ortalaması</span>
          <b className="pnum">{o.kendiOrt == null ? '—' : fmt(o.kendiOrt, 2)}</b>
          <FarkMetni v={o.kendiOrt == null ? null : o.net - o.kendiOrt} bos="önceki deneme yok" />
        </div>
        {sinifVar && (
          <div className="og-kart og-k3">
            <span>Sınıf ortalaması</span>
            <b className="pnum">{fmt(o.sinifOrt!, 2)}</b>
            <FarkMetni v={o.sinifFark} />
          </div>
        )}
        <div className="og-kart og-k4">
          <span>Tekrar eden konu</span>
          <b className="pnum">{b ? b.tekrarKonular.length : '—'}</b>
          <em>{b ? 'senin dersinde' : 'branş dersi yok'}</em>
        </div>
      </div>

      <section className="oz-kutu oz-k-kisa">
        <h3>Denemenin genel yorumu</h3>
        <ul className="oz-evde">
          {o.genel.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      </section>

      {b ? (
        <section className="oz-kutu oz-k-oncelik" data-testid="brans-bolumu">
          <h3>Senin dersin: {b.ad}</h3>
          <div className="og-brans-ust">
            {b.satirlar.map((d) => (
              <div className="og-dyb" key={d.code}>
                <div>
                  <b className="pnum">{d.d}</b>
                  <span>doğru</span>
                </div>
                <div>
                  <b className="pnum">{d.y}</b>
                  <span>yanlış</span>
                </div>
                <div>
                  <b className="pnum">{d.b}</b>
                  <span>boş</span>
                </div>
                <div>
                  <b className="pnum">{fmt(d.net, 2)}</b>
                  <span>net</span>
                </div>
              </div>
            ))}
          </div>
          {b.seri.length > 1 && (
            <div className="og-seri" role="table" aria-label="Son denemelerde bu dersteki net">
              <div role="row" className="og-seri-bas">
                <span role="columnheader">Son denemeler</span>
                <span role="columnheader">Net</span>
              </div>
              {b.seri.map((x, i) => (
                <div role="row" key={i} className="og-seri-satir">
                  <span role="cell" className="og-seri-ad" title={x.deneme}>
                    {x.deneme}
                  </span>
                  <span role="cell" className="og-seri-bar">
                    <span className="oz-bar og-bar" aria-hidden="true">
                      <i style={{ width: `${oran(x.net ?? 0, olcek)}%` }} />
                      {x.sinifOrt != null && <s style={{ left: `${oran(x.sinifOrt, olcek)}%` }} />}
                    </span>
                    <b className="pnum">{x.net == null ? '—' : fmt(x.net, 2)}</b>
                  </span>
                </div>
              ))}
            </div>
          )}
          <h4>Ayrıntılı değerlendirme</h4>
          <ul className="oz-evde">
            {b.yorumlar.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </section>
      ) : (
        brans && o.bransNotu && (
          <section className="oz-kutu oz-k-kisa">
            <h3>Branş dersi</h3>
            <p>{o.bransNotu}</p>
          </section>
        )
      )}

      {b && (b.yanlisKonular.length > 0 || b.tekrarKonular.length > 0 || b.konuNotu) && (
        <section className="oz-kutu og-k-konu">
          <h3>Konular</h3>
          {b.tekrarKonular.length > 0 && (
            <>
              <h4>Tekrar eden konular</h4>
              <div className="og-cipler">
                {b.tekrarKonular.map((k) => (
                  <span className="og-cip og-cip-tekrar" key={k.konu}>
                    {k.konu} <small>· {k.denemeler.length} denemede</small>
                  </span>
                ))}
              </div>
            </>
          )}
          {b.yanlisKonular.length > 0 && (
            <>
              <h4>Bu denemede yanlış yaptığı konular</h4>
              <div className="og-cipler">
                {b.yanlisKonular.map((k) => (
                  <span className="og-cip" key={k}>
                    {k}
                  </span>
                ))}
              </div>
            </>
          )}
          {b.konuNotu && <p>{b.konuNotu}</p>}
        </section>
      )}

      {b && b.oneriler.length > 0 && (
        <section className="oz-kutu oz-k-evde">
          <h3>Derste neler yapılabilir?</h3>
          <ol className="oz-oncelik og-oncelik">
            {b.oneriler.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="oz-kutu oz-mentor">
        <h3>Öğretmene öneriler</h3>
        <ul className="oz-evde">
          {o.oneriler.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      </section>

      <section className="og-tablo">
        <h3>Ders ders durum</h3>
        <div className="og-tablo-kap">
          <table>
            <thead>
              <tr>
                <th>Ders</th>
                <th className="pnum">D</th>
                <th className="pnum">Y</th>
                <th className="pnum">B</th>
                <th className="pnum">Net</th>
                {sinifVar && <th className="pnum">Sınıf ort.</th>}
                <th>Kısa yorum</th>
              </tr>
            </thead>
            <tbody>
              {o.dersler.map((r) => (
                <tr key={r.code}>
                  <td>{r.ad}</td>
                  <td className="pnum">{r.d}</td>
                  <td className="pnum">{r.y}</td>
                  <td className="pnum">{r.b}</td>
                  <td className="pnum">
                    <b>{fmt(r.net, 2)}</b>
                  </td>
                  {sinifVar && <td className="pnum">{r.sinifOrt == null ? '—' : fmt(r.sinifOrt, 2)}</td>}
                  <td style={{ fontSize: 12.5 }}>{r.yorum}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="oz-not">
        {sinifVar ? `Sınıf ortalaması bu denemeye giren ${o.giren} öğrenciden hesaplandı; veli ve öğrenci ekranlarında gösterilmez. ` : ''}
        Bu sayfa kayıtlı deneme sonuçlarından kurallarla hazırlanır; kaydedilmez, veliye ya da öğrenciye gönderilmez. Ayrıntılar aşağıda devam ediyor ↓
      </p>
    </article>
  )
}
