// Öğretmen Analizi: dikey A4, iki sayfa (kalabalık sınıfta tablo başlığı tekrarlanarak sonraki sayfaya geçer).
// Yalnız "Öğretmen Analizi"ne basılınca yüklenir. İçerik: lib/ogretmenAnalizi.ts
import { Circle, Document, Font, Image, Page, Polyline, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer'
import logo from '@/assets/okul-logo.jpg?url'
import regular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import semi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import { fmt } from './analiz'
import { eksi, konuAzalt, type OgretmenAnalizi } from './ogretmenAnalizi'
import { yaziTipiAilesi } from './pdfFont'

const aile = yaziTipiAilesi('OgretmenPlex', [{ src: regular }, { src: semi, fontWeight: 600 }])
Font.registerHyphenationCallback((w) => [w])

const C = { ink: '#1b2a2f', soluk: '#5b6669', cizgi: '#e3ddd0', yesil: '#1f5c59', vurgu: '#c8922b', zemin: '#f6f3eb', arti: '#1f7a4d', eksi: '#b03a2e' }
const KENAR = 42
const GEN = 595.28 - KENAR * 2
const s = StyleSheet.create({
  // Satır yüksekliği metinlerde verilir: sayfada verilince "bottom" ile konan sabit altbilgi çizilmiyor
  sayfa: { paddingTop: 32, paddingBottom: 48, paddingHorizontal: KENAR, fontSize: 11, color: C.ink },
  ust: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, marginBottom: 14, borderBottomWidth: 1.5, borderBottomColor: C.yesil },
  h1: { fontSize: 18, fontWeight: 600, color: C.yesil },
  not: { fontSize: 9.5, color: C.soluk, lineHeight: 1.35 },
  h2: { fontSize: 13, fontWeight: 600, color: C.yesil, marginBottom: 6 },
  baslik: { fontSize: 10, fontWeight: 600, color: C.soluk },
  satir: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.75, borderBottomColor: C.cizgi },
  alt: { position: 'absolute', bottom: 24, left: KENAR, right: KENAR, flexDirection: 'row', justifyContent: 'space-between', fontSize: 9, color: C.soluk },
})
const K = { sira: 28, ort: 46, son: 64, katilim: 46, seyir: 80, zayif: 106 }
const sag = { textAlign: 'right' as const }

