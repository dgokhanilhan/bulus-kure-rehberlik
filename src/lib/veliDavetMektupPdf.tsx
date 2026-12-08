// Veli davet mektubu (A4, öğrenci başına bir sayfa): WhatsApp'tan PDF olarak gönderilir. Veli PDF'i telefonda açtığı için
// kayıt bağlantısı dokunulabilir; karekod başka cihazdan ya da çıktıdan okutmak için. Veliye "siz"; teknik terim yok.
import { Document, Font, Image, Link, Page, Text, View, pdf } from '@react-pdf/renderer'
import logo from '@/assets/okul-logo.jpg?url'
import regular from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?url'
import semi from '@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?url'
import { yaziTipiAilesi } from './pdfFont'
import { kodBicim, sonTarih } from './veliDavetMetin'
import { Karekod, type DavetKarti } from './veliDavetPdf'

const yeniAile = yaziTipiAilesi('MektupPlex', [{ src: regular }, { src: semi, fontWeight: 600 }])

Font.registerHyphenationCallback((w) => [w]) // kelime bölünmez

const INK = '#1b2a2f'
const MUT = '#56636a'
const PRI = '#1f5f5b'
const SOFT = '#e1eeeb'
const CIZ = '#d9d3c6'

const ERISIM: [string, string][] = [
  ['Deneme sonuçları ve gelişim', 'Her denemenin sonucu, konu konu güçlü ve çalışılacak yönler. Çocuğunuz yalnız kendi önceki sonuçlarıyla karşılaştırılır; sınıf sıralaması yoktur.'],
  ['Ödevler', 'Verilen ödevler, teslim tarihleri ve tamamlanma durumu.'],
  ['Cumartesi etütleri', 'Çocuğunuzun hangi etüde, hangi saatte gireceği.'],
  ['Okul', 'Devamsızlık, ders programı ve yemek listesi.'],
  ['Duyurular ve takvim', 'Okuldan duyurular, toplantılar ve önemli tarihler; bildirim olarak da gelir.'],
  ['İletişim', 'Öğretmenler ve rehberlik servisiyle mesajlaşma, görüşme bilgileri.'],
]

function Adim({ n, children }: { n: number; children: string }) {
  return (
    <View style={{ flexDirection: 'row', marginBottom: 5 }}>
      <Text style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: PRI, color: '#fff', fontSize: 9, fontWeight: 600, textAlign: 'center', paddingTop: 2, marginRight: 7 }}>{n}</Text>
      <Text style={{ flex: 1, fontSize: 10, lineHeight: 1.4 }}>{children}</Text>
    </View>
  )
}

