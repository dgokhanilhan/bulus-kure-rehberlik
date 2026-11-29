// Gözetmen çizelgesi çıktısı (bağımsız modül, 0048): A4 yatay PDF ve paylaşılabilir PNG görsel.
// Yalnız "PDF indir" / "Görsel indir"e basılınca yüklenir. Veri: gozetmenCizelge.ts → cizelgeVerisi.
// Bölünen gözetimde her öğretmen kendi satırında, saatiyle yazılır; hiçbir ad kesilmez.
import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import sansRegular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import sansMedium from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Medium.woff?url'
import sansSemi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import sansBold from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Bold.woff?url'
import logo from '@/assets/okul-logo.jpg?url'
import { sar, tarihParcala, type Cizelge, type CizelgeParca } from './gozetmenCizelge'

export type { Cizelge } from './gozetmenCizelge'

Font.registerHyphenationCallback((w) => [w])

// Yazı tipi her PDF'te yeni bir aile adıyla kaydedilir: react-pdf aynı yazı tipi nesnesini sonraki belgede yeniden
// kullanınca önceki belgede geçen harflere bağlı olarak bazı harfler düşüyor (ör. "İlker"den sonra "Işık" → "şık").
let surum = 0
function yeniAile() {
  const family = `GzPlex${++surum}`
  Font.register({
    family,
    fonts: [{ src: sansRegular }, { src: sansMedium, fontWeight: 500 }, { src: sansSemi, fontWeight: 600 }, { src: sansBold, fontWeight: 700 }],
  })
  return family
}

