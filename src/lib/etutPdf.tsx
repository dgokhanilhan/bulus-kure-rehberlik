// Cumartesi etüt programı PDF'leri (0051). Yalnız "PDF indir"de seçilince yüklenir. Üç biçim:
//  · etutPdf         — tablo: A4 yatay, öğretmen × 5 ders, büyük ve koyu yazı (pano / çıktı)
//  · etutPdfOgretmen — 1. sayfalar adsız özet çizelge, sonra her öğretmene A4 dikey kendi sayfası (adlar numaralı)
//  · etutPdfTelefon  — her öğretmene telefon ekranı boyunda bir sayfa (WhatsApp'ta yakınlaştırmadan okunur)
// Telefonda küçük okunduğu için 11 Aralık 2026'da yazı boyutları büyütüldü (eski tablo 8,5 pt'ydi).
import type { ReactNode } from 'react'
import { Document, Font, Image, Page, Text, View, pdf } from '@react-pdf/renderer'
import sansRegular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import sansSemi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import logo from '@/assets/okul-logo.jpg?url'
import { yaziTipiAilesi } from './pdfFont'

const yeniAile = yaziTipiAilesi('EtPlex', [{ src: sansRegular }, { src: sansSemi, fontWeight: 600 }])
Font.registerHyphenationCallback((w) => [w])

export type EtutPdfHucre =
  | {
      tur: 'etut'
      konu: string
      salon: string
      /** Tabloda yazılan öğrenciler: sınıfın/grubun tamamıysa "5/A (tüm sınıf)" / grup adı */
      ogrenciler: string[]
      /** Öğretmen sayfasında tek tek yazılan adlar (yoksa ogrenciler) */
      adlar?: string[]
      /** Öğrenci sayısı (yoksa adların sayısı) */
      sayi?: number
    }
  | { tur: 'mesgul'; aciklama: string; renk?: 'gozetmen' | 'toplanti' | 'izinli' | null }

export interface EtutPdfVeri {
  school: string
  title: string // ör. "Ortaokul · 17 Ekim 2026 Cumartesi"
  durum: string
  saatler: { bas: string; bit: string }[]
  satirlar: { ogretmen: string; hucreler: (EtutPdfHucre | null)[] }[]
  printed: string
  logo?: boolean
}

const C = { ink: '#1b2a2f', muted: '#3f4b51', soft: '#6b767b', line: '#d9d3c6', head: '#1f5f5b', headInk: '#d7e6e2', zebra: '#f6f3ec', primary: '#1f5f5b', busy: '#ece6d9', paper: '#f6f3ec', gold: '#e7c57a' }
// Renkli meşgul hücreleri (ekrandakiyle aynı aile): zemin + koyu yazı
const RENK = {
  gozetmen: { bg: '#f8e7b5', ink: '#6b4a00' },
  toplanti: { bg: '#d9e6f7', ink: '#1d4677' },
  izinli: { bg: '#e8e0f2', ink: '#4d3a6e' },
}
const mesgulZemin = (h: Extract<EtutPdfHucre, { tur: 'mesgul' }>) => (h.renk ? RENK[h.renk].bg : C.busy)
const mesgulYazi = (h: Extract<EtutPdfHucre, { tur: 'mesgul' }>) => (h.renk ? RENK[h.renk].ink : C.muted)

/** "7. sınıflar · Pekiştirme · X" → "Pekiştirme · X"; sınıf, sayının önüne ayrıca yazılır */
export const sadeKonu = (k: string) => k.replace(/^\s*\d{1,2}\.\s*sınıf(lar)?\s*[·\-–—:]\s*/iu, '').trim() || k.trim() || 'Etüt'
export const sinifOnEki = (k: string) => {
  const m = /^\s*(\d{1,2})\.\s*sınıf/iu.exec(k)
  return m ? `${m[1]}. sınıf · ` : ''
}
const sayisi = (h: Extract<EtutPdfHucre, { tur: 'etut' }>) => h.sayi ?? (h.adlar ?? h.ogrenciler).length
const ozetYazi = (h: Extract<EtutPdfHucre, { tur: 'etut' }>) => `${sinifOnEki(h.konu)}${sayisi(h)} öğrenci`

function Baslik({ d, ust, alt }: { d: EtutPdfVeri; ust: string; alt: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: C.ink, paddingBottom: 8, marginBottom: 8 }}>
      {d.logo !== false && <Image src={logo} style={{ width: 34, height: 34, marginRight: 10 }} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 10, color: C.muted }}>{ust}</Text>
        <Text style={{ fontSize: 17, fontWeight: 600 }}>{alt}</Text>
      </View>
      <Text style={{ fontSize: 10, color: C.muted }}>{d.durum}</Text>
    </View>
  )
}
function Alt({ d, sol, sag }: { d: EtutPdfVeri; sol: number; sag: number }) {
  return (
    <View style={{ position: 'absolute', bottom: 14, left: sol, right: sag, flexDirection: 'row', justifyContent: 'space-between', fontSize: 9, color: C.muted }} fixed>
      <Text>
        {d.school} · Cumartesi etüt programı · Hazırlanma: {d.printed}
      </Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  )
}

