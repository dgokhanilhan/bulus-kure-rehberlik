// Bursluluk belgeleri (0111): giriş belgesi (karekodlu), sonuç belgesi, salon kapı listesi, gözetmen çizelgesi.
// Başlıkta düzenleyen kurumun adı ve logosu (yoksa okulun). Veliye "siz"; teknik terim ve sıralama yok.
import { Document, Image, Page, Path, Svg, Text, View, pdf } from '@react-pdf/renderer'
import qrcode from 'qrcode-generator'
import okulLogo from '@/assets/okul-logo.jpg?url'
import regular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import semi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import { yaziTipiAilesi } from './pdfFont'
import { gunAd } from './bursluluk'

const aile = yaziTipiAilesi('BursPlex', [{ src: regular }, { src: semi, fontWeight: 600 }])
const INK = '#1b2a2f'
const MUT = '#56636a'
const PRI = '#1f5f5b'
const LINE = '#d9d3c4'
const SOFT = '#f4f1ea'

export interface Org {
  name: string
  logo: string | null
  address: string | null
  phone: string | null
  /** Okulun kendi sınavı (kurum alanı boş): okul logosu kullanılır */
  school?: boolean
}

function Karekod({ url, size }: { url: string; size: number }) {
  const q = qrcode(0, 'M')
  q.addData(url)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
  return (
    <Svg width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`}>
      <Path d={d} fill={INK} />
    </Svg>
  )
}

function Header({ org, title, sub }: { org: Org; title: string; sub?: string }) {
  const logo = org.logo ?? (org.school ? okulLogo : null)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5, borderBottomColor: PRI, paddingBottom: 10, marginBottom: 16 }}>
      {logo && <Image src={logo} style={{ width: 46, height: 46, borderRadius: 23, marginRight: 12, objectFit: 'contain' }} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: 600, color: INK }}>{org.name}</Text>
        {(org.address || org.phone) && <Text style={{ fontSize: 8.5, color: MUT, marginTop: 2 }}>{[org.address, org.phone].filter(Boolean).join(' · ')}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: 13, fontWeight: 600, color: PRI }}>{title}</Text>
        {sub && <Text style={{ fontSize: 8.5, color: MUT, marginTop: 2 }}>{sub}</Text>}
      </View>
    </View>
  )
}

function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
      <Text style={{ width: 110, fontSize: 9.5, color: MUT }}>{k}</Text>
      <Text style={{ flex: 1, fontSize: big ? 13 : 10.5, fontWeight: big ? 600 : 400, color: INK }}>{v}</Text>
    </View>
  )
}

const hm = (t: string) => t.slice(0, 5)

// ---------------------------------------------------------------- Giriş belgesi
export interface EntryCard {
  org: Org
  exam: string
  student: string
  grade: number
  school: string | null
  code: string
  date: string
  start: string | null
  end: string | null
  sessionName: string | null
  location: string | null
  hall: string | null
  rules: string | null
  checkinUrl: string
}

export async function girisBelgesiPdf(c: EntryCard): Promise<Blob> {
  const f = aile()
  const kurallar = (c.rules ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  return pdf(
    <Document title="Sınav giriş belgesi" author={c.org.name}>
      <Page size="A4" style={{ fontFamily: f, padding: 36, color: INK }}>
        <Header org={c.org} title="Sınav Giriş Belgesi" sub={c.exam} />
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, marginRight: 18 }}>
            <Row k="Öğrenci" v={c.student} big />
            <Row k="Sınıf" v={`${c.grade}. sınıf${c.school ? ` · ${c.school}` : ''}`} />
            <Row k="Sınav" v={c.exam} />
            <Row k="Tarih" v={gunAd(c.date)} />
            {c.start && <Row k="Saat" v={`${hm(c.start)}${c.end ? ` – ${hm(c.end)}` : ''}${c.sessionName ? ` · ${c.sessionName}` : ''}`} />}
            {c.location && <Row k="Yer" v={c.location} />}
            <Row k="Salon" v={c.hall ?? 'Sınav günü girişte bildirilecek'} />
          </View>
          <View style={{ width: 150, alignItems: 'center', padding: 10, backgroundColor: SOFT, borderRadius: 8 }}>
            <Karekod url={c.checkinUrl} size={128} />
            <Text style={{ fontSize: 7.5, color: MUT, marginTop: 4 }}>Girişte görevliye okutun</Text>
            <Text style={{ fontSize: 13, fontWeight: 600, color: PRI, letterSpacing: 1, marginTop: 6 }}>{c.code}</Text>
            <Text style={{ fontSize: 7.5, color: MUT }}>Takip kodu</Text>
          </View>
        </View>
        <View style={{ marginTop: 22, padding: 12, borderWidth: 1, borderColor: LINE, borderRadius: 8 }}>
          <Text style={{ fontSize: 10.5, fontWeight: 600, marginBottom: 6 }}>Sınav günü</Text>
          {[...(c.start ? [`Sınav başlamadan en az 20 dakika önce binada olun (${hm(c.start)} başlangıç).`] : []), 'Bu belgeyi yanınızda getirin; telefonda göstermeniz de yeterlidir.', ...kurallar].map((k, i) => (
            <Text key={i} style={{ fontSize: 9.5, marginBottom: 3 }}>
              • {k}
            </Text>
          ))}
        </View>
        <Text style={{ position: 'absolute', bottom: 28, left: 36, right: 36, fontSize: 7.5, color: MUT, textAlign: 'center' }}>
          {c.org.name}
          {c.org.phone ? ` · Bilgi: ${c.org.phone}` : ''}
        </Text>
      </Page>
    </Document>,
  ).toBlob()
}

// ---------------------------------------------------------------- Sonuç belgesi
export interface ResultCard {
  org: Org
  exam: string
  examDate: string
  student: string
  grade: number
  code: string
  score: number | null
  correct: number | null
  wrong: number | null
  blank: number | null
  rate: number | null
  enrollUntil: string | null
}

export async function sonucBelgesiPdf(c: ResultCard): Promise<Blob> {
  const f = aile()
  const n = (x: number | null) => (x == null ? '—' : String(x))
  return pdf(
    <Document title="Sınav sonuç belgesi" author={c.org.name}>
      <Page size="A4" style={{ fontFamily: f, padding: 36, color: INK }}>
        <Header org={c.org} title="Sınav Sonuç Belgesi" sub={c.exam} />
        <Row k="Öğrenci" v={c.student} big />
        <Row k="Sınıf" v={`${c.grade}. sınıf`} />
        <Row k="Sınav" v={`${c.exam} · ${gunAd(c.examDate)}`} />
        <Row k="Takip kodu" v={c.code} />
        <View style={{ flexDirection: 'row', marginTop: 20 }}>
          {c.score != null && (
            <View style={{ flex: 1, padding: 14, backgroundColor: SOFT, borderRadius: 8, marginRight: 10 }}>
              <Text style={{ fontSize: 9, color: MUT }}>Puan</Text>
              <Text style={{ fontSize: 26, fontWeight: 600 }}>{c.score.toLocaleString('tr-TR', { maximumFractionDigits: 3 })}</Text>
              {(c.correct != null || c.wrong != null || c.blank != null) && (
                <Text style={{ fontSize: 9.5, color: MUT, marginTop: 4 }}>
                  Doğru {n(c.correct)} · Yanlış {n(c.wrong)} · Boş {n(c.blank)}
                </Text>
              )}
            </View>
          )}
          <View style={{ flex: 1, padding: 14, backgroundColor: c.rate ? PRI : SOFT, borderRadius: 8 }}>
            <Text style={{ fontSize: 9, color: c.rate ? '#dfeceb' : MUT }}>Burs oranı</Text>
            <Text style={{ fontSize: 26, fontWeight: 600, color: c.rate ? '#fff' : INK }}>{c.rate ? `%${c.rate}` : '—'}</Text>
          </View>
        </View>
        <View style={{ marginTop: 22, padding: 12, borderWidth: 1, borderColor: LINE, borderRadius: 8 }}>
          {c.rate ? (
            <Text style={{ fontSize: 10.5 }}>
              Tebrikler! Öğrenciniz %{c.rate} burs kazandı.{c.enrollUntil ? ` Burstan yararlanmak için ${gunAd(c.enrollUntil)} tarihine kadar kayıt yaptırmanız gerekir.` : ''}
            </Text>
          ) : (
            <Text style={{ fontSize: 10.5 }}>Sınava katıldığınız için teşekkür ederiz. Ayrıntılı bilgi için bizimle görüşebilirsiniz.</Text>
          )}
          {c.org.phone && <Text style={{ fontSize: 9.5, color: MUT, marginTop: 6 }}>Bilgi ve kayıt: {c.org.phone}</Text>}
        </View>
      </Page>
    </Document>,
  ).toBlob()
}

// ---------------------------------------------------------------- Kapı listesi ve gözetmen çizelgesi
export interface HallList {
  name: string
  proctor: string | null
  capacity: number
  rows: { name: string; grade: number; code: string; school: string | null }[]
}

export async function kapiListesiPdf(o: { org: Org; exam: string; session: string; halls: HallList[] }): Promise<Blob> {
  const f = aile()
  const th = { fontSize: 8.5, fontWeight: 600, color: MUT } as const
  return pdf(
    <Document title="Salon kapı listeleri" author={o.org.name}>
      {o.halls.map((h) => (
        <Page key={h.name} size="A4" style={{ fontFamily: f, padding: 32, color: INK }}>
          <Header org={o.org} title={h.name} sub={`${o.exam} · ${o.session}`} />
          <Text style={{ fontSize: 9.5, color: MUT, marginBottom: 8 }}>
            {h.rows.length} öğrenci · kapasite {h.capacity}
            {h.proctor ? ` · Gözetmen: ${h.proctor}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: INK }}>
            <Text style={[th, { width: 24 }]}>#</Text>
            <Text style={[th, { flex: 1 }]}>Ad soyad</Text>
            <Text style={[th, { width: 44 }]}>Sınıf</Text>
            <Text style={[th, { width: 90 }]}>Takip kodu</Text>
            <Text style={[th, { width: 110 }]}>Okulu</Text>
            <Text style={[th, { width: 70 }]}>İmza</Text>
          </View>
          {h.rows.map((r, i) => (
            <View key={r.code} style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: LINE }} wrap={false}>
              <Text style={{ width: 24, fontSize: 9.5 }}>{i + 1}</Text>
              <Text style={{ flex: 1, fontSize: 9.5 }}>{r.name}</Text>
              <Text style={{ width: 44, fontSize: 9.5 }}>{r.grade}</Text>
              <Text style={{ width: 90, fontSize: 9 }}>{r.code}</Text>
              <Text style={{ width: 110, fontSize: 8.5, color: MUT }}>{r.school ?? ''}</Text>
              <Text style={{ width: 70 }} />
            </View>
          ))}
        </Page>
      ))}
    </Document>,
  ).toBlob()
}

