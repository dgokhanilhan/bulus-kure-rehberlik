// Öğretmenin kendi raporunun ilk sayfası (kural tabanlı). Kaydedilmez, gönderilmez; yalnız açan öğretmen görür.
import { fmt } from '@/lib/analiz'
import type { DersSatiri, OgretmenDegerlendirme } from '@/lib/ogretmenDegerlendirme'
import okulLogo from '@/assets/okul-logo.jpg'
import { KURUM } from '@/lib/kurum'

const YUKARI = '#1f5f5b'
const ASAGI = '#b5541a'
const SOLUK = '#56636a'

function Fark({ v, birim = 'net' }: { v: number | null; birim?: string }) {
  if (v == null) return <span style={{ color: SOLUK }}>—</span>
  if (Math.abs(v) < 0.005) return <span style={{ color: SOLUK }}>aynı</span>
  return (
    <span style={{ color: v > 0 ? YUKARI : ASAGI, fontWeight: 600 }}>
      {v > 0 ? '↑' : '↓'} {fmt(Math.abs(v), 2)}
      {birim ? ` ${birim}` : ''}
    </span>
  )
}

function DersTablosu({ satirlar, sinifVar }: { satirlar: DersSatiri[]; sinifVar: boolean }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Ders</th>
          <th className="pnum">D</th>
          <th className="pnum">Y</th>
          <th className="pnum">B</th>
          <th className="pnum">Net</th>
          <th className="pnum">Değişim</th>
          {sinifVar && <th className="pnum">Sınıf ort.</th>}
          <th>Kısa yorum</th>
        </tr>
      </thead>
      <tbody>
        {satirlar.map((r) => (
          <tr key={r.code}>
            <td>{r.ad}</td>
            <td className="pnum">{r.d}</td>
            <td className="pnum">{r.y}</td>
            <td className="pnum">{r.b}</td>
            <td className="pnum">
              <b>{fmt(r.net, 2)}</b>
            </td>
            <td className="pnum">
              <Fark v={r.fark} birim="" />
            </td>
            {sinifVar && <td className="pnum">{r.sinifOrt == null ? '—' : fmt(r.sinifOrt, 2)}</td>}
            <td style={{ fontSize: 12.5 }}>{r.yorum}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function OgretmenIlkSayfa({ o, ad, sinif, tarih, brans }: { o: OgretmenDegerlendirme; ad: string; sinif: string; tarih: string; brans: string | null }) {
  const sinifVar = o.sinifOrt != null
  const kutular: [string, React.ReactNode, React.ReactNode][] = [
    ['Toplam net', <b key="n">{fmt(o.net, 2)}</b>, o.onceki == null ? <span key="i">İlk deneme</span> : <Fark key="f" v={o.fark} />],
    ['Önceki deneme', <b key="o">{o.onceki == null ? '—' : fmt(o.onceki, 2)}</b>, <span key="s">{o.denemeSayisi}. denemesi</span>],
    ['Kendi ortalaması', <b key="k">{o.kendiOrt == null ? '—' : fmt(o.kendiOrt, 2)}</b>, <span key="a">önceki denemeler</span>],
    ...(sinifVar
      ? ([['Sınıf ortalaması', <b key="so">{fmt(o.sinifOrt!, 2)}</b>, <Fark key="sf" v={o.sinifFark} />]] as [string, React.ReactNode, React.ReactNode][])
      : []),
  ]
  return (
    <article className="paper ogr-ilk" data-testid="ogretmen-ilk-sayfa" aria-label="Öğretmene özel ilk sayfa">
      <div className="rh">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <img src={okulLogo} alt={`${KURUM.ad} logosu`} width={44} height={44} style={{ borderRadius: '50%' }} />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 600, lineHeight: 1.2 }}>{KURUM.ad}</div>
            <div style={{ color: SOLUK, fontSize: 13 }}>Öğretmen değerlendirme raporu · yalnız öğretmen içindir</div>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12.5, color: SOLUK }}>
          {o.deneme}
          <br />
          <b style={{ color: '#1b2a2f' }}>{tarih}</b>
        </div>
      </div>
      <h2 className="ogr-ilk-ad">
        {ad} <span>· {sinif}</span>
      </h2>
      <div className="ogr-ilk-kutular">
        {kutular.map(([k, v, alt]) => (
          <div key={k}>
            <span>{k}</span>
            {v}
            <small>{alt}</small>
          </div>
        ))}
      </div>
      {sinifVar && (
        <p className="ogr-ilk-not">Sınıf ortalaması bu denemeye giren {o.giren} öğrenciden hesaplandı; veli ve öğrenci ekranlarında gösterilmez.</p>
      )}

      <div className="sec">
        <h3>Denemenin genel yorumu</h3>
        {o.genel.map((c, i) => (
          <p className="tx" key={i} style={{ marginBottom: 6 }}>
            {c}
          </p>
        ))}
      </div>

      {o.brans ? (
        <div className="sec ogr-brans" data-testid="brans-bolumu">
          <h3>Senin dersin: {o.brans.ad}</h3>
          <DersTablosu satirlar={o.brans.satirlar} sinifVar={sinifVar} />
          {o.brans.seri.length > 1 && (
            <table style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Son denemeler</th>
                  {o.brans.seri.map((x, i) => (
                    <th key={i} className="pnum">
                      {x.deneme}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Öğrencinin neti</td>
                  {o.brans.seri.map((x, i) => (
                    <td key={i} className="pnum">
                      {x.net == null ? '—' : fmt(x.net, 2)}
                    </td>
                  ))}
                </tr>
                {sinifVar && (
                  <tr>
                    <td>Sınıf ortalaması</td>
                    {o.brans.seri.map((x, i) => (
                      <td key={i} className="pnum">
                        {x.sinifOrt == null ? '—' : fmt(x.sinifOrt, 2)}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          )}
          <h4>Ayrıntılı değerlendirme</h4>
          <ul className="ogr-ilk-liste">
            {o.brans.yorumlar.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          {o.brans.yanlisKonular.length > 0 && (
            <>
              <h4>Bu denemede yanlış yaptığı konular</h4>
              <ul className="ogr-ilk-liste">
                {o.brans.yanlisKonular.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </>
          )}
          {o.brans.tekrarKonular.length > 0 && (
            <>
              <h4>Tekrar eden konular</h4>
              <ul className="ogr-ilk-liste">
                {o.brans.tekrarKonular.map((k) => (
                  <li key={k.konu}>
                    {k.konu} <span style={{ color: SOLUK }}>· {k.denemeler.join(', ')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {o.brans.konuNotu && <p className="tx">{o.brans.konuNotu}</p>}
          {o.brans.oneriler.length > 0 && (
            <>
              <h4>Derste neler yapılabilir?</h4>
              <ul className="ogr-ilk-liste">
                {o.brans.oneriler.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        brans && o.bransNotu && <p className="tx ogr-ilk-not">{o.bransNotu}</p>
      )}

      <div className="sec">
        <h3>Ders ders durum</h3>
        <DersTablosu satirlar={o.dersler} sinifVar={sinifVar} />
      </div>

      <div className="sec">
        <h3>Öğretmene öneriler</h3>
        <ul className="ogr-ilk-liste">
          {o.oneriler.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      </div>
      <p className="ogr-ilk-not">
        Bu sayfa kayıtlı deneme sonuçlarından kurallarla hazırlanır; kaydedilmez, veliye ya da öğrenciye gönderilmez. Sonraki sayfalar veli raporundaki
        ayrıntıların aynısıdır.
      </p>
    </article>
  )
}