/** Başlık satırı (her sayfada tekrar eder) */
function TabloBasi({ d, w0, wc, tekSatir }: { d: EtutPdfVeri; w0: number; wc: number; tekSatir?: boolean }) {
  const hucre = { paddingVertical: 5, paddingHorizontal: 6, borderRightWidth: 0.5, borderRightColor: C.line }
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.head }} fixed>
      <Text style={[hucre, { width: `${w0}%`, fontWeight: 600, color: '#fff', fontSize: 12 }]}>Öğretmen</Text>
      {d.saatler.map((x, i) =>
        tekSatir ? (
          <Text key={i} style={[hucre, { width: `${wc}%`, color: '#fff', fontWeight: 600, fontSize: 12 }]}>
            {i + 1}. ders <Text style={{ fontWeight: 400, color: C.headInk }}>{x.bas}</Text>
          </Text>
        ) : (
          <View key={i} style={[hucre, { width: `${wc}%` }]}>
            <Text style={{ fontWeight: 600, color: '#fff', fontSize: 13 }}>{i + 1}. ders</Text>
            <Text style={{ fontSize: 11, color: C.headInk }}>
              {x.bas}–{x.bit}
            </Text>
          </View>
        ),
      )}
    </View>
  )
}

// ---------- 1) Tablo ----------
function Tablo({ d, aile }: { d: EtutPdfVeri; aile: string }) {
  const w0 = 14
  const wc = (100 - w0) / 5
  const hucre = { paddingVertical: 6, paddingHorizontal: 6, borderRightWidth: 0.5, borderRightColor: C.line }
  return (
    <Page size="A4" orientation="landscape" style={{ padding: 22, paddingBottom: 38, fontSize: 11, color: C.ink, fontFamily: aile }}>
      <Baslik d={d} ust={d.school} alt={`Cumartesi Etüt Programı · ${d.title}`} />
      <TabloBasi d={d} w0={w0} wc={wc} />
      {d.satirlar.map((r, i) => (
        <View key={r.ogretmen} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: i % 2 ? C.zebra : '#ffffff' }} wrap={false}>
          <Text style={[hucre, { width: `${w0}%`, fontWeight: 600, fontSize: 12.5 }]}>{r.ogretmen}</Text>
          {r.hucreler.map((h, j) => (
            <View key={j} style={[hucre, { width: `${wc}%` }, h?.tur === 'mesgul' ? { backgroundColor: mesgulZemin(h) } : {}]}>
              {!h ? (
                <Text style={{ color: C.soft }}>—</Text>
              ) : h.tur === 'mesgul' ? (
                <Text style={{ color: mesgulYazi(h), fontWeight: 600, fontSize: 12 }}>{h.aciklama || 'Meşgul'}</Text>
              ) : (
                <>
                  <Text style={{ fontWeight: 600, fontSize: 12 }}>{sadeKonu(h.konu)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 3, flexWrap: 'wrap' }}>
                    {h.salon ? (
                      <Text style={{ backgroundColor: C.primary, color: '#fff', fontWeight: 600, fontSize: 11, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3, marginRight: 5 }}>
                        {h.salon}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{ozetYazi(h)}</Text>
                  </View>
                  {h.ogrenciler.length ? <Text style={{ fontSize: 10.5, lineHeight: 1.35 }}>{h.ogrenciler.join(', ')}</Text> : null}
                </>
              )}
            </View>
          ))}
        </View>
      ))}
      <Alt d={d} sol={22} sag={22} />
    </Page>
  )
}