function Mektup({ k, okul, logoVar, aile }: { k: DavetKarti; okul: string; logoVar: boolean; aile: string }) {
  const site = k.adres.replace(/^https?:\/\//, '').replace(/\/v\/.*$/, '')
  return (
    <Page size="A4" style={{ fontFamily: aile, padding: 36, paddingBottom: 30, fontSize: 10, color: INK }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: INK, paddingBottom: 10, marginBottom: 14 }}>
        {logoVar && <Image src={logo} style={{ width: 40, height: 40, borderRadius: 20, marginRight: 10 }} />}
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 10, color: MUT }}>{okul}</Text>
          <Text style={{ fontSize: 17, fontWeight: 600 }}>Veli Hesabı Daveti</Text>
        </View>
        <Text style={{ fontSize: 9, color: MUT, textAlign: 'right' }}>{k.sinif}</Text>
      </View>

      <Text style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Sayın Veli,</Text>
      <Text style={{ fontSize: 10.5, lineHeight: 1.5, marginBottom: 12 }}>
        <Text style={{ fontWeight: 600 }}>{k.ad}</Text> ({k.sinif}) için okulumuzun rehberlik ve veli bilgilendirme sisteminde veli hesabınızı açmanızı rica ederiz. Çocuğunuzun
        ödevlerini, deneme sonuçlarını ve okuldan gelen duyuruları tek yerden, telefonunuzdan takip edebilirsiniz.
      </Text>

      <View style={{ flexDirection: 'row', backgroundColor: SOFT, borderRadius: 10, padding: 14, marginBottom: 14 }}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={{ fontSize: 11, fontWeight: 600, marginBottom: 8 }}>Kayıt için</Text>
          <Link src={k.adres} style={{ textDecoration: 'none' }}>
            <Text style={{ backgroundColor: PRI, color: '#fff', fontSize: 12, fontWeight: 600, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 12, textAlign: 'center' }}>
              Kayıt sayfasını açmak için dokunun
            </Text>
          </Link>
          <Link src={k.adres} style={{ color: PRI, fontSize: 9, marginTop: 6 }}>
            {k.adres.replace(/^https?:\/\//, '')}
          </Link>
          <Text style={{ fontSize: 9.5, color: MUT, marginTop: 8 }}>Davet kodunuz</Text>
          <Text style={{ fontSize: 15, fontWeight: 600, color: PRI, letterSpacing: 1.5 }}>{kodBicim(k.kod)}</Text>
          <Text style={{ fontSize: 8.5, color: MUT, marginTop: 2 }}>
            Bağlantı açılmazsa {site}/v adresine girip bu kodu yazın.
          </Text>
        </View>
        <View style={{ alignItems: 'center', width: 118 }}>
          <View style={{ backgroundColor: '#fff', padding: 5, borderRadius: 6 }}>
            <Karekod url={k.adres} size={104} />
          </View>
          <Text style={{ fontSize: 8, color: MUT, textAlign: 'center', marginTop: 4 }}>Çıktıdan ya da başka bir cihazdan kamerayla okutabilirsiniz</Text>
        </View>
      </View>

      <Text style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>Nasıl kayıt olunur?</Text>
      <Adim n={1}>Yukarıdaki düğmeye dokunun (ya da karekodu okutun). "Veli hesabı açın" sayfası çocuğunuzun adıyla açılır.</Adim>
      <Adim n={2}>Adınızı soyadınızı, e-posta adresinizi ve en az 8 karakterlik bir şifre yazın; aydınlatma ve açık rıza metinlerini onaylayın.</Adim>
      <Adim n={3}>E-postanıza gelen doğrulama bağlantısına dokunun (gelmezse gereksiz/spam klasörüne bakın).</Adim>
      <Adim n={4}>{`Okulumuz kaydınızı onaylayınca hesabınız çocuğunuza bağlı açılır. ${site} adresinden e-posta ve şifrenizle girersiniz; tarayıcı menüsünden "Ana ekrana ekle" ile uygulama gibi kullanabilirsiniz.`}</Adim>

      <Text style={{ fontSize: 11, fontWeight: 600, marginTop: 8, marginBottom: 6 }}>Hesabınızda neler var?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {ERISIM.map(([b, a]) => (
          <View key={b} style={{ width: '50%', paddingRight: 10, marginBottom: 7 }} wrap={false}>
            <Text style={{ fontSize: 10, fontWeight: 600, color: PRI }}>{b}</Text>
            <Text style={{ fontSize: 9, color: INK, lineHeight: 1.35 }}>{a}</Text>
          </View>
        ))}
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: CIZ, paddingTop: 8, marginTop: 6 }}>
        <Text style={{ fontSize: 10, fontWeight: 600, marginBottom: 4 }}>Bilmeniz gerekenler</Text>
        <Text style={{ fontSize: 9, lineHeight: 1.45 }}>• Kod {sonTarih(k.son)} tarihine kadar geçerlidir ve anne ile baba için 2 kez kullanılabilir.</Text>
        <Text style={{ fontSize: 9, lineHeight: 1.45 }}>• Kod çocuğunuza özeldir; lütfen başkasıyla paylaşmayın. Hesabınızda yalnız kendi çocuğunuzun bilgilerini görürsünüz.</Text>
        <Text style={{ fontSize: 9, lineHeight: 1.45 }}>• Başka bir çocuğunuz için zaten hesabınız varsa yeni hesap açmayın; bu kodu okul yönetimine iletin, çocuğunuz hesabınıza eklenir.</Text>
        <Text style={{ fontSize: 9, lineHeight: 1.45 }}>• Kodun süresi dolarsa ya da kayıtta sorun yaşarsanız rehberlik servisimizle iletişime geçebilirsiniz.</Text>
      </View>

      <Text style={{ position: 'absolute', bottom: 16, left: 36, right: 36, fontSize: 8, color: MUT, textAlign: 'center' }} fixed>
        {okul} · Bu davet {k.ad} velisi için hazırlanmıştır.
      </Text>
    </Page>
  )
}

/** Tek öğrencinin mektubu (bir sayfa). */
export async function veliDavetMektubu(o: { okul: string; logo: boolean; kart: DavetKarti }): Promise<Blob> {
  const aile = yeniAile()
  return pdf(
    <Document title={`Veli hesabı daveti · ${o.kart.ad}`} author={o.okul} language="tr">
      <Mektup k={o.kart} okul={o.okul} logoVar={o.logo} aile={aile} />
    </Document>,
  ).toBlob()
}
