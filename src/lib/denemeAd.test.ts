import { describe, expect, it } from 'vitest'
import { denemeKisaAd, kisaAdOner, KISA_AD_EN_FAZLA } from './denemeAd'

describe('deneme kısa adı', () => {
  it.each([
    ['8.SINIF TG GELİŞİM VE DEĞERLENDİRME-1', 'Hız Yayınları', 'Hız TG-1'],
    ['5.SINIF HK GELİŞİM VE DEĞERLENDİRME-1', 'Hız Yayınları', 'Hız HK-1'],
    ['7.SINIF TG GELİŞİM VE DEĞERLENDİRME-2', null, 'TG-2'],
    ['7. SINIF MOBESE DENEME-1', null, 'Mobese 1'],
    ['7. SINIF SÜREÇ DEĞERLENDİRME 2. SINAV', 'ATA Yayınları', 'ATA Süreç 2'],
    ['8. SINIF LGS 2. SINAV', 'ATA Yayınları', 'ATA LGS 2'],
    ['KAFA DENGİ 8 SINIF STARTER DES 01', 'Kafa Dengi Yayınları', 'Kafa Dengi Starter DES 1'],
    ['KAPALI DEVRE DENEME-1', null, 'Kapalı Devre 1'],
    ['11.SINIF HK DENEME-2', null, 'HK-2'],
    ['Çok uzun deneme adı: gelişim ve değerlendirme sınavı 3', 'Hız Yayınları', 'Hız Çok uzun adı 3'],
    ['Özdebir LGS Türkiye Geneli 3. Deneme', 'Özdebir', 'Özdebir LGS TG-3'],
  ])('%s → %s → %s', (name, publisher, kisa) => {
    expect(kisaAdOner({ name, publisher })).toBe(kisa)
    expect(kisa.length).toBeLessThanOrEqual(KISA_AD_EN_FAZLA)
  })
  it.each(['TG-1', 'Kapalı Devre TG-1', 'Sinan Kuzucu TG 2', 'AUDIT Genel Deneme', '8. sınıf deneme', 'Deneme 3', 'PRF 6 Deneme 2', 'TYT HK DENEME-2'])('ayırt edici kısalma yoksa aynen kalır: %s', (name) =>
    expect(kisaAdOner({ name, publisher: null })).toBe(name),
  )
  it('okulun yazdığı kısa ad önce gelir', () => {
    expect(denemeKisaAd({ name: '8.SINIF TG GELİŞİM VE DEĞERLENDİRME-1', publisher: 'Hız Yayınları', short_name: ' Ekim ' })).toBe('Ekim')
    expect(denemeKisaAd({ name: '8.SINIF TG GELİŞİM VE DEĞERLENDİRME-1', publisher: 'Hız Yayınları', short_name: ' ' })).toBe('Hız TG-1')
  })
})
