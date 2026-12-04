import { describe, expect, it } from 'vitest'
import { basliktanAd, uniteleriBul, type KazanimGirdi } from './etutUnite'

const k = (id: string, subject: string, grade: number, title: string, unit: string | null = null, theme: string | null = null): KazanimGirdi => ({ id, subject, grade, unit, theme, title })
const bul = (x: KazanimGirdi, katalog?: KazanimGirdi[]) => uniteleriBul([x], katalog ?? [x]).get(x.id)!

describe('Akıllı Etüt ünite önerisi', () => {
  it('elle verilen ünite her şeyin önüne geçer', () => {
    const x = k('1', 'MAT', 7, 'Rasyonel sayılarla toplama', 'MAT.7.1')
    expect(uniteleriBul([x], [x], new Map([['1', 'Okulun ünitesi']])).get('1')).toEqual({ ad: 'Okulun ünitesi', kaynak: 'elle' })
  })

  it('kodlu ünite sözlükten okunur adla gelir; eski programın alt kodu da üst üniteye bağlanır', () => {
    expect(bul(k('1', 'FEN', 7, 'İşin bağlı olduğu faktörler', 'FB.7.2'))).toEqual({ ad: 'Kuvvet ve enerji', kaynak: 'kod' })
    expect(bul(k('2', 'FEN', 7, 'Kütle ve ağırlık', 'F.7.3.1'))).toEqual({ ad: 'Kuvvet ve enerji', kaynak: 'kod' })
    expect(bul(k('3', 'COG', 9, 'Harita uygulamaları yapabilme', 'COĞ.9.2')).ad).toBe('Mekânsal bilgi teknolojileri')
    expect(bul(k('4', 'SOS', 6, 'Kültürel bağlar', 'SB.6.1')).ad).toBe('Birlikte yaşamak')
  })

  it('kodsuz fen kazanımı başlıktaki anahtar sözcükle sınıfına uygun üniteye girer', () => {
    expect(bul(k('1', 'FEN', 7, 'Enerji dönüşümünden hareketle enerjinin korunduğu')).ad).toBe('Kuvvet ve enerji')
    expect(bul(k('2', 'FEN', 6, 'Sürat ve hız kavramları')).ad).toBe('Kuvvet ve hareket')
    expect(bul(k('3', 'FIZ', 10, 'Kuvvet, yer değiştirme ve iş arasındaki ilişki')).ad).toBe('İş, güç ve enerji')
  })

  it('matematikte katalog kodu karışık olduğundan başlık kuralı önce gelir', () => {
    expect(bul(k('1', 'MAT', 10, 'Dik üçgende trigonometrik oranlar', 'MAT.10.1'))).toEqual({ ad: 'Trigonometri', kaynak: 'kural' })
    expect(bul(k('2', 'MAT', 9, 'Üslü gösterim özelliklerini uygulayabilme')).ad).toBe('Üslü ifadeler')
    expect(bul(k('3', 'MAT', 5, 'Açı Oluşturma')).ad).toBe('Doğrular ve açılar')
    expect(bul(k('4', 'MAT', 5, 'Açıları ölçmek için araç kullanır')).ad).toBe('Doğrular ve açılar')
    expect(bul(k('5', 'MAT', 9, 'Gerçek sayı aralıklarını mutlak değer ile ifade edebilme')).ad).toBe('Sayı kümeleri ve aralıklar')
    expect(bul(k('6', 'MAT', 6, 'Ondalık gösterimlerin basamak değerlerini kesir ile')).ad).toBe('Ondalık gösterim')
    expect(bul(k('7', 'MAT', 10, 'Özel dörtgenlerin açı, kenar ve alan özellikleri')).ad).toBe('Çokgenler ve dörtgenler')
  })

  it('Türkçe beceri alanına göre gruplanır; "açıklar" gibi sözcükler yanlış eşleşmez', () => {
    expect(bul(k('1', 'TUR', 5, 'Öznel ve Nesnel Anlatım')).ad).toBe('Sözcük ve cümlede anlam')
    expect(bul(k('2', 'TUR', 6, 'Ana Düşünce - Ana Duygu')).ad).toBe('Paragraf: konu, ana düşünce, yardımcı düşünce')
    expect(bul(k('3', 'TUR', 7, 'Yazısında içerik seçimlerini yönetebilme', null, 'Yazma')).ad).toBe('Yazma')
    expect(bul(k('4', 'TUR', 7, 'Yazım kuralları ve noktalama işaretlerini uygulayabilme')).ad).toBe('Yazım ve noktalama')
    expect(bul(k('5', 'TUR', 7, 'Metni yorumlayabilme')).ad).toBe('Metnin anlamı ve çıkarım')
    expect(bul(k('6', 'TDE', 11, 'Çatışmaların dramatik örgüye etkisini belirler.')).ad).toBe('Tiyatro')
    expect(bul(k('7', 'TDE', 11, 'Fiilimsi türlerini ayırt eder.')).ad).toBe('Dil bilgisi')
  })

  it('İngilizce konu adıyla gruplanır', () => {
    expect(bul(k('1', 'ING', 7, 'Students will be able to understand short and simple texts on sports.')).ad).toBe('Sports')
    expect(bul(k('2', 'ING', 7, 'Describing characters')).ad).toBe('Appearance and Personality')
  })

  it('kural ve kod yoksa aynı sınıf ve dersin en benzer kodlu kazanımına bakar, o da yoksa başlığı kullanır', () => {
    const komsu = k('k', 'SOS', 7, 'Küreselleşmenin toplum hayatına etkilerini tartışabilme', 'SB.7.7')
    const bos = k('b', 'SOS', 7, 'Küreselleşmenin insan ve toplum hayatında meydana getirdiği değişim')
    expect(uniteleriBul([bos], [komsu, bos]).get('b')).toEqual({ ad: 'Küresel bağlantılar', kaynak: 'benzer' })
    expect(bul(k('x', 'TAR', 11, 'Hiçbir şeye benzemeyen bir kazanım yapabilme'))).toEqual({ ad: 'Hiçbir şeye benzemeyen bir kazanım', kaynak: 'baslik' })
  })

  it('başlıktan ad: baştaki kod ve sondaki fiil atılır, uzun başlık kısalır', () => {
    expect(basliktanAd('ENG.5.R2.4. Ordering in a restaurant')).toBe('Ordering in a restaurant')
    expect(basliktanAd('Çok uzun bir başlık ki kırk sekiz karakteri rahatlıkla geçer ve kısaltılmalıdır')).toMatch(/…$/)
  })
})
