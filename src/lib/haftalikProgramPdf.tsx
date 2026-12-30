// Haftalık çalışma programı PDF'i (A4 yatay): günler sütun, dersler satır; her işin işaret kutusu, altta elle doldurulacak satırlar.
// Rehber notu ve teknik terim yazılmaz. Yalnız "PDF"e basılınca yüklenir.
import { Document, Font, Image, Page, Text, View, pdf } from '@react-pdf/renderer'
import regular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import semi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import logo from '@/assets/okul-logo.jpg?url'
import { dersRengi } from './dersProgramiCizim'
import { GUN, isoDow, trD } from './format'
import { bolunmez, dersSatirlari, gunleri, haftaAdi, KITAP, renkDersi, type HaftalikProgram } from './haftalikProgram'
import { yaziTipiAilesi } from './pdfFont'

const yeniAile = yaziTipiAilesi('HpPlex', [{ src: regular }, { src: semi, fontWeight: 600 }])
Font.registerHyphenationCallback((w) => [w])

const C = { ink: '#1b2a2f', muted: '#56636a', primary: '#1f5f5b', bos: '#faf8f3', paper: '#f6f3ec' }
const EN = 842 - 48
const YUKSEK = 595 - 40 - 50 - 40 - 26 - 34 - 34 // başlık, gün satırı, soru satırı, alt çizgiler ve boşluklar düşülmüş alan
const ETIKET = 64
const ARA = 4

type P = { okul: string; ad: string; p: HaftalikProgram }
const satirSayisi = (s: string, punto: number, en: number) => {
  // Kelime kelime sarma tahmini (Plex ortalama harf genişliği ≈ 0,54 punto)
  let n = 1, dolu = 0
  for (const k of s.split(' ')) {
    const w = (k.length + 1) * punto * 0.54
    if (dolu && dolu + w > en) (n++, (dolu = 0))
    dolu += w
  }
  return n
}

