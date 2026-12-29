// Rapor PDF'i (istemci tarafı, @react-pdf/renderer): metin seçilebilir, Türkçe karakterler gömülü IBM Plex ile.
// Yapı: docs/veli-raporu-kurallari.md §18. Bu modül yalnız "PDF indir"e basılınca yüklenir.
import { createContext, useContext, type ComponentProps, type ReactElement } from 'react'
import { Circle, Document, Font, Image, Page, Path, Rect, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer'
import logo from '@/assets/okul-logo.jpg?url'
import sansRegular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import sansSemi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import monoMedium from '@ibm/plex-mono/fonts/complete/woff/IBMPlexMono-Medium.woff?url'
import type { RaporOzet, RaporYuzdelik, YolHaritasi } from './rapor'
import { ilkYuzde, siraMetni, yuzdeYaz, type Derece, type Dilim } from './yuzdelik'
import type { GelisimDosyasi } from './gelisimDosyasi'
import { durumMetni, eksen, netYaz, parcalar, takipRengi, type TakipDersi } from './bransTakip'
import type { DersSatiri, OgretmenDegerlendirme } from './ogretmenDegerlendirme'
import { yaziTipiAilesi } from './pdfFont'
import { KURUM } from './kurum'
import { trDM } from './format'

// Her belge yazı tiplerini yeni aile adlarıyla kaydeder (bkz. pdfFont.ts); adlar bağlamla sayfalara ve sayı hücrelerine iner.
const sansAile = yaziTipiAilesi('Plex', [{ src: sansRegular }, { src: sansSemi, fontWeight: 600 }])
const monoAile = yaziTipiAilesi('PlexMono', [{ src: monoMedium }])
const Aileler = createContext({ sans: '', mono: '' })
const uret = (belge: ReactElement): Promise<Blob> =>
  pdf(<Aileler.Provider value={{ sans: sansAile(), mono: monoAile() }}>{belge}</Aileler.Provider>).toBlob()
Font.registerHyphenationCallback((w) => [w]) // Türkçe kelimeleri bölme

const C = { ink: '#1b2a2f', muted: '#56636a', line: '#e3ddd0', paper: '#f6f3ec', primary: '#1f5f5b', signal: '#b5541a', hl: '#c9962e' }
const s = StyleSheet.create({
  page: { padding: 36, fontSize: 10, color: C.ink, lineHeight: 1.5 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8 },
  // Başlığın altındaki iki renkli şerit (altın + ana renk)
  serit: { flexDirection: 'row', height: 3, marginBottom: 12 },
  brand: { fontSize: 15, fontWeight: 600, color: C.primary, lineHeight: 1.3 },
  // Okul logosu olduğu gibi (oranı korunur, üzerine renk/çerçeve konmaz)
  logo: { width: 36, height: 36, marginRight: 9, objectFit: 'contain' },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  sub: { fontSize: 9, color: C.muted },
  info: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  infoCell: { width: '33.33%', padding: 3 },
  infoBox: { backgroundColor: C.paper, borderRadius: 7, paddingVertical: 6, paddingHorizontal: 8 },
  infoK: { fontSize: 7.5, color: C.muted, letterSpacing: 0.3 },
  infoV: { fontSize: 11, fontWeight: 600 },
  h3: { fontSize: 9, fontWeight: 600, color: C.primary, letterSpacing: 0.8, marginTop: 11, marginBottom: 5, borderLeftWidth: 2.5, borderLeftColor: C.hl, paddingLeft: 5, lineHeight: 1.25 },
  p: { fontSize: 10, marginBottom: 4 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: C.line, paddingVertical: 3 },
  trHead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.ink, paddingVertical: 3 },
  zebra: { backgroundColor: '#faf8f3' },
  th: { fontSize: 8, color: C.muted, fontWeight: 600 },
  num: { fontSize: 9.5, textAlign: 'right' },
  li: { flexDirection: 'row', marginBottom: 3 },
  kutu: { borderWidth: 0.6, borderColor: C.line, borderRadius: 7, paddingVertical: 6, paddingHorizontal: 9, marginBottom: 4 },
  // Alt bilgi "top" ile konur: satır yüksekliği verilmiş sayfada "bottom" ile konan sabit öğe @react-pdf'te hiç çizilmiyor
  // (A4 dikey 842pt, yatay 595pt; içerik alanının hemen altında başlar).
  foot: { position: 'absolute', top: 808, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: C.muted, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 6 },
})

/** Sayfa: belgenin sans ailesini taşır; alt öğeler devralır. */
function Sayfa({ style, ...p }: ComponentProps<typeof Page>) {
  const { sans } = useContext(Aileler)
  return <Page {...p} style={[...(Array.isArray(style) ? style : style ? [style] : []), { fontFamily: sans }]} />
}
/** Sayı hücresi stili (mono aile). */
function useNum() {
  const { mono } = useContext(Aileler)
  return { ...s.num, fontFamily: mono }
}
/** Başlık altı şeridi: soldan altın, kalan ana renk */
const Serit = () => (
  <View style={s.serit}>
    <View style={{ width: '28%', backgroundColor: C.hl }} />
    <View style={{ flex: 1, backgroundColor: C.primary }} />
  </View>
)
const sayfaNo = ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `Sayfa ${pageNumber} / ${totalPages}`
/** "14,33" → 14.33; okunamazsa null */
const sayi = (t: string) => {
  const n = Number(String(t).replace(',', '.'))
  return Number.isFinite(n) && String(t).trim() !== '' ? n : null
}

export interface PdfSubjectRow {
  ad: string
  d: string
  y: string
  b: string
  net: string
  prev: string
  trend: 'up' | 'down' | null
}
export interface PdfCommon {
  kind: 'veli' | 'ogretmen'
  student: string
  className: string
  exam: string
  date: string
  score: string
  totalNet: string
  /** Bilgi kutuları: Türkiye / il yüzdelik dilimi ve sırası (belgede varsa) */
  yuzdelik?: [string, string][]
  reportDate: string
  subjects: PdfSubjectRow[]
  /** eksik: başlık yayınevi kaynağında yarım; veli PDF'inde tek tek yazılmaz */
  weaknesses?: { konu: string; kod: string; ders: string; source: 'official' | 'pdf'; type: string; eksik?: boolean }[]
  /** Okul ayarları (rapor.*): başlık, alt bilgi, imza satırı, logo */
  baslik?: string
  altBilgi?: string
  imza?: string
  logo?: boolean
}
export interface PdfVeli extends PdfCommon {
  kind: 'veli'
  genel: string
  guclu: string
  gelisim: string
  oneriler: string[]
  mentor: string
  rehber: string
  /** İlk sayfa: veliye "Bir Bakışta", öğrenciye "Öğrenci Sürümü"; tam rapor sonraki sayfadan başlar */
  ozet?: RaporOzet & { mod: 'veli' | 'ogrenci' }
  /** Öğretmenin kendi değerlendirme raporu: ilk sayfa öğretmene özel (kaydedilmez, gönderilmez); ayrıntılar veli raporuyla aynı */
  kendi?: { o: OgretmenDegerlendirme; brans: string | null }
}
export interface PdfOgretmen extends PdfCommon {
  kind: 'ogretmen'
  history: { exams: string[]; rows: { ad: string; nets: string[] }[]; totals: string[] }
  repeats: { konu: string; kod: string; ders: string; denemeler: string }[]
  repeatsNote: string
  tasks: { konu: string; son: string; ilerleme: string; durum: string }[]
  notes: { yazar: string; metin: string }[]
  toplanti: string
}

/** Bölüm başlığı: Türkçe büyük harf (i → İ). Stil ile büyütme Türkçe kuralını bilmez. */
// minPresenceAhead: başlığın altına sığacak yer yoksa başlık da sonraki sayfaya geçer (sayfa sonunda yalnız kalmaz).
const H = ({ children }: { children: string }) => (
  <Text style={s.h3} minPresenceAhead={60}>
    {children.toLocaleUpperCase('tr')}
  </Text>
)