export async function gozetmenCizelgesiPdf(o: { org: Org; exam: string; sessions: { label: string; halls: { name: string; capacity: number; count: number; proctor: string | null }[] }[] }): Promise<Blob> {
  const f = aile()
  const th = { fontSize: 8.5, fontWeight: 600, color: MUT } as const
  return pdf(
    <Document title="Gözetmen çizelgesi" author={o.org.name}>
      <Page size="A4" style={{ fontFamily: f, padding: 32, color: INK }}>
        <Header org={o.org} title="Gözetmen Çizelgesi" sub={o.exam} />
        {o.sessions.map((s) => (
          <View key={s.label} style={{ marginBottom: 16 }} wrap={false}>
            <Text style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>{s.label}</Text>
            <View style={{ flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: INK }}>
              <Text style={[th, { flex: 1 }]}>Salon</Text>
              <Text style={[th, { width: 70 }]}>Öğrenci</Text>
              <Text style={[th, { width: 150 }]}>Gözetmen</Text>
              <Text style={[th, { width: 90 }]}>İmza</Text>
            </View>
            {s.halls.map((h) => (
              <View key={h.name} style={{ flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
                <Text style={{ flex: 1, fontSize: 10 }}>{h.name}</Text>
                <Text style={{ width: 70, fontSize: 10 }}>
                  {h.count} / {h.capacity}
                </Text>
                <Text style={{ width: 150, fontSize: 10 }}>{h.proctor ?? ''}</Text>
                <Text style={{ width: 90 }} />
              </View>
            ))}
          </View>
        ))}
      </Page>
    </Document>,
  ).toBlob()
}