function Doc({ okul, ad, p, aile }: P & { aile: string }) {
  const gunler = gunleri(p)
  const en = (EN - ETIKET - ARA * gunler.length) / gunler.length
  const dersler = dersSatirlari(p.isler)
  const isYuk = (x: P['p']['isler'][number], o: number) =>
    10 + satirSayisi(x.konu, 9 * o, en - 26) * 9 * o * 1.22 + [x.kaynak, x.aciklama].reduce((a, t) => a + (t ? 2 + satirSayisi(t, 7.8 * o, en - 13) * 7.8 * o * 1.3 : 0), 0)
  const satirYuk = (ders: string, o: number) =>
    Math.max(28, ...gunler.map((g) => p.isler.filter((x) => x.ders === ders && x.gun === g).reduce((a, x) => a + isYuk(x, o) + 3, -3)))
  // İçerik tek sayfaya sığana kadar yazı küçülür; yine sığmazsa satırlar bölünmeden ikinci sayfaya geçer
  let olcek = 1.05
  const toplam = (o: number) => dersler.reduce((a, d) => a + satirYuk(d, o) + ARA, 0)
  while (olcek > 0.72 && toplam(olcek) > YUKSEK) olcek -= 0.03
  const artan = Math.max(0, YUKSEK - toplam(olcek)) / Math.max(1, dersler.filter((d) => d !== KITAP).length)
  const cizgi = (baslik: string, w: string) => (
    <View style={{ width: w, flexDirection: 'row', alignItems: 'flex-end' }}>
      <Text style={{ fontSize: 9, fontWeight: 600, marginRight: 6 }}>{baslik}</Text>
      <View style={{ flexGrow: 1, borderBottomWidth: 1, borderBottomColor: '#8a8f88', height: 14 }} />
    </View>
  )
  return (
    <Document title={`${ad} · Haftalık çalışma programı`} author={okul} language="tr">
      <Page size="A4" orientation="landscape" style={{ fontFamily: aile, color: C.ink, paddingHorizontal: 24, paddingVertical: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 44, marginBottom: 8 }}>
          <Image src={logo} style={{ width: 42, height: 42, borderRadius: 21, marginRight: 12 }} />
          <View style={{ flexGrow: 1, flexBasis: 0 }}>
            <Text style={{ fontSize: 8.5, fontWeight: 600, letterSpacing: 0.9, color: C.muted }}>HAFTALIK ÇALIŞMA PROGRAMI</Text>
            <Text style={{ fontSize: 21, fontWeight: 600, marginTop: 1 }}>{ad}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 15, fontWeight: 600, color: C.primary }}>{haftaAdi(p)}</Text>
            <Text style={{ fontSize: 9, color: C.muted, marginTop: 2 }}>{okul} · Rehberlik</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginBottom: ARA }} fixed>
          <View style={{ width: ETIKET }} />
          {gunler.map((g) => (
            <View key={g} style={{ width: en, marginLeft: ARA, height: 34, borderRadius: 7, backgroundColor: isoDow(g) > 5 ? C.primary : C.ink, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7 }}>
              <Text style={{ fontSize: 17, fontWeight: 600, color: C.paper, marginRight: 6 }}>{String(Number(g.slice(8)))}</Text>
              <View>
                <Text style={{ fontSize: 7.5, color: C.paper }}>{trD(g).split(' ')[1]}</Text>
                <Text style={{ fontSize: gunler.length > 8 ? 7 : 9, fontWeight: 600, color: C.paper }}>{GUN[isoDow(g)]}</Text>
              </View>
            </View>
          ))}
        </View>
        {dersler.map((ders) => {
          const r = dersRengi(renkDersi(ders))
          const yuk = satirYuk(ders, olcek) + (ders === KITAP ? 0 : Math.min(artan, 26))
          return (
            <View key={ders} wrap={false} style={{ flexDirection: 'row', marginBottom: ARA, minHeight: yuk }}>
              <View style={{ width: ETIKET, borderRadius: 7, backgroundColor: r.vurgu, justifyContent: 'center', paddingHorizontal: 6 }}>
                <Text style={{ fontSize: 9, fontWeight: 600, color: '#ffffff' }}>{ders === 'İnkılap-Sosyal' ? 'İnkılap- Sosyal' : ders}</Text>
              </View>
              {gunler.map((g) => {
                const l = p.isler.filter((x) => x.ders === ders && x.gun === g)
                if (!l.length) return <View key={g} style={{ width: en, marginLeft: ARA, borderRadius: 7, backgroundColor: C.bos }} />
                return (
                  <View key={g} style={{ width: en, marginLeft: ARA }}>
                    {l.map((x, i) => (
                      <View key={x.id} style={{ flexGrow: 1, marginTop: i ? 3 : 0, borderRadius: 7, backgroundColor: r.zemin, paddingVertical: 5, paddingLeft: 7, paddingRight: 6, justifyContent: ders === KITAP ? 'center' : 'flex-start' }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 9 * olcek, fontWeight: 600, lineHeight: 1.22, color: r.metin, width: en - 27 }}>{x.konu}</Text>
                          <View style={{ width: 11, height: 11, borderWidth: 1.2, borderColor: r.vurgu, borderRadius: 3, backgroundColor: '#ffffff' }} />
                        </View>
                        {[x.kaynak, x.aciklama].map((t, n) => t && <Text key={n} style={{ fontSize: 7.8 * olcek, lineHeight: 1.3, color: r.metin, marginTop: 2 }}>{bolunmez(t).replace(/\u2060/g, '')}</Text>)}
                      </View>
                    ))}
                  </View>
                )
              })}
            </View>
          )
        })}
        <View wrap={false}>
          <View style={{ flexDirection: 'row', height: 26 }}>
            <View style={{ width: ETIKET, borderRadius: 7, backgroundColor: '#ece6d9', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ fontSize: 8.5, fontWeight: 600 }}>Çözdüğüm soru</Text>
            </View>
            {gunler.map((g) => <View key={g} style={{ width: en, marginLeft: ARA, borderWidth: 1, borderStyle: 'dashed', borderColor: '#b9b3a4', borderRadius: 7 }} />)}
          </View>
          {p.aciklama && <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 7 }}>Not: {p.aciklama}</Text>}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 9 }}>
            {cizgi('Okuduğum kitap', '39%')}
            {cizgi('Bu haftaki kitap hedefim', '29%')}
            {cizgi('Haftanın toplam sorusu', '27%')}
          </View>
        </View>
      </Page>
    </Document>
  )
}

export const haftalikProgramPdf = (d: P): Promise<Blob> => pdf(<Doc {...d} aile={yeniAile()} />).toBlob()