function Table({ head, rows, widths, numFrom }: { head: string[]; rows: string[][]; widths: number[]; numFrom: number }) {
  const num = useNum()
  return (
    <View>
      <View style={s.trHead}>
        {head.map((h, i) => (
          <Text key={i} style={[s.th, { width: `${widths[i]}%`, textAlign: i >= numFrom ? 'right' : 'left' }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View style={i % 2 ? [s.tr, s.zebra] : s.tr} key={i} wrap={false}>
          {r.map((c, j) => (
            <Text key={j} style={[j >= numFrom ? num : { fontSize: 9.5 }, { width: `${widths[j]}%` }]}>
              {c}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

/** Ders performansı: D/Y/B/net, netin soru sayısına oranı çubukla, önceki net yön oku ve renkle (renk tek başına anlam taşımaz) */
function DersTablosu({ rows }: { rows: PdfSubjectRow[] }) {
  const num = useNum()
  const w = ['33%', '8%', '8%', '8%', '12%', '16%', '15%']
  return (
    <View>
      <View style={s.trHead}>
        {['Ders', 'D', 'Y', 'B', 'Net', '', 'Önceki'].map((h, i) => (
          <Text key={i} style={[s.th, { width: w[i], textAlign: i === 0 || i === 5 ? 'left' : 'right', paddingLeft: i === 5 ? 10 : 0 }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => {
        const soru = [r.d, r.y, r.b].map(sayi)
        const toplam = soru.every((x) => x !== null) ? (soru as number[]).reduce((a, b) => a + b, 0) : 0
        const net = sayi(r.net)
        const oran = toplam > 0 && net !== null ? Math.max(0, Math.min(1, net / toplam)) : null
        return (
          <View style={i % 2 ? [s.tr, s.zebra, { alignItems: 'center' }] : [s.tr, { alignItems: 'center' }]} key={i} wrap={false}>
            <Text style={{ width: w[0], fontSize: 9.5 }}>{r.ad}</Text>
            <Text style={[num, { width: w[1] }]}>{r.d}</Text>
            <Text style={[num, { width: w[2] }]}>{r.y}</Text>
            <Text style={[num, { width: w[3] }]}>{r.b}</Text>
            <Text style={[num, { width: w[4] }]}>{r.net}</Text>
            <View style={{ width: w[5], paddingLeft: 10 }}>
              {oran !== null && (
                <View style={{ height: 4.5, borderRadius: 2.25, backgroundColor: '#ece6d9' }}>
                  <View style={{ width: `${Math.round(oran * 100)}%`, height: 4.5, borderRadius: 2.25, backgroundColor: C.primary }} />
                </View>
              )}
            </View>
            <Text style={[num, { width: w[6], color: r.trend === 'up' ? C.primary : r.trend === 'down' ? C.signal : C.ink }]}>
              {`${r.prev}${r.trend === 'up' ? ' ↑' : r.trend === 'down' ? ' ↓' : ''}`}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

/** Yanlış çıkan hedefler. Veli PDF'inde başlığı yayınevi kaynağında yarım gelenler tek tek yazılmaz; sayısı not edilir. */
function Hedefler({ w, veli }: { w: NonNullable<PdfCommon['weaknesses']>; veli: boolean }) {
  return (
    <>
      {(['official', 'pdf'] as const).map((source) => {
        const tum = w.filter((x) => x.source === source)
        const rows = veli ? tum.filter((x) => !x.eksik) : tum
        const gizli = tum.length - rows.length
        const tur = (x: (typeof w)[number]) => (x.type === 'OGRENME_CIKTISI' ? 'Öğrenme çıktısı' : 'Kazanım')
        const ad = (x: (typeof w)[number]) => (x.eksik ? `${x.konu}… (başlık kaynakta yarım)` : x.konu)
        return tum.length ? (
          <View key={source}>
            <H>{source === 'pdf' ? 'Okulun PDF’den eklediği çalışma hedefleri' : 'Resmî programdaki çalışma hedefleri'}</H>
            {source === 'pdf' && <Text style={s.p}>Deneme PDF’sinden okul tarafından eklenen hedeflerdir; resmî program eşleşmesi değildir.</Text>}
            {rows.length > 0 && (
              <Table
                head={veli ? ['Ders', 'Hedef', 'Tür'] : ['Ders', 'Hedef', 'Tür', 'Kod']}
                rows={rows.map((x) => (veli ? [x.ders, ad(x), tur(x)] : [x.ders, ad(x), tur(x), x.kod]))}
                widths={veli ? [22, 58, 20] : [18, 47, 17, 18]}
                numFrom={5}
              />
            )}
            {gizli > 0 && (
              <Text style={[s.p, { fontSize: 8.5, color: C.muted, marginTop: 3 }]}>
                {gizli} hedefin başlığı yayınevinin kaynağında yarım geldiği için burada listelenmedi.
              </Text>
            )}
          </View>
        ) : null
      })}
    </>
  )
}

const OZ = StyleSheet.create({
  h2: { fontSize: 18, fontWeight: 600, lineHeight: 1.3 },
  kart: { backgroundColor: C.paper, borderRadius: 8, paddingVertical: 4.5, paddingHorizontal: 10, marginBottom: 4 },
  kartSol: { borderLeftWidth: 3, borderLeftColor: C.hl },
})
/** Ders çubukları: net / soru sayısı; yön oku ve renkle (renk tek başına anlam taşımaz) */
function OzetDersler({ o }: { o: RaporOzet }) {
  const num = useNum()
  return (
    <View>
      {o.dersler.map((d) => (
        <View key={d.ad} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }} wrap={false}>
          <Text style={{ width: 120, fontSize: 9.5 }}>{d.ad}</Text>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: '#ece6d9' }}>
            <View style={{ width: `${Math.round(Math.max(0, Math.min(1, d.net / (d.soru || 1))) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: C.primary }} />
          </View>
          <Text style={[num, { width: 64, color: d.trend === 'up' ? C.primary : d.trend === 'down' ? C.signal : C.ink }]}>
            {`${d.net.toFixed(2).replace('.', ',')}${d.trend === 'up' ? ' ↑' : d.trend === 'down' ? ' ↓' : ''}`}
          </Text>
        </View>
      ))}
    </View>
  )
}
/** Türkiye ve il yüzdeliği: eşit iki kutu */
function IkiKutu({ d }: { d: Derece }) {
  const k = (ad: string, x: Dilim | null, zemin: string, renk: string) => (
    <View style={{ flex: 1, paddingHorizontal: 2.5 }}>
      <View style={{ backgroundColor: zemin, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8 }}>
        <Text style={{ fontSize: 7.2, color: C.muted, letterSpacing: 0.3 }}>{`${ad} yüzdeliği`.toLocaleUpperCase('tr')}</Text>
        <Text style={{ fontSize: 16.5, fontWeight: 600, color: renk, lineHeight: 1.25 }}>{ilkYuzde(x)}</Text>
        <Text style={{ fontSize: 7.8 }}>{siraMetni(x) || ' '}</Text>
      </View>
    </View>
  )
  return (
    <View style={{ flexDirection: 'row', marginHorizontal: -2.5 }}>
      {k('Türkiye', d.tr, '#e9f2f6', '#2c5d76')}
      {k(KURUM.il, d.il, '#f4f0fa', '#5f4385')}
    </View>
  )
}
function YuzdeSerit({ y, ogr }: { y: RaporYuzdelik; ogr?: boolean }) {
  const v = (x: Dilim | null) => (x ? `ilk %${yuzdeYaz(x.y)}` : '—')
  return (
    <View wrap={false} style={{ marginTop: 7 }}>
      {y.liste.length > 1 && (
        <>
          <Text style={[s.th, { marginBottom: 3 }]}>{ogr ? 'SON DENEMELERİNDE YÜZDELİK DİLİM' : 'SON DENEMELERDE YÜZDELİK DİLİM'}</Text>
          <View style={{ flexDirection: 'row', marginHorizontal: -2.5 }}>
            {y.liste.map((x, i) => (
              <View key={i} style={{ flex: 1, paddingHorizontal: 2.5 }}>
                <View
                  style={{
                    borderWidth: i === y.liste.length - 1 ? 1 : 0.6,
                    borderColor: i === y.liste.length - 1 ? '#3d7590' : C.line,
                    borderRadius: 6,
                    paddingVertical: 3,
                    paddingHorizontal: 6,
                  }}
                >
                  <Text style={{ fontSize: 7.6, color: C.muted }}>{`${x.ad} · ${trDM(x.tarih)}`}</Text>
                  {([['Türkiye', x.d.tr], [KURUM.il, x.d.il]] as const).map(([ad, z]) => (
                    <View key={ad} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 8.4 }}>{ad}</Text>
                      <Text style={{ fontSize: 9.4, fontWeight: 600 }}>{v(z)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      <Text style={{ fontSize: 7.3, color: C.muted, marginTop: 2 }}>{y.not}</Text>
    </View>
  )
}
function OzetSayfa({ d }: { d: PdfVeli }) {
  const o = d.ozet!
  const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '')
  const fark =
    o.fark == null
      ? 'İlk deneme: bundan sonrakiler bu sonuçla karşılaştırılacak'
      : Math.abs(o.fark) < 0.05
        ? 'Önceki denemeyle aynı seviyede'
        : `${o.fark > 0 ? '↑' : '↓'} önceki denemeden ${n1(Math.abs(o.fark))} net ${o.fark > 0 ? 'fazla' : 'az'}`
  const ogr = o.mod === 'ogrenci'
  return (
    <Sayfa size="A4" style={s.page}>
      <View style={s.head}>
        <View style={s.brandRow}>
          {d.logo !== false && <Image src={logo} style={s.logo} />}
          <View>
            <Text style={s.brand}>{KURUM.ad}</Text>
            <Text style={s.sub}>{ogr ? 'Rehberlik & Mentörlük · Sonuç kartın' : 'Rehberlik & Mentörlük · Gelişim özeti'}</Text>
          </View>
        </View>
        <View>
          <Text style={[s.sub, { textAlign: 'right' }]}>Deneme tarihi</Text>
          <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.date}</Text>
        </View>
      </View>
      <Serit />
      {ogr ? (
        <>
          <Text style={OZ.h2}>{`Merhaba ${d.student.split(/\s+/)[0]}! İşte ${d.exam.split(" · ")[0]} sonucun`}</Text>
          <Text style={[s.sub, { marginBottom: 8 }]}>{o.yuzdelik ? `Türkiye ve ${KURUM.il} genelindeki yerin` : 'Bu denemedeki sonucun ve gelişimin'}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
            {o.rozetler.map((r) => (
              <View key={r.baslik} style={{ width: '33.33%', padding: 3 }}>
                <View style={[OZ.kart, { marginBottom: 0, minHeight: 46 }]}>
                  <Text style={{ fontWeight: 600, color: C.primary }}>{r.baslik}</Text>
                  <Text style={{ fontSize: 9 }}>{r.metin}</Text>
                </View>
              </View>
            ))}
          </View>
          {o.yuzdelik && (
            <>
              <H>Yüzdelik dilimin</H>
              <IkiKutu d={o.yuzdelik.son.d} />
              <YuzdeSerit y={o.yuzdelik} ogr />
            </>
          )}
          <H>Senin çizgin</H>
          <OzetDersler o={o} />
          <H>Sıradaki hedeflerin</H>
          {o.hedefler.map((h, i) => (
            <View key={i} style={[OZ.kart, OZ.kartSol]} wrap={false}>
              <Text style={{ fontWeight: 600 }}>{`Hedef ${i + 1} · ${h.baslik}`}</Text>
              <Text style={{ fontSize: 9.5 }}>{h.metin}</Text>
            </View>
          ))}
        </>
      ) : (
        <>
          <Text style={OZ.h2}>{`${d.student} · ${d.exam}`}</Text>
          <View style={{ flexDirection: 'row', marginTop: 8 }}>
            <View style={{ width: o.yuzdelik ? 218 : 150, marginRight: 14 }}>
            <View style={[OZ.kart, o.yuzdelik ? { marginBottom: 5, paddingVertical: 5 } : { marginBottom: 0 }]}>
              <Text style={s.infoK}>TOPLAM NET</Text>
              <Text style={{ fontSize: o.yuzdelik ? 23 : 30, fontWeight: 600, color: C.primary, lineHeight: 1.15 }}>{o.toplamNet}</Text>
              <Text style={{ fontSize: 8.5, color: o.fark != null && o.fark >= 0.05 ? C.primary : o.fark != null && o.fark <= -0.05 ? C.signal : C.muted }}>{fark}</Text>
              {o.rekor && <Text style={{ fontSize: 8.5, color: C.muted }}>{`Son ${Math.min(o.denemeSayisi, 5)} denemenin en yüksek sonucu`}</Text>}
            </View>
            {o.yuzdelik && <IkiKutu d={o.yuzdelik.son.d} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.th, { marginBottom: 4 }]}>DERSLER</Text>
              <OzetDersler o={o} />
            </View>
          </View>
          {o.yuzdelik && <YuzdeSerit y={o.yuzdelik} />}
          <H>Kısaca</H>
          <View style={[OZ.kart, { backgroundColor: '#eef4f7', borderLeftWidth: 3, borderLeftColor: '#3d7590' }]} wrap={false}>
            <Text style={{ fontSize: 9.8, lineHeight: 1.5 }}>{o.kisaca}</Text>
          </View>
          {o.oncelikler.length > 0 && (
            <>
              <H>{o.oncelikler.length === 3 ? 'Önümüzdeki 2 haftanın 3 önceliği' : 'Önümüzdeki 2 haftanın öncelikleri'}</H>
              {o.oncelikler.map((x, i) => (
                <View key={i} style={[OZ.kart, { flexDirection: 'row', backgroundColor: '#edf5f1', borderLeftWidth: 3, borderLeftColor: C.primary }]} wrap={false}>
                  <Text style={{ width: 16, fontWeight: 600, color: C.primary }}>{i + 1}</Text>
                  <Text style={{ flex: 1, fontSize: 9.5 }}>{x}</Text>
                </View>
              ))}
            </>
          )}
          <H>Evde yapabilecekleriniz</H>
          <View style={[OZ.kart, { backgroundColor: '#f4f0fa', borderLeftWidth: 3, borderLeftColor: '#7a5aa6' }]} wrap={false}>
            {o.evde.map((x, i) => (
              <View style={[s.li, { marginBottom: i === o.evde.length - 1 ? 0 : 2 }]} key={i}>
                <Text style={{ width: 12, color: '#7a5aa6' }}>•</Text>
                <Text style={{ flex: 1 }}>{x}</Text>
              </View>
            ))}
          </View>
          {d.mentor.trim() ? (
            <>
              <H>Mentör öğretmenimizden</H>
              <View style={[s.kutu, { borderLeftWidth: 3, borderLeftColor: C.hl, backgroundColor: '#fbf8f1', borderColor: '#efe4cc' }]}>
                <Text style={{ fontSize: 10 }}>{d.mentor}</Text>
              </View>
            </>
          ) : null}
        </>
      )}
      <Text style={[s.sub, { marginTop: o.yuzdelik ? 4 : 10 }]}>Ayrıntılı rapor sonraki sayfada devam ediyor.</Text>
      <View style={s.foot} fixed>
        <Text>{o.yuzdelik ? 'Yüzdelik dilim yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.' : 'Sonuçlar yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.'}</Text>
        <Text render={sayfaNo} />
      </View>
    </Sayfa>
  )
}

// ---------- Öğretmenin kendi değerlendirme raporu: ilk sayfa (ekrandaki OgretmenIlkSayfa ile aynı içerik) ----------
const n2p = (v: number) => v.toFixed(2).replace('.', ',')
const farkYazi = (v: number | null, bos = '—') => (v == null ? bos : Math.abs(v) < 0.005 ? 'aynı' : `${v > 0 ? '↑' : '↓'} ${n2p(Math.abs(v))} net`)
const farkRenk = (v: number | null) => (v == null || Math.abs(v) < 0.005 ? C.muted : v > 0 ? C.primary : C.signal)
const oranP = (v: number, q: number) => `${Math.round(Math.max(0, Math.min(1, v / (q || 1))) * 100)}%`
function OgDersler({ satirlar, sinifVar }: { satirlar: DersSatiri[]; sinifVar: boolean }) {
  const num = useNum()
  return (
    <View>
      {satirlar.map((d) => (
        <View key={d.code} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }} wrap={false}>
          <Text style={{ width: 120, fontSize: 9.5 }}>{d.ad}</Text>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: '#ece6d9', position: 'relative' }}>
            <View style={{ width: oranP(d.net, d.q), height: 6, borderRadius: 3, backgroundColor: C.primary }} />
            {sinifVar && d.sinifOrt != null && <View style={{ position: 'absolute', left: oranP(d.sinifOrt, d.q), top: -2, width: 1.5, height: 10, backgroundColor: C.hl }} />}
          </View>
          <Text style={[num, { width: 64, color: d.yon === 'yukselis' ? C.primary : d.yon === 'dusus' ? C.signal : C.ink }]}>
            {`${n2p(d.net)}${d.yon === 'yukselis' ? ' ↑' : d.yon === 'dusus' ? ' ↓' : ''}`}
          </Text>
        </View>
      ))}
      {sinifVar && <Text style={{ fontSize: 7.5, color: C.muted, marginTop: 2 }}>Dolgu: öğrencinin neti · ince çizgi: sınıf ortalaması · ↑ ↓ önceki denemeye göre</Text>}
    </View>
  )
}
function Maddeler({ list, renk = C.primary, sirali = false }: { list: string[]; renk?: string; sirali?: boolean }) {
  return (
    <>
      {list.map((x, i) => (
        <View style={s.li} key={i} wrap={false}>
          <Text style={{ width: 14, color: renk, fontWeight: 600 }}>{sirali ? `${i + 1}.` : '•'}</Text>
          <Text style={{ flex: 1, fontSize: 9.5 }}>{x}</Text>
        </View>
      ))}
    </>
  )
}
function OgretmenOzetSayfa({ d }: { d: PdfVeli }) {
  const { o, brans } = d.kendi!
  const num = useNum()
  const b = o.brans
  const sinifVar = o.sinifOrt != null
  const kutu = (baslik: string, deger: string, alt: string, altRenk: string, zemin: string, cizgi: string) => (
    <View style={{ flex: 1, padding: 3 }}>
      <View style={[OZ.kart, { backgroundColor: zemin, borderTopWidth: 2.5, borderTopColor: cizgi, marginBottom: 0, minHeight: 58 }]}>
        <Text style={s.infoK}>{baslik.toLocaleUpperCase('tr')}</Text>
        <Text style={[num, { fontSize: 16, fontWeight: 600, textAlign: 'left', lineHeight: 1.3, marginVertical: 2 }]}>{deger}</Text>
        <Text style={{ fontSize: 8.5, color: altRenk }}>{alt}</Text>
      </View>
    </View>
  )
  return (
    <Sayfa size="A4" style={s.page}>
      <View style={s.head}>
        <View style={s.brandRow}>
          {d.logo !== false && <Image src={logo} style={s.logo} />}
          <View>
            <Text style={s.brand}>{KURUM.ad}</Text>
            <Text style={s.sub}>Rehberlik & Mentörlük · Öğretmen değerlendirmesi</Text>
          </View>
        </View>
        <View>
          <Text style={[s.sub, { textAlign: 'right' }]}>Deneme tarihi</Text>
          <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.date}</Text>
        </View>
      </View>
      <Serit />
      <Text style={{ fontSize: 8, fontWeight: 600, color: C.primary, letterSpacing: 0.5 }}>ÖĞRETMEN DEĞERLENDİRMESİ · YALNIZ ÖĞRETMEN İÇİNDİR</Text>
      <Text style={OZ.h2}>{`${d.student} · ${o.deneme}`}</Text>
      <Text style={s.sub}>{`${KURUM.ad} · ${d.className} · ${d.date}`}</Text>
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        <View style={[OZ.kart, { width: 150, marginRight: 14, marginBottom: 0 }]}>
          <Text style={s.infoK}>TOPLAM NET</Text>
          <Text style={{ fontSize: 30, fontWeight: 600, color: C.primary, lineHeight: 1.15 }}>{n2p(o.net)}</Text>
          <Text style={{ fontSize: 8.5, color: farkRenk(o.fark) }}>{farkYazi(o.fark, 'İlk deneme')}</Text>
          <Text style={{ fontSize: 8.5, color: C.muted }}>{`${o.denemeSayisi}. denemesi`}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.th, { marginBottom: 4 }]}>DERSLER</Text>
          <OgDersler satirlar={o.dersler} sinifVar={sinifVar} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginHorizontal: -3, marginTop: 8 }}>
        {kutu('Önceki deneme', o.onceki == null ? '—' : n2p(o.onceki), farkYazi(o.fark), farkRenk(o.fark), '#eef4f7', '#3d7590')}
        {kutu('Kendi ortalaması', o.kendiOrt == null ? '—' : n2p(o.kendiOrt), farkYazi(o.kendiOrt == null ? null : o.net - o.kendiOrt, 'önceki deneme yok'), farkRenk(o.kendiOrt == null ? null : o.net - o.kendiOrt), '#edf5f1', C.primary)}
        {sinifVar && kutu('Sınıf ortalaması', n2p(o.sinifOrt!), farkYazi(o.sinifFark), farkRenk(o.sinifFark), '#fbf8f1', C.hl)}
        {kutu('Tekrar eden konu', b ? String(b.tekrarKonular.length) : '—', b ? 'senin dersinde' : 'branş dersi yok', C.muted, '#f4f0fa', '#7a5aa6')}
      </View>
      <H>Denemenin genel yorumu</H>
      <View style={[OZ.kart, { backgroundColor: '#eef4f7', borderLeftWidth: 3, borderLeftColor: '#3d7590' }]}>
        <Maddeler list={o.genel} renk="#3d7590" />
      </View>
      {b ? (
        <>
          <H>{`Senin dersin: ${b.ad}`}</H>
          {b.satirlar.map((x) => (
            <View key={x.code} style={{ flexDirection: 'row', marginHorizontal: -3, marginBottom: 4 }} wrap={false}>
              {([['doğru', String(x.d)], ['yanlış', String(x.y)], ['boş', String(x.b)], ['net', n2p(x.net)]] as const).map(([k, v]) => (
                <View key={k} style={{ flex: 1, padding: 3 }}>
                  <View style={[OZ.kart, { backgroundColor: '#edf5f1', marginBottom: 0, alignItems: 'center' }]}>
                    <Text style={[num, { fontSize: 14, fontWeight: 600, color: C.primary, textAlign: 'center' }]}>{v}</Text>
                    <Text style={{ fontSize: 8.5, color: C.muted }}>{k}</Text>
                  </View>
                </View>
              ))}
            </View>
          ))}
          {b.seri.length > 1 && (
            <View style={{ marginTop: 4 }} wrap={false}>
              <Text style={[s.th, { marginBottom: 3 }]}>SON DENEMELERDE BU DERSTEKİ NET</Text>
              {b.seri.map((x, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                  <Text style={{ width: 170, fontSize: 8.5 }}>{x.deneme}</Text>
                  <Text style={[num, { width: 50, fontSize: 9 }]}>{x.net == null ? '—' : n2p(x.net)}</Text>
                  <Text style={{ flex: 1, fontSize: 8, color: C.muted, marginLeft: 8 }}>{x.sinifOrt == null ? '' : `sınıf ortalaması ${n2p(x.sinifOrt)}`}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={[s.th, { marginTop: 6, marginBottom: 3 }]} minPresenceAhead={40}>AYRINTILI DEĞERLENDİRME</Text>
          <Maddeler list={b.yorumlar} />
          {b.tekrarKonular.length > 0 && (
            <>
              <H>Tekrar eden konular</H>
              <Maddeler list={b.tekrarKonular.map((k) => `${k.konu} · ${k.denemeler.length} denemede`)} renk={C.signal} />
            </>
          )}
          {b.yanlisKonular.length > 0 && (
            <>
              <H>Bu denemede yanlış yaptığı konular</H>
              <Text style={{ fontSize: 9.5 }}>{b.yanlisKonular.join(' · ')}</Text>
            </>
          )}
          {b.konuNotu && <Text style={{ fontSize: 9, color: C.muted, marginTop: 3 }}>{b.konuNotu}</Text>}
          {b.oneriler.length > 0 && (
            <>
              <H>Derste neler yapılabilir?</H>
              <Maddeler list={b.oneriler} sirali />
            </>
          )}
        </>
      ) : (
        brans &&
        o.bransNotu && (
          <>
            <H>Branş dersi</H>
            <Text style={{ fontSize: 9.5 }}>{o.bransNotu}</Text>
          </>
        )
      )}
      <H>Öğretmene öneriler</H>
      <View style={[OZ.kart, { backgroundColor: '#fbf8f1', borderLeftWidth: 3, borderLeftColor: C.hl }]}>
        <Maddeler list={o.oneriler} renk={C.hl} />
      </View>
      <Text style={[s.sub, { marginTop: 10 }]}>Sonraki sayfada genel değerlendirme, öneriler ve çalışma hedefleri yer alıyor.</Text>
      <View style={s.foot} fixed>
        <Text>Öğretmen değerlendirmesi · kaydedilmez, veliye gönderilmez.</Text>
        <Text render={sayfaNo} />
      </View>
    </Sayfa>
  )
}

function Report(d: PdfVeli | PdfOgretmen) {
  const V = d.kind === 'veli'
  const baslik = d.baslik || (V ? 'Veli Gelişim Raporu' : 'Öğretmen Bilgilendirme Raporu')
  return (
    <Document title={`${baslik} · ${d.student} · ${d.exam}`} author={KURUM.ad} language="tr">
      {V && d.kendi ? <OgretmenOzetSayfa d={d} /> : V && d.ozet && <OzetSayfa d={d} />}
      <Sayfa size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{KURUM.ad}</Text>
              <Text style={s.sub}>Rehberlik & Mentörlük · {baslik}</Text>
            </View>
          </View>
          <View>
            <Text style={[s.sub, { textAlign: 'right' }]}>Rapor tarihi</Text>
            <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.reportDate}</Text>
          </View>
        </View>
        <Serit />
        {/* Öğretmenin kendi raporunda öğrenci bilgisi ve ders tablosu ilk sayfada var; ikinci sayfa yalnız değerlendirme ve hedefler */}
        {!(V && d.kendi) && <H>Öğrenci Bilgileri</H>}
        {!(V && d.kendi) && <View style={s.info}>
          {[
            ['Ad Soyad', d.student],
            ['Şube', d.className],
            ['Deneme', d.exam],
            ['Tarih', d.date],
            ['Puan', d.score],
            ['Toplam Net', d.totalNet],
            ...(d.yuzdelik ?? []),
          ].map(([k, v]) => (
            <View style={s.infoCell} key={k}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>}
        {!V && (
          <>
            <H>Net gelişimi</H>
            <Table
              head={['Ders', ...d.history.exams]}
              rows={[...d.history.rows.map((r) => [r.ad, ...r.nets]), ['Toplam', ...d.history.totals]]}
              widths={[34, ...d.history.exams.map(() => 66 / Math.max(1, d.history.exams.length))]}
              numFrom={1}
            />
          </>
        )}
        {!(V && d.kendi) && <H>Ders Performansı</H>}
        {!(V && d.kendi) && <DersTablosu rows={d.subjects} />}
        {!V && <>
        <Hedefler w={d.weaknesses ?? []} veli={V} />
        </>}
        {V ? (
          <>
            <H>Genel Değerlendirme</H>
            <Text style={s.p}>{d.genel}</Text>
            <H>Güçlü Yönler</H>
            <View style={[s.kutu, { borderLeftWidth: 3, borderLeftColor: C.primary }]}>
              <Text style={{ fontSize: 10 }}>{d.guclu}</Text>
            </View>
            <H>Üzerinde Çalışılması Gereken Alanlar</H>
            <View style={[s.kutu, { borderLeftWidth: 3, borderLeftColor: C.hl }]}>
              <Text style={{ fontSize: 10 }}>{d.gelisim}</Text>
            </View>
            <H>Çalışma Önerileri</H>
            {d.oneriler.map((o, i) => (
              <View style={s.li} key={i} wrap={false}>
                <Text style={{ width: 14 }}>{i + 1}.</Text>
                <Text style={{ flex: 1 }}>{o}</Text>
              </View>
            ))}
            {!d.kendi && <H>Mentör Yorumu</H>}
            {!d.kendi && <View style={s.kutu}>
              <Text style={{ fontSize: 10 }}>{d.mentor || '—'}</Text>
            </View>}
            {!d.kendi && !!d.rehber.trim() && (
              <>
                <H>Rehber Öğretmen Yorumu</H>
                <View style={s.kutu}>
                  <Text style={{ fontSize: 10 }}>{d.rehber}</Text>
                </View>
              </>
            )}
        <Hedefler w={d.weaknesses ?? []} veli={V} />
          </>
        ) : (
          <>
            <H>Tekrar eden hatalar</H>
            {d.repeats.length ? (
              <Table head={['Konu', 'Kod', 'Ders', 'Yanlış olduğu denemeler']} rows={d.repeats.map((r) => [r.konu, r.kod, r.ders, r.denemeler])} widths={[38, 16, 18, 28]} numFrom={9} />
            ) : (
              <Text style={s.p}>{d.repeatsNote}</Text>
            )}
            <H>Görevler</H>
            {d.tasks.length ? (
              <Table head={['Konu', 'Son gün', 'İlerleme', 'Durum']} rows={d.tasks.map((t) => [t.konu, t.son, t.ilerleme, t.durum])} widths={[44, 20, 16, 20]} numFrom={9} />
            ) : (
              <Text style={s.p}>Görev yok.</Text>
            )}
            <H>Öğretmen notları</H>
            {d.notes.length ? (
              d.notes.map((n, i) => (
                <Text style={s.p} key={i}>
                  <Text style={{ fontWeight: 600 }}>{n.yazar}: </Text>
                  {n.metin}
                </Text>
              ))
            ) : (
              <Text style={s.p}>Not yok.</Text>
            )}
            <H>Toplantı gündemi / değerlendirme</H>
            <Text style={s.p}>{d.toplanti || '—'}</Text>
          </>
        )}
        {d.imza ? (
          <View wrap={false} style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 24 }}>
            <Text style={{ width: 180, textAlign: 'center', borderTopWidth: 0.5, borderTopColor: C.ink, paddingTop: 4 }}>{d.imza}</Text>
          </View>
        ) : null}
        <View style={s.foot} fixed>
          <Text>{d.altBilgi || (V ? 'Sonuçlar yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.' : 'Kurum içi kullanım içindir. Veli ile paylaşılmaz.')}</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}

export async function reportPdfBlob(d: PdfVeli | PdfOgretmen): Promise<Blob> {
  return uret(<Report {...d} />)
}

// ---------- Konu yol haritası (Şablon C): tek sayfa, veli raporundan ayrı indirilir ----------
export interface PdfYol {
  logo?: boolean
  student: string
  className: string
  exam: string
  date: string
  reportDate: string
  altBilgi?: string
  yol: YolHaritasi
}
const ONC = ['', 'Önce', 'Sonra', 'Takip'] as const
function YolDoc(d: PdfYol) {
  const num = useNum()
  const y = d.yol
  const n2 = (v: number | null) => (v == null ? '—' : v.toFixed(2).replace('.', ','))
  const w = ['10%', '16%', '29%', '16%', '20%', '9%']
  const sik = { lineHeight: 1.3 }
  const tr = [s.tr, { paddingVertical: 2 }]
  return (
    <Document title={`Konu yol haritası · ${d.student} · ${d.exam}`} author={KURUM.ad} language="tr">
      <Sayfa size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{KURUM.ad}</Text>
              <Text style={s.sub}>Rehberlik & Mentörlük · Konu yol haritası</Text>
            </View>
          </View>
          <View>
            <Text style={[s.sub, { textAlign: 'right' }]}>Hazırlanma</Text>
            <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.reportDate}</Text>
          </View>
        </View>
        <Serit />
        <Text style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>{`${d.student} · ${d.className}`}</Text>
        <Text style={[s.sub, { marginBottom: 8 }]}>{`${d.exam} · ${d.date} · önümüzdeki iki hafta için çalışma sırası`}</Text>
        <View style={s.info}>
          {(
            [
              ['ÇALIŞILACAK KONU', String(y.ozet.konu)],
              ['TEKRAR EDEN', String(y.ozet.tekrar)],
              ['DERS', String(y.ozet.ders)],
            ] as const
          ).map(([k, v]) => (
            <View style={s.infoCell} key={k}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>
        <H>Öncelik sırasına göre konular</H>
        {y.kzMissing ? (
          <Text style={s.p}>Bu denemede konu bilgisi net okunamadı; yanlış sorular öğretmenle birlikte tek tek incelenecek.</Text>
        ) : !y.satirlar.length ? (
          <Text style={s.p}>Bu denemede çalışılması gereken belirli bir konu çıkmadı.</Text>
        ) : (
          <View>
            <View style={s.trHead}>
              {['Sıra', 'Ders', 'Konu', 'Neden', 'Ne yapılacak', 'Ne zaman'].map((h, i) => (
                <Text key={h} style={[s.th, { width: w[i] }]}>
                  {h}
                </Text>
              ))}
            </View>
            {y.satirlar.map((r, i) => (
              <View style={i % 2 ? [...tr, s.zebra] : tr} key={i} wrap={false}>
                <Text style={{ ...sik, width: w[0], fontSize: 9, fontWeight: 600, color: r.oncelik === 1 ? C.signal : r.oncelik === 2 ? C.hl : C.muted }}>
                  {`${r.oncelik} · ${ONC[r.oncelik]}`}
                </Text>
                <Text style={{ ...sik, width: w[1], fontSize: 9 }}>{r.ders}</Text>
                <Text style={{ ...sik, width: w[2], fontSize: 9, paddingRight: 4 }}>{r.konu}</Text>
                <Text style={{ ...sik, width: w[3], fontSize: 8.5, color: C.muted, paddingRight: 4 }}>{r.neden}</Text>
                <Text style={{ ...sik, width: w[4], fontSize: 8.5 }}>{r.ne}</Text>
                <Text style={{ ...sik, width: w[5], fontSize: 8.5, color: C.muted }}>{r.zaman}</Text>
              </View>
            ))}
            {y.kalan > 0 && <Text style={[s.sub, { marginTop: 3 }]}>{`${y.kalan} konu daha veli raporundaki hedef tablosunda yer alıyor.`}</Text>}
          </View>
        )}
        {y.denemeler.length >= 2 && (
          <View wrap={false}>
            <H>{`Ders netleri · son ${y.denemeler.length} deneme`}</H>
            <View style={s.trHead}>
              <Text style={[s.th, { width: '30%' }]}>Ders</Text>
              {y.denemeler.map((e) => (
                <Text key={e} style={[s.th, { width: `${70 / y.denemeler.length}%`, textAlign: 'right' }]}>
                  {e}
                </Text>
              ))}
            </View>
            {y.egilim.map((r, i) => (
              <View style={i % 2 ? [...tr, s.zebra] : tr} key={r.ad}>
                <Text style={{ ...sik, width: '30%', fontSize: 9 }}>{r.ad}</Text>
                {r.nets.map((v, j) => (
                  <Text key={j} style={[num, sik, { width: `${70 / y.denemeler.length}%`, fontSize: 9 }]}>
                    {n2(v)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        )}
        {y.kontrol.length > 0 && (
          <View wrap={false}>
            <H>Bir sonraki denemede bakacaklarımız</H>
            {y.kontrol.map((k, i) => (
              <View style={[s.li, { marginBottom: 1 }]} key={i}>
                <View style={{ width: 8, height: 8, borderWidth: 0.8, borderColor: C.ink, borderRadius: 1.5, marginTop: 3, marginRight: 7 }} />
                <Text style={{ flex: 1 }}>{k}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={[s.sub, { marginTop: 8 }]}>Öncelik: birden çok denemede yanlış çıkan konular → aynı derste birden çok yanlış ya da gerileyen dersteki konular → tek seferlik yanlışlar.</Text>
        <View style={s.foot} fixed>
          <Text>{d.altBilgi || 'Sonuçlar yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.'}</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}
export async function yolHaritasiPdfBlob(d: PdfYol): Promise<Blob> {
  return uret(<YolDoc {...d} />)
}

// ---------- Gelişim dosyası (Ö8): son N denemeyi birlikte anlatan dönem raporu ----------
export interface PdfGelisim {
  logo?: boolean
  student: string
  className: string
  reportDate: string
  altBilgi?: string
  imza?: string
  g: GelisimDosyasi
}
function GelisimDoc(d: PdfGelisim) {
  const num = useNum()
  const g = d.g
  const n2 = (v: number | null) => (v == null ? '—' : v.toFixed(2).replace('.', ','))
  const ilk = g.denemeler[0]!
  const son = g.denemeler.at(-1)!
  const tarih = (t: string) => new Date(t + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
  const maxNet = Math.max(...g.denemeler.map((x) => x.net), 1)
  const kol = `${62 / g.denemeler.length}%`
  const sik = { lineHeight: 1.3 }
  const tr = [s.tr, { paddingVertical: 2 }]
  const Liste = ({ baslik, rows, kalan, bos, renk }: { baslik: string; rows: GelisimDosyasi['duzelen']; kalan: number; bos: string; renk: string }) => (
    <View style={{ width: '48.5%' }}>
      <Text style={[s.h3, { marginTop: 4 }]}>{baslik.toLocaleUpperCase('tr')}</Text>
      {rows.length ? (
        rows.map((r, i) => (
          <View key={i} style={[s.li, { marginBottom: 2 }]} wrap={false}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: renk, marginTop: 4.5, marginRight: 6 }} />
            <Text style={{ flex: 1, fontSize: 9, ...sik }}>
              {r.konu}
              <Text style={{ color: C.muted }}>{` · ${r.ders} · ${r.kez} denemede yanlış`}</Text>
            </Text>
          </View>
        ))
      ) : (
        <Text style={[s.p, { color: C.muted, fontSize: 9 }]}>{bos}</Text>
      )}
      {kalan > 0 && <Text style={[s.sub, { marginTop: 1 }]}>{`+ ${kalan} konu daha`}</Text>}
    </View>
  )
  return (
    <Document title={`Gelişim dosyası · ${d.student}`} author={KURUM.ad} language="tr">
      <Sayfa size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{KURUM.ad}</Text>
              <Text style={s.sub}>Rehberlik & Mentörlük · Gelişim dosyası</Text>
            </View>
          </View>
          <View>
            <Text style={[s.sub, { textAlign: 'right' }]}>Hazırlanma</Text>
            <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.reportDate}</Text>
          </View>
        </View>
        <Serit />
        <Text style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>{`${d.student} · ${d.className}`}</Text>
        <Text style={[s.sub, { marginBottom: 8 }]}>{`${ilk.ad} – ${son.ad} · ${tarih(ilk.tarih)} – ${tarih(son.tarih)} · ${g.denemeler.length} deneme`}</Text>
        <View style={s.info}>
          {(
            [
              ['TOPLAM NET', `${n2(g.ilkNet)} → ${n2(g.sonNet)}`],
              ['DEĞİŞİM', Math.abs(g.fark) < 0.005 ? 'Aynı' : `${g.fark > 0 ? '↑' : '↓'} ${n2(Math.abs(g.fark))} net`],
              ['DÖNEMİN EN YÜKSEĞİ', n2(g.enYuksek)],
            ] as const
          ).map(([k, v]) => (
            <View style={s.infoCell} key={k}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>
        <H>Dönem değerlendirmesi</H>
        {g.metin.map((t, i) => (
          <Text key={i} style={s.p}>
            {t}
          </Text>
        ))}
        <View wrap={false}>
          <H>Toplam net</H>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 80, marginBottom: 2 }}>
            {g.denemeler.map((x, i) => {
              const sonMu = i === g.denemeler.length - 1
              return (
                <View key={x.ad} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                  <Text style={[num, { textAlign: 'center', fontSize: 8.5, marginBottom: 2 }]}>{n2(x.net)}</Text>
                  <View style={{ width: '46%', height: Math.max(3, (x.net / maxNet) * 56), backgroundColor: sonMu ? C.primary : '#b9cfcc', borderRadius: 2 }} />
                </View>
              )
            })}
          </View>
          <View style={{ flexDirection: 'row', borderTopWidth: 0.6, borderTopColor: C.ink, paddingTop: 2 }}>
            {g.denemeler.map((x) => (
              <Text key={x.ad} style={{ flex: 1, textAlign: 'center', fontSize: 8, color: C.muted }}>
                {x.ad}
              </Text>
            ))}
          </View>
          {g.denemeler.some((x) => x.derece?.tr || x.derece?.il) && (
            <>
              {(['tr', 'il'] as const).map((k) => (
                <View key={k} style={{ flexDirection: 'row' }}>
                  {g.denemeler.map((x) => (
                    <Text key={x.ad} style={{ flex: 1, textAlign: 'center', fontSize: 7.6, color: k === 'tr' ? '#2c5d76' : '#5f4385' }}>
                      {`${k === 'tr' ? 'Türkiye' : KURUM.il} ${x.derece?.[k] ? `ilk %${yuzdeYaz(x.derece[k]!.y)}` : '—'}`}
                    </Text>
                  ))}
                </View>
              ))}
            </>
          )}
        </View>
        <View wrap={false}>
          <H>Ders netleri</H>
          <View style={s.trHead}>
            <Text style={[s.th, { width: '24%' }]}>Ders</Text>
            {g.denemeler.map((e) => (
              <Text key={e.ad} style={[s.th, { width: kol, textAlign: 'right' }]}>
                {e.ad}
              </Text>
            ))}
            <Text style={[s.th, { width: '14%', textAlign: 'right' }]}>Değişim</Text>
          </View>
          {g.dersler.map((r, i) => (
            <View style={i % 2 ? [...tr, s.zebra] : tr} key={r.ad}>
              <Text style={{ width: '24%', fontSize: 9, ...sik }}>{r.ad}</Text>
              {r.nets.map((v, j) => (
                <Text key={j} style={[num, sik, { width: kol, fontSize: 9 }]}>
                  {n2(v)}
                </Text>
              ))}
              <Text style={[num, sik, { width: '14%', fontSize: 9, color: r.yon === 'up' ? C.primary : r.yon === 'down' ? C.signal : C.ink }]}>
                {r.fark == null ? '—' : `${r.yon === 'up' ? '↑ ' : r.yon === 'down' ? '↓ ' : ''}${r.fark > 0 ? '+' : r.fark < 0 ? '−' : ''}${n2(Math.abs(r.fark))}`}
              </Text>
            </View>
          ))}
          <Text style={[s.sub, { marginTop: 3 }]}>↑ / ↓: en az üç denemede aynı yönde ve en az 2 net değişim.</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          <Liste baslik="Düzelen konular" rows={g.duzelen} kalan={g.duzelenKalan} bos="Bu dönemde düzelen konu kaydı yok." renk={C.primary} />
          <Liste baslik="Hâlâ tekrar eden konular" rows={g.suren} kalan={g.surenKalan} bos="Birden çok denemede yanlış çıkmaya devam eden konu yok." renk={C.signal} />
        </View>
        <Text style={[s.sub, { marginTop: 4, fontSize: 8, lineHeight: 1.3 }]}>
          Düzelen: bu dönemde yanlış çıkmış, son sorulduğu denemede doğru çözülmüş konu. Konu bilgisi okunamayan denemeler konu durumunda sayılmaz.
        </Text>
        {d.imza ? (
          <View wrap={false} style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 }}>
            <Text style={{ width: 180, textAlign: 'center', borderTopWidth: 0.5, borderTopColor: C.ink, paddingTop: 4 }}>{d.imza}</Text>
          </View>
        ) : null}
        <View style={s.foot} fixed>
          <Text>{d.altBilgi || 'Sonuçlar yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.'}</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}
export async function gelisimPdfBlob(d: PdfGelisim): Promise<Blob> {
  return uret(<GelisimDoc {...d} />)
}

// ---------- Branş Bazlı Takip: seçili ders ayrıntılı, öteki dersler özet; tek A4 ----------
export interface PdfBransTakip {
  logo?: boolean
  student: string
  className: string
  reportDate: string
  altBilgi?: string
  oturum?: string
  ders: TakipDersi
  diger: TakipDersi[]
}
/** Gömülü yazı tipinde ✓ ✕ yok; kutularda harf kullanılır */
const KONU_HARF = { d: 'D', y: 'Y', b: 'B', o: '?', n: '', x: '' } as const
function BransTakipDoc(d: PdfBransTakip) {
  const num = useNum()
  const x = d.ders
  const renk = takipRengi(x.code)
  // Tek sayfaya sığsın diye tablo son denemeleri yazar (grafik hepsini gösterir); ders çoksa (TYT) daha sıkı dizilir
  const sikisik = d.diger.length > 6
  const enCok = sikisik ? 9 : 12
  const enCokKonu = sikisik ? 4 : 5
  const satirlar = x.satirlar.slice(-enCok)
  const [W, YK, sol] = [523, sikisik ? 108 : 132, 20]
  const e = eksen(x)
  const adim = (W - sol) / x.satirlar.length
  const X = (i: number) => sol + adim * (i + 0.5)
  const Y = (v: number) => YK - 6 - ((v - e.alt) / (e.ust - e.alt)) * (YK - 28)
  const nets = x.satirlar.map((r) => r.sonuc?.net ?? null)
  const dolu = nets.flatMap((v, i) => (v == null ? [] : [i]))
  const bant = x.ilk != null && dolu.length >= 6 ? ([[dolu.slice(0, 3), x.ilk, 'İlk 3', 0.07], [dolu.slice(-3), x.sonOrt!, 'Son 3', 0.15]] as const) : []
  const etiketAdim = Math.ceil(x.satirlar.length / 14)
  const td = { ...num, fontSize: 9, lineHeight: 1.3 }
  const satir = [s.tr, { paddingVertical: sikisik ? 1.2 : 2 }]
  const yonRenk = (t: string) => (t === 'up' ? C.primary : t === 'down' ? C.signal : C.ink)
  return (
    <Document title={`Branş Bazlı Takip · ${d.student}`} author={KURUM.ad} language="tr">
      <Sayfa size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{KURUM.ad}</Text>
              <Text style={s.sub}>{`Branş Bazlı Takip${d.oturum ? ` · ${d.oturum}` : ''}`}</Text>
            </View>
          </View>
          <View>
            <Text style={[s.sub, { textAlign: 'right' }]}>Hazırlanma</Text>
            <Text style={{ fontSize: 10, fontWeight: 600, textAlign: 'right' }}>{d.reportDate}</Text>
          </View>
        </View>
        <Serit />
        <Text style={{ fontSize: 14, fontWeight: 600, marginBottom: 7 }}>{`${d.student} · ${d.className}`}</Text>
        <View style={{ backgroundColor: renk, borderRadius: 9, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 7 }}>
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{x.ad}</Text>
          <Text style={{ color: '#fff', fontSize: 10, lineHeight: 1.4 }}>{x.cumle}</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          {(
            [
              ['SON DENEME', `${netYaz(x.son)} net / ${x.q} soru`],
              ['EN YÜKSEK', `${netYaz(x.enYuksek)} net`],
              ['KENDİ ORTALAMASI', `${netYaz(x.ortalama, 1)} net`],
              ['GİRİLEN DENEME', String(x.giren)],
            ] as const
          ).map(([k, v]) => (
            <View key={k} style={[s.infoBox, { width: '24%', paddingVertical: 4 }]}>
              <Text style={s.infoK}>{k}</Text>
              <Text style={[s.infoV, { fontSize: 10.5 }]}>{v}</Text>
            </View>
          ))}
        </View>
        <H>Deneme deneme net</H>
        <View style={{ width: W, height: YK + 14 }}>
          <Svg width={W} height={YK} viewBox={`0 0 ${W} ${YK}`}>
            {bant.map(([k, , ad, o]) => (
              <Rect key={ad} x={X(k[0]!) - adim * 0.42} y={0} width={X(k[2]!) - X(k[0]!) + adim * 0.84} height={YK - 6} rx={6} fill={renk} fillOpacity={o} />
            ))}
            {e.cizgiler.map((g) => (
              <Path key={g} d={`M${sol} ${Y(g)}H${W}`} stroke={C.line} strokeWidth={0.6} />
            ))}
            {bant.map(([k, o, ad]) => (
              <Path key={ad} d={`M${X(k[0]!) - adim * 0.42} ${Y(o)}H${X(k[2]!) + adim * 0.42}`} stroke={renk} strokeWidth={1} strokeDasharray="3 3" />
            ))}
            <Path d={parcalar(nets, X, Y)} stroke={renk} strokeWidth={2} fill="none" />
            {nets.map((v, i) => (v == null ? null : <Circle key={i} cx={X(i)} cy={Y(v)} r={3} fill="#ffffff" stroke={renk} strokeWidth={1.8} />))}
          </Svg>
          {e.cizgiler.map((g) => (
            <Text key={g} style={{ position: 'absolute', left: 0, top: Y(g) - 5, width: sol - 5, textAlign: 'right', fontSize: 7, lineHeight: 1.3, color: C.muted }}>
              {g}
            </Text>
          ))}
          {bant.map(([k, o, ad]) => (
            <Text key={ad} style={{ position: 'absolute', left: X(k[0]!) - adim * 0.42, top: 2, width: X(k[2]!) - X(k[0]!) + adim * 0.84, textAlign: 'center', fontSize: 7.5, lineHeight: 1.3, fontWeight: 600, color: C.muted }}>
              {`${ad}: ort. ${netYaz(o, 1)}`}
            </Text>
          ))}
          {x.satirlar.map((r, i) =>
            (x.satirlar.length - 1 - i) % etiketAdim ? null : (
              <Text key={r.id} style={{ position: 'absolute', left: X(i) - 20, top: YK, width: 40, textAlign: 'center', fontSize: 7, lineHeight: 1.3, color: C.muted }}>
                {r.gun}
              </Text>
            ),
          )}
          {nets.map((v, i) =>
            v == null || (x.satirlar.length - 1 - i) % etiketAdim ? null : (
              <Text key={i} style={{ position: 'absolute', left: X(i) - 20, top: Y(v) < 26 ? Y(v) + 5 : Y(v) - 14, width: 40, textAlign: 'center', fontSize: 8, lineHeight: 1.3, fontWeight: 600 }}>
                {netYaz(v, 1)}
              </Text>
            ),
          )}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ width: x.konular.length ? '56%' : '100%' }}>
            <H>{x.satirlar.length > enCok ? `Son ${enCok} deneme` : 'Denemeler'}</H>
            <View style={s.trHead}>
              {(['Deneme', 'D', 'Y', 'B', 'Net', 'Değişim'] as const).map((t, i) => (
                <Text key={t} style={[s.th, { width: ['40%', '9%', '9%', '9%', '14%', '19%'][i]!, textAlign: i ? 'right' : 'left' }]}>
                  {t}
                </Text>
              ))}
            </View>
            {satirlar.map((r, i) => (
              <View key={r.id} style={i % 2 ? [...satir, s.zebra] : satir}>
                <Text style={{ width: '40%', fontSize: 8.5, lineHeight: 1.3, maxLines: 1, textOverflow: 'ellipsis' }}>{`${r.gun} · ${r.ad}`}</Text>
                {r.sonuc ? (
                  <>
                    {[r.sonuc.d, r.sonuc.y, r.sonuc.b].map((v, j) => (
                      <Text key={j} style={[td, { width: '9%' }]}>
                        {v}
                      </Text>
                    ))}
                    <Text style={[td, { width: '14%' }]}>{netYaz(r.sonuc.net)}</Text>
                    <Text style={[td, { width: '19%', color: r.degisim == null || Math.abs(r.degisim) < 0.005 ? C.ink : r.degisim > 0 ? C.primary : C.signal }]}>
                      {r.degisim == null ? '—' : Math.abs(r.degisim) < 0.005 ? 'Aynı' : `${r.degisim > 0 ? '↑' : '↓'} ${netYaz(Math.abs(r.degisim))}`}
                    </Text>
                  </>
                ) : (
                  <Text style={{ width: '60%', fontSize: 8.5, lineHeight: 1.3, color: C.muted, textAlign: 'right' }}>Bu derste sonuç yok</Text>
                )}
              </View>
            ))}
          </View>
          {x.konular.length > 0 && (
            <View style={{ width: '41%' }}>
              <H>Tekrar eden konular</H>
              {x.konular.slice(0, enCokKonu).map((k) => (
                <View key={k.konu} style={{ marginBottom: 5 }}>
                  <Text style={{ fontSize: 8.5, lineHeight: 1.3, maxLines: 2, textOverflow: 'ellipsis' }}>{k.konu}</Text>
                  <View style={{ flexDirection: 'row', marginTop: 2 }}>
                    {k.hist.slice(-12).map((h, i) => (
                      <View key={i} style={{ width: 12, height: 12, borderRadius: 3, marginRight: 2, backgroundColor: h === 'y' ? '#fbe9da' : h === 'd' ? '#e1eeeb' : '#efece4', alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 7, lineHeight: 1.2, fontWeight: 600, color: h === 'y' ? C.signal : h === 'd' ? C.primary : C.muted }}>{KONU_HARF[h]}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
              <Text style={[s.sub, { fontSize: 7.5, lineHeight: 1.3 }]}>
                {`${x.konular.length > enCokKonu ? `+ ${x.konular.length - enCokKonu} konu daha. ` : ''}D doğru, Y yanlış, B boş, ? okunamadı; boş kutu: o denemede sorulmadı.`}
              </Text>
            </View>
          )}
        </View>
        {d.diger.length > 0 && (
          <View>
            <H>Diğer dersler</H>
            <View style={s.trHead}>
              {(['Ders', 'Son deneme', 'En yüksek', 'Ortalama', 'İlk 3 – son 3 deneme'] as const).map((t, i) => (
                <Text key={t} style={[s.th, { width: ['30%', '18%', '15%', '14%', '23%'][i]!, textAlign: i ? 'right' : 'left' }]}>
                  {t}
                </Text>
              ))}
            </View>
            {d.diger.map((r, i) => (
              <View key={r.code} style={i % 2 ? [...satir, s.zebra] : satir}>
                <View style={{ width: '30%', flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 7, height: 7, borderRadius: 2, backgroundColor: takipRengi(r.code), marginRight: 5 }} />
                  <Text style={{ fontSize: 9, lineHeight: 1.3 }}>{r.ad}</Text>
                </View>
                <Text style={[td, { width: '18%' }]}>{`${netYaz(r.son)} / ${r.q}`}</Text>
                <Text style={[td, { width: '15%' }]}>{netYaz(r.enYuksek)}</Text>
                <Text style={[td, { width: '14%' }]}>{netYaz(r.ortalama, 1)}</Text>
                <Text style={{ width: '23%', textAlign: 'right', fontSize: 9, lineHeight: 1.3, fontWeight: 600, color: yonRenk(r.durum) }}>{durumMetni(r)}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={s.foot} fixed>
          <Text>{d.altBilgi || 'Sonuçlar yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz.'}</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}
export async function bransTakipPdfBlob(d: PdfBransTakip): Promise<Blob> {
  return uret(<BransTakipDoc {...d} />)
}

// ---------- Devamsızlık raporu (Faz E) ----------
export interface PdfAttendance {
  school: string
  student: string
  className: string
  schoolNo: string
  range: string
  summary: [string, string][]
  rows: { date: string; status: string; note: string }[]
  printed: string
  logo?: boolean
}

function AttendanceDoc(d: PdfAttendance) {
  return (
    <Document title={`Devamsızlık raporu · ${d.student}`} author={d.school}>
      <Sayfa size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{d.school}</Text>
              <Text style={s.sub}>Devamsızlık raporu</Text>
            </View>
          </View>
          <Text style={s.sub}>{d.printed}</Text>
        </View>
        <Serit />
        <View style={s.info}>
          {[
            ['Öğrenci', d.student],
            ['Sınıf · No', `${d.className} · ${d.schoolNo}`],
            ['Tarih aralığı', d.range],
          ].map(([k, v]) => (
            <View key={k} style={s.infoCell}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={s.h3}>ÖZET</Text>
        <View style={s.info}>
          {d.summary.map(([k, v]) => (
            <View key={k} style={{ width: '20%', padding: 3 }}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={s.h3}>KAYITLAR</Text>
        <View style={s.trHead}>
          <Text style={[s.th, { width: '34%' }]}>Tarih</Text>
          <Text style={[s.th, { width: '22%' }]}>Durum</Text>
          <Text style={[s.th, { width: '44%' }]}>Açıklama</Text>
        </View>
        {d.rows.length ? (
          d.rows.map((r, i) => (
            <View key={i} style={i % 2 ? [s.tr, s.zebra] : s.tr} wrap={false}>
              <Text style={{ width: '34%' }}>{r.date}</Text>
              <Text style={{ width: '22%', fontWeight: 600 }}>{r.status}</Text>
              <Text style={{ width: '44%', color: C.muted }}>{r.note}</Text>
            </View>
          ))
        ) : (
          <Text style={s.p}>Bu aralıkta devamsızlık kaydı yok.</Text>
        )}
        <View style={s.foot} fixed>
          <Text>{d.school} · Bilgilendirme amaçlıdır.</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}

export async function attendancePdfBlob(d: PdfAttendance): Promise<Blob> {
  return uret(<AttendanceDoc {...d} />)
}

// ---------------------------------------------------------------- sınıf analizi (yalnız öğretmen/yönetici; sıralama içerir)
export interface PdfSinif {
  school: string
  logo?: boolean
  title: string
  sub: string
  printed: string
  ozet: [string, string][]
  bulgular: string[]
  table: { head: string[]; widths: number[]; rows: string[][] }
  /** Deneme deneme netler (öğrenci × deneme); son satır sınıf ortalaması */
  netler?: { head: string[]; rows: string[][] }
  konular: { konu: string; oran: string; ogrenciler: string }[]
}

function SinifDoc(d: PdfSinif) {
  return (
    <Document title={d.title} author={d.school}>
      <Sayfa size="A4" orientation="landscape" style={s.page}>
        <View style={s.head}>
          <View style={s.brandRow}>
            {d.logo !== false && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.brand}>{d.school}</Text>
              <Text style={s.sub}>{d.title}</Text>
            </View>
          </View>
          <View>
            <Text style={s.sub}>{d.sub}</Text>
            <Text style={s.sub}>{d.printed}</Text>
          </View>
        </View>
        <Serit />
        <View style={s.info}>
          {d.ozet.map(([k, v]) => (
            <View key={k} style={{ width: `${100 / Math.max(1, d.ozet.length)}%`, padding: 3 }}>
              <View style={s.infoBox}>
                <Text style={s.infoK}>{k}</Text>
                <Text style={s.infoV}>{v}</Text>
              </View>
            </View>
          ))}
        </View>
        {d.bulgular.length > 0 && (
          <>
            <Text style={s.h3}>BULGULAR</Text>
            {d.bulgular.map((b, i) => (
              <View key={i} style={s.li}>
                <Text style={{ width: 10 }}>•</Text>
                <Text style={{ flex: 1 }}>{b}</Text>
              </View>
            ))}
          </>
        )}
        <Text style={s.h3}>ÖĞRENCİLER</Text>
        <View style={s.trHead} fixed>
          {d.table.head.map((h, i) => (
            <Text key={i} style={[s.th, { width: `${d.table.widths[i]}%` }]}>
              {h}
            </Text>
          ))}
        </View>
        {d.table.rows.map((r, n) => (
          <View key={n} style={n % 2 ? [s.tr, s.zebra] : s.tr} wrap={false}>
            {r.map((v, i) => (
              <Text key={i} style={{ width: `${d.table.widths[i]}%`, fontSize: 8.5, fontWeight: i === 1 ? 600 : 400 }}>
                {v}
              </Text>
            ))}
          </View>
        ))}
        {d.netler && d.netler.head.length > 2 && (
          <View break>
            <Text style={s.h3}>DENEME DENEME NETLER</Text>
            {(() => {
              const n = d.netler!.head.length - 1
              const w = (i: number) => (i === 0 ? '22%' : `${78 / n}%`)
              return (
                <>
                  <View style={s.trHead} fixed>
                    {d.netler!.head.map((h, i) => (
                      <Text key={i} style={[s.th, { width: w(i) }]}>
                        {h}
                      </Text>
                    ))}
                  </View>
                  {d.netler!.rows.map((r, k) => (
                    <View key={k} style={k % 2 ? [s.tr, s.zebra] : s.tr} wrap={false}>
                      {r.map((v, i) => (
                        <Text key={i} style={{ width: w(i), fontSize: 8.5, fontWeight: i === 0 || k === d.netler!.rows.length - 1 ? 600 : 400 }}>
                          {v}
                        </Text>
                      ))}
                    </View>
                  ))}
                </>
              )
            })()}
          </View>
        )}
        {d.konular.length > 0 && (
          <View break>
            <Text style={s.h3}>SINIFIN ORTAK YANLIŞ KONULARI (SON DENEME)</Text>
            {d.konular.map((k, i) => (
              <View key={i} style={s.tr} wrap={false}>
                <Text style={{ width: '45%', fontSize: 8.5 }}>{k.konu}</Text>
                <Text style={{ width: '10%', fontSize: 8.5 }}>{k.oran}</Text>
                <Text style={{ width: '45%', fontSize: 8.5, color: C.muted }}>{k.ogrenciler}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={[s.foot, { top: 561 }]} fixed>
          <Text>{d.school} · Öğretmen içi; sıralama içerir, veliyle paylaşılmaz.</Text>
          <Text render={sayfaNo} />
        </View>
      </Sayfa>
    </Document>
  )
}

export async function sinifPdfBlob(d: PdfSinif): Promise<Blob> {
  return uret(<SinifDoc {...d} />)
}

// ---------------------------------------------------------------- veli toplantısı görüşme formu (öğrenci başına iki sayfa)
// Veliyle yüz yüze kullanılır: sınıf sıralaması ve sınıf ortalaması yok. 1. sayfa: sonuçlar + veliye okunacak değerlendirme ve
// ödev metni; 2. sayfa: gözlemler ve görüşme formu (doldurulmamış alanlar elle yazılmak üzere boş çizgili, sayfayı doldurur).
export interface PdfVeliToplanti {
  school: string
  logo?: boolean
  sinif: string
  tarih: string
  gozlemler: [string, string][]
  ogrenciler: {
    ad: string
    no: string
    ozet: {
      denemeler: { ad: string; tarih: string; puan: string; net: string; degisim: number | null; yuzdelik?: string }[]
      dersler: { ad: string; net: string; onceki: string; fark: number | null }[]
      gelisim: string | null
      guclu: string[]
      destek: string[]
      degerlendirme: string[]
      odevler: string[]
      odevIstatistik: string
      etutMetin: string[]
      etutler: { tarih: string; konu: string; durum: string }[]
    }
    form: { gozlemler: Partial<Record<string, string>>; katilan: string | null; veli_gorusu: string | null; kararlar: string | null; notlar: string | null; takip_tarihi: string | null }
  }[]
}
const isaretli = (on: boolean) => (
  <View style={{ width: 9, height: 9, borderWidth: 0.8, borderColor: C.ink, marginRight: 4, alignItems: 'center', justifyContent: 'center' }}>
    {on && <View style={{ width: 5, height: 5, backgroundColor: C.ink }} />}
  </View>
)
const fark = (n: number | null) => (n === null ? '' : `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n * 10) / 10).toFixed(1).replace('.', ',')}`)
function Alan({ baslik, metin, satir = 2 }: { baslik: string; metin: string | null; satir?: number }) {
  return (
    <View style={{ marginTop: 4 }} wrap={false}>
      <Text style={{ fontSize: 8.5, fontWeight: 600 }}>{baslik}</Text>
      {metin && <Text style={{ fontSize: 9, borderBottomWidth: 0.5, borderBottomColor: C.line, paddingBottom: 2 }}>{metin}</Text>}
      {/* Yazılı alanın altında da elle ekleme için boş satır kalır (büyük alanlarda) */}
      {Array.from({ length: metin ? (satir > 2 ? satir - 2 : 0) : satir }, (_, i) => (
        <View key={i} style={{ height: 15, borderBottomWidth: 0.5, borderBottomColor: C.line }} />
      ))}
    </View>
  )
}

const trK = [s.tr, { paddingVertical: 1.5 }]
const h3K = [s.h3, { marginTop: 7, marginBottom: 3 }]
const paragraf = { fontSize: 9.5, lineHeight: 1.42, marginBottom: 4 }
// Uzun metin 1. sayfadan taşıp 3. sayfa açmasın: harf sayısı eşiği geçince yazı sıklaşır
const paragrafSik = { fontSize: 8.6, lineHeight: 1.32, marginBottom: 3 }
const SIK_ESIK = 2900

function VtBaslik({ d, o, alt }: { d: PdfVeliToplanti; o: PdfVeliToplanti['ogrenciler'][number]; alt: string }) {
  return (
    <>
    <View style={[s.head, { paddingBottom: 6 }]}>
      <View style={s.brandRow}>
        {d.logo !== false && <Image src={logo} style={s.logo} />}
        <View>
          <Text style={[s.brand, { lineHeight: 1.3 }]}>{d.school}</Text>
          <Text style={[s.sub, { lineHeight: 1.3 }]}>{alt}</Text>
        </View>
      </View>
      <View>
        <Text style={{ fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{o.ad}</Text>
        <Text style={[s.sub, { textAlign: 'right' }]}>
          {d.sinif}
          {o.no ? ` · No ${o.no}` : ''} · {d.tarih}
        </Text>
      </View>
    </View>
    <View style={[s.serit, { marginBottom: 8 }]}>
      <View style={{ width: '28%', backgroundColor: C.hl }} />
      <View style={{ flex: 1, backgroundColor: C.primary }} />
    </View>
    </>
  )
}

function VeliToplantiDoc(d: PdfVeliToplanti) {
  const num = useNum()
  const sayfa = [s.page, { fontSize: 9, paddingTop: 28, paddingBottom: 44 }]
  const ayak = (
    <View style={s.foot} fixed>
      <Text>{d.school} · Öğrenci kendi gelişimiyle değerlendirilir.</Text>
      <Text render={sayfaNo} />
    </View>
  )
  return (
    <Document title={`Veli toplantısı · ${d.sinif}`} author={d.school}>
      {d.ogrenciler.flatMap((o, n) => {
        const yazi = [...o.ozet.degerlendirme, ...o.ozet.odevler, ...o.ozet.etutMetin].join('').length > SIK_ESIK ? paragrafSik : paragraf
        return [
        <Sayfa key={`${n}a`} size="A4" style={sayfa}>
          <VtBaslik d={d} o={o} alt="Veli toplantısı · değerlendirme" />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={h3K}>DENEME GELİŞİMİ</Text>
              {o.ozet.denemeler.length ? (
                o.ozet.denemeler.map((x, i) => (
                  <View key={i} style={trK}>
                    <Text style={{ width: '42%' }}>
                      {x.ad} <Text style={{ color: C.muted }}>{x.tarih}</Text>
                      {x.yuzdelik ? <Text style={{ color: C.muted, fontSize: 7.5 }}>{`\n${x.yuzdelik}`}</Text> : null}
                    </Text>
                    <Text style={[num, { width: '18%' }]}>{x.puan}</Text>
                    <Text style={[num, { width: '16%' }]}>{x.net}</Text>
                    <Text style={[num, { width: '24%', color: x.degisim === null ? C.muted : x.degisim >= 0 ? C.primary : C.signal }]}>
                      {x.degisim === null ? '' : `${x.degisim >= 0 ? '↑' : '↓'} ${fark(x.degisim)}`}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: C.muted }}>Bu dönem deneme sonucu yok.</Text>
              )}
              {o.ozet.gelisim && <Text style={{ color: C.muted, marginTop: 2 }}>{o.ozet.gelisim}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={h3K}>DERSLER (SON DENEME NETİ)</Text>
              {o.ozet.dersler.map((x, i) => (
                <View key={i} style={trK}>
                  <Text style={{ width: '58%' }}>{x.ad}</Text>
                  <Text style={[num, { width: '20%' }]}>{x.net}</Text>
                  <Text style={[num, { width: '22%', color: x.fark === null ? C.muted : x.fark >= 0 ? C.primary : C.signal }]}>
                    {x.fark === null ? '' : `${x.fark >= 0 ? '↑' : '↓'} ${fark(x.fark)}`}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          {(o.ozet.guclu.length > 0 || o.ozet.destek.length > 0) && (
            <Text style={{ marginTop: 6 }}>
              {o.ozet.guclu.length ? `Güçlü: ${o.ozet.guclu.join(', ')}` : ''}
              {o.ozet.guclu.length && o.ozet.destek.length ? '   ·   ' : ''}
              {o.ozet.destek.length ? `Desteğe ihtiyaç: ${o.ozet.destek.join(', ')}` : ''}
            </Text>
          )}
          <Text style={[h3K, { marginTop: 10 }]}>DEĞERLENDİRME</Text>
          {o.ozet.degerlendirme.map((t, i) => (
            <Text key={i} style={yazi}>
              {t}
            </Text>
          ))}
          <Text style={[h3K, { marginTop: 8 }]}>ÖDEVLER</Text>
          {o.ozet.odevler.map((t, i) => (
            <Text key={i} style={yazi}>
              {t}
            </Text>
          ))}
          {o.ozet.etutMetin.length > 0 && <Text style={[h3K, { marginTop: 8 }]}>ETÜTLER</Text>}
          {o.ozet.etutMetin.map((t, i) => (
            <Text key={i} style={yazi}>
              {t}
            </Text>
          ))}
          {o.ozet.etutler.length > 0 && (
            <Text style={{ fontSize: 8.5, color: C.muted }}>{o.ozet.etutler.map((e) => `${e.tarih}${e.konu ? ` ${e.konu}` : ''}: ${e.durum}`).join('  ·  ')}</Text>
          )}
          {ayak}
        </Sayfa>,
        <Sayfa key={`${n}b`} size="A4" style={sayfa}>
          <VtBaslik d={d} o={o} alt="Veli toplantısı · görüşme formu" />
          <Text style={h3K}>GÖZLEMLER</Text>
          <View style={[trK, { borderBottomColor: C.ink }]}>
            <Text style={[s.th, { width: '64%' }]}>Madde</Text>
            {['Evet', 'Kısmen', 'Hayır'].map((t) => (
              <Text key={t} style={[s.th, { width: '12%' }]}>
                {t}
              </Text>
            ))}
          </View>
          {d.gozlemler.map(([k, t]) => (
            <View key={k} style={[trK, { paddingVertical: 4 }]} wrap={false}>
              <View style={{ width: '64%' }}>
                <Text>{t}</Text>
                {k === 'odev' && <Text style={{ fontSize: 8, color: C.muted }}>{o.ozet.odevIstatistik}</Text>}
              </View>
              {['evet', 'kismen', 'hayir'].map((v) => (
                <View key={v} style={{ width: '12%', flexDirection: 'row', alignItems: 'center' }}>
                  {isaretli(o.form.gozlemler[k] === v)}
                </View>
              ))}
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 1 }}>
              <Alan baslik="Görüşmeye katılan" metin={o.form.katilan} satir={1} />
            </View>
            <View style={{ flex: 1 }}>
              <Alan baslik="Takip görüşmesi" metin={o.form.takip_tarihi} satir={1} />
            </View>
          </View>
          <View style={{ marginTop: 6 }} />
          <Alan baslik="Velinin görüşü / isteği" metin={o.form.veli_gorusu} satir={5} />
          <View style={{ marginTop: 6 }} />
          <Alan baslik="Birlikte alınan kararlar" metin={o.form.kararlar} satir={5} />
          <View style={{ marginTop: 6 }} />
          <Alan baslik="Öğretmen notu" metin={o.form.notlar} satir={4} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 32 }} wrap={false}>
            {['Öğretmen', 'Veli'].map((t) => (
              <View key={t} style={{ width: '40%', borderTopWidth: 0.5, borderTopColor: C.ink, paddingTop: 3 }}>
                <Text style={{ fontSize: 8, color: C.muted }}>{t} (ad soyad, imza)</Text>
              </View>
            ))}
          </View>
          {ayak}
        </Sayfa>,
        ]
      })}
    </Document>
  )
}

export async function veliToplantiPdfBlob(d: PdfVeliToplanti): Promise<Blob> {
  return uret(<VeliToplantiDoc {...d} />)
}

// ---------------------------------------------------------------- branş veli toplantısı (öğrenci başına bir yaprak)
// Toplantı sonunda veliye teslim edilir: dersin özeti (ödev, deneme, etüt, devamsızlık) ve öğretmenin gözlem formu.
// Sınıf sıralaması / sınıf ortalaması yok; öğretmenin iç notu bu çıktıya girmez. yalnizForm: yalnız gözlem formu basılır.
export interface PdfBransSoru {
  k: string
  metin: string
  /** Boşsa üç seçenekli (Evet / Kısmen / Henüz değil) satır; doluysa seçenekleri satırda yazılır */
  secenekler?: [string, string][]
}
export interface PdfBransToplanti {
  school: string
  logo?: boolean
  sinif: string
  tarih: string
  ders: string
  ogretmen: string
  yalnizForm?: boolean
  uclu: [string, string][]
  bolumler: { baslik: string; sorular: PdfBransSoru[] }[]
  yazi: { k: string; metin: string; satir: number }[]
  ogrenciler: {
    ad: string
    no: string
    ozet: {
      odev: string
      odevler: { baslik: string; tarih: string; durum: string }[]
      denemeler: { ad: string; tarih: string; net: string; degisim: number | null }[]
      egilim: string | null
      konular: string[]
      ek: string[]
    }
    cevaplar: Record<string, string | undefined>
  }[]
}

function BransToplantiDoc(d: PdfBransToplanti) {
  const sayfa = [s.page, { fontSize: 9, paddingTop: 28, paddingBottom: 44 }]
  const ayak = (
    <View style={s.foot} fixed>
      <Text>
        {d.school} · {d.ders} · Öğrenci kendi gelişimiyle değerlendirilir.
      </Text>
      <Text render={sayfaNo} />
    </View>
  )
  return (
    <Document title={`${d.ders} · veli toplantısı · ${d.sinif}`} author={d.school}>
      {d.ogrenciler.map((o, n) => (
        <Sayfa key={n} size="A4" style={sayfa}>
          <View style={[s.head, { paddingBottom: 6 }]}>
            <View style={s.brandRow}>
              {d.logo !== false && <Image src={logo} style={s.logo} />}
              <View>
                <Text style={[s.brand, { lineHeight: 1.3 }]}>{d.school}</Text>
                <Text style={[s.sub, { lineHeight: 1.3 }]}>
                  {d.ders} · veli toplantısı{d.yalnizForm ? ' · gözlem formu' : ''}
                </Text>
              </View>
            </View>
            <View>
              <Text style={{ fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{o.ad}</Text>
              <Text style={[s.sub, { textAlign: 'right' }]}>
                {d.sinif}
                {o.no ? ` · No ${o.no}` : ''} · {d.tarih}
              </Text>
              {d.ogretmen ? <Text style={[s.sub, { textAlign: 'right' }]}>Öğretmen: {d.ogretmen}</Text> : null}
            </View>
          </View>
          <View style={[s.serit, { marginBottom: 6 }]}>
            <View style={{ width: '28%', backgroundColor: C.hl }} />
            <View style={{ flex: 1, backgroundColor: C.primary }} />
          </View>

          {!d.yalnizForm && (
            <>
              <Text style={h3K}>ÖDEVLER</Text>
              <Text style={{ fontSize: 9.5 }}>{o.ozet.odev}</Text>
              {o.ozet.odevler.length > 0 && (
                <Text style={{ fontSize: 8.5, color: C.muted }}>{o.ozet.odevler.map((x) => `${x.tarih} ${x.baslik}: ${x.durum}`).join('  ·  ')}</Text>
              )}
              {o.ozet.denemeler.length > 0 && (
                <>
                  <Text style={h3K}>DENEMELERDE {d.ders.toLocaleUpperCase('tr')}</Text>
                  <View style={[trK, { borderBottomColor: C.ink }]}>
                    <Text style={[s.th, { width: '52%' }]}>Deneme</Text>
                    <Text style={[s.th, { width: '18%' }]}>Tarih</Text>
                    <Text style={[s.th, { width: '15%' }]}>Net</Text>
                    <Text style={[s.th, { width: '15%' }]}>Değişim</Text>
                  </View>
                  {o.ozet.denemeler.map((x, i) => (
                    <View key={i} style={trK} wrap={false}>
                      <Text style={{ width: '52%' }}>{x.ad}</Text>
                      <Text style={{ width: '18%', color: C.muted }}>{x.tarih}</Text>
                      <Text style={{ width: '15%', fontWeight: 600 }}>{x.net}</Text>
                      <Text style={{ width: '15%', color: x.degisim === null ? C.muted : x.degisim >= 0 ? C.primary : C.signal }}>
                        {x.degisim === null ? '—' : `${x.degisim >= 0 ? '↑' : '↓'} ${fark(x.degisim)}`}
                      </Text>
                    </View>
                  ))}
                  {o.ozet.egilim && <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 2 }}>{o.ozet.egilim}</Text>}
                  {o.ozet.konular.length > 0 && (
                    <Text style={{ fontSize: 9, marginTop: 3 }}>
                      <Text style={{ fontWeight: 600 }}>Üzerinde duracağımız konular: </Text>
                      {o.ozet.konular.join(' · ')}
                    </Text>
                  )}
                </>
              )}
              {o.ozet.ek.length > 0 && <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 4 }}>{o.ozet.ek.join('  ·  ')}</Text>}
            </>
          )}

          {d.bolumler.map((b) => {
            const uclu = b.sorular.filter((q) => !q.secenekler)
            const secim = b.sorular.filter((q) => q.secenekler)
            return (
              <View key={b.baslik}>
                <View style={[trK, { borderBottomColor: C.ink, marginTop: 7 }]}>
                  <Text style={[s.th, { width: '58%' }]}>{b.baslik.toLocaleUpperCase('tr')}</Text>
                  {d.uclu.map(([k, t]) => (
                    <Text key={k} style={[s.th, { width: '14%' }]}>
                      {t}
                    </Text>
                  ))}
                </View>
                {uclu.map((q) => (
                  <View key={q.k} style={[trK, { paddingVertical: d.yalnizForm ? 4 : 1.8 }]} wrap={false}>
                    <Text style={{ width: '58%' }}>{q.metin}</Text>
                    {d.uclu.map(([k]) => (
                      <View key={k} style={{ width: '14%', flexDirection: 'row', alignItems: 'center' }}>
                        {isaretli(o.cevaplar[q.k] === k)}
                      </View>
                    ))}
                  </View>
                ))}
                {secim.map((q) => (
                  <View key={q.k} style={[trK, { paddingVertical: d.yalnizForm ? 4 : 1.8 }]} wrap={false}>
                    <Text style={{ width: '38%' }}>{q.metin}</Text>
                    <View style={{ width: '62%', flexDirection: 'row', flexWrap: 'wrap' }}>
                      {q.secenekler!.map(([k, t]) => (
                        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 10 }}>
                          {isaretli(o.cevaplar[q.k] === k)}
                          <Text style={{ fontSize: 8.5 }}>{t}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )
          })}
          <View style={{ marginTop: 4 }} />
          {d.yazi.map((q) => (
            <Alan key={q.k} baslik={q.metin} metin={o.cevaplar[q.k] ?? null} satir={d.yalnizForm ? q.satir + 1 : 1} />
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: d.yalnizForm ? 30 : 16 }} wrap={false}>
            {['Öğretmen', 'Veli'].map((t) => (
              <View key={t} style={{ width: '40%', borderTopWidth: 0.5, borderTopColor: C.ink, paddingTop: 3 }}>
                <Text style={{ fontSize: 8, color: C.muted }}>{t} (ad soyad, imza)</Text>
              </View>
            ))}
          </View>
          {ayak}
        </Sayfa>
      ))}
    </Document>
  )
}

export async function bransToplantiPdfBlob(d: PdfBransToplanti): Promise<Blob> {
  return uret(<BransToplantiDoc {...d} />)
}
