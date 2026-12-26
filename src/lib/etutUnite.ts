// Akıllı Etüt: öğrenme çıktısının (kazanımın) hangi üniteye ait olduğunu bulur.
// Katalogda ünite yalnız kod olarak durur (ör. FB.7.2, F.7.3.1, 9.3) ve çoğu kazanımda boştur.
// Sıra: yöneticinin elle verdiği ünite → ders kuralı (başlıktaki anahtar sözcükler) → ünite kodu sözlüğü
// → aynı sınıf ve dersteki en benzer kodlu kazanım → kazanımın kendi kısa başlığı.
// Matematik, Türkçe, Edebiyat ve İngilizcede katalog kodları güvenilir olmadığından kural önce gelir.
// Sonuç yalnız gruplamada ve öğretmen ekranında kullanılır; D/Y/B/net hesabına dokunmaz.

export interface KazanimGirdi {
  id: string
  subject: string
  grade: number | null
  unit: string | null
  theme: string | null
  code?: string | null
  title: string
}

export type UniteKaynak = 'elle' | 'kural' | 'kod' | 'benzer' | 'baslik'
export interface UniteSonuc {
  ad: string
  kaynak: UniteKaynak
}

type Kural = { ad: string; re: RegExp; siniflar?: number[]; tema?: string }

const kucuk = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()

// ── Ders kuralları ──────────────────────────────────────────────────────────

const MAT: Kural[] = [
  { ad: 'Üstel ve logaritmik fonksiyonlar', re: /logaritm|üstel fonksiyon|f ?\(x\) ?= ?a ?x|f ?\(x\) ?= ?log/ },
  { ad: 'Trigonometri', re: /trigonometri|sinüs|kosinüs|tanjant|birim çember|yönlü açı|sin ?x|cos ?x|tan ?x|30°/ },
  { ad: 'Sayma ve olasılık', re: /olasılı|sayma|permütasyon|kombinasyon|örnek uzay|gerçekleşme sayısı|olayın gerçek|imkânsız|olası / },
  { ad: 'Fonksiyonlar', re: /fonksiyon/ },
  { ad: 'Veri analizi', re: /veri|grafi[kğ]|histogram|ortalama|ortanca|tepe değer|istatisti|araştırma sorusu/ },
  { ad: 'Polinomlar', re: /polinom/ },
  { ad: 'İkinci dereceden denklemler', re: /ikinci dereceden/ },
  { ad: 'Mantık ve algoritma', re: /önerme|mantık|niceleyici|algoritm/ },
  { ad: 'Sayı kümeleri ve aralıklar', re: /aralı[kğ]|sayı kümeleri|gerçek sayılar kümesi/ },
  { ad: 'Kümeler', re: /kümeler|kümenin|alt küme|kartezyen|kümelerde/ },
  { ad: 'Analitik geometri', re: /koordinat|analitik|iki nokta arasındaki uzaklık|doğrunun denklemi|eğim/ },
  { ad: 'Dönüşüm geometrisi', re: /yansıma|öteleme|dönme hareket|dönüşüm/ },
  { ad: 'Üslü ifadeler', re: /üslü|rasyonel üs|üs / },
  { ad: 'Köklü ifadeler', re: /köklü|karekök/ },
  { ad: 'Çember ve daire', re: /çember|daire|yay uzunluğu/ },
  { ad: 'Geometrik cisimler', re: /prizma|piramit|silindir|koni|küre|hacim|küp|cisim/ },
  { ad: 'Üçgenler', re: /üçgen|pisagor|öklid|tales|kenarortay|açıortay|orta dikme|eşlik ve benzerlik|benzerlik/ },
  { ad: 'Çokgenler ve dörtgenler', re: /çokgen|(?<!dik)dörtgen|paralelkenar|yamuk|deltoid/ },
  { ad: 'Alan ve çevre ölçme', re: /alan|çevre uzunlu|çevresi|ölçme birim|uzunluk ölç|birim kare/ },
  { ad: 'Doğrular ve açılar', re: /(^|[^a-zçğıöşü])açı(?!k)|doğru parça|ışın|dikme|paralel doğru|kesen|geometrik ç|doğru,/ },
  { ad: 'Cebirsel ifadeler ve özdeşlikler', re: /cebirsel|özdeşlik|iki kare farkı|tam kare|çarpanlarına ayır/ },
  { ad: 'Çarpanlar, katlar ve bölünebilme', re: /bölünebil|ebob|ekok|asal|çarpan|katlar|bölen/ },
  { ad: 'Oran ve orantı', re: /orantı|oran/ },
  { ad: 'Yüzdeler', re: /yüzde/ },
  { ad: 'Denklemler ve eşitsizlikler', re: /denklem|eşitsizlik|eşitliğin korunumu|eşitlik|mutlak değer|bilinmeyen/ },
  { ad: 'Örüntüler', re: /örüntü/ },
  { ad: 'Rasyonel sayılar', re: /rasyonel/ },
  { ad: 'Ondalık gösterim', re: /ondalık/ },
  { ad: 'Kesirler', re: /kesir/ },
  { ad: 'Tam sayılar', re: /tam sayı/ },
  { ad: 'Doğal sayılar ve işlemler', re: /doğal sayı|basamaklı|sayıları okuma|zihinden|işlem/ },
  { ad: 'Sayı kümeleri ve aralıklar', re: /gerçek sayı|sayı/ },
]