const C = {
  ink: '#1b2a2f',
  muted: '#56636a',
  line: '#e3ddd0',
  zebra: '#faf8f3',
  primary: '#1f5f5b',
  primarySoft: '#e3efec',
  bar2: '#7fb3ab',
  faint: '#b9b3a6',
  onPrimary: '#ffffff',
  paper: '#f6f3ec',
}
const s = StyleSheet.create({
  page: {
    paddingTop: 26,
    paddingHorizontal: 36,
    paddingBottom: 38,
    fontSize: 10,
    color: C.ink,
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  school: {
    fontSize: 8.5,
    fontWeight: 600,
    color: C.primary,
    letterSpacing: 1.2,
  },
  title: { fontSize: 17.5, fontWeight: 700, marginTop: 1 },
  exam: { fontSize: 10, color: C.muted },
  rule: { height: 2, backgroundColor: C.ink, marginTop: 8, marginBottom: 9 },
  th: {
    flexDirection: 'row',
    backgroundColor: C.primary,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
  thCell: { paddingVertical: 6, paddingHorizontal: 10, color: C.onPrimary },
  tr: {
    flexDirection: 'row',
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    alignItems: 'center',
    minHeight: 23,
  },
  cell: { paddingVertical: 4, paddingHorizontal: 10 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: C.primarySoft,
    color: C.primary,
    fontWeight: 700,
    fontSize: 10.5,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  part: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  bar: { flexDirection: 'row', height: 3, marginTop: 3 },
  h2: { fontSize: 11, fontWeight: 700, color: C.primary },
  ogrTh: {
    flexDirection: 'row',
    borderBottomWidth: 1.4,
    borderBottomColor: C.ink,
    paddingBottom: 3,
  },
  ogrThText: {
    fontSize: 7,
    fontWeight: 600,
    color: C.muted,
    letterSpacing: 0.6,
    paddingHorizontal: 5,
  },
  ogrTr: {
    flexDirection: 'row',
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    paddingVertical: 2.4,
  },
  ogrTd: { paddingHorizontal: 5, fontSize: 8.8 },
  foot: {
    position: 'absolute',
    bottom: 16,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: C.muted,
    borderTopWidth: 0.6,
    borderTopColor: C.line,
    paddingTop: 5,
  },
})

function Hucre({ parts, dk }: { parts: CizelgeParca[]; dk: number }) {
  if (!parts.length) return <Text style={{ color: C.faint }}>—</Text>
  if (parts.length === 1 && !parts[0]!.saat) return <Text style={{ fontWeight: 500, fontSize: 10.5 }}>{parts[0]!.ad}</Text>
  return (
    <View>
      {parts.map((p, i) => (
        <View key={i} style={[s.part, i ? { marginTop: 1.5 } : {}]}>
          <Text
            style={{
              fontWeight: 500,
              fontSize: 10.5,
              flexShrink: 1,
              paddingRight: 6,
            }}
          >
            {p.ad}
          </Text>
          {p.saat && (
            <Text style={{ fontSize: 9, color: C.muted }}>
              {p.saat}
              <Text style={{ color: C.primary, fontWeight: 600 }}>{`  ${p.dk} dk`}</Text>
            </Text>
          )}
        </View>
      ))}
      {parts.length > 1 && (
        <View style={s.bar}>
          {parts.map((p, i) => (
            <View
              key={i}
              style={{
                flexGrow: p.dk / Math.max(1, dk),
                flexBasis: 0,
                backgroundColor: i % 2 ? C.bar2 : C.primary,
                borderRadius: 1.5,
                marginLeft: i ? 2 : 0,
              }}
            />
          ))}
        </View>
      )}
    </View>
  )
}

function OgretmenTablosu({ d, list, yan }: { d: Cizelge; list: Cizelge['ogretmenler']; yan?: boolean }) {
  const n = d.oturumlar.length
  const w0 = n > 2 ? 28 : 34
  const wt = 13
  const wc = (100 - w0 - wt) / Math.max(1, n)
  return (
    <View style={yan ? { flexGrow: 1, flexBasis: 0 } : {}}>
      <View style={s.ogrTh}>
        <Text style={[s.ogrThText, { width: `${w0}%` }]}>ÖĞRETMEN</Text>
        {d.oturumlar.map((o, i) => (
          <Text key={i} style={[s.ogrThText, { width: `${wc}%` }]}>
            {(o.ust || o.ad).toLocaleUpperCase('tr')}
          </Text>
        ))}
        <Text style={[s.ogrThText, { width: `${wt}%`, textAlign: 'right' }]}>TOPLAM</Text>
      </View>
      {list.map((t) => (
        <View key={t.ad} style={s.ogrTr} wrap={false}>
          <Text style={[s.ogrTd, { width: `${w0}%`, fontWeight: 600 }]}>{t.ad}</Text>
          {t.gorevler.map((gs, i) => (
            <View key={i} style={[s.ogrTd, { width: `${wc}%` }]}>
              {gs.length ? (
                gs.map((g, j) => (
                  <Text key={j}>
                    <Text style={{ fontWeight: 600 }}>{g.yer}</Text>
                    <Text style={{ color: C.muted, fontSize: 8 }}>{`  ${g.saat ?? 'tamamı'}`}</Text>
                  </Text>
                ))
              ) : (
                <Text style={{ color: C.faint }}>—</Text>
              )}
            </View>
          ))}
          <Text
            style={[
              s.ogrTd,
              {
                width: `${wt}%`,
                textAlign: 'right',
                fontWeight: 600,
                color: C.primary,
              },
            ]}
          >
            {t.dk} dk
          </Text>
        </View>
      ))}
    </View>
  )
}

function Doc({ aile, ...d }: Cizelge & { aile: string }) {
  const n = d.oturumlar.length
  const salon = d.rows.some((r) => r.salon)
  const w0 = n > 2 ? 9 : 8
  const w1 = salon ? 10 : 0
  const wc = (100 - w0 - w1) / Math.max(1, n)
  const [gun, haftaGunu] = tarihParcala(d.date)
  const bolunen = [...d.rows.flatMap((r) => r.cells), ...d.dinlendirici].some((c) => c.length > 1)
  // Kısa liste iki sütunda yan yana; uzun liste tek tabloda sayfalara bölünür
  const ikiSutun = d.ogretmenler.length >= 8 && d.ogretmenler.length <= 24 && n <= 2
  const yari = Math.ceil(d.ogretmenler.length / 2)
  return (
    <Document title={`Gözetmen çizelgesi · ${d.title}`} author={d.school} language="tr">
      <Page size="A4" orientation="landscape" style={[s.page, { fontFamily: aile }]}>
        <View style={s.head}>
          {d.logo !== false && <Image src={logo} style={s.logo} />}
          <View style={{ flexGrow: 1 }}>
            <Text style={s.school}>{d.school.toLocaleUpperCase('tr')}</Text>
            <Text style={s.title}>Gözetmen Çizelgesi</Text>
            <Text style={s.exam}>{d.title}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 14, fontWeight: 700 }}>{gun}</Text>
            {haftaGunu ? <Text style={{ fontSize: 10, color: C.muted }}>{haftaGunu}</Text> : null}
          </View>
        </View>
        <View style={s.rule} />

        {/* Sabit başlık yalnız sınıf tablosunun sürdüğü sayfalarda tekrar eder */}
        <View>
          <View style={s.th} fixed>
            <View style={[s.thCell, { width: `${w0}%`, justifyContent: 'center' }]}>
              <Text style={{ fontWeight: 600 }}>Sınıf</Text>
            </View>
            {w1 > 0 && (
              <View style={[s.thCell, { width: `${w1}%`, justifyContent: 'center' }]}>
                <Text style={{ fontWeight: 600 }}>Salon</Text>
              </View>
            )}
            {d.oturumlar.map((o, i) => (
              <View key={i} style={[s.thCell, { width: `${wc}%` }]}>
                {o.ust ? (
                  <Text
                    style={{
                      fontSize: 7,
                      fontWeight: 500,
                      letterSpacing: 0.8,
                      opacity: 0.85,
                    }}
                  >
                    {o.ust.toLocaleUpperCase('tr')}
                  </Text>
                ) : null}
                <Text style={{ fontSize: 12, fontWeight: 700 }}>{o.ad}</Text>
                <Text style={{ fontSize: 9, fontWeight: 600 }}>
                  {o.saat} · {o.dk} dk
                </Text>
              </View>
            ))}
          </View>
          {d.rows.map((r, i) => (
            <View key={r.sinif} style={[s.tr, { backgroundColor: i % 2 ? C.zebra : '#ffffff' }]} wrap={false}>
              <View style={[s.cell, { width: `${w0}%` }]}>
                <Text style={s.badge}>{r.sinif}</Text>
              </View>
              {w1 > 0 && <Text style={[s.cell, { width: `${w1}%` }]}>{r.salon}</Text>}
              {r.cells.map((c, j) => (
                <View key={j} style={[s.cell, { width: `${wc}%` }]}>
                  <Hucre parts={c} dk={d.oturumlar[j]!.dk} />
                </View>
              ))}
            </View>
          ))}
          {d.dinlendirici.some((c) => c.length) && (
            <View style={[s.tr, { backgroundColor: C.paper }]} wrap={false}>
              <View style={[s.cell, { width: `${w0 + w1}%` }]}>
                <Text style={{ fontWeight: 600, fontSize: 9, color: C.primary }}>Dinlendirici</Text>
              </View>
              {d.dinlendirici.map((c, j) => (
                <View key={j} style={[s.cell, { width: `${wc}%` }]}>
                  <Hucre parts={c} dk={d.oturumlar[j]!.dk} />
                </View>
              ))}
            </View>
          )}
        </View>
        {bolunen && (
          <Text style={{ marginTop: 6, fontSize: 8, color: C.muted }}>
            <Text style={{ fontWeight: 600, color: C.ink }}>Bölünen gözetim: </Text>
            Sınıfta o saatte dersi olan öğretmenler kendi ders saatlerinde gözetmenlik yapar; aradaki ortak teneffüs eşit bölünür, devir teslim teneffüsün
            ortasındadır.
          </Text>
        )}
        {d.note ? (
          <Text style={{ marginTop: 6, fontSize: 9, color: C.muted }}>
            <Text style={{ fontWeight: 600, color: C.ink }}>Not: </Text>
            {d.note}
          </Text>
        ) : null}

        {d.ogretmenler.length > 0 && (
          <View style={{ marginTop: 12 }} wrap={!ikiSutun}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                marginBottom: 6,
              }}
              minPresenceAhead={60}
            >
              <Text style={s.h2}>Öğretmen bazında görevler</Text>
              <Text
                style={{
                  fontSize: 8,
                  color: C.muted,
                  marginLeft: 8,
                  marginBottom: 1,
                }}
              >
                {d.ogretmenler.length} öğretmen · toplam, sınav içinde gözetmenlik yaptığı dakikadır
              </Text>
            </View>
            {ikiSutun ? (
              <View style={{ flexDirection: 'row' }}>
                <OgretmenTablosu d={d} list={d.ogretmenler.slice(0, yari)} yan />
                <View style={{ width: 26 }} />
                <OgretmenTablosu d={d} list={d.ogretmenler.slice(yari)} yan />
              </View>
            ) : (
              <OgretmenTablosu d={d} list={d.ogretmenler} />
            )}
          </View>
        )}

        <View style={s.foot} fixed>
          <Text>
            {d.school} · Gözetmen çizelgesi · Hazırlanma: {d.printed}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}

