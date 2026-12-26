// Tanıtım kitapçıkları için ZENGİN demo verisi (yalnız ayrı yerel tanıtım ortamına yüklenir: scripts/tanitim/ortam.mjs).
// Bütün isimler uydurmadır; gerçek öğrenci, veli ya da öğretmen adı YOKTUR. Şifreler yalnız yerel demo içindir.
// Çıktı: tanitim/.yerel/demo-seed.sql ve tanitim/.yerel/demo.json (ekran görüntüsü betiğinin kullandığı demo günü ve hesaplar).
//
// Tarihler "demo günü"ne göre üretilir: bugün hafta içiyse bugün, değilse en son Cuma. Tarayıcı saati çekimde bu günün
// 10:40'ına sabitlenir (yalnız geriye alınır; oturum anahtarının süresi bozulmaz).
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const YEREL = path.join(KOK, 'tanitim', '.yerel')

// ---------------------------------------------------------------- deterministik üreteç
function mulberry(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash(s) {
  let h = 2166136261
  for (const c of String(s)) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const R = mulberry(20261129)
const pick = (a, r = R) => a[Math.floor(r() * a.length)]
const between = (a, b, r = R) => a + Math.floor(r() * (b - a + 1))

// ---------------------------------------------------------------- tarih yardımcıları (İstanbul)
function istanbulNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, hm: Number(p.hour) * 60 + Number(p.minute) }
}
const iso = (dt) => dt.toISOString().slice(0, 10)
const addDays = (s, n) => {
  const d = new Date(`${s}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
const dow = (s) => ((new Date(`${s}T12:00:00Z`).getUTCDay() + 6) % 7) + 1 // 1=Pzt … 7=Paz
/** Demo günü: tarayıcı saati yalnız GERİYE alınabilir; hafta içi 10:40 geçtiyse bugün, değilse önceki hafta içi günü. */
function demoGunu() {
  if (process.env.TANITIM_GUN) return process.env.TANITIM_GUN
  const n = istanbulNow()
  let d = n.date
  if (dow(d) <= 5 && n.hm >= 10 * 60 + 41) return d
  do d = addDays(d, -1)
  while (dow(d) > 5)
  return d
}
const GUN = demoGunu()
const D = (n) => addDays(GUN, n)
const ts = (n, hm = '10:00') => `${D(n)} ${hm}:00+03`
const satOf = (n) => {
  // n. Cumartesi: 0 → bu haftanın (gelecek) Cumartesisi, -1 → geçen Cumartesi
  const k = 6 - dow(GUN)
  return D(k + 7 * n)
}
const PAZARTESI = D(1 - dow(GUN))

// ---------------------------------------------------------------- SQL yardımcıları
const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`)
const j = (o) => `${q(JSON.stringify(o))}::jsonb`
const arr = (a) => (a.length ? `array[${a.map(q).join(',')}]` : `'{}'`)
const uarr = (a) => (a.length ? `array[${a.map(q).join(',')}]::uuid[]` : `'{}'::uuid[]`)
const r2 = (n) => Math.round(n * 100) / 100
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const sid = (no) => `00000000-0000-4000-8001-${String(no).padStart(12, '0')}`
const eid = (i) => `00000000-0000-4000-8002-${String(i).padStart(12, '0')}`
const uid = (i) => `00000000-0000-4000-8003-${String(i).padStart(12, '0')}`
const xid = (ns, i) => `00000000-0000-4000-8${String(ns).padStart(3, '0')}-${String(i).padStart(12, '0')}`
const CLS = (name) => `(select id from classes where school_id = '${SCHOOL}' and name = ${q(name)})`
const CRS = (name) => `(select id from courses where school_id = '${SCHOOL}' and name = ${q(name)})`

const out = []
const sql = (s) => out.push(s)
/** Kimlik isteyen tetikleyiciler için (auth.uid(), my_school()): o kullanıcı gibi yaz, sonra kimliği bırak. */
const kimlik = (id) => sql(`select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated","aal":"aal2"}', true);`)
const kimliksiz = () => sql(`select set_config('request.jwt.claims', '', true);`)
const insert = (table, cols, rows, son = '') => {
  for (let i = 0; i < rows.length; i += 400) sql(`insert into ${table} (${cols}) values\n  ${rows.slice(i, i + 400).join(',\n  ')}${son};`)
}

// ---------------------------------------------------------------- isimler (uydurma)
const KIZ = 'Elif Zeynep Defne Ecrin Azra Nehir Meryem Asya Ela Duru Lina Mira Ada Eylül Yağmur Beren İpek Melis Derin Nil Selin Sude Ceren Gökçe Irmak Lara Naz Pelin Tuana Yaren Zehra Öykü Begüm Damla Esila Hira İlayda Kumsal Nisa Ahsen Bade Cemre Ezgi Gizem Hazal İrem Leyla Masal Nazlı Rüya Sena Su Tülin Ulya Yasemin'.split(' ')
const ERKEK = 'Yusuf Eymen Ömer Mustafa Kerem Mert Aras Çınar Alp Emir Arda Burak Can Efe Kaan Kuzey Miraç Poyraz Rüzgar Tuna Umut Yiğit Batuhan Berk Doruk Egemen Furkan Görkem Oğuz Sarp Taha Utku Barış Atlas Bora Selim Toprak Ali Baran Cemal Demir Eren Hamza Kağan Levent Metehan Onur Ozan Rıza Serkan Tarık Volkan Yavuz'.split(' ')
const SOYAD = 'Yılmaz Kaya Demir Şahin Çelik Yıldız Yıldırım Öztürk Aydın Özdemir Arslan Doğan Kılıç Aslan Çetin Kara Koç Kurt Özkan Şimşek Polat Korkmaz Karaca Tekin Güneş Akın Bulut Aksoy Ateş Çınar Duman Ekinci Güler Işık Keskin Oral Sezer Tan Uçar Ünal Yavuz Acar Aktaş Bayram Coşkun Erdem Gök Kaplan Sarı Taş Toprak Uysal Yalçın Avcı Başaran Cengiz Dinç Eren Gür Karahan Metin Önal Soylu Turan Uzun Akbaş Bilgin Ceylan Dağ Erol Gündüz Kalkan Mutlu Özer Sevim Tuncer Ulusoy Yazıcı'.split(' ')
const kullanilan = new Set()
function isim(kiz, r = R) {
  for (;;) {
    const ad = pick(kiz ? KIZ : ERKEK, r)
    const soyad = pick(SOYAD, r)
    const n = `${ad} ${soyad}`
    if (!kullanilan.has(n)) {
      kullanilan.add(n)
      return n
    }
  }
}

// ---------------------------------------------------------------- personel (uydurma)
// rol: admin | ogretmen; şifreler yerel demo içindir.
const PERSONEL = [
  { k: 'admin', ad: 'Nazan Erdem', email: 'admin@buluskure.k12.tr', pass: 'Admin123!', role: 'admin', branch: null },
  { k: 'mudyar', ad: 'Kenan Aral', email: 'mudur.yardimcisi@buluskure.k12.tr', pass: 'Admin123!', role: 'admin', branch: null, mfaYok: true },
  { k: 'rehber', ad: 'Selin Aksoy', email: 'rehber@buluskure.k12.tr', pass: 'Rehber123!', branch: 'Rehberlik' },
  { k: 'rehber2', ad: 'Oğuz Tan', email: 'rehber.lise@buluskure.k12.tr', pass: 'Rehber123!', branch: 'Rehberlik' },
  { k: 'mat', ad: 'Murat Kaya', email: 'matematik@buluskure.k12.tr', pass: 'Mat12345!', branch: 'Matematik' },
  { k: 'fen', ad: 'Esra Demir', email: 'fen@buluskure.k12.tr', pass: 'Fen12345!', branch: 'Fen Bilimleri' },
  { k: 'tur', ad: 'Hakan Oral', email: 'turkce@buluskure.k12.tr', pass: 'Turkce123!', branch: 'Türkçe' },
  { k: 'ing', ad: 'Deniz Er', email: 'ingilizce@buluskure.k12.tr', pass: 'Ing12345!', branch: 'İngilizce' },
  { k: 'ing2', ad: 'Jale Ural', email: 'ingilizce2@buluskure.k12.tr', pass: 'Ing12345!', branch: 'İngilizce' },
  { k: 'sos', ad: 'Burcu Şen', email: 'sosyal@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Sosyal Bilgiler' },
  { k: 'din', ad: 'Kemal Usta', email: 'din@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Din Kültürü' },
  { k: 'bed', ad: 'Tolga Yalın', email: 'beden@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Beden Eğitimi' },
  { k: 'muz', ad: 'Pınar Ilgaz', email: 'muzik@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Müzik' },
  { k: 'gor', ad: 'Aslı Kuzu', email: 'gorsel@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Görsel Sanatlar' },
  { k: 'bil', ad: 'Emre Sönmez', email: 'bilisim@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Bilişim Teknolojileri' },
  { k: 's1', ad: 'Gülay Tunç', email: 'sinif1@buluskure.k12.tr', pass: 'Sinif123!', branch: 'Sınıf Öğretmeni' },
  { k: 's2', ad: 'Serap Öz', email: 'sinif2@buluskure.k12.tr', pass: 'Sinif123!', branch: 'Sınıf Öğretmeni' },
  { k: 's3', ad: 'Nihal Bayram', email: 'sinif3@buluskure.k12.tr', pass: 'Sinif123!', branch: 'Sınıf Öğretmeni' },
  { k: 's4', ad: 'Cem Akın', email: 'sinif4@buluskure.k12.tr', pass: 'Sinif123!', branch: 'Sınıf Öğretmeni' },
  { k: 'tde', ad: 'Leyla Ekin', email: 'edebiyat@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Türk Dili ve Edebiyatı' },
  { k: 'lmat', ad: 'Cansu Yalçın', email: 'matematik.lise@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Matematik' },
  { k: 'fiz', ad: 'Barış Uçar', email: 'fizik@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Fizik' },
  { k: 'kim', ad: 'Sevgi Ateş', email: 'kimya@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Kimya' },
  { k: 'biy', ad: 'Melek Duru', email: 'biyoloji@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Biyoloji' },
  { k: 'tar', ad: 'Orhan Keskin', email: 'tarih@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Tarih' },
  { k: 'cog', ad: 'Ayten Gök', email: 'cografya@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Coğrafya' },
  { k: 'fel', ad: 'Volkan Işıl', email: 'felsefe@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Felsefe' },
  { k: 'alm', ad: 'Sibel Arı', email: 'almanca@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'Almanca' },
  { k: 'ink', ad: 'Tuncay Bal', email: 'inkilap@buluskure.k12.tr', pass: 'Ogretmen123!', branch: 'T.C. İnkılap Tarihi' },
]
PERSONEL.forEach((p, i) => {
  p.id = uid(i + 1)
  kullanilan.add(p.ad)
})
const P = Object.fromEntries(PERSONEL.map((p) => [p.k, p]))

// ---------------------------------------------------------------- sınıflar ve öğrenciler
const SINIFLAR = [
  ['1/A', 1, 'ilkokul', 's1', 14], ['2/A', 2, 'ilkokul', 's2', 14], ['3/A', 3, 'ilkokul', 's3', 15], ['4/A', 4, 'ilkokul', 's4', 15],
  ['5/A', 5, 'ortaokul', 'sos', 16], ['6/A', 6, 'ortaokul', 'fen', 16], ['7/A', 7, 'ortaokul', 'tur', 16],
  ['8/A', 8, 'ortaokul', 'rehber', 18], ['8/B', 8, 'ortaokul', 'mat', 18], ['8/C', 8, 'ortaokul', 'ing', 17],
  ['9/A', 9, 'lise', 'tde', 15], ['10/A', 10, 'lise', 'fiz', 15], ['11/A', 11, 'lise', 'kim', 14], ['12/A', 12, 'lise', 'tar', 14],
].map(([name, grade, level, hr, n]) => ({ name, grade, level, hr, n }))

// Hikâyesi olan öğrenciler (personalar): ekranlarda anlamlı örnekler çıksın
const SABIT = {
  '8/A': [['Elif Yıldız', 1184, 'elif', true], ['Deniz Arslan', 1186, 'high', true], ['Zeynep Kaya', 1187, 'absent', true], ['Kaan Polat', 1190, 'devamsiz', false]],
  '8/B': [['Kerem Aydın', 1201, 'kerem', false], ['Mert Demir', 1202, 'rise', false], ['Ali Koç', 1205, 'low', false]],
  '8/C': [['Can Öztürk', 1220, 'nokz', false]],
  '4/A': [['Can Yıldız', 1404, null, false]],
  '12/A': [['Ada Çınar', 1720, null, true]],
}
const OGRENCI = []
let no = 1100
for (const c of SINIFLAR) {
  const base = { '1/A': 1000, '2/A': 1100, '3/A': 1300, '4/A': 1400, '5/A': 1500, '6/A': 1550, '7/A': 1600, '8/A': 1180, '8/B': 1200, '8/C': 1220, '9/A': 1650, '10/A': 1670, '11/A': 1690, '12/A': 1710 }[c.name]
  const sabit = SABIT[c.name] ?? []
  const used = new Set(sabit.map((s) => s[1]))
  for (const [ad, n, persona, kiz] of sabit) {
    kullanilan.add(ad)
    OGRENCI.push({ ad, no: n, cls: c.name, grade: c.grade, level: c.level, persona, kiz })
  }
  let k = base
  while (OGRENCI.filter((s) => s.cls === c.name).length < c.n) {
    k++
    if (used.has(k)) continue
    const kiz = R() < 0.5
    OGRENCI.push({ ad: isim(kiz), no: k, cls: c.name, grade: c.grade, level: c.level, persona: null, kiz })
  }
}
OGRENCI.forEach((s) => (s.id = sid(s.no)))
const OG = Object.fromEntries(OGRENCI.map((s) => [s.ad, s]))
const sinifOg = (c) => OGRENCI.filter((s) => s.cls === c)
const SEKIZ = OGRENCI.filter((s) => s.grade === 8)

// ---------------------------------------------------------------- veliler
// Demo veli: Ayşe Yıldız (Elif 8/A ve Can 4/A). Diğer öğrencilerin %75'inin bağlı velisi var.
const VELI = []
let vNo = 100
function veliEkle(ad, email, pass, cocuklar, yakinlik) {
  vNo++
  const v = { id: uid(vNo), ad, email, pass, cocuklar, yakinlik }
  VELI.push(v)
  return v
}
const AYSE = veliEkle('Ayşe Yıldız', 'ayse.yildiz@ornek.com', 'Veli1234!', ['Elif Yıldız', 'Can Yıldız'], 'Anne')
veliEkle('Hasan Aydın', 'kerem.veli@ornek.com', 'Veli1234!', ['Kerem Aydın'], 'Baba')
veliEkle('Gül Çınar', 'ada.veli@ornek.com', 'Veli1234!', ['Ada Çınar'], 'Anne')
const rv = mulberry(77)
for (const s of OGRENCI) {
  if (VELI.some((v) => v.cocuklar.includes(s.ad))) continue
  if (rv() > 0.75) continue
  const soyad = s.ad.split(' ').slice(1).join(' ')
  const anne = rv() < 0.62
  let ad
  for (let t = 0; t < 50; t++) {
    ad = `${pick(anne ? KIZ : ERKEK, rv)} ${soyad}`
    if (!kullanilan.has(ad) && ad !== s.ad) break
  }
  kullanilan.add(ad)
  const email = `veli${vNo + 1}@ornek.com`
  veliEkle(ad, email, 'Veli1234!', [s.ad], anne ? 'Anne' : 'Baba')
}
// Öğrenci hesapları (demo öğrenci Elif + birkaç tane daha)
const OGR_HESAP = [
  { ad: 'Elif Yıldız', email: 'elif.yildiz@ornek.com', pass: 'Ogrenci123!' },
  { ad: 'Kerem Aydın', email: 'kerem.aydin@ornek.com', pass: 'Ogrenci123!' },
  { ad: 'Deniz Arslan', email: 'deniz.arslan@ornek.com', pass: 'Ogrenci123!' },
  { ad: 'Ada Çınar', email: 'ada.cinar@ornek.com', pass: 'Ogrenci123!' },
].map((o, i) => ({ ...o, id: uid(400 + i) }))
// Onay bekleyen kayıtlar (Onaylar ekranı)
const BEKLEYEN = [
  { ad: 'Fatma Kaya', email: 'fatma.kaya@ornek.com', role: 'veli', declared: { childName: 'Zeynep Kaya', childClass: '8/A', relation: 'Anne' }, saat: 5 },
  { ad: 'Mehmet Yazıcı', email: 'mehmet.yazici@ornek.com', role: 'veli', declared: { childName: OGRENCI.find((s) => s.cls === '6/A' && !VELI.some((v) => v.cocuklar.includes(s.ad)))?.ad ?? 'Ömer Yazıcı', childClass: '6/A', relation: 'Baba' }, saat: 3 },
  { ad: 'Zeynep Kalkan', email: 'zeynep.kalkan@buluskure.k12.tr', role: 'ogretmen', branch: 'Kimya', saat: 1 },
].map((b, i) => ({ ...b, id: uid(450 + i) }))
// Davetle açılmış, ilk girişi yapılmamış hesaplar (ilk giriş ekranları için)
const YENI_OGRETMEN = { id: uid(470), ad: 'Ilgın Sarıkaya', email: 'yeni.ogretmen@buluskure.k12.tr', pass: 'Yeni12345!', branch: 'Fen Bilimleri' }
const YENI_VELI = { id: uid(471), ad: 'Sevda Turan', email: 'yeni.veli@ornek.com', pass: 'Yeni12345!', cocuk: OGRENCI.find((s) => s.cls === '5/A').ad }

// ================================================================= SQL
sql(`-- OTOMATİK ÜRETİLDİ — scripts/tanitim/demo-veri.mjs (demo günü ${GUN}). Elle düzenleme.
-- Yalnız AYRI yerel tanıtım ortamı içindir (tanitim/.yerel). Uydurma isimler, demo şifreler.
begin;
set local client_min_messages = warning;
insert into schools (id, name, slug, settings) values (${q(SCHOOL)}, 'Buluş Küre Koleji', 'bulus-kure', '{}'::jsonb);
-- Varsayılanı kapalı modüller tanıtımda açık
insert into school_settings (school_id, key, value) values
  (${q(SCHOOL)}, 'modul.galeri', 'true'::jsonb), (${q(SCHOOL)}, 'modul.bursluluk', 'true'::jsonb),
  (${q(SCHOOL)}, 'genel.telefon', '"0 (212) 555 01 23"'::jsonb), (${q(SCHOOL)}, 'genel.eposta', '"bilgi@buluskure.k12.tr"'::jsonb),
  (${q(SCHOOL)}, 'genel.adres', '"Örnek Mah. Bilim Cad. No: 1, İstanbul"'::jsonb)
on conflict (school_id, key) do update set value = excluded.value;
`)

// Kazanımlar (LGS örnek kodları; resmî katalogda olanlar korunur)
const DERS = [
  { k: 'tr', code: 'TUR', q: 20, w: 4, ad: 'Türkçe' },
  { k: 'mat', code: 'MAT', q: 20, w: 4, ad: 'Matematik' },
  { k: 'fen', code: 'FEN', q: 20, w: 4, ad: 'Fen Bilimleri' },
  { k: 'ink', code: 'INK', q: 10, w: 1, ad: 'T.C. İnkılap Tarihi' },
  { k: 'din', code: 'DIN', q: 10, w: 1, ad: 'Din Kültürü' },
  { k: 'ing', code: 'ING', q: 10, w: 1, ad: 'İngilizce' },
]
const KONU = {
  tr: [['T.8.3.3', 'Paragrafta ana düşünce'], ['T.8.3.10', 'Söz sanatları'], ['T.8.4.1', 'Fiilimsiler'], ['T.8.4.3', 'Cümlenin ögeleri'], ['T.8.4.9', 'Yazım ve noktalama'], ['T.8.3.30', 'Görsel okuma ve grafik'], ['T.8.3.14', 'Metin türleri'], ['T.8.4.5', 'Cümle türleri']],
  mat: [['M.8.1.1', 'Çarpanlar ve katlar'], ['M.8.1.2', 'Üslü ifadeler'], ['M.8.1.3', 'Kareköklü ifadeler'], ['M.8.1.4', 'Veri analizi'], ['M.8.1.5', 'Olasılık'], ['M.8.2.1', 'Cebirsel ifadeler'], ['M.8.2.2', 'Doğrusal denklemler'], ['M.8.3.1', 'Üçgenler']],
  fen: [['F.8.1', 'Mevsimler ve iklim'], ['F.8.2', 'DNA ve genetik kod'], ['F.8.3', 'Basınç'], ['F.8.4', 'Madde ve endüstri'], ['F.8.5', 'Basit makineler'], ['F.8.6', 'Enerji dönüşümleri']],
  ink: [['İ.8.1', 'Bir kahraman doğuyor'], ['İ.8.2', 'Millî uyanış'], ['İ.8.3', 'Ya istiklal ya ölüm'], ['İ.8.4', 'Atatürkçülük']],
  din: [['D.8.1', 'Kader inancı'], ['D.8.2', 'Zekât ve sadaka'], ['D.8.3', 'Din ve hayat']],
  ing: [['E8.1', 'Friendship'], ['E8.2', 'Teen Life'], ['E8.3', 'In the Kitchen'], ['E8.4', 'On the Phone']],
}
insert('outcomes', 'code, subject, title', DERS.flatMap((d) => KONU[d.k].map(([c, t]) => `(${q(c)}, '${d.code}', ${q(t)})`)))
out[out.length - 1] = out[out.length - 1].replace(/;$/, '\non conflict (code) do nothing;')

// Sınıflar
sql(`insert into classes (school_id, grade, section, track) values\n  ${SINIFLAR.map((c) => `(${q(SCHOOL)}, ${c.grade}, ${q(c.name.split('/')[1])}, null)`).join(',\n  ')};`)

// Öğrenciler
insert('students', 'id, school_id, full_name, class_name, school_no, target_score, created_at', OGRENCI.map((s) => `(${q(s.id)}, ${q(SCHOOL)}, ${q(s.ad)}, ${q(s.cls)}, ${q(String(s.no))}, ${s.grade === 8 ? 450 : 'null'}, ${q(ts(-80))})`))

// ---------------------------------------------------------------- kullanıcılar
function authUser(u, meta, created = ts(-75)) {
  return `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', ${q(u.id)}, 'authenticated', 'authenticated', ${q(u.email)}, extensions.crypt(${q(u.pass ?? 'Demo12345!')}, extensions.gen_salt('bf', 4)), now(), '{"provider":"email","providers":["email"]}', ${j(meta)}, ${q(created)}, now(), ${q(created)}, '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), ${q(u.id)}, ${q(u.id)}, ${j({ sub: u.id, email: u.email, email_verified: true })}, 'email', now(), now(), now());`
}
for (const p of PERSONEL) sql(authUser(p, { full_name: p.ad, role: 'ogretmen', school: 'bulus-kure', branch: p.branch ?? 'Rehberlik' }))
for (const v of VELI) sql(authUser(v, { full_name: v.ad, role: 'veli', school: 'bulus-kure', declared: { childName: v.cocuklar[0], childClass: OG[v.cocuklar[0]].cls, relation: v.yakinlik } }))
for (const o of OGR_HESAP) sql(authUser(o, { full_name: o.ad, role: 'ogrenci', school: 'bulus-kure', declared: { className: OG[o.ad].cls, schoolNo: String(OG[o.ad].no) } }))
for (const b of BEKLEYEN) sql(authUser(b, { full_name: b.ad, role: b.role, school: 'bulus-kure', ...(b.branch ? { branch: b.branch } : {}), ...(b.declared ? { declared: b.declared } : {}) }, `${D(0)} 0${10 - b.saat}:15:00+03`))
sql(authUser(YENI_OGRETMEN, { full_name: YENI_OGRETMEN.ad, role: 'ogretmen', school: 'bulus-kure', branch: YENI_OGRETMEN.branch }, ts(-1)))
sql(authUser(YENI_VELI, { full_name: YENI_VELI.ad, role: 'veli', school: 'bulus-kure', declared: { childName: YENI_VELI.cocuk, childClass: '5/A', relation: 'Anne' } }, ts(-1)))

const onayli = [...PERSONEL, ...VELI, ...OGR_HESAP]
sql(`update profiles set status = 'approved', approved_at = ${q(ts(-74))}, approved_by = ${q(P.admin.id)}, consent_version = 'KVKK-1.3', consent_at = ${q(ts(-74))},
  acik_riza_version = 'ACIK-RIZA-1.0', acik_riza_at = ${q(ts(-74))} where id in (${onayli.map((u) => q(u.id)).join(', ')});
update profiles set role = 'admin', branch = null where id in (${q(P.admin.id)}, ${q(P.mudyar.id)});
-- Davetle açılan, KVKK onayı bekleyen yeni hesaplar (ilk giriş ekranları)
update profiles set status = 'approved', approved_at = now(), invited_at = now() - interval '1 day', invited_by = ${q(P.admin.id)} where id in (${q(YENI_OGRETMEN.id)}, ${q(YENI_VELI.id)});
update profiles set phone = '0532 ' || lpad((100 + (hashtext(id::text) & 899))::text, 3, '0') || ' ' || lpad((hashtext(email) & 9999)::text, 4, '0') where role in ('veli', 'ogretmen', 'admin') and id <> ${q(YENI_VELI.id)};
update profiles set avatar = (array['kedi','baykus','tilki','panda','kopek','tavsan'])[1 + (hashtext(id::text) & 5)] where role = 'ogrenci';`)
for (const o of OGR_HESAP) sql(`update profiles set student_id = ${q(OG[o.ad].id)} where id = ${q(o.id)};`)
insert('parent_links', 'parent_id, student_id, relation', VELI.flatMap((v) => v.cocuklar.map((c) => `(${q(v.id)}, ${q(OG[c].id)}, ${q(v.yakinlik)})`)))
sql(`insert into parent_links (parent_id, student_id, relation) values (${q(YENI_VELI.id)}, ${q(OG[YENI_VELI.cocuk].id)}, 'Anne');`)
insert('parent_contact_details', 'profile_id, school_id, phone, contact_email', VELI.map((v, i) => `(${q(v.id)}, ${q(SCHOOL)}, ${q(`05${30 + (i % 9)} ${String(200 + ((i * 37) % 700)).padStart(3, '0')} ${String(1000 + ((i * 7919) % 9000)).padStart(4, '0')}`)}, ${q(v.email)})`))
sql(`insert into etkinlik_yetki (user_id) values (${q(P.admin.id)});`)

// Sınıf öğretmenleri
for (const c of SINIFLAR) sql(`update classes set homeroom_teacher_id = ${q(P[c.hr].id)} where school_id = ${q(SCHOOL)} and name = ${q(c.name)};`)

// ---------------------------------------------------------------- zil saatleri ve ders programı
const BELLS = [['08:30', '09:10'], ['09:20', '10:00'], ['10:10', '10:50'], ['11:00', '11:40'], ['11:50', '12:30'], ['13:20', '14:00'], ['14:10', '14:50'], ['15:00', '15:40']]
insert('bell_times', 'school_id, period, starts, ends', BELLS.map(([a, b], i) => `(${q(SCHOOL)}, ${i + 1}, '${a}', '${b}')`))
// [ders, saat, öğretmen]
function plan(c) {
  const hr = c.hr
  if (c.level === 'ilkokul')
    return [['Türkçe', 10, hr], ['Matematik', 5, hr], c.grade < 4 ? ['Hayat Bilgisi', 4, hr] : ['Fen Bilimleri', 3, hr], ...(c.grade === 4 ? [['Sosyal Bilgiler', 3, hr], ['Din Kültürü', 2, 'din']] : []), ['İngilizce', 2, 'ing2'], ['Beden Eğitimi', 3, 'bed'], ['Müzik', 1, 'muz'], ['Görsel Sanatlar', 1, 'gor']]
  if (c.level === 'ortaokul') {
    const engTeacher = 'ing'
    return [['Türkçe', 5, 'tur'], ['Matematik', 5, 'mat'], ['Fen Bilimleri', 4, 'fen'], c.grade === 8 ? ['T.C. İnkılap Tarihi', 2, 'ink'] : ['Sosyal Bilgiler', 3, 'sos'], ['Din Kültürü', 2, 'din'], ['İngilizce', 4, engTeacher], ['Beden Eğitimi', 2, 'bed'], ['Müzik', 1, 'muz'], ['Görsel Sanatlar', 1, 'gor'], ...(c.grade < 8 ? [['Bilişim Teknolojileri', 2, 'bil']] : []), ['Rehberlik ve Yönlendirme', 1, c.grade === 8 ? 'rehber' : 'rehber']]
  }
  return [['Türk Dili ve Edebiyatı', 5, 'tde'], ['Matematik', 6, 'lmat'], ['Fizik', 3, 'fiz'], ['Kimya', 3, 'kim'], ['Biyoloji', 3, 'biy'], ['Tarih', 2, 'tar'], ['Coğrafya', 2, 'cog'], ...(c.grade >= 10 ? [['Felsefe', 2, 'fel']] : []), ['Din Kültürü', 1, 'din'], ['İngilizce', 4, 'ing2'], ['Almanca', 2, 'alm'], ['Beden Eğitimi', 2, 'bed'], ['Rehberlik ve Yönlendirme', 1, 'rehber2']]
}
const mesgul = new Set() // `${öğretmen}|${gün}|${ders}`
const PROGRAM = [] // {cls, gun, ders, course, teacher}
for (const c of SINIFLAR) {
  const birimler = plan(c).flatMap(([crs, n, t]) => Array.from({ length: n }, () => ({ crs, t })))
  const per = c.level === 'ilkokul' ? 6 : c.level === 'ortaokul' ? 7 : 8
  // Aynı dersi iki saat yan yana koymaya çalışarak, öğretmen çakışmasız açgözlü yerleştirme
  const slots = []
  for (let p = 1; p <= per; p++) for (let g = 1; g <= 5; g++) slots.push([g, p])
  const rr = mulberry(hash(c.name))
  for (let i = birimler.length - 1; i > 0; i--) {
    const k = Math.floor(rr() * (i + 1))
    ;[birimler[i], birimler[k]] = [birimler[k], birimler[i]]
  }
  for (const [g, p] of slots) {
    const idx = birimler.findIndex((b) => !mesgul.has(`${b.t}|${g}|${p}`) && PROGRAM.filter((x) => x.cls === c.name && x.gun === g && x.course === b.crs).length < 2)
    if (idx < 0) continue
    const b = birimler.splice(idx, 1)[0]
    mesgul.add(`${b.t}|${g}|${p}`)
    PROGRAM.push({ cls: c.name, gun: g, ders: p, course: b.crs, teacher: b.t })
  }
}
insert('timetable', 'school_id, class_id, weekday, period, subject, teacher_id, course_id', PROGRAM.map((x) => `(${q(SCHOOL)}, ${CLS(x.cls)}, ${x.gun}, ${x.ders}, ${q(x.course)}, ${q(P[x.teacher].id)}, ${CRS(x.course)})`))
const atama = [...new Map(PROGRAM.map((x) => [`${x.cls}|${x.course}|${x.teacher}`, x])).values()]
insert('teaching_assignments', 'school_id, class_id, course_id, teacher_id', atama.map((x) => `(${q(SCHOOL)}, ${CLS(x.cls)}, ${CRS(x.course)}, ${q(P[x.teacher].id)})`), ' on conflict do nothing')

// ---------------------------------------------------------------- LGS denemeleri (8. sınıf)
const YAYIN = ['Hız Yayınları', 'Özdebir', 'Nartest', 'Bilgi Sarmal', 'Paraf', 'TÖDER', 'Hız Yayınları', 'Özdebir']
const EXAMS = Array.from({ length: 8 }, (_, e) => ({ i: e + 1, ad: `LGS Türkiye Geneli ${e + 1}`, yayin: YAYIN[e], tarih: D(-4 - 14 * (7 - e)) }))
const LETTERS = 'ABCD'
function makeKey(e, noKz) {
  const key = {}
  for (const d of DERS) {
    const n = KONU[d.k].length
    key[d.k] = Array.from({ length: d.q }, (_, i) => (noKz ? { k: null, c: 'none' } : { k: (i + e * 3) % n, c: (i * 7 + e) % 13 === 0 ? 'guess' : 'exact' }))
  }
  return key
}
function oran(st, e, d) {
  const p0 = st.persona
  const h = hash(st.ad)
  let base = p0 === 'high' ? 0.93 : p0 === 'low' ? 0.38 : p0 === 'rise' ? 0.48 + e * 0.055 : p0 === 'kerem' ? 0.72 : p0 === 'elif' ? 0.74 + e * 0.012 : 0.5 + (h % 30) / 100 + e * 0.006
  let p = base + ((hash(st.ad + d.k) % 11) - 5) / 100
  if (p0 === 'elif' && d.k === 'mat') p = [0.7, 0.76, 0.72, 0.6, 0.52, 0.58, 0.66, 0.74][e]
  if (p0 === 'kerem' && d.k === 'fen') p = [0.7, 0.66, 0.6, 0.62, 0.55, 0.5, 0.48, 0.44][e]
  return Math.max(0.15, Math.min(0.985, p))
}
const SONUC = {} // student -> [{e, subjects, score, net}]
EXAMS.forEach((ex, e) => {
  const key = makeKey(e, e === 2)
  const id = eid(ex.i)
  sql(`insert into exams (id, school_id, name, publisher, exam_date, published_at, published_by, grade, exam_type) values (${q(id)}, ${q(SCHOOL)}, ${q(ex.ad)}, ${q(ex.yayin)}, ${q(ex.tarih)}, ${q(`${ex.tarih} 18:00:00+03`)}, ${q(P.rehber.id)}, 8, 'LGS');`)
  const rk = mulberry(hash(ex.ad) + 17)
  const correct = {}
  const qs = []
  for (const d of DERS) {
    correct[d.k] = key[d.k].map(() => LETTERS[Math.floor(rk() * 4)])
    key[d.k].forEach((kq, i) => {
      const code = kq.k === null ? null : KONU[d.k][kq.k][0]
      const match = kq.k === null ? 'none' : kq.c === 'guess' ? 'semantic' : 'code_exact'
      qs.push(`(${q(id)}, '${d.code}', ${i + 1}, ${q(correct[d.k][i])}, ${q(code)}, '${match}')`)
    })
  }
  insert('exam_questions', 'exam_id, subject, q_no, correct_answer, outcome_code, match', qs)
  const rows = []
  for (const st of SEKIZ) {
    if (st.persona === 'absent' && e >= 6) continue
    if (st.persona === null && hash(st.ad + e) % 23 === 0) continue // ara sıra katılmayan
    const r = mulberry(hash(st.ad) + e * 977)
    const subjects = {}
    const answers = {}
    let wnet = 0
    let tnet = 0
    for (const d of DERS) {
      const p = oran(st, e, d)
      const s = key[d.k].map((kq) => {
        if (st.persona === 'elif' && d.k === 'mat' && kq.k === 1 && e >= 3) return 'y'
        if (st.persona === 'elif' && d.k === 'mat' && kq.k === 2 && e >= 4 && e < 7) return 'y'
        if (st.persona === 'kerem' && d.k === 'fen' && kq.k === 2 && [0, 2, 4, 5, 6, 7].includes(e)) return 'y'
        const x = r()
        if (x < p) return 'd'
        return r() < 0.72 ? 'y' : 'b'
      })
      const Dn = s.filter((c) => c === 'd').length
      const Y = s.filter((c) => c === 'y').length
      const B = s.filter((c) => c === 'b').length
      const net = Dn - Y / 3
      subjects[d.code] = { d: Dn, y: Y, b: B, net: r2(net) }
      wnet += net * d.w
      tnet += net
      answers[d.code] = s.map((c, i) => (c === 'd' ? correct[d.k][i] : c === 'b' ? '_' : LETTERS[(LETTERS.indexOf(correct[d.k][i]) + 1 + (i % 3)) % 4])).join('')
    }
    const score = r2(Math.min(500, 194 + (wnet / 270) * 306))
    ;(SONUC[st.ad] ??= []).push({ e, subjects, score, net: r2(tnet) })
    rows.push(`(${q(id)}, ${q(st.id)}, ${score}, ${j(subjects)}, ${j(answers)}, ${st.persona === 'nokz' ? 'false' : 'true'})`)
  }
  insert('exam_results', 'exam_id, student_id, score, subjects, answers, outcomes_ok', rows)
})
// Yaklaşan denemeler (Denemeler → Yaklaşan; takvimde de görünür)
sql(`insert into yaklasan_denemeler (school_id, name, exam_date, grade, publisher, created_by) values
  (${q(SCHOOL)}, 'LGS Türkiye Geneli 9', ${q(D(10))}, 8, 'Nartest', ${q(P.rehber.id)}),
  (${q(SCHOOL)}, 'LGS Türkiye Geneli 10', ${q(D(24))}, 8, 'Bilgi Sarmal', ${q(P.rehber.id)});`)

// ---------------------------------------------------------------- görevler, görüşmeler, notlar
const tasks = []
const TASK_IDS = []
let tNo = 0
const konuOf = (code) => DERS.flatMap((d) => KONU[d.k].map(([c, t]) => ({ c, t, s: d.code }))).find((x) => x.c === code)
function gorev(st, code, adet, cozulen, son, olusturma, opts = {}) {
  tNo++
  const k = konuOf(code)
  const id = xid(10, tNo)
  TASK_IDS.push({ id, st, son, adet, cozulen })
  tasks.push(`(${q(id)}, ${q(st.id)}, '${k.s}', ${q(k.t)}, ${q(k.c)}, ${adet}, ${cozulen}, ${q(D(son))}, ${opts.weekly ? 'true' : 'false'}, ${opts.veli === false ? 'false' : 'true'}, ${q(opts.note ?? null)}, ${q(P[opts.by ?? 'rehber'].id)}, ${q(ts(olusturma, '15:20'))}, ${cozulen >= adet ? q(ts(Math.min(son, 0) - 1, '20:10')) : 'null'})`)
}
const elif = OG['Elif Yıldız']
gorev(elif, 'M.8.1.2', 30, 18, 3, -3, { note: 'Her gün 10 soru; yanlışlarını deftere yaz.' })
gorev(elif, 'M.8.1.3', 20, 0, 6, -1, { weekly: true, note: 'Önce konu özetini oku.' })
gorev(elif, 'T.8.3.10', 25, 25, -2, -9)
gorev(elif, 'F.8.3', 20, 20, -6, -13)
gorev(elif, 'M.8.1.5', 15, 6, -1, -7, { note: 'Olasılık: ağaç şeması ile çöz.' })
const ker = OG['Kerem Aydın']
gorev(ker, 'F.8.3', 30, 30, -1, -8)
gorev(ker, 'F.8.2', 25, 10, 4, -2)
gorev(OG['Ali Koç'], 'M.8.1.1', 40, 12, -2, -10)
gorev(OG['Mert Demir'], 'T.8.4.1', 20, 20, -3, -9)
const rt = mulberry(3)
for (const st of SEKIZ.filter((s) => !s.persona)) {
  const n = between(1, 3, rt)
  for (let i = 0; i < n; i++) {
    const d = pick(DERS.slice(0, 3), rt)
    const code = pick(KONU[d.k], rt)[0]
    const adet = pick([15, 20, 25, 30, 40], rt)
    const son = between(-6, 8, rt)
    const coz = son < 0 ? (rt() < 0.6 ? adet : between(0, adet - 1, rt)) : between(0, adet, rt)
    gorev(st, code, adet, coz, son, son - between(5, 9, rt), { by: rt() < 0.8 ? 'rehber' : 'admin' })
  }
}
insert('tasks', 'id, student_id, subject, topic, outcome_code, question_count, solved, due_date, weekly, parent_visible, note, created_by, created_at, completed_at', tasks)
// Görev takibi (3 kontrol noktası)
const gk = []
for (const t of TASK_IDS.slice(0, 60)) {
  if (t.son > 2) continue
  gk.push(`(${q(t.id)}, 1, ${q(D(t.son - 4))}, ${Math.round(t.cozulen * 0.4)}, ${q(SCHOOL)}, ${q(P.rehber.id)})`)
  if (t.son <= 0) gk.push(`(${q(t.id)}, 2, ${q(D(t.son - 1))}, ${Math.round(t.cozulen * 0.8)}, ${q(SCHOOL)}, ${q(P.rehber.id)})`)
}
insert('gorev_kontrol', 'task_id, sira, tarih, cozulen, school_id, created_by', gk)

const meet = []
let mNo = 0
function gorusme(st, kim, gun, saat, not, opts = {}) {
  mNo++
  const id = xid(11, mNo)
  meet.push(`(${q(id)}, ${q(st.id)}, '${kim}', ${q(`${D(gun)} ${saat}:00+03`)}, ${q(not)}, ${q(opts.reply ?? null)}, ${opts.reply ? q(opts.replyBy ?? AYSE.id) : 'null'}, ${q(P[opts.by ?? 'rehber'].id)}, ${q(ts(gun - 5, '11:00'))})`)
  return id
}
const gElifVeli = gorusme(elif, 'veli', 2, '14:10', 'Matematik çalışma planı ve deneme sonuçları', { reply: 'ok' })
gorusme(elif, 'ogrenci', 4, '12:30', 'Üslü ifadeler takibi')
const gElifEski = gorusme(elif, 'ikisi', -12, '15:00', 'Dönem hedefleri ve LGS hazırlığı', { reply: 'ok' })
gorusme(ker, 'veli', 1, '13:30', 'Fen Bilimleri takibi', { reply: 'ok', replyBy: VELI[1].id })
gorusme(OG['Ali Koç'], 'ikisi', 3, '10:10', 'Çalışma düzeni ve motivasyon')
gorusme(OG['Mert Demir'], 'ogrenci', 0, '11:50', 'Yükselişi sürdürme planı')
gorusme(OG['Zeynep Kaya'], 'veli', 5, '16:00', 'Son denemelere katılım')
gorusme(OG['Kaan Polat'], 'veli', -3, '09:20', 'Devamsızlık durumu', { reply: 'ok', replyBy: VELI.find((v) => v.cocuklar.includes('Kaan Polat'))?.id ?? AYSE.id })
for (const st of SEKIZ.filter((s) => !s.persona).slice(0, 14)) gorusme(st, pick(['veli', 'ogrenci', 'ikisi'], rt), between(-25, 9, rt), pick(['09:20', '10:10', '11:00', '13:20', '14:10', '15:00'], rt), pick(['Deneme değerlendirmesi', 'Çalışma programı', 'Hedef belirleme', 'Sınav kaygısı', 'Ders takibi'], rt))
for (const st of OGRENCI.filter((s) => s.level !== 'ortaokul').slice(0, 8)) gorusme(st, 'veli', between(-20, 7, rt), '15:00', pick(['Uyum süreci', 'Okuma alışkanlığı', 'Ders takibi', 'Üniversite tercihi'], rt), { by: st.level === 'lise' ? 'rehber2' : 'rehber' })
gorusme(OG['Can Yıldız'], 'veli', 3, '15:00', 'Okuma alışkanlığı ve dönem değerlendirmesi', { by: 's4', reply: 'ok' })
insert('meetings', 'id, student_id, with_whom, starts_at, note, reply, replied_by, created_by, created_at', meet)
sql(`insert into gorusme_karar (school_id, student_id, meeting_id, metin, durum, created_by, created_at) values
  (${q(SCHOOL)}, ${q(elif.id)}, ${q(gElifEski)}, 'Hafta içi her gün 30 dakika matematik tekrarı', 'yapildi', ${q(P.rehber.id)}, ${q(ts(-12, '15:40'))}),
  (${q(SCHOOL)}, ${q(elif.id)}, ${q(gElifEski)}, 'Deneme sonrası yanlış analizi rehberle birlikte', 'acik', ${q(P.rehber.id)}, ${q(ts(-12, '15:41'))}),
  (${q(SCHOOL)}, ${q(elif.id)}, ${q(gElifEski)}, 'Telefon kullanımı akşam 21:00 sonrası sınırlı', 'yapilmadi', ${q(P.rehber.id)}, ${q(ts(-12, '15:42'))});`)

const notes = []
function not_(st, by, vis, body, gun) {
  notes.push(`(${q(st.id)}, ${q(P[by].id)}, '${vis}', ${q(body)}, ${q(ts(gun, '14:00'))})`)
}
not_(elif, 'mat', 'ogretmen', 'Derste konuyu anlıyor; denemede işlem hatası yapıyor olabilir. Kontrol adımı önerdim.', -6)
not_(elif, 'rehber', 'rehber', 'Görüşmede sınav kaygısından söz etti; nefes egzersizi önerildi, iki hafta sonra tekrar konuşulacak.', -5)
not_(elif, 'rehber', 'veli', 'Bu hafta matematik çalışma planına çok iyi uydu, teşekkürler.', -2)
not_(elif, 'fen', 'ogretmen', 'Basınç konusunda deney föyünü eksiksiz hazırladı.', -9)
not_(elif, 'tur', 'veli', 'Okuma günlüğünü düzenli dolduruyor; paragraf sorularında belirgin ilerleme var.', -4)
not_(ker, 'fen', 'ogretmen', 'Basınç ve DNA konularında tekrar gerekiyor; etüde yönlendirildi.', -3)
not_(ker, 'rehber', 'veli', 'Kerem etüt saatlerine düzenli katılıyor.', -1)
not_(OG['Ali Koç'], 'mat', 'ogretmen', 'Çarpanlar ve katlarda temel eksik; ek çalışma kâğıdı verildi.', -7)
for (const st of SEKIZ.filter((s) => !s.persona).slice(0, 20)) not_(st, pick(['mat', 'fen', 'tur', 'ing'], rt), 'ogretmen', pick(['Derse katılımı arttı.', 'Ödevlerini zamanında getiriyor.', 'Soru çözüm hızı gelişiyor.', 'Grup çalışmasında etkin.', 'Konu tekrarına ihtiyaç var.'], rt), between(-20, -1, rt))
not_(OG['Can Yıldız'], 's4', 'veli', 'Can bu hafta kitap okuma saatinde çok istekliydi; evde de 20 dakika okuma rutinini sürdürmenizi öneririm.', -2)
not_(OG['Can Yıldız'], 's4', 'veli', 'Çarpım tablosunda 7 ve 8’ler kaldı; kısa tekrarlar yeterli.', -6)
insert('notes', 'student_id, author_id, visibility, body, created_at', notes)

// ---------------------------------------------------------------- raporlar
const sonEx = eid(8)
const reports = []
const recipients = []
let rNo = 0
for (const st of sinifOg('8/A').concat(sinifOg('8/B').slice(0, 8))) {
  if (!SONUC[st.ad]?.some((r) => r.e === 7)) continue
  rNo++
  const id = xid(12, rNo)
  const ad1 = st.ad.split(' ')[0]
  const sent = st.ad === 'Elif Yıldız' || rNo % 3 !== 0
  const body = {
    genel: `${ad1} son denemede ${SONUC[st.ad].at(-1).net} toplam nete ulaştı. Önceki denemelerine göre istikrarlı bir çizgide ilerliyor.`,
    guclu: st.ad === 'Elif Yıldız' ? 'Türkçede paragraf ve söz sanatları sorularında çok başarılı. Fen Bilimlerinde basınç konusunu iyi kavramış.' : 'Türkçe ve İngilizce sorularında güçlü bir performans gösteriyor.',
    gelisim: st.ad === 'Elif Yıldız' ? 'Matematikte üslü ve kareköklü ifadelerde yanlışlar tekrar ediyor; bu konulara odaklanmak netlerini hızla yükseltecek.' : 'Matematikte işlem adımlarını kontrol etmek netlerini artıracak.',
    oneriler: st.ad === 'Elif Yıldız' ? 'Her gün 10 üslü ifade sorusu çözmek\nHafta sonu bir deneme ve yanlış analizi\nCumartesi matematik etüdüne katılmak' : 'Günlük 20 soru rutini\nYanlış defteri tutmak',
    mentor: 'Disiplinli çalışması bizi çok mutlu ediyor. Planına sadık kalırsa hedefine ulaşacağına inanıyoruz.',
    ai: st.ad === 'Elif Yıldız',
  }
  reports.push(`(${q(id)}, 'veli', ${q(st.id)}, ${q(sonEx)}, ${j(body)}, ${body.ai}, '${sent ? 'sent' : 'draft'}', ${sent}, ${sent}, ${q(P.rehber.id)}, ${sent ? q(ts(-2, '17:30')) : 'null'})`)
  if (sent) {
    for (const v of VELI.filter((v) => v.cocuklar.includes(st.ad))) recipients.push(`(${q(id)}, ${q(v.id)})`)
    for (const o of OGR_HESAP.filter((o) => o.ad === st.ad)) recipients.push(`(${q(id)}, ${q(o.id)})`)
  }
}
// Önceki denemeden Elif'e gönderilmiş rapor ve öğretmen raporları
rNo++
reports.push(`(${q(xid(12, rNo))}, 'veli', ${q(elif.id)}, ${q(eid(6))}, ${j({ genel: 'Elif bu denemede Türkçe ve Fen Bilimlerinde istikrarını korudu.', guclu: 'Türkçe paragraf soruları', gelisim: 'Matematikte üslü ifadeler', oneriler: 'Günlük 10 soru\nKonu özeti çıkarmak', mentor: 'Emeğin için teşekkürler.', ai: false })}, false, 'sent', true, true, ${q(P.rehber.id)}, ${q(ts(-30, '17:30'))})`)
recipients.push(`(${q(xid(12, rNo))}, ${q(AYSE.id)})`, `(${q(xid(12, rNo))}, ${q(OGR_HESAP[0].id)})`)
for (const st of [elif, ker, OG['Ali Koç'], OG['Deniz Arslan']]) {
  rNo++
  reports.push(`(${q(xid(12, rNo))}, 'ogretmen', ${q(st.id)}, ${q(sonEx)}, ${j({ toplanti: 'Matematikte tekrar eden hatalar ve etüt planı konuşulacak.' })}, false, 'sent', false, false, ${q(P.rehber.id)}, ${q(ts(-1, '16:00'))})`)
  for (const t of ['mat', 'fen', 'tur']) recipients.push(`(${q(xid(12, rNo))}, ${q(P[t].id)})`)
}
insert('reports', 'id, type, student_id, exam_id, body, ai_generated, status, sent_to_parent, sent_to_student, created_by, sent_at', reports)
insert('report_recipients', 'report_id, user_id', recipients)

// ---------------------------------------------------------------- ödevler
const hw = []
const hwRows = []
let hNo = 0
const ODEV = {
  Matematik: ['Çarpanlar ve katlar — test 3', 'Üslü ifadeler özet', 'Kareköklü ifadeler alıştırma', 'Veri analizi çalışma kâğıdı', 'Problem çözme 20 soru'],
  Türkçe: ['Okuma günlüğü: 3. bölüm', 'Paragraf testi 12', 'Fiilimsiler çalışma kâğıdı', 'Kompozisyon: Bir gün okulda'],
  'Fen Bilimleri': ['Basınç deney raporu', 'DNA modeli ödevi', 'Mevsimler kavram haritası'],
  İngilizce: ['Unit 3 vocabulary', 'Workbook p. 24–25', 'Teen life presentation'],
  'Hayat Bilgisi': ['Ailemle bir gün resmi', 'Okul yolu güvenliği'],
  'Türk Dili ve Edebiyatı': ['Divan şiiri inceleme', 'Roman özeti'],
  Fizik: ['Kuvvet ve hareket soruları'],
  Kimya: ['Periyodik tablo çalışması'],
}
for (const c of SINIFLAR) {
  const dersler = [...new Set(PROGRAM.filter((x) => x.cls === c.name).map((x) => x.course))].filter((d) => ODEV[d])
  for (const crs of dersler) {
    const t = PROGRAM.find((x) => x.cls === c.name && x.course === crs).teacher
    const list = ODEV[crs].slice(0, c.grade === 8 ? 4 : 2)
    list.forEach((title, i) => {
      hNo++
      const id = xid(13, hNo)
      const verilis = -2 - i * 5
      const son = verilis + 5
      hw.push(`(${q(id)}, ${q(SCHOOL)}, ${CLS(c.name)}, ${CRS(crs)}, ${q(P[t].id)}, ${q(title)}, ${q(i === 0 ? 'Kitap s. 42–44; çözümleri deftere yaz.' : 'Ayrıntılar derste anlatıldı.')}, ${q(D(verilis))}, ${q(D(son))}, ${q(ts(verilis, '12:40'))})`)
      if (son < 0) hwRows.push({ id, cls: c.name, t, bekliyor: t === 'mat' && i === 1 && c.grade === 8 })
    })
  }
}
insert('homework', 'id, school_id, class_id, course_id, teacher_id, title, description, assigned_on, due_on, created_at', hw)
// Süresi geçen ödevlerin kontrolü (homework_students satırları tetikleyiciyle açılır)
const hs = mulberry(5)
for (const h of hwRows) {
  if (h.bekliyor) continue // branş öğretmeninin ana sayfasında "kontrol bekleyen ödev"
  for (const st of sinifOg(h.cls)) {
    const x = hs()
    const status = x < 0.74 ? 'yapti' : x < 0.84 ? 'eksik' : x < 0.92 ? 'yapmadi' : x < 0.97 ? 'getirmedi' : 'izinli'
    const note = status === 'eksik' ? pick(['Son iki soru eksik.', '4. sorudan sonrası eksik.', 'Çözüm adımları yazılmamış.'], hs) : null
    sql(`update homework_students set status = '${status}', note = ${q(note)}, checked_by = ${q(P[h.t].id)}, checked_at = ${q(ts(-1, '13:00'))} where homework_id = ${q(h.id)} and student_id = ${q(st.id)};`)
  }
}

// ---------------------------------------------------------------- yoklama, günlük kontrol
const yok = []
const ra = mulberry(9)
const TAHTA_ANAHTAR = '7a6e6974696d2d74616874612d38632d616e6168746172692020202030000001' // 64 hex: tahta_bul biçimi
const TAHTA_QR = 'TANT-ABCD-EFGH-JKLM'
const okulGunleri = []
for (let n = -60; n <= 0; n++) if (dow(D(n)) <= 5) okulGunleri.push(n)
for (const st of OGRENCI) {
  if (st.ad === 'Kaan Polat') {
    okulGunleri.slice(-40).filter((_, i) => i % 5 === 0).forEach((n) => yok.push(`(${q(SCHOOL)}, ${q(st.id)}, ${q(D(n))}, 'devamsiz', null, ${q(P.rehber.id)})`))
    yok.push(`(${q(SCHOOL)}, ${q(st.id)}, ${q(D(-44))}, 'raporlu', 'Grip (hastane raporu)', ${q(P.rehber.id)})`)
    continue
  }
  for (const n of okulGunleri) {
    if (n === 0) continue
    const x = ra()
    if (x < 0.012) yok.push(`(${q(SCHOOL)}, ${q(st.id)}, ${q(D(n))}, 'devamsiz', null, ${q(P.rehber.id)})`)
    else if (x < 0.02) yok.push(`(${q(SCHOOL)}, ${q(st.id)}, ${q(D(n))}, 'gec', '1. derse geç kaldı', ${q(P.rehber.id)})`)
    else if (x < 0.024) yok.push(`(${q(SCHOOL)}, ${q(st.id)}, ${q(D(n))}, 'izinli', 'Aile izni', ${q(P.rehber.id)})`)
  }
}
// Bugün: 8/A tahtadan alındı (bir öğrenci gelmedi, biri geç); diğer bazı sınıflar siteden
yok.push(`(${q(SCHOOL)}, ${q(OG['Zeynep Kaya'].id)}, ${q(D(0))}, 'devamsiz', null, ${q(P.mat.id)})`)
yok.push(`(${q(SCHOOL)}, ${q(sinifOg('8/A')[6].id)}, ${q(D(0))}, 'gec', null, ${q(P.mat.id)})`)
yok.push(`(${q(SCHOOL)}, ${q(sinifOg('5/A')[3].id)}, ${q(D(0))}, 'izinli', 'Sağlık kontrolü', ${q(P.sos.id)})`)
insert('attendance', 'school_id, student_id, day, status, note, created_by', yok)
sql(`update attendance set kaynak = 'tahta' where day = ${q(D(0))} and student_id in (select id from students where class_name = '8/A');`)
sql(`insert into yoklama_oturum (class_id, day, school_id, profile_id, at, yontem) values
  (${CLS('8/A')}, ${q(D(0))}, ${q(SCHOOL)}, ${q(P.mat.id)}, ${q(ts(0, '08:36'))}, 'pin'),
  (${CLS('8/B')}, ${q(D(0))}, ${q(SCHOOL)}, ${q(P.tur.id)}, ${q(ts(0, '08:34'))}, 'qr');`)
// Akıllı tahtalar (pilot 8/A, 8/B)
sql(`insert into tahta (school_id, class_id, ad, eslesti_at, son_gorulme, created_by) values
  (${q(SCHOOL)}, ${CLS('8/A')}, '8/A akıllı tahta', ${q(ts(-40))}, ${q(ts(0, '10:31'))}, ${q(P.admin.id)}),
  (${q(SCHOOL)}, ${CLS('8/B')}, '8/B akıllı tahta', ${q(ts(-40))}, ${q(ts(0, '10:29'))}, ${q(P.admin.id)});`)
// Tanıtım çekimi için: 8/C tahtası bilinen anahtarla bağlı (tahta programı tarayıcıda bu anahtarla açılır) ve
// 8/B tahtasında telefonla onay bekleyen bir QR kodu (gerçek saate göre: kod çekimden önce dolmasın diye 12 saat geçerli)
sql(`insert into tahta (school_id, class_id, ad, token_hash, eslesti_at, son_gorulme, created_by) values
  (${q(SCHOOL)}, ${CLS('8/C')}, '8/C akıllı tahta', tahta_ozet(${q(TAHTA_ANAHTAR)}), ${q(ts(-40))}, ${q(ts(0, '10:30'))}, ${q(P.admin.id)});
insert into tahta_onay (kod_ozet, tahta_id, school_id, class_id, gun, kayit, son)
select tahta_ozet(tahta_kod_norm(${q(TAHTA_QR)})), t.id, t.school_id, t.class_id, tahta_bugun(),
       (select jsonb_object_agg(x.id, x.d) from (select s.id, case row_number() over (order by s.school_no) when 3 then 'devamsiz' when 7 then 'gec' else 'geldi' end d from students s where s.class_name = '8/B') x),
       now() + interval '12 hours'
from tahta t where t.class_id = ${CLS('8/B')};`)

const gkRows = []
const rg = mulberry(11)
const MADDE = ['kiyafet', 'kitap_defter', 'ajanda', 'beden_kiyafeti', 'telefon']
const DETAY = { kiyafet: 'Okul ceketi yok', kitap_defter: 'Matematik defteri eksik', ajanda: 'Ajanda imzalı değil', beden_kiyafeti: 'Eşofman getirmedi', telefon: 'Telefon sabah teslim edilmedi' }
for (const st of OGRENCI.filter((s) => s.level !== 'lise')) {
  for (const n of okulGunleri.slice(-20)) {
    if (rg() > 0.03) continue
    const m = pick(MADDE, rg)
    gkRows.push({ t: pick(['mat', 'tur', 'fen', 'rehber'], rg), v: `(${q(st.id)}, ${q(D(n))}, '${m}', ${rg() < 0.5 ? q(DETAY[m]) : 'null'})`, n })
  }
}
gkRows.push({ t: 'rehber', v: `(${q(elif.id)}, ${q(D(-6))}, 'ajanda', null)`, n: -6 })
gkRows.push({ t: 'mat', v: `(${q(elif.id)}, ${q(D(0))}, 'kitap_defter', 'Matematik defterini evde unutmuş')`, n: 0 })
// Tetikleyici sıra numarasını (ay içindeki kaçıncı eksik) tarih sırasıyla verir
gkRows.sort((a, b) => a.n - b.n)
for (const r of gkRows) {
  kimlik(P[r.t].id)
  sql(`insert into gunluk_kontrol (student_id, tarih, madde, detay) values ${r.v};`)
}
kimliksiz()

// ---------------------------------------------------------------- etüt
const ETUT_SAAT = [{ bas: '09:00', bit: '09:40' }, { bas: '09:50', bit: '10:30' }, { bas: '10:40', bit: '11:20' }, { bas: '11:30', bit: '12:10' }, { bas: '12:20', bit: '13:00' }]
const ETUT_SAAT_L = [{ bas: '09:20', bit: '10:00' }, { bas: '10:10', bit: '10:50' }, { bas: '11:00', bit: '11:40' }, { bas: '11:50', bit: '12:30' }, { bas: '12:40', bit: '13:20' }]
let egNo = 0
let ehNo = 0
const etutOg = []
function etutGunu(tarih, kademe, durum, hucreler) {
  egNo++
  const gid = xid(14, egNo)
  sql(`insert into etut_gunler (id, school_id, tarih, kademe, saatler, durum, yayin_at, created_by) values (${q(gid)}, ${q(SCHOOL)}, ${q(tarih)}, '${kademe}', ${j(kademe === 'lise' ? ETUT_SAAT_L : ETUT_SAAT)}, '${durum}', ${durum === 'yayinda' ? q(`${addDays(tarih, -3)} 16:00:00+03`) : 'null'}, ${q(P.rehber.id)});`)
  for (const h of hucreler) {
    ehNo++
    const hid = xid(15, ehNo)
    const t = P[h.t]
    sql(`insert into etut_hucreler (id, gun_id, school_id, ders, teacher_id, teacher_name, tur, konu, salon, aciklama) values (${q(hid)}, ${q(gid)}, ${q(SCHOOL)}, ${h.d}, ${q(t.id)}, ${q(t.ad)}, '${h.tur ?? 'etut'}', ${q(h.konu ?? null)}, ${q(h.salon ?? null)}, ${q(h.aciklama ?? null)});`)
    for (const st of h.ogr ?? []) etutOg.push(`(${q(hid)}, ${q(gid)}, ${q(SCHOOL)}, ${h.d}, ${q(st.id)}, ${q(st.ad)}, ${q(st.cls)}, ${h.yok ? q(h.yok(st)) : 'null'}, ${h.yok ? q(t.id) : 'null'}, ${h.yok ? q(`${tarih} 09:05:00+03`) : 'null'})`)
  }
}
const sek = (c, a, b) => sinifOg(c).slice(a, b)
const gecenSat = satOf(-1)
const buSat = satOf(0)
const yk = (st) => (hash(st.ad) % 9 === 0 ? 'gelmedi' : 'geldi')
etutGunu(gecenSat, 'ortaokul', 'yayinda', [
  { d: 1, t: 'mat', konu: 'Üslü ifadeler', salon: 'ETÜT-1', ogr: [elif, ...sek('8/A', 4, 10)], yok: yk },
  { d: 2, t: 'fen', konu: 'Basınç', salon: 'ETÜT-2', ogr: [ker, ...sek('8/B', 3, 9)], yok: yk },
  { d: 3, t: 'tur', konu: 'Paragraf', salon: 'ETÜT-3', ogr: sek('8/C', 0, 8), yok: yk },
  { d: 4, t: 'ing', konu: 'Teen Life', salon: 'ETÜT-1', ogr: sek('8/A', 10, 16), yok: yk },
  { d: 2, t: 'bed', tur: 'mesgul', aciklama: 'Voleybol' },
])
etutGunu(buSat, 'ortaokul', 'yayinda', [
  { d: 1, t: 'mat', konu: 'Kareköklü ifadeler', salon: 'ETÜT-1', ogr: [elif, ...sek('8/A', 1, 8)] },
  { d: 2, t: 'mat', konu: 'Olasılık', salon: 'ETÜT-1', ogr: sek('8/B', 0, 8) },
  { d: 1, t: 'fen', konu: 'DNA ve genetik kod', salon: 'ETÜT-2', ogr: [ker, ...sek('8/B', 8, 14)] },
  { d: 3, t: 'tur', konu: 'Fiilimsiler', salon: 'ETÜT-3', ogr: [elif, ...sek('8/C', 2, 9)] },
  { d: 4, t: 'ink', konu: 'Millî uyanış', salon: 'ETÜT-4', ogr: sek('8/A', 8, 15) },
  { d: 5, t: 'ing', konu: 'In the Kitchen', salon: 'ETÜT-2', ogr: sek('8/C', 9, 16) },
  { d: 3, t: 'fen', konu: 'Basınç tekrar', salon: 'ETÜT-2', ogr: sek('7/A', 0, 8) },
  { d: 5, t: 'din', tur: 'mesgul', aciklama: 'İzinli' },
])
etutGunu(satOf(1), 'ortaokul', 'taslak', [
  { d: 1, t: 'mat', konu: 'Doğrusal denklemler', salon: 'ETÜT-1', ogr: sek('8/A', 0, 8) },
  { d: 2, t: 'fen', konu: 'Madde ve endüstri', salon: 'ETÜT-2', ogr: sek('8/B', 0, 8) },
])
etutGunu(buSat, 'lise', 'yayinda', [
  { d: 1, t: 'lmat', konu: 'Türev', salon: 'ETÜT-5', ogr: sek('12/A', 0, 9) },
  { d: 2, t: 'fiz', konu: 'Elektrik', salon: 'ETÜT-6', ogr: sek('11/A', 0, 8) },
  { d: 3, t: 'tde', konu: 'Paragraf (TYT)', salon: 'ETÜT-5', ogr: [OG['Ada Çınar'], ...sek('12/A', 5, 12)] },
])
insert('etut_ogrenciler', 'hucre_id, gun_id, school_id, ders, student_id, student_name, class_name, yoklama, yoklama_by, yoklama_at', etutOg)
sql(`insert into etut_talepler (school_id, teacher_id, teacher_name, konu, aciklama, ogrenciler, istenen_tarih, istenen_ders, durum, created_at) values
  (${q(SCHOOL)}, ${q(P.mat.id)}, ${q(P.mat.ad)}, 'Doğrusal denklemler tekrar', 'Son denemede bu konuda yanlış yapanlar', ${uarr(sek('8/A', 0, 6).map((s) => s.id))}, ${q(satOf(1))}, 1, 'bekliyor', ${q(ts(-1, '14:00'))}),
  (${q(SCHOOL)}, ${q(P.fen.id)}, ${q(P.fen.ad)}, 'Madde ve endüstri', null, ${uarr(sek('8/B', 0, 5).map((s) => s.id))}, ${q(satOf(1))}, 2, 'bekliyor', ${q(ts(-1, '15:10'))}),
  (${q(SCHOOL)}, ${q(P.tur.id)}, ${q(P.tur.ad)}, 'Fiilimsiler', 'Paragraf ile birlikte', ${uarr(sek('8/C', 2, 9).map((s) => s.id))}, ${q(buSat)}, 3, 'planlandi', ${q(ts(-4, '12:00'))}),
  (${q(SCHOOL)}, ${q(P.ing.id)}, ${q(P.ing.ad)}, 'Speaking practice', null, ${uarr(sek('8/A', 10, 14).map((s) => s.id))}, ${q(buSat)}, 5, 'reddedildi', ${q(ts(-5, '12:00'))});
update etut_talepler set karar_notu = 'Bu hafta salon dolu; gelecek haftaya planlanacak.', karar_by = ${q(P.rehber.id)}, karar_at = ${q(ts(-3))} where durum = 'reddedildi';
insert into etut_gruplari (school_id, kademe, ad, ogrenciler, created_by) values
  (${q(SCHOOL)}, 'ortaokul', 'LGS hızlandırma grubu', ${uarr(SEKIZ.slice(0, 12).map((s) => s.id))}, ${q(P.rehber.id)}),
  (${q(SCHOOL)}, 'ortaokul', 'Matematik destek', ${uarr([elif, OG['Ali Koç'], ...sek('8/B', 4, 9)].map((s) => s.id))}, ${q(P.rehber.id)}),
  (${q(SCHOOL)}, 'lise', 'TYT hazırlık', ${uarr(sinifOg('12/A').map((s) => s.id))}, ${q(P.rehber2.id)});
insert into study_sessions (school_id, class_name, subject, topics, session_date, slot, created_by) values
  (${q(SCHOOL)}, '8/A', 'MAT', array['Üslü ifadeler','Kareköklü ifadeler'], ${q(buSat)}, '09-10', ${q(P.rehber.id)}),
  (${q(SCHOOL)}, '8/B', 'FEN', array['Basınç'], ${q(buSat)}, '10-11', ${q(P.rehber.id)}),
  (${q(SCHOOL)}, '8/C', 'TUR', array['Fiilimsiler','Paragrafta ana düşünce'], ${q(buSat)}, '11-12', ${q(P.rehber.id)});`)

// ---------------------------------------------------------------- takvim
const ev = []
function etk(title, type, gun, opts = {}) {
  ev.push(`(${q(SCHOOL)}, ${q(title)}, ${q(opts.desc ?? null)}, '${type}', ${q(D(gun))}, ${q(D(opts.bitis ?? gun))}, ${q(opts.bas ?? null)}, ${q(opts.son ?? null)}, ${q(opts.yer ?? null)}, '${opts.target ?? 'okul'}', ${q(opts.level ?? null)}, ${opts.cls ? CLS(opts.cls) : 'null'}, ${opts.teacher ? q(P[opts.teacher].id) : 'null'}, ${arr(opts.aud ?? ['veli', 'ogrenci', 'ogretmen'])}, ${q(P[opts.by ?? 'admin'].id)})`)
}
etk('1. dönem veli toplantısı', 'veli_toplantisi', 6, { bas: '17:00', son: '18:30', yer: 'Konferans salonu', aud: ['veli', 'ogretmen'] })
etk('Matematik 1. yazılı', 'yazili', 3, { bas: '10:10', son: '10:50', target: 'sinif', cls: '8/A', by: 'mat' })
etk('Fen Bilimleri 1. yazılı', 'yazili', 5, { bas: '11:00', son: '11:40', target: 'sinif', cls: '8/A', by: 'fen' })
etk('Türkçe 1. yazılı', 'yazili', 8, { bas: '09:20', son: '10:00', target: 'sinif', cls: '8/B', by: 'tur' })
etk('İngilizce speaking sınavı', 'yazili', 9, { target: 'kademe', level: 'ortaokul', by: 'ing' })
etk('LGS Türkiye Geneli 9', 'deneme', 10, { bas: '09:30', son: '12:15', target: 'kademe', level: 'ortaokul', by: 'rehber' })
etk('LGS Türkiye Geneli 10', 'deneme', 24, { bas: '09:30', son: '12:15', target: 'kademe', level: 'ortaokul', by: 'rehber' })
etk('TYT deneme sınavı', 'deneme', 13, { bas: '10:15', son: '13:00', target: 'kademe', level: 'lise', by: 'rehber2' })
etk('Bilim Müzesi gezisi', 'gezi', 12, { bas: '09:00', son: '15:00', yer: 'Bilim Müzesi', target: 'sinif', cls: '6/A', desc: 'Öğle yemeği okul tarafından karşılanır. İzin formu cuma gününe kadar.' })
etk('Kitap fuarı', 'gezi', 15, { target: 'kademe', level: 'ilkokul', yer: 'Fuar alanı' })
etk('Satranç kulübü turnuvası', 'kulup', 4, { bas: '15:00', son: '16:30', yer: 'Kütüphane' })
etk('Robotik kulübü', 'kulup', 2, { bas: '15:50', son: '17:00', yer: 'Bilişim sınıfı', target: 'kademe', level: 'ortaokul' })
etk('Proje teslimi: Enerji kaynakları', 'proje', 11, { target: 'sinif', cls: '7/A', by: 'fen' })
etk('Okuma günlüğü teslimi', 'odev_teslim', 7, { target: 'sinif', cls: '3/A', by: 's3' })
etk('Yılbaşı tatili', 'tatil', 33, {})
etk('Yarıyıl tatili', 'tatil', 54, { bitis: 68 })
etk('Bursluluk sınavı', 'bursluluk', 20, { bas: '10:00', son: '12:00', yer: 'Okul binası' })
etk('Öğretmenler kurulu toplantısı', 'diger', 1, { bas: '15:50', son: '17:00', yer: 'Öğretmenler odası', aud: ['ogretmen'] })
etk('Sağlık taraması', 'diger', -2, { target: 'kademe', level: 'ilkokul' })
etk('Cumhuriyet Bayramı töreni', 'diger', -31, {})
etk('Tiyatro gösterisi', 'diger', 16, { bas: '13:20', son: '14:50', yer: 'Konferans salonu', target: 'kademe', level: 'ilkokul' })
etk('Zümre toplantısı (Matematik)', 'diger', 2, { bas: '16:00', son: '17:00', target: 'ogretmen', teacher: 'mat', aud: ['ogretmen'], by: 'mat' })
etk('Mezunlarla kariyer günü', 'diger', 18, { target: 'kademe', level: 'lise', yer: 'Konferans salonu' })
insert('calendar_events', 'school_id, title, description, type, starts_on, ends_on, starts_at, ends_at, location, target, level, class_id, teacher_id, audience, created_by', ev)

// ---------------------------------------------------------------- duyurular
const ann = [
  ['Veli toplantısı daveti', 'Değerli velilerimiz, 1. dönem veli toplantımız gelecek hafta 17:00\'de konferans salonunda yapılacaktır. Sınıf öğretmenlerimiz toplantı sonrasında sınıflarında olacaktır.', 'okul', null, null, ['veli'], -1],
  ['LGS deneme takvimi güncellendi', 'Aralık ayı deneme tarihleri takvimde. Öğrencilerimizin sınav günü 09:15\'te okulda olmaları gerekir.', 'kademe', 'ortaokul', null, ['veli', 'ogrenci'], -3],
  ['Kış dönemi kıyafet bilgilendirmesi', 'Kış aylarında okul montu ve lacivert kazak giyilebilir. Beden eğitimi derslerinde eşofman zorunludur.', 'okul', null, null, ['veli', 'ogrenci'], -6],
  ['Kitap okuma kampanyası', 'Sınıfımızda bu ay "Her gün 20 sayfa" kampanyası başlıyor. Okuma günlüklerini ajandaya ekleyelim.', 'sinif', null, '3/A', ['veli', 'ogrenci'], -2],
  ['Bilim Müzesi gezisi izin formu', 'Gezi izin formlarının cuma gününe kadar sınıf öğretmenine teslim edilmesi gerekir.', 'sinif', null, '6/A', ['veli'], -4],
  ['Cumartesi etüt programı yayınlandı', 'Bu haftanın etüt programı Etüt sayfasında. Öğrencilerimizin salonlara zamanında gelmesini rica ederiz.', 'kademe', 'ortaokul', null, ['veli', 'ogrenci'], -1],
  ['Öğretmenler kurulu', 'Pazartesi 15:50\'de öğretmenler odasında kurul toplantımız var.', 'okul', null, null, ['ogretmen'], -2],
  ['Üniversite tanıtım günleri', 'Lise öğrencilerimiz için üniversite tanıtım günleri başvuruları rehberlik servisinde.', 'kademe', 'lise', null, ['veli', 'ogrenci'], -8],
]
insert('announcements', 'school_id, title, body, scope, level, class_id, audience, created_by, author_name, created_at', ann.map(([t, b, sc, lv, cls, aud, g]) => `(${q(SCHOOL)}, ${q(t)}, ${q(b)}, '${sc}', ${q(lv)}, ${cls ? CLS(cls) : 'null'}, ${arr(aud)}, ${q(cls === '3/A' ? P.s3.id : cls === '6/A' ? P.fen.id : P.admin.id)}, ${q(cls === '3/A' ? P.s3.ad : cls === '6/A' ? P.fen.ad : P.admin.ad)}, ${q(ts(g, '09:30'))})`))

// ---------------------------------------------------------------- mesajlaşma
let cNo = 0
const msgs = []
function sohbet(veli, cocuk, ogretmen, satirlar) {
  cNo++
  const cid = xid(16, cNo)
  const son = satirlar.at(-1)
  sql(`insert into conversations (id, school_id, student_id, parent_id, teacher_id, created_at, last_at) values (${q(cid)}, ${q(SCHOOL)}, ${q(OG[cocuk].id)}, ${q(veli.id)}, ${q(P[ogretmen].id)}, ${q(ts(satirlar[0][2], satirlar[0][3]))}, ${q(ts(son[2], son[3]))});`)
  satirlar.forEach(([kim, metin, g, hm, okundu]) => msgs.push(`(${q(cid)}, ${q(kim === 'v' ? veli.id : P[ogretmen].id)}, ${q(metin)}, ${q(ts(g, hm))}, ${okundu === false ? 'null' : q(ts(g, hm))})`))
}
sohbet(AYSE, 'Elif Yıldız', 'mat', [
  ['v', 'Merhaba Murat Bey, Elif üslü ifadelerde zorlandığını söylüyor. Evde nasıl destek olabiliriz?', -3, '19:12'],
  ['t', 'Merhaba Ayşe Hanım, her gün 10 soruluk kısa tekrarlar çok işe yarar. Görevlerine ekledik, ilerlemesini birlikte takip edebiliriz.', -3, '20:05'],
  ['v', 'Çok teşekkürler, takip ediyoruz.', -2, '08:10'],
  ['t', 'Bugün derste çok güzel çözümler yaptı, bilginize 🙂', 0, '09:55', false],
])
sohbet(AYSE, 'Elif Yıldız', 'rehber', [
  ['t', 'Merhaba, salı günü 14:10 görüşmemizi hatırlatmak isterim.', -1, '16:30'],
  ['v', 'Teşekkürler Selin Hanım, orada olacağım.', -1, '17:02'],
])
sohbet(AYSE, 'Can Yıldız', 's4', [
  ['v', 'Cem Bey merhaba, Can yarın diş kontrolü nedeniyle 2. dersten sonra gelecek.', -5, '21:00'],
  ['t', 'Bilgi için teşekkürler, yoklamaya not düştüm.', -4, '07:50'],
])
const veliler8B = VELI.filter((v) => OG[v.cocuklar[0]].cls === '8/B').slice(0, 5)
veliler8B.forEach((v, i) =>
  sohbet(v, v.cocuklar[0], 'mat', [
    ['v', pick(['Merhaba hocam, denemedeki matematik netini nasıl yükseltebiliriz?', 'İyi akşamlar, ödev teslim tarihini öğrenebilir miyim?', 'Merhaba, yazılı konuları hangileri?', 'Hocam etüt saatleri değişti mi?'], rt), -i - 1, '20:15'],
    ['t', pick(['Merhaba, görevlerinde günlük soru hedefi var; düzenli çözmesi yeterli.', 'Cuma gününe kadar teslim edebilir.', 'Konular takvime eklendi.', 'Etüt programı Etüt sayfasında.'], rt), -i, '08:30'],
    ...(i > 1 ? [['v', pick(['Teşekkürler hocam, bir sorum daha olacak: hafta sonu ek kaynak önerir misiniz?', 'Anladım, teşekkür ederiz. Yazılı hangi gün?'], rt), 0, `09:${10 + i}`, false]] : []),
  ]),
)
insert('messages', 'conversation_id, sender_id, body, created_at, read_at', msgs)

// ---------------------------------------------------------------- yemek, nöbet
const YEMEK = ['Mercimek çorbası, tavuk sote, bulgur pilavı, ayran', 'Ezogelin çorbası, etli kuru fasulye, pirinç pilavı, turşu', 'Yayla çorbası, fırın köfte, patates püresi, mevsim salata', 'Domates çorbası, sebzeli tavuk, makarna, yoğurt', 'Tarhana çorbası, karnıyarık, pirinç pilavı, cacık', 'Şehriye çorbası, etli nohut, bulgur pilavı, meyve', 'Sebze çorbası, izgara köfte, piyaz, ayran', 'Mantar çorbası, fırın tavuk, sebzeli pilav, salata']
const KAHVALTI = ['Peynir, zeytin, domates, salatalık, haşlanmış yumurta, ekmek', 'Simit, beyaz peynir, bal, süt', 'Menemen, zeytin, ekmek, ıhlamur', 'Kaşar tost, domates, salatalık, süt']
const meals = []
for (let n = -14; n <= 21; n++) {
  if (dow(D(n)) > 5) continue
  meals.push(`(${q(SCHOOL)}, ${q(D(n))}, 'ogle', ${q(YEMEK[(n + 40) % YEMEK.length])})`)
  meals.push(`(${q(SCHOOL)}, ${q(D(n))}, 'kahvalti', ${q(KAHVALTI[(n + 40) % KAHVALTI.length])})`)
}
insert('meals', 'school_id, day, meal, items', meals)
const LOC = ['kantin', 'arka_bahce', 'lise_1', 'orta_56', 'orta_78']
const duty = []
PERSONEL.filter((p) => p.role !== 'admin').forEach((p, i) => {
  duty.push(`(${q(SCHOOL)}, ${q(p.id)}, ${(i % 5) + 1}, '${i % 2 ? 'after_noon' : 'before_noon'}', '${LOC[i % 5]}')`)
  if (i % 3 === 0) duty.push(`(${q(SCHOOL)}, ${q(p.id)}, ${((i + 2) % 5) + 1}, 'after_noon', '${LOC[(i + 2) % 5]}')`)
})
insert('teacher_duties', 'school_id, teacher_id, weekday, period, location', duty)

// ---------------------------------------------------------------- gözetmen
const GZ = xid(17, 1)
sql(`insert into gozetmen_sinavlar (id, school_id, title, exam_type, exam_date, note, status, created_by) values (${q(GZ)}, ${q(SCHOOL)}, 'LGS Türkiye Geneli 9', 'ortaokul', ${q(D(10))}, 'Öğrenciler 09:15''te sınıflarında olacak.', 'atandi', ${q(P.admin.id)});
insert into gozetmen_oturumlar (id, sinav_id, school_id, name, starts, ends, sort) values
  (${q(xid(17, 11))}, ${q(GZ)}, ${q(SCHOOL)}, 'Sözel bölüm', '09:30', '10:45', 1),
  (${q(xid(17, 12))}, ${q(GZ)}, ${q(SCHOOL)}, 'Sayısal bölüm', '11:15', '12:35', 2);`)
const gzSinif = ['8/A', '8/B', '8/C', '7/A']
insert('gozetmen_siniflar', 'sinav_id, school_id, class_id, class_name, room', gzSinif.map((c, i) => `(${q(GZ)}, ${q(SCHOOL)}, ${CLS(c)}, ${q(c)}, ${q(`${2 + Math.floor(i / 2)}. kat · ${c}`)})`))
const gzOg = [['tur', 'fen', 'ing', 'sos', 'din'], ['bed', 'muz', 'gor', 'bil', 'mat']]
const gg = []
for (const [oi, ot] of [[0, xid(17, 11)], [1, xid(17, 12)]])
  gzSinif.forEach((c, i) => gg.push(`(${q(GZ)}, ${q(ot)}, ${q(SCHOOL)}, 'gozetmen', ${CLS(c)}, ${q(c)}, null, ${q(P[gzOg[oi][i]].id)}, ${q(P[gzOg[oi][i]].ad)})`))
gg.push(`(${q(GZ)}, ${q(xid(17, 11))}, ${q(SCHOOL)}, 'dinlendirici', null, null, '2. kat', ${q(P.din.id)}, ${q(P.din.ad)})`)
gg.push(`(${q(GZ)}, ${q(xid(17, 12))}, ${q(SCHOOL)}, 'dinlendirici', null, null, '2. kat', ${q(P.ink.id)}, ${q(P.ink.ad)})`)
insert('gozetmen_gorevler', 'sinav_id, oturum_id, school_id, role, class_id, class_name, scope, teacher_id, teacher_name', gg)

// ---------------------------------------------------------------- Öğretmenler Odası
// Bundan sonraki tablolar yazan/okul/zamanı oturumdan damgalar ve yetki ister; örnek geçmiş için tetikleyiciler buradan sonra kapalı
sql(`set local session_replication_role = replica;`)
const om = []
const odaMesaj = (kanal, kim, metin, g, hm) => om.push(`(${q(SCHOOL)}, ${q(kanal)}, ${q(P[kim].id)}, ${q(metin)}, ${q(ts(g, hm))})`)
odaMesaj('genel', 'admin', 'Günaydın arkadaşlar! Veli toplantısı hazırlık dosyaları ortak klasörde.', -1, '08:05')
odaMesaj('genel', 'tur', 'Teşekkürler. Toplantıdan önce kısa bir zümre görüşmesi yapabilir miyiz?', -1, '08:12')
odaMesaj('genel', 'fen', 'Laboratuvar perşembe öğleden sonra boş, ihtiyacı olan yazabilir.', -1, '10:40')
odaMesaj('genel', 'bed', 'Voleybol takımımız ilçe finaline kaldı! 🏐', 0, '08:20')
odaMesaj('genel', 'rehber', 'Tebrikler! Cumartesi etüt programı yayınlandı, kontrol eder misiniz?', 0, '08:31')
odaMesaj('genel', 'mat', 'Baktım, 1. derste ETÜT-1 bende. 👍', 0, '08:44')
odaMesaj('ortaokul', 'rehber', '8. sınıflarda son denemede matematik ortalaması yükseldi, emeğinize sağlık.', -2, '13:30')
odaMesaj('ortaokul', 'ing', 'Speaking sınavı takvimi takvime eklendi.', -2, '14:00')
odaMesaj('ilkokul', 's1', 'Okuma bayramı için hazırlıklara başlıyoruz.', -3, '12:10')
odaMesaj('lise', 'rehber2', 'TYT deneme sonuçları perşembe paylaşılacak.', -1, '15:20')
odaMesaj('zumre:Matematik', 'mat', 'Ortak yazılı soruları için taslak hazırladım.', -2, '16:00')
odaMesaj('zumre:Matematik', 'lmat', 'Lise soruları da cuma hazır.', -2, '16:20')
insert('oda_mesaj', 'school_id, kanal, yazan, metin, created_at', om)
sql(`insert into oda_pano (school_id, yazan, metin, renk, bitis, created_at, onay_iste) values
  (${q(SCHOOL)}, ${q(P.admin.id)}, 'Veli toplantısı cuma 17:00 — sınıf listeleri masanızda.', 'sari', ${q(D(6))}, ${q(ts(-1))}, true),
  (${q(SCHOOL)}, ${q(P.bed.id)}, 'Voleybol ilçe finali çarşamba 14:00, destek bekliyoruz!', 'mavi', ${q(D(5))}, ${q(ts(0, '08:15'))}, false),
  (${q(SCHOOL)}, ${q(P.gor.id)}, 'Resim sergisi için çerçeveler atölyede.', 'yesil', ${q(D(9))}, ${q(ts(-2))}, false),
  (${q(SCHOOL)}, ${q(P.rehber.id)}, 'Sınav kaygısı semineri: salı 15:50, kütüphane.', 'pembe', ${q(D(4))}, ${q(ts(-1))}, false);
insert into oda_anket (id, school_id, soran, soru, secenekler, bitis, created_at) values
  (${q(xid(18, 1))}, ${q(SCHOOL)}, ${q(P.admin.id)}, 'Yılsonu öğretmenler yemeği hangi gün olsun?', array['Cuma akşamı','Cumartesi öğle','Pazar kahvaltı'], ${q(ts(5, '18:00'))}, ${q(ts(-2))});
insert into oda_anket_oy (anket_id, user_id, secim) select ${q(xid(18, 1))}, id, (hashtext(id::text) & 1) + (hashtext(email) & 1) from profiles where school_id = ${q(SCHOOL)} and role in ('ogretmen','admin') and status = 'approved' limit 17;
insert into oda_tesekkur (school_id, gonderen, alan, metin, created_at) values
  (${q(SCHOOL)}, ${q(P.rehber.id)}, ${q(P.mat.id)}, 'Cumartesi etüdünü üstlendiğin için çok teşekkürler!', ${q(ts(-1))}),
  (${q(SCHOOL)}, ${q(P.tur.id)}, ${q(P.gor.id)}, 'Panodaki şiir köşesi harika olmuş 🎨', ${q(ts(-3))}),
  (${q(SCHOOL)}, ${q(P.admin.id)}, ${q(P.bed.id)}, 'Voleybol takımımızı finale taşıdınız, tebrikler!', ${q(ts(0, '08:25'))});
insert into oda_degisim (school_id, isteyen, tur, tarih, saat, sinif, aciklama, durum, created_at) values
  (${q(SCHOOL)}, ${q(P.fen.id)}, 'ders', ${q(D(3))}, '3. ders', '6/A', 'Hastane randevum var, dersimi alabilecek var mı?', 'acik', ${q(ts(-1))}),
  (${q(SCHOOL)}, ${q(P.muz.id)}, 'nobet', ${q(D(2))}, 'Öğleden sonra', null, 'Koro provası nedeniyle nöbet değişimi', 'acik', ${q(ts(0, '08:00'))});
insert into oda_etkinlik (school_id, acan, baslik, aciklama, tarih, saat, kontenjan, created_at) values
  (${q(SCHOOL)}, ${q(P.bed.id)}, 'Öğretmenler voleybol maçı', 'Spor salonunda, herkes davetli!', ${q(D(7))}, '16:00', 12, ${q(ts(-2))});
insert into oda_etkinlik_katilim (etkinlik_id, user_id) select (select id from oda_etkinlik limit 1), id from profiles where role = 'ogretmen' and school_id = ${q(SCHOOL)} limit 8;
insert into oda_dogum_gunu (user_id, school_id, ay, gun, goster) values
  (${q(P.fen.id)}, ${q(SCHOOL)}, ${Number(GUN.slice(5, 7))}, ${Number(GUN.slice(8, 10))}, true),
  (${q(P.tur.id)}, ${q(SCHOOL)}, ${Number(D(3).slice(5, 7))}, ${Number(D(3).slice(8, 10))}, true);
insert into oda_tepki (mesaj_id, user_id, emoji) select m.id, p.id, '👏' from oda_mesaj m, profiles p where m.metin like 'Voleybol takımımız%' and p.role = 'ogretmen' and p.school_id = ${q(SCHOOL)} limit 9;`)
// Oyun skorları (sudoku ligi)
const oy = []
for (const [i, k] of ['mat', 'fen', 'tur', 'ing', 'rehber', 'bil', 'lmat', 'fiz'].entries())
  for (let g = -6; g <= 0; g++) if ((i + g) % 3 !== 0) oy.push(`(${q(SCHOOL)}, ${q(P[k].id)}, 'sudoku', ${q(D(g))}, ${900 - i * 60 + g * 5}, ${q(ts(g, '12:40'))}, ${q(ts(g, '12:52'))})`)
insert('oda_oyun', 'school_id, user_id, oyun, gun, puan, basladi, bitti', oy)

// ---------------------------------------------------------------- galeri (görseller betikte yüklenir: galeri-gorseller.mjs)
const ALBUM = [
  ['Bilim Şenliği', 'Öğrencilerimizin hazırladığı deney ve projelerden kareler.', -6, 'okul', null],
  ['Voleybol İlçe Turnuvası', 'Takımımızın finale uzanan yolculuğu.', -2, 'okul', null],
  ['Sonbahar Doğa Yürüyüşü', '4. sınıflarımızla doğa yürüyüşü.', -15, 'kademe', 'ilkokul'],
  ['Resim Sergisi', 'Görsel sanatlar atölyesinin dönem sergisi.', -9, 'okul', null],
]
sql(`insert into gallery_albums (id, school_id, category_id, title, description, event_date, status, audience, level, allow_download, created_by, published_at, created_at)
select a.id::uuid, ${q(SCHOOL)}, (select id from gallery_categories where school_id = ${q(SCHOOL)} order by sort_order limit 1 offset a.k), a.t, a.d, a.g::date, 'yayinda', a.au, a.lv, true, ${q(P.admin.id)}, (a.g || ' 18:00+03')::timestamptz, (a.g || ' 17:00+03')::timestamptz
from (values ${ALBUM.map(([t, d, g, au, lv], i) => `(${q(xid(19, i + 1))}, ${i % 2}, ${q(t)}, ${q(d)}, ${q(D(g))}, ${q(au)}, ${q(lv)})`).join(', ')}) a(id, k, t, d, g, au, lv);`)
// Fotoğraf satırları; dosyaları scripts/tanitim/gorseller.mjs üretip depoya yükler (GORSELLER listesi demo.json'a yazılır)
const GORSELLER = []
const GALERI_TUR = ['bilim', 'voleybol', 'doga', 'resim']
const gm = []
ALBUM.forEach((_, ai) => {
  const alb = xid(19, ai + 1)
  for (let k = 0; k < 8; k++) {
    const mid = xid(22, ai * 10 + k + 1)
    const yol = `${SCHOOL}/yil/${alb}/${mid}/original.jpg`
    gm.push(`(${q(mid)}, ${q(alb)}, ${q(SCHOOL)}, 'foto', 'image/jpeg', 240000, ${q(yol)}, 1600, 1067, ${k}, true, true, ${q(P.admin.id)}, ${q(ts(ALBUM[ai][2], '17:30'))})`)
    GORSELLER.push({ kova: 'galeri', yol, tur: GALERI_TUR[ai], k })
  }
  sql(`update gallery_albums set cover_media_id = ${q(xid(22, ai * 10 + 1))} where id = ${q(alb)};`)
})
insert('gallery_media', 'id, album_id, school_id, kind, mime, size_bytes, path, width, height, sort_order, approved, uploaded, uploaded_by, created_at', gm)
const ELIF_ID = OG['Elif Yıldız'].id
const SORU = [
  ['Matematik', 'Üslü ifadelerde bu sorunun çözümünü anlayamadım.', 'yeni', null, -1, 'mat'],
  ['Fen Bilimleri', 'Basınç sorusunda hangi formülü kullanmalıyım?', 'cozuldu', 'Sıvı basıncı = yoğunluk × derinlik. Yarın derste birlikte çözeceğiz.', -4, 'fen'],
]
SORU.forEach(([ders, ac, durum, yanit, g, t], i) => {
  const yol = `${SCHOOL}/${ELIF_ID}/${xid(23, i + 1)}.jpg`
  sql(`insert into soru_talep (school_id, student_id, ders, aciklama, foto, durum, yanit, yanitlayan, yanit_at, created_by, created_at, ogretmen_id, ogretmen_ad) values (${q(SCHOOL)}, ${q(ELIF_ID)}, ${q(ders)}, ${q(ac)}, ${q(yol)}, '${durum}', ${q(yanit)}, ${yanit ? q(P[t].id) : 'null'}, ${yanit ? q(ts(g + 1, '12:00')) : 'null'}, ${q(AYSE.id)}, ${q(ts(g, '20:40'))}, ${q(P[t].id)}, ${q(P[t].ad ?? P[t].full_name)});`)
  GORSELLER.push({ kova: 'soru', yol, tur: `soru-${i}`, k: i })
})

// ---------------------------------------------------------------- bursluluk
const BX = xid(20, 1)
sql(`insert into scholarship_exams (id, school_id, name, exam_date, starts_at, ends_at, grades, quota, apply_from, apply_until, location, description, active, applications_open, created_by) values
  (${q(BX)}, ${q(SCHOOL)}, '2027 Bursluluk Sınavı', ${q(D(20))}, '10:00', '12:00', array[4,5,6,7,8]::smallint[], 300, ${q(D(-20))}, ${q(D(15))}, 'Buluş Küre Koleji ana bina', 'Sınav sonuçları okul internet sitesinde ilan edilir. Başvuru ücretsizdir.', true, true, ${q(P.admin.id)});
insert into scholarship_sessions (id, exam_id, school_id, name, session_date, starts_at, ends_at, location, sort_order) values
  (${q(xid(20, 11))}, ${q(BX)}, ${q(SCHOOL)}, 'Sabah oturumu', ${q(D(20))}, '10:00', '11:30', 'Ana bina', 1),
  (${q(xid(20, 12))}, ${q(BX)}, ${q(SCHOOL)}, 'Öğle oturumu', ${q(D(20))}, '13:30', '15:00', 'Ana bina', 2);
insert into scholarship_session_quotas (session_id, grade, capacity) select s, g, 40 from unnest(array[${q(xid(20, 11))}, ${q(xid(20, 12))}]::uuid[]) s, unnest(array[4,5,6,7,8]) g;`)
const ba = []
const rb = mulberry(21)
for (let i = 0; i < 34; i++) {
  const kiz = rb() < 0.5
  const ad = isim(kiz, rb)
  const veli = `${pick(rb() < 0.6 ? KIZ : ERKEK, rb)} ${ad.split(' ')[1]}`
  const st = rb() < 0.7 ? 'onaylandi' : rb() < 0.85 ? 'bekliyor' : 'iptal'
  ba.push(`(${q(BX)}, ${q(SCHOOL)}, ${q(ad)}, ${between(4, 8, rb)}, ${q(pick(['Atatürk İlkokulu', 'Cumhuriyet Ortaokulu', 'Yıldız Koleji', 'Fatih Ortaokulu', 'Gazi İlkokulu'], rb))}, ${q(veli)}, ${q(`05${between(30, 55, rb)} ${between(100, 999, rb)} ${between(1000, 9999, rb)}`)}, ${q(`veli${i}@ornek.com`)}, 'BURS-2027-1', '${st}', ${q(i % 2 ? xid(20, 11) : xid(20, 12))}, 'form', ${q(ts(-between(1, 19, rb), '20:00'))}, ${q(`B${String(1000 + i * 37)}`)})`)
}
insert('scholarship_applications', 'exam_id, school_id, student_name, grade, current_school, parent_name, phone, email, consent_version, status, session_id, source, created_at, tracking_code', ba)

// ---------------------------------------------------------------- veli davet kodları (QR kart kampanyası)
const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const vd = []
const rk2 = mulberry(31)
for (const st of OGRENCI) {
  if (VELI.some((v) => v.cocuklar.includes(st.ad)) && rk2() < 0.7) continue
  let kod = ''
  for (let i = 0; i < 10; i++) kod += AB[Math.floor(rk2() * AB.length)]
  st.davet = kod
  vd.push(`(${q(st.id)}, ${q(SCHOOL)}, '${kod}', ${q(ts(-10))}, ${q(ts(50))}, ${rk2() < 0.4 ? 1 : 0}, ${rk2() < 0.6 ? q(ts(-9)) : 'null'}, ${rk2() < 0.5 ? q(ts(-8)) : 'null'}, ${q(P.admin.id)})`)
}
insert('veli_davet', 'student_id, school_id, kod, olustu, son, kullanim, kart_at, whatsapp_at, olusturan', vd)
const DAVET_KODU = OGRENCI.find((s) => s.davet && s.cls === '5/A')?.davet

// ---------------------------------------------------------------- hedefler
sql(`insert into hedef_programlar (school_id, sinav, yil, kod, kurum, il, ilce, program, puan_turu, taban_puan, yuzdelik, kontenjan, kaynak) values
  (${q(SCHOOL)}, 'LGS', 2025, 'ORN-001', 'Merkez Fen Lisesi (örnek)', 'İstanbul', 'Merkez', null, null, 478.5, 0.62, 150, 'Örnek tablo'),
  (${q(SCHOOL)}, 'LGS', 2025, 'ORN-002', 'Cumhuriyet Anadolu Lisesi (örnek)', 'İstanbul', 'Merkez', null, null, 452.3, 2.9, 180, 'Örnek tablo'),
  (${q(SCHOOL)}, 'LGS', 2025, 'ORN-003', 'Bilim Anadolu Lisesi (örnek)', 'İstanbul', 'Merkez', null, null, 431.8, 5.4, 210, 'Örnek tablo'),
  (${q(SCHOOL)}, 'LGS', 2025, 'ORN-004', 'Deniz Anadolu Lisesi (örnek)', 'İstanbul', 'Merkez', null, null, 405.2, 9.8, 240, 'Örnek tablo');
insert into ogrenci_hedefleri (school_id, student_id, program_id, created_by)
  select ${q(SCHOOL)}, ${q(elif.id)}, id, ${q(AYSE.id)} from hedef_programlar where kod in ('ORN-001','ORN-002','ORN-003') and school_id = ${q(SCHOOL)};
insert into ogrenci_hedefleri (school_id, student_id, program_id, created_by)
  select ${q(SCHOOL)}, ${q(OG['Deniz Arslan'].id)}, id, ${q(P.rehber.id)} from hedef_programlar where kod in ('ORN-001','ORN-002') and school_id = ${q(SCHOOL)};
insert into ogrenci_hedefleri (school_id, student_id, program_id, created_by)
  select ${q(SCHOOL)}, ${q(OG['Ada Çınar'].id)}, id, ${q(P.rehber2.id)} from (select id from hedef_programlar where sinav = 'YKS' and puan_turu = 'SAY' and taban_puan between 430 and 520 order by taban_puan desc limit 3) h;`)

// ---------------------------------------------------------------- bildirimler
const nt = []
const bildir = (u, text, link, g, hm, okundu = false, type = null) => nt.push(`(${q(u.id)}, ${q(text)}, ${link ? j(link) : 'null'}, ${okundu ? q(ts(g, hm)) : 'null'}, ${q(ts(g, hm))}, ${q(type)})`)
for (const b of BEKLEYEN) bildir(P.admin, `Yeni kayıt onay bekliyor: ${b.ad} (${b.role === 'veli' ? 'Veli' : `Branş öğretmeni · ${b.branch}`})`, { page: 'onaylar' }, 0, `0${10 - b.saat}:16`)
bildir(P.admin, '3 öğrencinin görevi gecikti', { page: 'bugun' }, -1, '07:00', true)
bildir(P.admin, 'Akıllı tahta 8/A yoklaması alındı (Murat Kaya)', { page: 'yonetim' }, 0, '08:36', true)
bildir(P.rehber, 'Murat Kaya etüt talebi gönderdi: Doğrusal denklemler tekrar', { page: 'etut' }, -1, '14:00')
bildir(P.rehber, 'Ayşe Yıldız görüşmeye katılacağını bildirdi (Elif Yıldız)', { page: 'ogrenci', sid: elif.id }, -1, '17:05')
bildir(P.rehber, 'Mert Demir son denemede 7 net yükseldi', { page: 'ogrenci', sid: OG['Mert Demir'].id }, -4, '18:10', true)
bildir(P.rehber, 'Kaan Polat devamsızlık sınırına yaklaştı', { page: 'bugun' }, -2, '10:00', true)
bildir(P.mat, 'Yeni öğretmen raporu: Elif Yıldız', { page: 'raporlar' }, -1, '16:00')
bildir(P.mat, 'Ayşe Yıldız size mesaj gönderdi', { page: 'iletisim' }, -2, '08:10', true)
bildir(P.mat, 'Selin Aksoy size teşekkür etti 🎉', { page: 'ogretmenler-odasi' }, -1, '12:00')
bildir(P.mat, 'Cumartesi etüt programında 2 dersiniz var', { page: 'etut' }, -1, '16:00', true)
bildir(AYSE, 'Elif için yeni gelişim raporu gönderildi', { page: 'raporlar' }, -2, '17:30')
bildir(AYSE, 'Murat Kaya size mesaj gönderdi', { page: 'iletisim' }, 0, '09:55')
bildir(AYSE, 'Yeni görev: Kareköklü ifadeler (Elif)', { page: 'gorevler' }, -1, '15:20')
bildir(AYSE, 'Görüşme planlandı: salı 14:10 (Selin Aksoy)', { page: 'gorusmeler' }, -3, '11:00', true)
bildir(AYSE, 'LGS Türkiye Geneli 8 sonucu yayınlandı', { page: 'ozet' }, -4, '18:00', true)
bildir(AYSE, 'Günlük kontrol: Elif matematik defterini getirmedi', { page: 'okul' }, 0, '09:12')
bildir(OGR_HESAP[0], 'Yeni görev: Kareköklü ifadeler', { page: 'gorevler' }, -1, '15:20')
bildir(OGR_HESAP[0], 'Cumartesi etüdün: 1. ders Kareköklü ifadeler (ETÜT-1)', { page: 'etut' }, -1, '16:00')
bildir(OGR_HESAP[0], 'Yeni gelişim raporun hazır', { page: 'raporlar' }, -2, '17:30', true)
sql('delete from notifications; -- tetikleyicilerin kurulumda ürettikleri')
insert('notifications', 'user_id, text, link, read_at, created_at, type', nt)

// ---------------------------------------------------------------- yönetim ekranları: etkinlik günlüğü, KVKK, hata, kullanım
const ek = []
const re = mulberry(41)
const kisiler = [...PERSONEL.map((p) => [p.id, p.role === 'admin' ? 'admin' : p.branch === 'Rehberlik' ? 'rehber' : 'brans']), ...VELI.slice(0, 60).map((v) => [v.id, 'veli']), ...OGR_HESAP.map((o) => [o.id, 'ogrenci'])]
const SAYFA = { admin: ['/bugun', '/yonetim', '/onaylar', '/raporlar'], rehber: ['/bugun', '/ogrenciler', '/denemeler', '/raporlar', '/etut'], brans: ['/panel', '/ogrenciler', '/odevler', '/ogretmenler-odasi'], veli: ['/panel', '/ozet', '/okul', '/raporlar', '/iletisim'], ogrenci: ['/panel', '/gorevler', '/etut', '/ozet'] }
for (let g = -13; g <= 0; g++) {
  for (const [id, rol] of kisiler) {
    if (re() > (rol === 'veli' ? 0.35 : 0.75)) continue
    const cihaz = rol === 'veli' || rol === 'ogrenci' ? (re() < 0.8 ? 'telefon' : 'bilgisayar') : re() < 0.3 ? 'telefon' : 'bilgisayar'
    const hm = `${String(between(7, 22, re)).padStart(2, '0')}:${String(between(0, 59, re)).padStart(2, '0')}`
    if (g === 0 && hm > '10:40') continue
    ek.push(`(${q(SCHOOL)}, ${q(id)}, '${rol}', 'giris', '/', '${cihaz}', ${q(ts(g, hm))})`)
    for (const s of SAYFA[rol].slice(0, between(1, 3, re))) ek.push(`(${q(SCHOOL)}, ${q(id)}, '${rol}', 'sayfa', '${s}', '${cihaz}', ${q(ts(g, hm))})`)
  }
}
insert('etkinlik_kaydi', 'school_id, user_id, rol, tur, sayfa, cihaz, at', ek)
sql(`insert into kvkk_talep (school_id, basvuran, student_id, tur, aciklama, durum, created_at) values
  (${q(SCHOOL)}, ${q(VELI[5].id)}, ${q(OG[VELI[5].cocuklar[0]].id)}, 'bilgi', 'Çocuğuma ait hangi verilerin tutulduğunu öğrenmek istiyorum.', 'inceleniyor', ${q(ts(-3))}),
  (${q(SCHOOL)}, ${q(VELI[8].id)}, ${q(OG[VELI[8].cocuklar[0]].id)}, 'duzeltme', 'Telefon numaram değişti, güncellenmesini rica ederim.', 'tamamlandi', ${q(ts(-12))});
update kvkk_talep set yanit = 'Bilgileriniz güncellendi.', yanitlayan = ${q(P.admin.id)}, yanit_at = ${q(ts(-11))} where durum = 'tamamlandi';
insert into ai_usage (user_id, fn, input_tokens, output_tokens, cost_usd, ok, ms, created_at)
  select ${q(P.rehber.id)}, case when g % 3 = 0 then 'ai-isim-duzelt' else 'ai-veli-raporu' end, 1200 + g * 13, 600 + g * 7, 0.0011, true, 1800 + g * 20, now() - (g || ' hours')::interval from generate_series(1, 60) g;
insert into acilis_pencereleri (school_id, tur, baslik, metin, roller, durum, yayin_at, bitis_at, created_by, kart_etiket, kart_baslik, kart_aciklama, kart_cizim, dugme_metin, dugme_rota) values
  (${q(SCHOOL)}, 'yenilik', 'Hedefim sayfası yenilendi', 'Hedef okullarını ekleyip son denemelere göre durumunu görebilirsin.', array['veli','ogrenci'], 'arsiv', ${q(ts(-30))}, ${q(ts(-20))}, ${q(P.admin.id)}, 'Yeni', 'Hedefim', 'Hedef okullar ve tahmini puan', 'hedef', 'Hedefime git', '/hedefim');
insert into school_list_documents (school_id, name, kind, mode, config, created_by) values
  (${q(SCHOOL)}, '8/A veli iletişim listesi', 'parents', 'dynamic', ${j({ classes: ['8/A'] })}, ${q(P.admin.id)}),
  (${q(SCHOOL)}, 'Bilim Müzesi gezi listesi (6/A)', 'students', 'dynamic', ${j({ classes: ['6/A'] })}, ${q(P.admin.id)});
insert into veli_toplanti_formlari (school_id, student_id, toplanti_tarihi, gozlemler, katilan, veli_gorusu, kararlar, takip_tarihi, created_by)
  values (${q(SCHOOL)}, ${q(elif.id)}, ${q(D(-12))}, ${j({ odev: 'evet', katilim: 'evet', duzen: 'kismen' })}, 'Anne', 'Evde düzenli çalışıyor, matematikte desteğe ihtiyacı var.', 'Günlük 10 soru, cumartesi etüdü', ${q(D(10))}, ${q(P.rehber.id)});`)

// Ana sayfa için: bugün öğretmenlerin yoklama oturumu ve öğrenci konu çalışmaları
sql(`insert into konu_calisma (student_id, konu, calisti_at) values (${q(elif.id)}, 'Üslü ifadeler', ${q(ts(-1, '20:30'))}), (${q(elif.id)}, 'Söz sanatları', ${q(ts(-3, '19:30'))});`)

sql('commit;')

mkdirSync(YEREL, { recursive: true })
writeFileSync(path.join(YEREL, 'demo-seed.sql'), out.join('\n'))
const ozet = {
  gun: GUN,
  saat: '10:40',
  hesaplar: {
    admin: [P.admin.email, P.admin.pass],
    mudyar: [P.mudyar.email, P.mudyar.pass],
    rehber: [P.rehber.email, P.rehber.pass],
    brans: [P.mat.email, P.mat.pass],
    sinif: [P.s1.email, P.s1.pass],
    veli: [AYSE.email, AYSE.pass],
    ogrenci: [OGR_HESAP[0].email, OGR_HESAP[0].pass],
    yeniOgretmen: [YENI_OGRETMEN.email, YENI_OGRETMEN.pass],
    yeniVeli: [YENI_VELI.email, YENI_VELI.pass],
  },
  elif: elif.id,
  kerem: ker.id,
  davetKodu: DAVET_KODU,
  gorseller: GORSELLER,
  tahtaAnahtar: TAHTA_ANAHTAR,
  tahtaQr: TAHTA_QR,
  sayilar: { ogrenci: OGRENCI.length, veli: VELI.length, personel: PERSONEL.length, sinif: SINIFLAR.length, deneme: EXAMS.length },
}
writeFileSync(path.join(YEREL, 'demo.json'), JSON.stringify(ozet, null, 2))
console.log(`demo-seed.sql: demo günü ${GUN} · ${OGRENCI.length} öğrenci, ${VELI.length} veli, ${PERSONEL.length} personel, ${SINIFLAR.length} sınıf, ${EXAMS.length} deneme`)