const YAZIM: Kural = { ad: 'Yazım ve noktalama', re: /yazım|noktalama|imla|büyük harf|kesme işareti|nokta ?- ?virgül|iki nokta|üç nokta|"?de, mi, ki|de, mi, ki|virgül/ }
const DIL_BILGISI: Kural = {
  ad: 'Dil bilgisi',
  re: /fiilimsi|fiil|eylem|sıfat|zamir|edat|bağlaç|ünlem|zarf|isim|tamlama|yapım eki|çekim eki|kök ve|gövde|cümlenin öge|öğe|yüklem|özne(?!l)|nesne(?!l)|tümleç|çatı(?!ş)|cümle türleri|ses olay|ses özellik|ünsüz|(^|\s)kip|anlatım bozuklu|dil bilgisel/,
}
const TURKCE_ORTAK: Kural[] = [
  { ad: 'Görsel, grafik ve tablo okuma', re: /görsel|grafik|tablo|afiş|karikatür|infografik|şema/ },
  { ad: 'Şiir ve söz sanatları', re: /şiir|söz sanat|benzetme|kişileştirme|abartma|ahenk|uyak|redif|nazım|dize|beyit|imge/ },
  { ad: 'Sözcük ve cümlede anlam', re: /sözcük|kelime|deyim|atasöz|söz varlı|söz öbe|eş anlam|zıt anlam|mecaz|terim anlam|cümlede|cümlenin anlam|öznel|nesnel|anahtar kelime/ },
  { ad: 'Paragraf: konu, ana düşünce, yardımcı düşünce', re: /ana düşünce|ana fikir|ana duygu|yardımcı düşünce|paragraf|başlık|^konu$|konu,|konusu|özetle/ },
  { ad: 'Metin türleri ve yapısı', re: /metin tür|türün|geçiş ve bağlantı|hikâye unsur|hikaye unsur|olay örgü|anlatıcı|bakış açı|metnin bölüm|metin yapı|düşünceyi geliştirme|anlatım biçim|anlatım teknik|ikna/ },
  { ad: 'Dil, üslup ve anlatım', re: /üslup|yalınlık|duruluk|dil ve anlatım|dil kullanım/ },
]
const TURKCE_SON: Kural = { ad: 'Metnin anlamı ve çıkarım', re: /./ }

const TUR: Kural[] = [YAZIM, { ad: 'Yazma', re: /./, tema: 'yazma' }, DIL_BILGISI, ...TURKCE_ORTAK, TURKCE_SON]

const TDE: Kural[] = [
  YAZIM,
  { ad: 'Yazma', re: /./, tema: 'yazma' },
  { ad: 'Yazma', re: /yazısı|yazdığı|yazısında|çalışmasında|yazısının/ },
  DIL_BILGISI,
  { ad: 'Şiir', re: /şiir|koşuk|koşma|ninni|türkü|ritim|imge|söz sanat|nazım/ },
  { ad: 'Tiyatro', re: /tiyatro|karagöz|hacivat|dramatik|orta oyunu|meddah/ },
  { ad: 'Masal ve fabl', re: /masal|fabl/ },
  { ad: 'Hikâye', re: /hikâye|hikaye|öykü/ },
  { ad: 'Roman', re: /roman/ },
  { ad: 'Edebiyata giriş: edebî ve öğretici metinler', re: /edebî|edebi|edebiyat|güzel sanat|öğretici metin|günlük dil/ },
  ...TURKCE_ORTAK,
  TURKCE_SON,
]

// Başlıklar Türkçe kurala göre küçültülür (I → ı): desenler baştaki I harfini içermez.
const ING: Kural[] = [
  { ad: 'Friendship', re: /friendship|accepting and refusin|simple inquiri|invitation/, siniflar: [8] },
  { ad: 'Teen Life', re: /teenager|personal opin/, siniflar: [8] },
  { ad: 'In the Kitchen', re: /describing simple pro/, siniflar: [8] },
  { ad: 'Appearance and Personality', re: /appearance|personalit|describing character|characters/ },
  { ad: 'Sports', re: /sport/ },
  { ad: 'Biographies', re: /biograph|past event|talking about past|was born/ },
  { ad: 'Wild Animals', re: /animal/ },
  { ad: 'Celebrations', re: /national day|celebrat|festival|party|special day/ },
  { ad: 'School Clubs', re: /school club/ },
  { ad: 'Classroom Rules', re: /classroom rule|rules at school|school rule/ },
  { ad: 'Clothing and Clothes', re: /clothing/ },
  { ad: 'People at School', re: /people at school/ },
  { ad: 'School Subjects', re: /school subject/ },
  { ad: 'Simple Present Tense', re: /simple present/ },
  { ad: 'Introducing Oneself', re: /ntroducing one/ },
  { ad: 'Expressing Obligation', re: /obligat/ },
  { ad: 'Roles and Responsibilities', re: /roles and respons/ },
  { ad: "Family Members' Jobs", re: /family members.? job/ },
  { ad: 'Learning Activities', re: /learning activit/ },
  { ad: 'Places for Recreation', re: /places for recreat/ },
  { ad: 'Daily Routines', re: /routine|frequency of/ },
  { ad: 'What People Are Doing', re: /what peop|people are doing|present continuous/ },
  { ad: 'Food and Restaurants', re: /restaurant|food|ordering|breakfast|meal|menu/ },
  { ad: 'Numbers', re: /number|cardinal/ },
  { ad: 'Time and Days', re: /telling the time|the time|days of|weekday/ },
  { ad: 'Likes and Preferences', re: /preferenc|interest|likes|dislike/ },
  { ad: 'Comparisons', re: /compar/ },
  { ad: 'Places and Things', re: /existen|there is|there are|asking about thin|non-spec/ },
]

const FEN: Kural[] = [
  { ad: 'Kuvvet ve enerji', re: /enerji|iş |kütle ve ağırlık|sürtünme/, siniflar: [7] },
  { ad: 'Kuvvet ve hareket', re: /kuvvet|sürat|hız/, siniflar: [6] },
  { ad: 'Kuvvetin ölçülmesi', re: /kuvvet|dinamometre/, siniflar: [5] },
  { ad: 'Güneş sistemi ve uzay', re: /güneş|gezegen|uzay|yıldız|ay'ın|ayın evre/ },
  { ad: 'Hücre ve bölünmeler', re: /hücre|mitoz|mayoz/ },
  { ad: 'Canlılarda üreme, büyüme ve gelişme', re: /üreme|büyüme|gelişme/ },
  { ad: 'Vücudumuzdaki sistemler', re: /sindirim|dolaşım|solunum|boşaltım|destek ve hareket/ },
  { ad: 'Işık', re: /ışı[kğ]|ayna|mercek|gölge/ },
  { ad: 'Madde ve doğası', re: /madde|karışım|atom|element|ısı|sıcaklık/ },
  { ad: 'Elektrik', re: /elektri|devre|ampul/ },
  { ad: 'Sürdürülebilir yaşam ve çevre', re: /geri dönüşüm|atık|biyoçeşitlilik|besin zinciri|çevre/ },
]

const BIY: Kural[] = [
  { ad: 'Canlılarda enerji dönüşümleri', re: /atp|fotosentez|solunum|kemosentez|enerji/ },
  { ad: 'Sindirim sistemi', re: /sindirim|mide|bağırsak/ },
  { ad: 'Hücre bölünmeleri ve üreme', re: /mitoz|mayoz|bölünme|üreme/ },
  { ad: 'Kalıtım', re: /kalıtım|gen |genetik|dna/ },
  { ad: 'Hücre', re: /hücre|doku|organel/ },
  { ad: 'Ekoloji ve çevre', re: /ekosistem|çevre|besin zinciri|popülasyon|komünite/ },
]

const FIZ: Kural[] = [
  { ad: 'İş, güç ve enerji', re: /(^|\s)iş(\s|$)|enerji|güç/, siniflar: [10] },
  { ad: 'Hareket', re: /hareket|hız|sürat|ivme|konum|yer değiştirme/, siniflar: [10] },
  { ad: 'Kuvvet ve hareket', re: /hareket|hız|sürat|ivme|kuvvet|newton/ },
  { ad: 'Akışkanlar ve basınç', re: /basınç|kaldırma|akışkan/ },
  { ad: 'Dalgalar', re: /dalga|ses / },
  { ad: 'Optik', re: /ışı[kğ]|ayna|mercek|optik|aydınlanma/ },
  { ad: 'Elektrik ve manyetizma', re: /elektri|akım|direnç|manyet/ },
  { ad: 'Isı ve sıcaklık', re: /ısı|sıcaklık/ },
  { ad: 'Enerji', re: /enerji|iş |güç/ },
]

const KIM: Kural[] = [
  { ad: 'Atom ve periyodik sistem', re: /atom|periyodik|orbital/ },
  { ad: 'Kimyasal türler arası etkileşimler', re: /bağ|etkileşim/ },
  { ad: 'Asitler, bazlar ve tuzlar', re: /asit|bazl|bazlar|tuz|(^|\s)p(h|oh)/ },
  { ad: 'Karışımlar ve çözeltiler', re: /çözelti|çözün|karışım/ },
  { ad: 'Tepkimelerde enerji', re: /entalpi|enerji/ },
  { ad: 'Tepkime hızı ve kimyasal denge', re: /denge|tepkime hız/ },
  { ad: 'Gazlar', re: /gaz/ },
  { ad: 'Kimyasal tepkimeler ve hesaplamalar', re: /mol|tepkime|kanun/ },
]

const FEL: Kural[] = [
  { ad: 'Felsefenin doğası', re: /felsefenin (anlam|özellik|doğa|gelişim|işlev|ortaya)/ },
  { ad: 'Varlık felsefesi', re: /varlık/ },
  { ad: 'Bilgi felsefesi', re: /bilgi felsefe/ },
  { ad: 'Ahlak felsefesi', re: /ahlak/ },
]

/** Kuralın önce geldiği dersler (katalogda ünite kodu güvenilir değil ya da hiç yok). */
const KURAL_ONCE: Record<string, Kural[]> = { MAT, TUR, TDE, ING }
/** Kodun önce geldiği, kuralın yalnız kodsuz kazanımda kullanıldığı dersler. */
const KURAL_SONRA: Record<string, Kural[]> = { FEN, BIY, FIZ, KIM, FEL }

// ── Ünite kodu sözlüğü ──────────────────────────────────────────────────────
// Anahtar: `${ders}|${ünite kodu}`. Eski program kodlarında son basamak düşürülerek de aranır (F.7.3.1 → F.7.3).

const COG_MAARIF = ['Coğrafyanın doğası', 'Mekânsal bilgi teknolojileri', 'Doğal sistemler ve süreçler', 'Beşerî sistemler ve süreçler', 'Ekonomik faaliyetler ve etkileri', 'Afetler ve sürdürülebilir çevre', 'Bölgeler, ülkeler ve küresel bağlantılar']
const COG_ESKI = ['Doğal sistemler ve süreçler', 'Beşerî sistemler ve süreçler', 'Bölgeler, ülkeler ve küresel bağlantılar', 'Afetler ve sürdürülebilir çevre']
const SB_MAARIF = ['Birlikte yaşamak', 'Evimiz Dünya', 'Ortak mirasımız', 'Yaşayan demokrasimiz', 'Hayatımızdaki ekonomi', 'Teknoloji ve sosyal bilimler', 'Küresel bağlantılar']

const SOZLUK: Record<string, string> = {}
const ekle = (ders: string, kodlar: Record<string, string>) => {
  for (const [k, v] of Object.entries(kodlar)) SOZLUK[`${ders}|${k}`] = v
}
const sirali = (ders: string, onek: string, adlar: string[]) => adlar.forEach((a, i) => (SOZLUK[`${ders}|${onek}${i + 1}`] = a))

for (const s of [9, 10, 11]) {
  sirali('COG', `COĞ.${s}.`, COG_MAARIF)
  sirali('COG', `${s}.`, COG_ESKI)
}
for (const s of [5, 6, 7]) sirali('SOS', `SB.${s}.`, SB_MAARIF)

ekle('BIY', {
  '9.1': 'Canlıların ortak özellikleri ve temel bileşenler',
  '9.2': 'Hücre',
  '9.3': 'Canlıların sınıflandırılması',
  'BİY.9.1': 'Biyoloji bilimi ve canlıların ortak özellikleri',
  'BİY.9.2': 'Hücre',
  '10.1': 'Hücre bölünmeleri ve üreme',
  '10.2': 'Kalıtım',
  '10.3': 'Ekoloji ve çevre',
  'BİY.10.1': 'Canlılarda enerji dönüşümleri',
  'BİY.10.2': 'Ekoloji ve çevre',
  '11.1.1': 'Denetleyici ve düzenleyici sistem',
  '11.1.2': 'Destek ve hareket sistemi',
  '11.1.3': 'Sindirim sistemi',
  '11.1.4': 'Dolaşım sistemi',
  '11.1.5': 'Solunum sistemi',
  '11.1.6': 'Üriner sistem',
  '11.1.7': 'Üreme sistemi',
  '11.2': 'Komünite ve popülasyon ekolojisi',
  'BİY.11.1': 'Canlılarda tepki ve denetim',
  'BİY.11.2': 'Homeostazi ve vücut sistemleri',
})

ekle('DIN', {
  'DKAB.5.1': 'Allah inancı', 'DKAB.5.2': 'Namaz', 'DKAB.5.3': "Kur'an-ı Kerim", 'DKAB.5.4': 'Peygamber kıssaları', 'DKAB.5.5': 'Mimarimizde dinin izleri',
  'DKAB.6.1': 'Peygamber ve vahiy inancı', 'DKAB.6.2': 'Oruç ve Ramazan', 'DKAB.6.3': 'Güzel ahlak', 'DKAB.6.4': "Hz. Muhammed'in hayatı", 'DKAB.6.5': 'Kültürümüzde dinin izleri',
  'DKAB.7.1': 'Melek ve ahiret inancı', 'DKAB.7.2': 'Hac, umre ve kurban', 'DKAB.7.3': 'Din anlayışında yorum farklılıkları', 'DKAB.7.4': "Hz. Muhammed'in hayatı", 'DKAB.7.5': 'Dinler',
  '7.1': 'Melek ve ahiret inancı', '7.2': 'Hac, umre ve kurban', '7.3': 'Güzel ahlak', '7.4': "Hz. Muhammed'in hayatı", '7.5': 'Din anlayışında yorum farklılıkları',
  'DKAB.9.1': 'İnsan ve din', 'DKAB.9.2': 'İman', 'DKAB.9.3': 'İbadet', 'DKAB.9.4': 'Ahlak', 'DKAB.9.5': "Hz. Muhammed'i tanımak",
  '9.1': 'İman', '9.2': 'İnsan ve din', '9.3': 'İbadet', '9.4': 'Ahlak', '9.5': 'İslam medeniyeti',
  'DKAB.10.1': "İslam'da bilgi", 'DKAB.10.2': "Allah'ın varlığı ve birliği", 'DKAB.10.3': 'Tevhit', 'DKAB.10.4': 'İnsan, çevre ve ahlak', 'DKAB.10.5': 'Din anlayışında yorum farklılıkları',
  '10.1': "Allah'ın varlığı ve birliği", '10.2': "Hz. Muhammed'i tanımak", '10.3': 'Din, kültür ve medeniyet', '10.4': 'Ahlak', '10.5': 'Din anlayışında yorum farklılıkları',
  'DKAB.11.1': 'Kader inancı', 'DKAB.11.2': 'Din ve din anlayışları', 'DKAB.11.3': 'Din, kültür ve medeniyet', 'DKAB.11.4': 'İnançla ilgili felsefi yaklaşımlar', 'DKAB.11.5': 'Dinler',
  '11.1': 'Ahiret inancı', '11.2': "Hz. Muhammed'i tanımak", '11.3': "Kur'an'da temel kavramlar", '11.4': 'İnançla ilgili felsefi yaklaşımlar', '11.5': 'Dinler',
})

ekle('FEL', {
  '10.1': 'Felsefenin doğası', '10.2': 'Mantık ve argümantasyon', '10.3': 'Felsefenin temel konuları', '10.4': 'Felsefi okuma ve yazma',
  'FEL.10.1': 'Felsefenin doğası', 'FEL.10.2': 'Mantık ve argümantasyon', 'FEL.10.3': 'Varlık felsefesi', 'FEL.10.4': 'Bilgi felsefesi', 'FEL.10.5': 'Ahlak felsefesi',
  'FEL.10.6': 'Estetik ve sanat felsefesi', 'FEL.10.7': 'Siyaset felsefesi', 'FEL.10.8': 'Din felsefesi', 'FEL.10.9': 'Bilim felsefesi',
  '11.1': 'İlk Çağ felsefesi', '11.2': 'Orta Çağ felsefesi', '11.3': '15-17. yüzyıl felsefesi', '11.4': '18-19. yüzyıl felsefesi', '11.5': '20. yüzyıl felsefesi',
  'FEL.11.1': 'Çevre felsefesi', 'FEL.11.2': 'Teknoloji felsefesi', 'FEL.11.3': 'Akıl ve inanç', 'FEL.11.4': 'Edebiyat ve felsefe', 'FEL.11.5': 'Hayatın anlamı', 'FEL.11.6': 'Hukuk felsefesi',
})

ekle('FEN', {
  'FB.5.1': 'Güneş ve Ay', 'FB.5.2': 'Kuvvetin ölçülmesi', 'FB.5.3': 'Canlıların yapısı', 'FB.5.4': 'Işığın yayılması', 'FB.5.5': 'Madde ve doğası', 'FB.5.6': 'Elektrik devreleri', 'FB.5.7': 'Sürdürülebilir yaşam ve çevre',
  'FB.6.1': 'Güneş sistemi', 'FB.6.2': 'Kuvvet ve hareket', 'FB.6.3': 'Canlılarda üreme, büyüme ve gelişme', 'FB.6.4': 'Işığın yansıması', 'FB.6.5': 'Madde ve ısı', 'FB.6.6': 'Elektriğin iletimi', 'FB.6.7': 'Sürdürülebilir yaşam ve çevre',
  'FB.7.1': 'Güneş sistemi ve uzay', 'FB.7.2': 'Kuvvet ve enerji', 'FB.7.3': 'Vücudumuzdaki sistemler', 'FB.7.4': 'Işık', 'FB.7.5': 'Saf madde ve karışımlar', 'FB.7.6': 'Elektrik', 'FB.7.7': 'Sürdürülebilir yaşam ve çevre',
  'F.7.1': 'Güneş sistemi ve uzay', 'F.7.2': 'Hücre ve bölünmeler', 'F.7.3': 'Kuvvet ve enerji', 'F.7.4': 'Saf madde ve karışımlar', 'F.7.5': 'Işık', 'F.7.6': 'Canlılarda üreme, büyüme ve gelişme', 'F.7.7': 'Elektrik',
})

ekle('FIZ', {
  '9.1': 'Fizik bilimine giriş', '9.2': 'Madde ve özellikleri', '9.3': 'Kuvvet ve hareket', '9.4': 'Enerji', '9.5': 'Isı ve sıcaklık', '9.6': 'Elektrostatik',
  'FİZ.9.1': 'Fizik bilimine giriş', 'FİZ.9.2': 'Kuvvet ve hareket', 'FİZ.9.3': 'Akışkanlar ve basınç', 'FİZ.9.4': 'Enerji',
  '10.1': 'Elektrik ve manyetizma', '10.2': 'Akışkanlar ve basınç', '10.3': 'Dalgalar', '10.4': 'Optik',
  'FİZ.10.1': 'Hareket', 'FİZ.10.2': 'İş, güç ve enerji', 'FİZ.10.3': 'Elektrik devreleri', 'FİZ.10.4': 'Dalgalar',
  '11.1': 'Kuvvet ve hareket', '11.2': 'Elektrik ve manyetizma',
  'FİZ.11.1': 'Kuvvet ve hareket', 'FİZ.11.2': 'Elektrik ve manyetizma', 'FİZ.11.3': 'Yarı iletkenler', 'FİZ.11.4': 'Optik',
})

ekle('KIM', {
  '9.1': 'Kimya bilimi', '9.2': 'Atom ve periyodik sistem', '9.3': 'Kimyasal türler arası etkileşimler', '9.4': 'Maddenin hâlleri', '9.5': 'Doğa ve kimya',
  'KİM.9.1': 'Kimya bilimi, atom ve periyodik sistem', 'KİM.9.2': 'Kimyasal türler arası etkileşimler', 'KİM.9.3': 'Kimya uygulaması: nanoparçacıklar',
  '10.1': 'Kimyasal tepkimeler ve hesaplamalar', '10.2': 'Karışımlar ve çözeltiler', '10.3': 'Asitler, bazlar ve tuzlar', '10.4': 'Kimya her yerde',
  'KİM.10.1': 'Kimyasal tepkimeler ve hesaplamalar', 'KİM.10.2': 'Karışımlar ve çözeltiler', 'KİM.10.3': 'Kimya uygulaması: mikro ölçekli deneyler',
  '11.1': 'Modern atom teorisi', '11.2': 'Gazlar', '11.3': 'Karışımlar ve çözeltiler', '11.4': 'Tepkimelerde enerji', '11.5': 'Tepkime hızı ve kimyasal denge', '11.6': 'Tepkime hızı ve kimyasal denge',
  'KİM.11.1': 'Tepkimelerde enerji', 'KİM.11.2': 'Tepkime hızı ve kimyasal denge', 'KİM.11.3': 'Kimya uygulaması: yeşil enerji',
})

ekle('TAR', {
  '9.1': 'Tarih ve zaman', '9.2': 'İnsanlığın ilk dönemleri', '9.3': "Orta Çağ'da dünya", '9.4': 'İlk ve Orta Çağlarda Türk dünyası', '9.5': 'İslam medeniyetinin doğuşu', '9.6': 'Türklerin İslamiyeti kabulü',
  'TAR.9.1': 'Tarih ve tarihçi', 'TAR.9.2': 'Eski Çağ medeniyetleri', 'TAR.9.3': 'Orta Çağ medeniyetleri',
  '10.1': 'Selçuklu Türkiyesi', '10.2': 'Beylikten devlete Osmanlı', '10.3': 'Osmanlı askerî yapısı', '10.4': 'Osmanlı medeniyeti', '10.5': 'Dünya gücü Osmanlı', '10.6': 'Osmanlı merkez teşkilatı', '10.7': 'Klasik çağda Osmanlı toplumu',
  'TAR.10.1': "Türkistan'dan Türkiye'ye", 'TAR.10.2': 'Beylikten devlete Osmanlı', 'TAR.10.3': 'Dünya gücü Osmanlı',
  '11.1': 'Değişen dünya dengeleri ve Osmanlı', '11.2': 'Değişim çağında Avrupa ve Osmanlı', '11.3': 'Devrimler çağı', '11.4': 'Uluslararası ilişkilerde denge stratejisi', '11.5': 'Değişen gündelik hayat',
  'TAR.11.1': 'Değişen dünya dengeleri ve Osmanlı', 'TAR.11.2': 'Devrimler çağı', 'TAR.11.3': "Osmanlı'nın son dönemi",
})

// ── Yardımcılar ─────────────────────────────────────────────────────────────

function kuralBul(kurallar: Kural[] | undefined, k: KazanimGirdi): string | null {
  if (!kurallar) return null
  const t = kucuk(k.title)
  const tema = k.theme ? kucuk(k.theme) : null
  for (const r of kurallar) {
    if (r.siniflar && (k.grade == null || !r.siniflar.includes(k.grade))) continue
    if (r.tema && r.tema !== tema) continue
    if (r.re.test(t)) return r.ad
  }
  return null
}

function koddanBul(k: KazanimGirdi): string | null {
  if (!k.unit) return null
  const u = k.unit.trim()
  const tam = SOZLUK[`${k.subject}|${u}`]
  if (tam) return tam
  const parca = u.split('.')
  if (parca.length > 2) {
    const kisa = SOZLUK[`${k.subject}|${parca.slice(0, -1).join('.')}`]
    if (kisa) return kisa
  }
  return null
}

const DURAK = new Set(['ilgili', 'ilişkin', 'yönelik', 'yapabilme', 'açıklar', 'belirler', 'örneklerle', 'günlük', 'hayat', 'olan', 'olarak', 'arasındaki', 'ilişkiyi', 'çıkarım', 'bilimsel', 'akıl', 'yürütebilme', 'tümevarımsal', 'özelliklerini', 'kavramını', 'kavramlarını'])
function kokler(s: string): Set<string> {
  const out = new Set<string>()
  for (const w of kucuk(s).split(/[^a-zçğıöşü0-9]+/)) if (w.length >= 4 && !DURAK.has(w)) out.add(w.slice(0, 5))
  return out
}

/** Kazanımın kendi başlığından kısa bir ünite adı (son çare). */
export function basliktanAd(title: string): string {
  const t = title
    .replace(/^\s*[\w.İıĞğÜüŞşÖöÇç]*\d+[\w.]*\s*[.)-]?\s*/u, '')
    .replace(/\s*(yapabilme|edebilme|açıklar|belirler|bilir)\.?\s*$/iu, '')
    .trim()
  const kisa = t.length > 48 ? `${t.slice(0, 46).replace(/\s+\S*$/, '')}…` : t
  return kisa ? kisa.charAt(0).toLocaleUpperCase('tr') + kisa.slice(1) : title
}

/**
 * Verilen kazanımlar için ünite adlarını bulur. `katalog` aynı sınıf ve derslerin (benzerlik için) tüm kazanımlarıdır;
 * verilmezse `liste` kullanılır. `elle` yöneticinin verdiği ünitelerdir (kazanım kimliği → ünite adı).
 */
export function uniteleriBul(liste: KazanimGirdi[], katalog: KazanimGirdi[] = liste, elle?: Map<string, string>): Map<string, UniteSonuc> {
  const sonuc = new Map<string, UniteSonuc>()
  const dogrudan = (k: KazanimGirdi): UniteSonuc | null => {
    const el = elle?.get(k.id)
    if (el) return { ad: el, kaynak: 'elle' }
    const once = kuralBul(KURAL_ONCE[k.subject], k)
    if (once) return { ad: once, kaynak: 'kural' }
    const kod = koddanBul(k)
    if (kod) return { ad: kod, kaynak: 'kod' }
    const sonra = kuralBul(KURAL_SONRA[k.subject], k)
    if (sonra) return { ad: sonra, kaynak: 'kural' }
    return null
  }

  // Benzerlik için aynı ders ve sınıftaki, ünitesi doğrudan bulunabilen kazanımlar
  let komsular: Map<string, { kok: Set<string>; ad: string }[]> | null = null
  const komsuHazirla = () => {
    komsular = new Map()
    for (const k of katalog) {
      const d = dogrudan(k)
      if (!d || d.kaynak === 'elle') continue
      const key = `${k.subject}|${k.grade ?? ''}`
      const arr = komsular.get(key) ?? []
      arr.push({ kok: kokler(k.title), ad: d.ad })
      komsular.set(key, arr)
    }
  }

  for (const k of liste) {
    const d = dogrudan(k)
    if (d) {
      sonuc.set(k.id, d)
      continue
    }
    // İngilizce başlıklar birkaç ortak sözcükten oluşur (school, rules, talking about…): sözcük benzerliği
    // konuyu ilgisiz üniteye taşır ("Rules at School" → "Celebrations"). Kuralı yoksa kendi adıyla kalır.
    if (k.subject === 'ING') {
      sonuc.set(k.id, { ad: basliktanAd(k.title), kaynak: 'baslik' })
      continue
    }
    if (!komsular) komsuHazirla()
    const benim = kokler(k.title)
    let enIyi: { ad: string; skor: number } | null = null
    for (const c of komsular!.get(`${k.subject}|${k.grade ?? ''}`) ?? []) {
      let ortak = 0
      for (const w of benim) if (c.kok.has(w)) ortak++
      const skor = ortak / Math.max(1, Math.min(benim.size, c.kok.size))
      if (ortak >= 2 && skor >= 0.4 && (!enIyi || skor > enIyi.skor)) enIyi = { ad: c.ad, skor }
    }
    sonuc.set(k.id, enIyi ? { ad: enIyi.ad, kaynak: 'benzer' } : { ad: basliktanAd(k.title), kaynak: 'baslik' })
  }
  return sonuc
}