export const cizelgePdf = (d: Cizelge): Promise<Blob> => pdf(<Doc {...d} aile={yeniAile()} />).toBlob()

// ---------- Paylaşım görseli (PNG) ----------
const FONT = '"IBM Plex Sans", system-ui, sans-serif'
const font = (px: number, w = 400) => `${w} ${px}px ${FONT}`

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]) {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r
  g.beginPath()
  g.moveTo(x + a, y)
  g.lineTo(x + w - b, y)
  g.quadraticCurveTo(x + w, y, x + w, y + b)
  g.lineTo(x + w, y + h - c)
  g.quadraticCurveTo(x + w, y + h, x + w - c, y + h)
  g.lineTo(x + d, y + h)
  g.quadraticCurveTo(x, y + h, x, y + h - d)
  g.lineTo(x, y + a)
  g.quadraticCurveTo(x, y, x + a, y)
  g.closePath()
}

/** Paylaşım için yüksek çözünürlüklü PNG (mesajlaşma uygulamalarında okunaklı). Satır yüksekliği içeriğe göre uzar. */
export async function cizelgePng(d: Cizelge): Promise<Blob> {
  const k = 2
  const OUT = 40 // kartın dış boşluğu
  const IN = 44 // kartın iç boşluğu
  const n = d.oturumlar.length
  const salon = d.rows.some((r) => r.salon)
  const col0 = 120
  const colS = salon ? 130 : 0
  const colW = n >= 3 ? 400 : 456
  const W = Math.max(960, OUT * 2 + IN * 2 + col0 + colS + n * colW)
  const restW = (W - OUT * 2 - IN * 2 - col0 - colS) / Math.max(1, n)
  const PX = 22 // hücre yatay boşluğu
  const LH = 27 // satır aralığı
  const NAME = 19
  const TIME = 16

  // Yazı tipi (Türkçe harfler dahil) yüklenmeden ölçülürse satırlar kayar
  await Promise.all([400, 500, 600].map((w) => document.fonts?.load(font(18, w), 'ÇĞİÖŞÜçğıöşü Aa0').catch(() => null))).catch(() => null)

  const meas = document.createElement('canvas').getContext('2d')!
  const width = (t: string, f: string) => {
    meas.font = f
    return meas.measureText(t).width
  }
  const timeText = (p: CizelgeParca) => `${p.saat}`
  const dkText = (p: CizelgeParca) => `${p.dk} dk`
  const timeW = (p: CizelgeParca) => width(timeText(p), font(TIME)) + 8 + width(dkText(p), font(TIME, 600))

  type Lay = { lines: string[][]; h: number }
  const layCell = (parts: CizelgeParca[], w: number): Lay => {
    const inner = w - PX * 2
    if (!parts.length) return { lines: [['—']], h: LH }
    if (parts.length === 1 && !parts[0]!.saat) {
      const ls = sar((t) => width(t, font(NAME, 500)), parts[0]!.ad, inner)
      return { lines: [ls], h: ls.length * LH }
    }
    const lines = parts.map((p) => sar((t) => width(t, font(NAME, 500)), p.ad, inner - (p.saat ? timeW(p) + 12 : 0)))
    const h = lines.reduce((a, l) => a + l.length * LH, 0) + (parts.length - 1) * 4 + (parts.length > 1 ? 14 : 0)
    return { lines, h }
  }

  const headH = 150 // logo + başlık + çizgi
  const thH = 112
  const rowPad = 16
  const body = [
    ...d.rows.map((r) => ({
      kind: 'row' as const,
      label: r.sinif,
      salon: r.salon,
      cells: r.cells,
    })),
    ...(d.dinlendirici.some((c) => c.length)
      ? [
          {
            kind: 'din' as const,
            label: 'Dinlendirici',
            salon: '',
            cells: d.dinlendirici,
          },
        ]
      : []),
  ].map((r) => {
    const lays = r.cells.map((c) => layCell(c, restW))
    return {
      ...r,
      lays,
      h: Math.max(52, ...lays.map((l) => l.h + rowPad * 2)),
    }
  })
  const bolunen = [...d.rows.flatMap((r) => r.cells), ...d.dinlendirici].some((c) => c.length > 1)
  const noteLines = d.note ? sar((t) => width(t, font(15)), `Not: ${d.note}`, W - OUT * 2 - IN * 2) : []
  const footH = 22 + noteLines.length * 22 + 34
  const H = OUT * 2 + IN + headH + thH + body.reduce((a, r) => a + r.h, 0) + footH + 8

  const cv = document.createElement('canvas')
  cv.width = W * k
  cv.height = H * k
  const g = cv.getContext('2d')!
  g.scale(k, k)
  g.fillStyle = C.paper
  g.fillRect(0, 0, W, H)
  g.save()
  g.shadowColor = 'rgba(27,42,47,0.07)'
  g.shadowBlur = 36
  g.shadowOffsetY = 10
  g.fillStyle = '#ffffff'
  rr(g, OUT, OUT, W - OUT * 2, H - OUT * 2, 24)
  g.fill()
  g.restore()

  const L = OUT + IN
  const R = W - OUT - IN
  let y = OUT + IN
  // Başlık
  const img =
    d.logo === false
      ? null
      : await new Promise<HTMLImageElement | null>((res) => {
          const i = new window.Image()
          i.onload = () => res(i)
          i.onerror = () => res(null)
          i.src = logo
        })
  let tx = L
  if (img) {
    g.save()
    g.beginPath()
    g.arc(L + 38, y + 40, 38, 0, Math.PI * 2)
    g.clip()
    g.drawImage(img, L, y + 2, 76, 76)
    g.restore()
    tx = L + 96
  }
  g.textBaseline = 'alphabetic'
  g.fillStyle = C.primary
  g.font = font(15, 600)
  const okul = d.school.toLocaleUpperCase('tr')
  let ox = tx
  for (const ch of okul) {
    g.fillText(ch, ox, y + 16)
    ox += g.measureText(ch).width + 1.8
  }
  g.fillStyle = C.ink
  g.font = font(38, 600)
  g.fillText('Gözetmen Çizelgesi', tx, y + 58)
  g.fillStyle = C.muted
  g.font = font(19)
  g.fillText(d.title, tx, y + 86)
  const [gun, haftaGunu] = tarihParcala(d.date)
  g.textAlign = 'right'
  g.fillStyle = C.ink
  g.font = font(26, 600)
  g.fillText(gun, R, y + 44)
  g.fillStyle = C.muted
  g.font = font(18)
  if (haftaGunu) g.fillText(haftaGunu, R, y + 70)
  g.textAlign = 'left'
  y += 120
  g.fillStyle = C.ink
  rr(g, L, y, R - L, 3, 1.5)
  g.fill()
  y += 30

  // Tablo başlığı
  g.fillStyle = C.primary
  rr(g, L, y, R - L, thH, [12, 12, 0, 0])
  g.fill()
  const sx = salon ? L + col0 + colS : L + col0
  g.fillStyle = C.onPrimary
  g.font = font(19, 600)
  g.fillText('Sınıf', L + PX, y + thH / 2 + 7)
  if (salon) g.fillText('Salon', L + col0 + PX, y + thH / 2 + 7)
  d.oturumlar.forEach((o, i) => {
    const x = sx + i * restW + PX
    const top = o.ust ? y + 32 : y + 50
    if (o.ust) {
      g.globalAlpha = 0.82
      g.font = font(12.5, 500)
      let cx = x
      for (const ch of o.ust.toLocaleUpperCase('tr')) {
        g.fillText(ch, cx, y + 30)
        cx += g.measureText(ch).width + 1.2
      }
      g.globalAlpha = 1
    }
    g.font = font(22, 600)
    g.fillText(sar((t) => width(t, font(22, 600)), o.ad, restW - PX * 2)[0]!, x, top + 26)
    g.font = font(16, 600)
    g.fillText(`${o.saat} · ${o.dk} dk`, x, top + 52)
  })
  y += thH

  // Satırlar
  body.forEach((r, ri) => {
    g.fillStyle = r.kind === 'din' ? C.paper : ri % 2 ? C.zebra : '#ffffff'
    g.fillRect(L, y, R - L, r.h)
    g.fillStyle = C.line
    g.fillRect(L, y + r.h - 1, R - L, 1)
    const mid = y + r.h / 2
    if (r.kind === 'row') {
      g.font = font(19, 600)
      const bw = width(r.label, font(19, 600)) + 24
      g.fillStyle = C.primarySoft
      rr(g, L + PX - 4, mid - 18, bw, 36, 8)
      g.fill()
      g.fillStyle = C.primary
      g.fillText(r.label, L + PX + 8, mid + 7)
    } else {
      g.fillStyle = C.primary
      g.font = font(16, 600)
      g.fillText(r.label, L + PX - 4, mid + 6)
    }
    if (salon && r.salon) {
      g.fillStyle = C.ink
      g.font = font(17)
      g.fillText(r.salon, L + col0 + PX, mid + 6)
    }
    r.cells.forEach((parts, ci) => {
      const lay = r.lays[ci]!
      const x0 = sx + ci * restW + PX
      const x1 = sx + (ci + 1) * restW - PX
      let cy = mid - lay.h / 2
      if (!parts.length) {
        g.fillStyle = C.faint
        g.font = font(NAME)
        g.fillText('—', x0, cy + 20)
        return
      }
      parts.forEach((p, pi) => {
        const ls = lay.lines[pi] ?? []
        g.fillStyle = C.ink
        g.font = font(NAME, 500)
        ls.forEach((t, li) => g.fillText(t, x0, cy + 20 + li * LH))
        if (p.saat) {
          g.textAlign = 'right'
          g.font = font(TIME, 600)
          g.fillStyle = C.primary
          const dkx = x1
          g.fillText(dkText(p), dkx, cy + 20)
          g.font = font(TIME)
          g.fillStyle = C.muted
          g.fillText(timeText(p), dkx - width(dkText(p), font(TIME, 600)) - 8, cy + 20)
          g.textAlign = 'left'
        }
        cy += ls.length * LH + 4
      })
      if (parts.length > 1) {
        const total = parts.reduce((a, p) => a + p.dk, 0) || 1
        const gap = 4
        let bx = x0
        const bw = x1 - x0 - gap * (parts.length - 1)
        parts.forEach((p, pi) => {
          const w = (bw * p.dk) / total
          g.fillStyle = pi % 2 ? C.bar2 : C.primary
          rr(g, bx, cy + 4, w, 5, 2.5)
          g.fill()
          bx += w + gap
        })
      }
    })
    y += r.h
  })

  // Alt bilgi
  y += 26
  g.font = font(15)
  g.fillStyle = C.muted
  noteLines.forEach((t) => {
    g.fillText(t, L, y)
    y += 22
  })
  g.font = font(14)
  if (bolunen) g.fillText('Bölünen gözetimlerde her öğretmenin saati ayrı satırda; ortak teneffüs eşit bölünür.', L, y + 4)
  g.textAlign = 'right'
  g.fillText(`Hazırlanma: ${d.printed}`, R, y + 4)
  g.textAlign = 'left'
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Görsel oluşturulamadı'))), 'image/png'))
}
