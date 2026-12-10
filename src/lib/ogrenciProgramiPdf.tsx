// Öğrenci programı PDF'i (A4 dikey, her öğrenci bir sayfa): tek öğrenci ya da sınıfın tamamı. Görselle aynı tasarım.
// Yalnız "PDF"/"Sınıfın tüm PDF'i"ne basılınca yüklenir.
import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import sansRegular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import sansSemi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import sansBold from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Bold.woff?url'
import logo from '@/assets/okul-logo.jpg?url'
import { yaziTipiAilesi } from './pdfFont'
import { dersRengi, PROGRAM_NOTU, uzunTarih, type OgrenciProgram } from './ogrenciProgrami'

const yeniAile = yaziTipiAilesi('OpPlex', [{ src: sansRegular }, { src: sansSemi, fontWeight: 600 }, { src: sansBold, fontWeight: 700 }])
Font.registerHyphenationCallback((w) => [w])

export interface ProgramPdfVeri {
  okul: string
  alanAdi: string
  kademe: string
  tarih: string
  saatler: { bas: string; bit: string }[]
  hazirlanma: string
  logo?: boolean
  ogrenciler: { ad: string; sinif: string; program: OgrenciProgram }[]
}

const C = { paper: '#f6f3ec', ink: '#1b2a2f', muted: '#56636a', line: '#e3ddd0', gold: '#e7c57a', primary: '#1f5f5b', bosNo: '#ece6d9', bosYazi: '#8a8f88', meta: '#3c4a50' }
const s = StyleSheet.create({
  page: { backgroundColor: C.paper, color: C.ink, fontSize: 10 },
  bant: { backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', paddingVertical: 20, paddingHorizontal: 32 },
  kim: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginHorizontal: 32, marginTop: 22, paddingBottom: 14, borderBottomWidth: 1.5, borderBottomColor: C.line, borderBottomStyle: 'dashed' },
  liste: { flexGrow: 1, justifyContent: 'center', marginHorizontal: 32, paddingVertical: 10 },
  satir: { flexDirection: 'row', alignItems: 'center', marginVertical: 9 },
  saat: { width: 52, alignItems: 'flex-end' },
  no: { width: 26, height: 26, borderRadius: 13, marginHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  kart: { flexGrow: 1, flexBasis: 0, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, borderLeftWidth: 5, minHeight: 92, justifyContent: 'center' },
  not: { marginHorizontal: 32, backgroundColor: '#ffffff', borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, fontSize: 9.5, color: C.meta, textAlign: 'center' },
  dip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 32, marginTop: 12, marginBottom: 22, fontSize: 9, color: C.muted },
})

function Sayfa({ d, o, aile }: { d: ProgramPdfVeri; o: ProgramPdfVeri['ogrenciler'][number]; aile: string }) {
  return (
    <Page size="A4" style={[s.page, { fontFamily: aile }]}>
      <View style={s.bant}>
        {d.logo !== false && (
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: '#ffffff', marginRight: 16, justifyContent: 'center', alignItems: 'center' }}>
            <Image src={logo} style={{ width: 42, height: 42, borderRadius: 21 }} />
          </View>
        )}
        <View>
          <Text style={{ color: C.gold, fontSize: 9, fontWeight: 600, letterSpacing: 1.5 }}>{d.okul.toLocaleUpperCase('tr-TR')}</Text>
          <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: 700, marginTop: 3 }}>Cumartesi Etüt Programı</Text>
          <Text style={{ color: '#d5dadb', fontSize: 10, marginTop: 3 }}>
            {d.kademe} · {d.saatler.length} ders saati
          </Text>
        </View>
      </View>
      <View style={s.kim}>
        <View>
          <Text style={{ fontSize: 26, fontWeight: 700 }}>{o.ad}</Text>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            <Text style={{ backgroundColor: C.gold, borderRadius: 9, paddingVertical: 3, paddingHorizontal: 9, fontSize: 10, fontWeight: 700 }}>{o.sinif}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 9.5, color: C.muted }}>Etüt günü</Text>
          <Text style={{ fontSize: 14, fontWeight: 700, color: C.primary, marginTop: 2 }}>{uzunTarih(d.tarih)}</Text>
        </View>
      </View>
      <View style={s.liste}>
        {o.program.map((p, i) => {
          const r = p ? dersRengi(p.brans) : null
          const sa = d.saatler[i]
          return (
            <View key={i} style={s.satir} wrap={false}>
              <View style={s.saat}>
                <Text style={{ fontSize: 13, fontWeight: 700 }}>{sa?.bas ?? ''}</Text>
                <Text style={{ fontSize: 9, color: C.muted }}>{sa?.bit ?? ''}</Text>
              </View>
              <View style={[s.no, { backgroundColor: r?.koyu ?? C.bosNo }]}>
                <Text style={{ fontSize: 11, fontWeight: 700, color: r ? '#ffffff' : C.bosYazi }}>{i + 1}</Text>
              </View>
              {p && r ? (
                <View style={[s.kart, { backgroundColor: r.acik, borderLeftColor: r.koyu }]}>
                  <Text style={{ fontSize: 8.5, fontWeight: 700, color: r.koyu, letterSpacing: 0.8 }}>{p.brans.toLocaleUpperCase('tr-TR')}</Text>
                  <Text style={{ fontSize: 14, fontWeight: 600, marginTop: 3, marginBottom: 4 }}>{p.konu}</Text>
                  <Text style={{ fontSize: 9.5, color: C.meta }}>{[p.ogretmen, p.salon].filter(Boolean).join('   ·   ')}</Text>
                </View>
              ) : (
                <View style={[s.kart, { borderWidth: 1.5, borderLeftWidth: 1.5, borderColor: C.line, borderStyle: 'dashed', minHeight: 64 }]}>
                  <Text style={{ fontSize: 10.5, color: C.bosYazi }}>Bu saatte etüt yok</Text>
                </View>
              )}
            </View>
          )
        })}
      </View>
      <Text style={s.not}>{PROGRAM_NOTU}</Text>
      <View style={s.dip}>
        <Text>Hazırlayan: Rehberlik Servisi · {d.hazirlanma}</Text>
        <Text style={{ fontSize: 12, fontWeight: 700, color: C.primary }}>{d.alanAdi}</Text>
      </View>
    </Page>
  )
}

function Doc({ aile, ...d }: ProgramPdfVeri & { aile: string }) {
  return (
    <Document title={`Cumartesi etüt programı · ${uzunTarih(d.tarih)}`} author={d.okul} language="tr">
      {d.ogrenciler.map((o, i) => (
        <Sayfa key={i} d={d} o={o} aile={aile} />
      ))}
    </Document>
  )
}

export const programPdf = (d: ProgramPdfVeri): Promise<Blob> => pdf(<Doc {...d} aile={yeniAile()} />).toBlob()
