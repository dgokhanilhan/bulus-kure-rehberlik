import { describe, it, expect } from 'vitest'
import { assignHalls, baremRate, cleanBarem, codeKey, csvHucre, icsEvent, icsStamp, parseResultsCsv, phoneIntl, shareText } from './bursluluk'

describe('Excel hücresi', () => {
  it('formül gibi başlayan metni etkisizleştirir, telefonu ve normal metni bozmaz', () => {
    expect(csvHucre('=HYPERLINK("http://x","tıkla")')).toBe(`"'=HYPERLINK(""http://x"",""tıkla"")"`)
    expect(csvHucre('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvHucre('-2+3')).toBe("'-2+3")
    expect(csvHucre('+cmd|x')).toBe("'+cmd|x")
    expect(csvHucre('+90 532 111 22 33')).toBe('+90 532 111 22 33')
    expect(csvHucre('Ayşe; Yılmaz')).toBe('"Ayşe; Yılmaz"')
    expect(csvHucre(null)).toBe('')
    expect(csvHucre(412.5)).toBe('412.5')
  })
})

describe('burs baremi', () => {
  const b = [
    { min: 300, rate: 50 },
    { min: 400, rate: 100 },
  ]
  it('en yüksek uygun oran; sınava giren en az taban oran; girmeyen yok', () => {
    expect(baremRate(b, 20, 412, true)).toBe(100)
    expect(baremRate(b, 20, 350, true)).toBe(50)
    expect(baremRate(b, 20, 120, true)).toBe(20)
    expect(baremRate(b, 20, null, true)).toBe(20)
    expect(baremRate(b, 20, null, false)).toBeNull()
    expect(baremRate([], null, 500, true)).toBeNull()
  })
  it('barem satırları temizlenir, sıralanır, hatalı satır açıklanır', () => {
    expect(cleanBarem([{ min: '400', rate: '100' }, { min: '', rate: '' }, { min: '300,5', rate: 50 }])).toEqual([
      { min: 300.5, rate: 50 },
      { min: 400, rate: 100 },
    ])
    expect(() => cleanBarem([{ min: 300, rate: 150 }])).toThrow(/1 ile 100/)
    expect(() => cleanBarem([{ min: 300, rate: 50 }, { min: 300, rate: 60 }])).toThrow(/iki kez/)
  })
})

describe('salon dağıtımı', () => {
  const apps = [
    { id: '1', grade: 6, student_name: 'Zeynep', hall: null },
    { id: '2', grade: 5, student_name: 'Ömer', hall: null },
    { id: '3', grade: 5, student_name: 'Ali', hall: 'B' },
    { id: '4', grade: 5, student_name: 'Çağla', hall: null },
  ]
  const halls = [
    { name: 'A', capacity: 2 },
    { name: 'B', capacity: 2 },
  ]
  it('sınıf ve ada göre sırayla doldurur (Türkçe sıralama)', () => {
    expect(assignHalls(apps, halls)).toEqual([
      { id: '3', hall: 'A' },
      { id: '4', hall: 'A' },
      { id: '2', hall: 'B' },
      { id: '1', hall: 'B' },
    ])
  })
  it('atanmışları koruyabilir; kapasite yetmezse hiç dağıtmaz', () => {
    const r = assignHalls(apps, halls, true)
    expect(r.find((x) => x.id === '3')!.hall).toBe('B')
    expect(r.filter((x) => x.hall === 'A')).toHaveLength(2)
    expect(() => assignHalls(apps, [{ name: 'A', capacity: 3 }])).toThrow(/4 öğrenci için 3 yer/)
    expect(() => assignHalls(apps, [])).toThrow(/salon ekle/)
  })
})

describe('takvim dosyası', () => {
  it('Türkiye saatini UTC’ye çevirir; iki hatırlatma içerir', () => {
    expect(icsStamp('2027-01-16', '10:00')).toBe('20270116T070000Z')
    expect(icsStamp('2027-01-16', '02:30')).toBe('20270115T233000Z')
    const s = icsEvent({ uid: 'x@bk', title: 'Bursluluk; sınav', date: '2027-01-16', start: '10:00', end: '12:00', location: 'Kırtepe, Bartın', now: new Date('2026-12-01T00:00:00Z') })
    expect(s).toContain('DTSTART:20270116T070000Z')
    expect(s).toContain('SUMMARY:Bursluluk\\; sınav')
    expect(s).toContain('LOCATION:Kırtepe\\, Bartın')
    expect(s.match(/BEGIN:VALARM/g)).toHaveLength(2)
    expect(s).toContain('TRIGGER:-P1D')
    expect(s.split('\r\n').every((l) => l.length <= 75)).toBe(true)
  })
})

describe('sonuç CSV', () => {
  it('başlıktan sütun sırasını anlar; okunamayan sayı boş kalır; kodsuz satır atlanır', () => {
    const r = parseResultsCsv('Puan;Takip Kodu;Doğru;Yanlış;Boş\n412,5;KK-7K4P-92MX;70;5;5\n;kk 7k4p 93mx;x;;\n300;;1;1;1')
    expect(r.skipped).toBe(1)
    expect(r.rows).toEqual([
      { code: 'KK7K4P92MX', score: 412.5, correct: 70, wrong: 5, blank: 5 },
      { code: 'KK7K4P93MX', score: null, correct: null, wrong: null, blank: null },
    ])
  })
  it('başlıksız: kod, puan, doğru, yanlış, boş', () => {
    expect(parseResultsCsv('BK-AAAA-BBBB,250,40,10,10').rows[0]).toMatchObject({ code: 'BKAAAABBBB', score: 250, blank: 10 })
  })
  it('kod anahtarı önekten bağımsız', () => {
    expect(codeKey('KK-7K4P-92MX')).toBe(codeKey('7k4p92mx'))
  })
})

describe('paylaşım', () => {
  it('telefon wa.me biçimine', () => {
    expect(phoneIntl('0505 573 27 31')).toBe('905055732731')
    expect(phoneIntl('+90 (532) 123 45 67')).toBe('905321234567')
    expect(phoneIntl('0378 228 12 22')).toBe('903782281222')
    expect(phoneIntl('123')).toBeNull()
  })
  it('duyuru metni günleri sıralı ve kişisel veri yok', () => {
    const t = shareText({ org: 'Kurs', exam: 'Bursluluk', grades: [5, 6], dates: ['2027-01-17', '2027-01-16', '2027-01-16'], url: 'https://x/b', baseRate: 20, applyUntil: '2027-01-14' })
    expect(t).toContain('16 Ocak 2027 Cumartesi ve 17 Ocak 2027 Pazar')
    expect(t).toContain('en az %20 burs')
  })
})