function Seyir({ v, w = 64, h = 14 }: { v: (number | null)[]; w?: number; h?: number }) {
  const p = v.flatMap((n, i) => (n === null ? [] : [{ i, n }]))
  if (!p.length) return <Text style={s.not}>—</Text>
  const lo = Math.min(...p.map((x) => x.n))
  const ara = Math.max(1, Math.max(...p.map((x) => x.n)) - lo)
  const xy = p.map((x) => [3 + (x.i / Math.max(1, v.length - 1)) * (w - 6), h - 3 - ((x.n - lo) / ara) * (h - 6)] as const)
  const [sx, sy] = xy.at(-1)!
  const girdi = v.at(-1) !== null
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {xy.length > 1 && <Polyline points={xy.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')} fill="none" stroke="#7fa3a0" strokeWidth={1.1} />}
      <Circle cx={sx} cy={sy} r={2} fill={girdi ? C.yesil : '#ffffff'} stroke={C.yesil} strokeWidth={0.9} />
    </Svg>
  )
}

function Grafik({ v }: { v: OgretmenAnalizi['seyir'] }) {
  const H = 54
  const adim = GEN / Math.max(1, v.length)
  const lo = Math.min(...v.map((x) => x.net))
  const ara = Math.max(5, Math.max(...v.map((x) => x.net)) - lo)
  const xy = v.map((x, i) => ({ ...x, x: adim * (i + 0.5), y: 18 + (H - 24) * (1 - (x.net - lo) / ara) }))
  return (
    <View style={{ height: H + 28 }}>
      <Svg width={GEN} height={H} viewBox={`0 0 ${GEN} ${H}`} style={{ position: 'absolute', top: 0, left: 0 }}>
        {xy.length > 1 && <Polyline points={xy.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none" stroke={C.yesil} strokeWidth={1.6} />}
        {xy.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={i === xy.length - 1 ? 3.4 : 2.6} fill={i === xy.length - 1 ? C.vurgu : C.yesil} />
        ))}
      </Svg>
      {xy.map((p, i) => (
        <Text key={`n${i}`} style={{ position: 'absolute', top: p.y - 17, left: p.x - 25, width: 50, textAlign: 'center', fontSize: 10, fontWeight: 600 }}>
          {fmt(p.net)}
        </Text>
      ))}
      <View style={{ position: 'absolute', top: H + 2, left: 0, width: GEN, flexDirection: 'row', borderTopWidth: 0.75, borderTopColor: C.cizgi, paddingTop: 4 }}>
        {xy.map((p, i) => (
          <Text key={i} style={{ width: adim, paddingHorizontal: 2, textAlign: 'center', fontSize: 9, color: C.soluk, maxLines: 2, textOverflow: 'ellipsis' }}>
            {p.ad}
          </Text>
        ))}
      </View>
    </View>
  )
}

function Belge({ d, f, ikinci }: { d: OgretmenAnalizi; f: string; ikinci: (sayfa: number) => void }) {
  const baslik = `${d.sinif} sınıf analizi${d.ders ? ` · ${d.ders}` : ''}`
  // Az öğrencide ferah satır; kalabalıkta satır daralır ama yazı 11 punto kalır
  const pay = Math.max(2.5, Math.min(5.5, (370 / Math.max(1, d.ogrenciler.length) - 14.5) / 2))
  const ust = (
    <View style={s.ust} fixed>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {d.logo && <Image src={logo} style={{ width: 38, height: 38, marginRight: 10, objectFit: 'contain' }} />}
        <View>
          <Text style={s.h1}>{baslik}</Text>
          <Text style={{ fontSize: 10, color: C.soluk, marginTop: 2 }}>{d.okul}</Text>
        </View>
      </View>
      <View style={{ maxWidth: 230, alignItems: 'flex-end' }}>
        <Text style={[s.not, sag]}>{d.tarih}</Text>
        <Text style={[s.not, sag]}>Son deneme: {d.sonDeneme}</Text>
      </View>
    </View>
  )
  const alt = (
    <View style={s.alt} fixed>
      <Text>Öğretmenler içindir. Öğrenci bilgisi içerir, veliyle paylaşılmaz.</Text>
      <Text render={({ pageNumber, totalPages }) => `${d.sinif} · ${pageNumber}/${totalPages}`} />
    </View>
  )
  return (
    <Document title={baslik} author={d.okul}>
      <Page size="A4" style={[s.sayfa, { fontFamily: f }]}>
        {ust}
        <Text style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.25 }}>{d.sonuc}</Text>
        {!!d.aciklama && <Text style={{ fontSize: 11.5, color: '#3c494d', lineHeight: 1.4, marginTop: 4 }}>{d.aciklama}</Text>}
        <View style={{ flexDirection: 'row', backgroundColor: C.zemin, borderRadius: 8, paddingVertical: 11, marginTop: 14, marginBottom: 18 }}>
          {d.gostergeler.map((g, i) => (
            <View key={i} style={{ width: '25%', paddingHorizontal: 13, borderLeftWidth: i ? 0.75 : 0, borderLeftColor: '#d8d2c2' }}>
              <Text style={{ fontSize: 18, fontWeight: 600 }}>{g.deger}</Text>
              <Text style={[s.not, { marginTop: 2, lineHeight: 1.25 }]}>{g.ad}</Text>
            </View>
          ))}
        </View>
        <Text style={s.h2}>Ortalama nete göre sıralama</Text>
        <View>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#a9b8b6', paddingBottom: 4 }} fixed>
            <Text style={[s.baslik, { width: K.sira }]}>Sıra</Text>
            <Text style={[s.baslik, { flex: 1 }]}>Öğrenci</Text>
            <Text style={[s.baslik, sag, { width: K.ort }]}>Ort. net</Text>
            <Text style={[s.baslik, sag, { width: K.son }]}>Son deneme</Text>
            <Text style={[s.baslik, sag, { width: K.katilim }]}>Katılım</Text>
            <Text style={[s.baslik, { width: K.seyir, paddingLeft: 16 }]}>Net seyri</Text>
            <Text style={[s.baslik, { width: K.zayif, paddingLeft: 8 }]}>{d.ders ? 'Son net / soru' : 'Zayıf ders'}</Text>
          </View>
          {d.ogrenciler.map((o, i) => (
            <View key={i} style={[s.satir, { paddingVertical: pay }]} wrap={false}>
              <Text style={{ width: K.sira, fontWeight: 600, color: C.yesil }}>{o.sira}</Text>
              <Text style={{ flex: 1 }}>{o.ad}</Text>
              <Text style={[sag, { width: K.ort, fontWeight: 600 }]}>{o.ort}</Text>
              <Text style={[sag, { width: K.son, color: o.son === null ? C.soluk : C.ink }]}>{o.son ?? 'girmedi'}</Text>
              <Text style={[sag, { width: K.katilim, color: o.tam ? C.soluk : C.ink }]}>{o.katilim}</Text>
              <View style={{ width: K.seyir, paddingLeft: 16 }}>
                <Seyir v={o.seyir} />
              </View>
              <Text style={{ width: K.zayif, paddingLeft: 8 }}>
                {!o.zayif ? '—' : d.ders ? `%${o.zayif.pct}` : `${o.zayif.ad} `}
                {!!o.zayif && !d.ders && <Text style={{ color: C.soluk }}>%{o.zayif.pct}</Text>}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[s.not, { marginTop: 7 }]}>
          Ortalama, öğrencinin girdiği denemelerden hesaplanır. Net seyrinde içi boş nokta son denemeye girmediğini gösterir; çizgi her öğrencinin kendi
          ölçeğindedir.{d.ders ? '' : ' Zayıf ders, öğrencinin girdiği son denemedendir.'}
        </Text>
        {alt}
      </Page>

      <Page size="A4" style={[s.sayfa, { fontFamily: f }]}>
        {ust}
        <Text style={s.h2}>Sınıfın net ortalaması{d.seyirKisaldi ? ` (son ${d.seyir.length} deneme)` : ''}</Text>
        {d.seyir.length > 0 && <Grafik v={d.seyir} />}
        {d.dersler.length > 0 && (
          <View style={{ marginTop: 11 }} wrap={false}>
            <Text style={s.h2}>Son denemede öne çıkan ders değişimleri</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {d.dersler.map((x) => (
                <Text key={x.ad} style={{ marginRight: 20, marginBottom: 3 }}>
                  {x.ad} <Text style={{ fontSize: 12, fontWeight: 600, color: x.fark > 0 ? C.arti : C.eksi }}>{eksi(x.fark)}</Text>
                </Text>
              ))}
            </View>
            <Text style={s.not}>Denemelerin zorluğu ve giren öğrenciler farklı olduğundan değişimler yaklaşık okunmalıdır.</Text>
          </View>
        )}
        {d.konular.length > 0 && (
          <View style={{ marginTop: 11 }}>
            {d.konular.map((g, n) => (
              <View key={g.ders} wrap={false}>
              {n === 0 && <Text style={s.h2}>Branşlara göre tekrar edilecek konular</Text>}
              <View style={{ flexDirection: 'row', borderTopWidth: 0.75, borderTopColor: C.cizgi, paddingVertical: 3 }}>
                <Text style={{ width: 90, fontWeight: 600, paddingTop: 1.5, paddingRight: 6 }}>{g.ders}</Text>
                <View style={{ flex: 1 }}>
                  {g.satirlar.map((k, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 1.5 }}>
                      <Text style={{ flex: 1, paddingRight: 10, maxLines: 3, textOverflow: 'ellipsis' }}>
                        {k.ad}
                        {!!k.kod && <Text style={{ fontSize: 9, color: C.soluk }}> {k.kod}</Text>}
                      </Text>
                      <View style={{ width: 52, height: 6, borderRadius: 3, backgroundColor: '#ece6d8' }}>
                        <View style={{ width: `${(k.yanlis / k.toplam) * 100}%`, height: 6, borderRadius: 3, backgroundColor: C.vurgu }} />
                      </View>
                      <Text style={[sag, { width: 38 }]}>
                        {k.yanlis}/{k.toplam}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
              </View>
            ))}
            <Text style={[s.not, { marginTop: 3 }]}>{d.konuNotu}</Text>
          </View>
        )}
        {d.takip.length > 0 && (
          <View style={{ marginTop: 11 }}>
            {d.takip.map((t, i) => (
              <View key={t.ad} wrap={false}>
                {i === 0 && <Text style={s.h2}>Öğrenci takibi</Text>}
                <View style={{ flexDirection: 'row', borderTopWidth: 0.75, borderTopColor: C.cizgi, paddingVertical: 4 }}>
                  <Text style={{ width: 172, fontWeight: 600, paddingRight: 8 }}>{t.ad}</Text>
                  <Text style={{ flex: 1 }}>{t.kisiler}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        {/* Bu bölümün kaç sayfa tuttuğunu öğrenmek için; görünmez */}
        <Text style={{ position: 'absolute', top: 0, left: 0, fontSize: 1 }} render={({ subPageTotalPages }) => (ikinci(subPageTotalPages ?? 1), '')} />
        {alt}
      </Page>
    </Document>
  )
}

/** İkinci bölüm tek sayfaya sığmazsa en az yaygın konular çıkarılır (en az 6 konu kalır); yazı küçültülmez. */
export async function ogretmenAnaliziPdfBlob(d: OgretmenAnalizi): Promise<Blob> {
  const f = aile()
  const toplam = d.konular.reduce((n, g) => n + g.satirlar.length, 0)
  let blob: Blob
  let n = toplam
  for (;;) {
    let sayfa = 1
    blob = await pdf(<Belge d={{ ...d, konular: konuAzalt(d.konular, n) }} f={f} ikinci={(x) => (sayfa = Math.max(sayfa, x))} />).toBlob()
    if (sayfa === 1 || n <= 6) return blob
    n--
  }
}