// ---------- 2) Özet çizelge + öğretmen sayfaları ----------
function Ozet({ d, aile }: { d: EtutPdfVeri; aile: string }) {
  const w0 = 16
  const wc = (100 - w0) / 5
  const hucre = { paddingVertical: 3, paddingHorizontal: 6, borderRightWidth: 0.5, borderRightColor: C.line }
  return (
    <Page size="A4" orientation="landscape" style={{ padding: 22, paddingBottom: 36, fontSize: 11, color: C.ink, fontFamily: aile }}>
      <Baslik d={d} ust={`${d.school} · Cumartesi Etüt Programı`} alt={`Özet çizelge · ${d.title}`} />
      <TabloBasi d={d} w0={w0} wc={wc} tekSatir />
      {d.satirlar.map((r, i) => (
        <View key={r.ogretmen} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: i % 2 ? C.zebra : '#ffffff' }} wrap={false}>
          <Text style={[hucre, { width: `${w0}%`, fontWeight: 600, fontSize: 12 }]}>{r.ogretmen}</Text>
          {r.hucreler.map((h, j) => (
            <View key={j} style={[hucre, { width: `${wc}%` }, h?.tur === 'mesgul' ? { backgroundColor: mesgulZemin(h) } : {}]}>
              {!h ? (
                <Text style={{ color: C.soft }}>—</Text>
              ) : h.tur === 'mesgul' ? (
                <Text style={{ fontWeight: 600, color: mesgulYazi(h) }}>{h.aciklama || 'Meşgul'}</Text>
              ) : (
                <>
                  <Text style={{ fontWeight: 600, fontSize: 10.5 }}>{sadeKonu(h.konu)}</Text>
                  <Text style={{ fontSize: 10.5, color: C.muted }}>
                    {h.salon ? <Text style={{ color: C.primary, fontWeight: 600 }}>{h.salon} · </Text> : null}
                    {ozetYazi(h)}
                  </Text>
                </>
              )}
            </View>
          ))}
        </View>
      ))}
      <Text style={{ marginTop: 8, fontSize: 10, color: C.muted }}>Öğrenci adları sonraki sayfalarda, her öğretmenin kendi sayfasında.</Text>
      <Alt d={d} sol={22} sag={22} />
    </Page>
  )
}

function OgretmenSayfasi({ d, r, aile }: { d: EtutPdfVeri; r: EtutPdfVeri['satirlar'][number]; aile: string }) {
  const gorev = r.hucreler.filter(Boolean).length
  return (
    <Page size="A4" style={{ padding: 30, paddingBottom: 36, fontSize: 12, color: C.ink, fontFamily: aile }}>
      <Baslik d={d} ust={`${d.school} · Cumartesi Etüt Programı`} alt={d.title} />
      <View style={{ backgroundColor: C.primary, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 10 }}>
        <Text style={{ color: C.headInk, fontSize: 11 }}>Öğretmen</Text>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: 600 }}>{r.ogretmen}</Text>
        <Text style={{ color: '#fff', fontSize: 12 }}>{gorev} saat görev</Text>
      </View>
      {r.hucreler.map((h, j) =>
        !h ? null : (
          <View
            key={j}
            wrap={false}
            style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: 8, marginBottom: 6, backgroundColor: h.tur === 'mesgul' ? mesgulZemin(h) : '#ffffff' }}
          >
            <View style={{ width: 78, padding: 8, borderRightWidth: 1, borderRightColor: C.line }}>
              <Text style={{ fontSize: 15, fontWeight: 600 }}>{j + 1}. ders</Text>
              <Text style={{ fontSize: 13 }}>{d.saatler[j]?.bas}</Text>
              <Text style={{ fontSize: 11, color: C.muted }}>{d.saatler[j]?.bit}</Text>
            </View>
            <View style={{ flex: 1, padding: 8 }}>
              {h.tur === 'mesgul' ? (
                <Text style={{ fontSize: 16, fontWeight: 600, color: mesgulYazi(h) }}>{h.aciklama || 'Meşgul'}</Text>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 }}>
                    <Text style={{ fontSize: 15, fontWeight: 600, flex: 1 }}>{sadeKonu(h.konu)}</Text>
                    {h.salon ? (
                      <Text style={{ backgroundColor: C.primary, color: '#fff', fontWeight: 600, fontSize: 13, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4, marginLeft: 8 }}>
                        Salon {h.salon}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 11, color: C.primary, fontWeight: 600, marginBottom: 3 }}>{ozetYazi(h)}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {(h.adlar ?? h.ogrenciler).map((o, k) => (
                      <Text key={k} style={{ width: '33.3%', fontSize: 12, paddingVertical: 1, paddingRight: 4 }}>
                        <Text style={{ color: C.soft, fontSize: 10.5 }}>{k + 1}. </Text>
                        {o}
                      </Text>
                    ))}
                  </View>
                </>
              )}
            </View>
          </View>
        ),
      )}
      <Alt d={d} sol={30} sag={30} />
    </Page>
  )
}

// ---------- 3) Telefon sayfaları ----------
const TW = 400 // telefon sayfası genişliği (pt)
/** Sayfa boyu: kutuların tahmini yüksekliği (konu ~30 harf/satır, adlar iki sütun). Az kalırsa taşan kutu yeni sayfaya geçer. */
function telefonBoyu(r: EtutPdfVeri['satirlar'][number]) {
  let y = 150
  for (const h of r.hucreler) {
    if (!h) continue
    if (h.tur === 'mesgul') y += 84
    else y += Math.max(84, 26 + Math.ceil(sadeKonu(h.konu).length / 30) * 19 + 22 + Math.ceil((h.adlar ?? h.ogrenciler).length / 2) * 16.5 + 16) + 8
  }
  return Math.max(560, Math.ceil(y + 40))
}
function TelefonSayfasi({ d, r, aile }: { d: EtutPdfVeri; r: EtutPdfVeri['satirlar'][number]; aile: string }) {
  return (
    <Page size={{ width: TW, height: telefonBoyu(r) }} style={{ backgroundColor: C.paper, paddingBottom: 30, fontSize: 12, color: C.ink, fontFamily: aile }}>
      <View style={{ backgroundColor: C.primary, paddingVertical: 16, paddingHorizontal: 18, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          {d.logo !== false && (
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffffff', marginRight: 9, justifyContent: 'center', alignItems: 'center' }}>
              <Image src={logo} style={{ width: 26, height: 26 }} />
            </View>
          )}
          <View>
            <Text style={{ color: C.headInk, fontSize: 10.5 }}>{d.school}</Text>
            <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: 600 }}>Cumartesi Etüt Programım</Text>
          </View>
        </View>
        <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: 600 }}>{r.ogretmen}</Text>
        <Text style={{ color: C.gold, fontSize: 12.5, fontWeight: 600 }}>{d.title}</Text>
      </View>
      {r.hucreler.map((h, j) =>
        !h ? null : (
          <View key={j} wrap={false} style={{ flexDirection: 'row', marginHorizontal: 12, marginBottom: 8, borderRadius: 9, borderWidth: 1, borderColor: C.line, backgroundColor: h.tur === 'mesgul' ? mesgulZemin(h) : '#ffffff' }}>
            <View style={{ width: 70, paddingVertical: 10, alignItems: 'center', backgroundColor: h.tur === 'mesgul' ? '#8a8f88' : C.primary, borderTopLeftRadius: 8, borderBottomLeftRadius: 8 }}>
              <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: 600 }}>{j + 1}. ders</Text>
              <Text style={{ color: '#ffffff', fontSize: 17, fontWeight: 600 }}>{d.saatler[j]?.bas}</Text>
              <Text style={{ color: C.headInk, fontSize: 11 }}>{d.saatler[j]?.bit}</Text>
            </View>
            <View style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 10 }}>
              {h.tur === 'mesgul' ? (
                <Text style={{ fontSize: 16, fontWeight: 600, color: mesgulYazi(h), marginTop: 12 }}>{h.aciklama || 'Meşgul'}</Text>
              ) : (
                <>
                  <Text style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.25 }}>{sadeKonu(h.konu)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                    {h.salon ? (
                      <Text style={{ backgroundColor: C.gold, color: C.ink, fontWeight: 600, fontSize: 11.5, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4, marginRight: 6 }}>
                        Salon {h.salon}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 11.5, color: C.primary, fontWeight: 600 }}>{ozetYazi(h)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {(h.adlar ?? h.ogrenciler).map((o, k) => (
                      <Text key={k} style={{ width: '50%', fontSize: 12, paddingVertical: 1.5, paddingRight: 4 }}>
                        {o}
                      </Text>
                    ))}
                  </View>
                </>
              )}
            </View>
          </View>
        ),
      )}
      <Text style={{ position: 'absolute', bottom: 12, left: 0, right: 0, textAlign: 'center', fontSize: 9, color: C.soft }} fixed>
        Hazırlanma: {d.printed}
      </Text>
    </Page>
  )
}

const gorevli = (d: EtutPdfVeri) => d.satirlar.filter((r) => r.hucreler.some(Boolean))
const belge = (d: EtutPdfVeri, sayfalar: ReactNode) => (
  <Document title={`Cumartesi etüt programı · ${d.title}`} author={d.school} language="tr">
    {sayfalar}
  </Document>
)

/** Tablo: A4 yatay, öğretmen × 5 ders */
export const etutPdf = (d: EtutPdfVeri): Promise<Blob> => {
  const aile = yeniAile()
  return pdf(belge(d, <Tablo d={d} aile={aile} />)).toBlob()
}
/** Özet çizelge + her öğretmene kendi sayfası */
export const etutPdfOgretmen = (d: EtutPdfVeri): Promise<Blob> => {
  const aile = yeniAile()
  return pdf(belge(d, [<Ozet key="ozet" d={d} aile={aile} />, ...gorevli(d).map((r) => <OgretmenSayfasi key={r.ogretmen} d={d} r={r} aile={aile} />)])).toBlob()
}
/** Telefon: her öğretmene telefon boyunda bir sayfa */
export const etutPdfTelefon = (d: EtutPdfVeri): Promise<Blob> => {
  const aile = yeniAile()
  return pdf(belge(d, gorevli(d).map((r) => <TelefonSayfasi key={r.ogretmen} d={d} r={r} aile={aile} />))).toBlob()
}
