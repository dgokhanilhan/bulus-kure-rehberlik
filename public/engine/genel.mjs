// Genel deneme motoru (5–12): biçim ailesi kayıt defteri + tanıma (yayın / sınıf / biçim / sınav türü, güven + kanıt) + ayrıştırma.
// Çıktı yayıncıdan bağımsız ham kayıtlardır (bölüm etiketi → D/Y/B/net, soru → anahtar/cevap/kod/metin); şablona eşleme
// ve kural doğrulaması uygulama katmanında ve sunucuda (import_exam) yapılır. Tanınmayan düzen UNKNOWN döner: yanlış
// ayrıştırıcı çalıştırılmaz, değer tahmin edilmez. Mevcut LGS motoru (parser.mjs) bu dosyadan bağımsızdır ve değişmez.
import mupdf from './mupdf/mupdf.js'
import { sha256 } from './hashes/sha2.js'

export const ENGINE = 'genel-1.4.0'
const num = (s) => {
  const t = String(s ?? '')
    .trim()
    .replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}
const clean = (t) =>
  t
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

// Bazı karne yazılımları gömülü yazı tipine bozuk ToUnicode tablosu yazar: harf yerine glif numarası (gid) çıkar
// ("Puan" → "3XDQ", rakamlar okunamaz). Onarım modunda bilinmeyen karakterler gid olarak alınır ve yazı tipinin kendi
// cmap tablosuyla gerçek harfe çevrilir. Yalnız normal okumada tanınmayan PDF'te denenir (diğer biçimler etkilenmez).
const ONARIM_ADAY = (() => {
  const a = []
  for (let u = 0x20; u < 0x7f; u++) a.push(u)
  for (let u = 0xa0; u < 0x180; u++) a.push(u)
  for (const u of [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2212]) a.push(u)
  return a
})()
function gidCevirici(f, cache) {
  const name = f.getName()
  let m = cache.get(name)
  if (!m) {
    const rev = new Map()
    for (const u of ONARIM_ADAY) {
      const g = f.encodeCharacter(u)
      if (g > 0 && !rev.has(g)) rev.set(g, String.fromCodePoint(u))
    }
    m = { rev, kontrol: 0 }
    cache.set(name, m)
  }
  return m
}

/** Sayfa: satırlar (konumlu) + karakterler (kutulu). onar: bozuk ToUnicode'lu yazı tiplerinde gid → harf. */
export function readPages(bytes, { onar = false } = {}) {
  const d = mupdf.Document.openDocument(bytes, 'application/pdf'),
    pages = [],
    fonts = new Map()
  try {
    if (d.needsPassword()) throw Error('Parolalı PDF. Önce parolasız bir kopyasını yükleyin.')
    if (d.countPages() > 1000) throw Error('PDF en fazla 1000 sayfa olabilir.')
    for (let i = 0; i < d.countPages(); i++) {
      const pg = d.loadPage(i),
        st = pg.toStructuredText(onar ? 'preserve-whitespace,use-cid-for-unknown-unicode' : 'preserve-whitespace'),
        lines = [],
        cs = [],
        ham = []
      let l
      st.walk({
        beginLine: (b) => {
          l = { x: b[0], y: b[1], t: '' }
          lines.push(l)
        },
        onChar: (c, o, f, s, q) => {
          if (onar) {
            const m = gidCevirici(f, fonts)
            const u = c.codePointAt(0)
            if (u < 0x20) m.kontrol++
            ham.push({ l, i: l.t.length, m, u })
          }
          l.t += c
          cs.push({
            c,
            x0: Math.min(q[0], q[2], q[4], q[6]),
            y0: Math.min(q[1], q[3], q[5], q[7]),
            x1: Math.max(q[0], q[2], q[4], q[6]),
            y1: Math.max(q[1], q[3], q[5], q[7]),
          })
        },
      })
      st.destroy()
      pg.destroy()
      if (onar) onarSayfa(lines, cs, ham)
      const ls = lines.map((z) => ({ ...z, t: clean(z.t) })).filter((z) => z.t)
      pages.push({ n: i + 1, lines: ls, cs, text: ls.map((z) => z.t).join('\n') })
    }
  } finally {
    d.destroy()
  }
  return pages
}
// Yazı tipi bozuksa karakterleri gid → harf çevir. Doğru eşlemeli yazı tipi kontrol karakteri (U+0000–001F) üretmez;
// bozuk olanda boşluk (gid 3), rakamlar ve noktalama bu aralığa düşer.
function onarSayfa(lines, cs, ham) {
  const bozuk = (m) => m.kontrol >= 3
  const yeni = new Map(lines.map((l) => [l, l.t.split('')]))
  ham.forEach((h, k) => {
    if (!bozuk(h.m)) return
    const c = h.m.rev.get(h.u)
    if (!c) return
    yeni.get(h.l)[h.i] = c
    cs[k].c = c
  })
  for (const l of lines) l.t = yeni.get(l).join('')
}

/** Bir satır bandında [x0, x1) aralığındaki karakterler (merkezlerine göre). */
const band = (p, x0, x1, yc, h = 6) =>
  p.cs
    .filter((z) => {
      const cx = (z.x0 + z.x1) / 2,
        cy = (z.y0 + z.y1) / 2
      return cx >= x0 && cx < x1 && Math.abs(cy - yc) < h / 2
    })
    .sort((a, b) => a.x0 - b.x0)
    .map((z) => z.c)
    .join('')
    .trim()
const lineMid = (p, l) => {
  const cs = p.cs.filter((z) => Math.abs(z.y0 - l.y) < 1.5 && z.x0 >= l.x - 1)
  return cs.length ? cs.reduce((a, z) => a + (z.y0 + z.y1) / 2, 0) / cs.length : l.y + 4
}

// Kod + metin: "T.7.3.18. Metindeki…" · "T.S.5.3.5 Yardımcı…" · "MAT.9.1.1. Gerçek…" · "TDES.1.7.1. Sözcük…"
export function splitCode(s) {
  const m = clean(s).match(/^((?:[A-ZÇĞİÖŞÜ]{1,6}\.){1,2}\d{1,2}(?:\.\d{1,2}){1,4})(?:\.?\s+|\.(?=[A-Za-zÇĞİÖŞÜçğıöşü"“(]))(.*)$/)
  return m ? { code: m[1], text: m[2] || null } : { code: null, text: clean(s) || null }
}
/** Ortaokul KAZANIMLAR satırı. İngilizce konularının yayınevi kodu harfli biter ("ENG.5.1.V4. School Clubs"): "ENG.5.1" tek başına kod
 *  sayılırsa aynı ünitenin bütün konuları tek kodda birleşir (ilk denemede 7 soru bağlanamadı). Harfli kodun MEB'deki aynı kodlu maddeyle
 *  ilgisi de olmadığından ("ENG.5.2.V1. School Subjects") kod boş bırakılır, yayınevinin satırı olduğu gibi konu metnidir. */
export function ortaKonu(body) {
  const r = splitCode(body)
  return r.code && /^[A-Z]\d{1,2}\.\s/.test(r.text || '') ? { code: null, text: clean(body) } : r
}
/** Uzun konu metninin son harfleri DC sütununa taşabilir ("ğC", "Bl"): sütunda tek bir A–E harfi varsa cevap odur. */
export function cevapHarfi(s) {
  const h = (s || '').replace(/[^A-E]/g, '')
  return h.length === 1 ? h : s || null
}
const examCode = (title) => {
  const t = title || '',
    g = t.match(/GELİŞİM VE DEĞERLENDİRME[\s-]*(\d{1,2})\b/i)
  if (g) return `GD-${g[1]}`
  const m = t.match(/\b(TG|DENEME|DNM)[\s-]*(\d{1,2})\b/i)
  return m ? `${m[1].toUpperCase() === 'DNM' ? 'DENEME' : m[1].toUpperCase()}-${m[2]}` : null
}

// ---------------------------------------------------------------- Hız karne: ortak sonuç sayfası okuyucu
function resultSections(p) {
  const out = []
  for (const h of p.lines.filter((l) => /^Soru Say/i.test(l.t))) {
    const lab = p.lines
      .filter(
        (m) => Math.abs(m.y - h.y) < 32 && m.x < h.x && h.x - m.x < 60 && /[A-ZÇĞİÖŞÜ]{3}/.test(m.t) && !/Soru|Başarı|ORTALAMA|SÖZEL|SAYISAL|EŞİT/.test(m.t),
      )
      .sort((a, b) => Math.abs(a.y - h.y) - Math.abs(b.y - h.y))[0]
    const vals = p.lines
      .filter((m) => m.y > h.y + 4 && m.y < h.y + 22 && m.x > h.x - 10 && m.x < h.x + 220 && /^-?[\d.,]+$/.test(m.t))
      .sort((a, b) => a.x - b.x)
      .map((m) => num(m.t))
    if (!lab || vals.length < 5 || vals.slice(0, 5).some((v) => v === null)) continue
    const [n, d, y, b, net] = vals
    out.push({ label: clean(lab.t), n, d, y, b, net })
  }
  return out
}
function student(p) {
  const cl = p.lines.find((l) => /^(\d{1,2})\/([A-ZÇĞİÖŞÜ0-9]+)\s*-\s*(\d+)$/.test(l.t))
  if (!cl) return null
  const [, g, sec, no] = cl.t.match(/^(\d{1,2})\/([A-ZÇĞİÖŞÜ0-9]+)\s*-\s*(\d+)$/)
  const name = p.lines.filter((l) => Math.abs(l.x - cl.x) < 3 && l.y < cl.y && cl.y - l.y < 16).sort((a, b) => b.y - a.y)[0]
  return { name: name ? clean(name.t) : null, number: no, class: g === '0' ? null : `${g}/${sec}`, classGrade: g === '0' ? null : +g }
}
export function namedScores(p) {
  const scores = {}
  for (const l of p.lines) {
    const m = l.t.match(/^(Sayısal|SAYISAL|Eşit Ağır\.?|EŞİT AĞIRLIK|Sözel|SÖZEL|Dil|DİL)\s*:\s*(.*)$/)
    if (!m) continue
    const key = /^Sayısal|^SAYISAL/.test(m[1]) ? 'SAY' : /^Eşit|^EŞİT/.test(m[1]) ? 'EA' : /^Dil|^DİL/.test(m[1]) ? 'DIL' : 'SOZ'
    const nearby = p.lines.filter((z) => z.x > l.x + 25 && z.x < l.x + 100 && Math.abs(z.y - l.y) < 3 && /^\d+[.,]\d+$/.test(z.t))
    const value = num(m[2]) ?? (nearby.length === 1 ? num(nearby[0].t) : null)
    if (value !== null) scores[key] = value
  }
  // Önceki Hız düzeni: puan etiketi ve değer ayrı satırlarda, "... / puan".
  for (const [label, key] of [
    ['SAYISAL', 'SAY'],
    ['EŞİT AĞIRLIK', 'EA'],
    ['SÖZEL', 'SOZ'],
    ['DİL', 'DIL'],
  ]) {
    if (scores[key] !== undefined) continue
    const l = p.lines.find((z) => z.t === label)
    const v = l && p.lines.filter((z) => Math.abs(z.y - l.y) < 3 && /\/\s*[\d.,]+$/.test(z.t))
    if (v?.length === 1) {
      const value = num(v[0].t.split('/').at(-1))
      if (value !== null) scores[key] = value
    }
  }
  return scores
}
function score(p) {
  const h = p.lines.find((l) => l.t === 'PUAN')
  if (!h) return null
  const v = p.lines
    .filter((l) => /^\d+[.,]\d+$/.test(l.t) && Math.abs(l.x - h.x) < 60 && l.y >= h.y - 3 && l.y - h.y < 25)
    .sort((a, b) => a.y - b.y || a.x - b.x)[0]
  return v ? num(v.t) : null
}
const titleOf = (p) => {
  const t = p.lines.filter((l) => l.y < 70 && l.x > 280 && /[A-ZÇĞİÖŞÜ0-9]/.test(l.t) && !/^ÖĞRENCİ|^SONUÇ/.test(l.t)).sort((a, b) => a.y - b.y)[0]
  return t ? clean(t.t) : null
}

// ---------------------------------------------------------------- aileler
const ORTA_LABELS = ['TÜRKÇE', 'SOSYAL BİLGİLER', 'T.C. İNKILAP', 'DİN KÜLTÜRÜ', 'İNGİLİZCE', 'MATEMATİK', 'FEN BİLİMLERİ']
const LISE_LABELS = ['TÜRK DİLİ', 'TÜRKÇE', 'TARİH', 'COĞRAFYA', 'FELSEFE', 'DİN KÜLTÜR', 'MATEMATİK', 'FİZİK', 'KİMYA', 'BİYOLOJİ']

export const FAMILIES = {
  HIZ_ORTAOKUL: {
    format: 'HIZ_ORTAOKUL_KARNE_V1',
    publisher: 'Hız Yayınları',
    wrongPerCorrect: 3,
    detect(pages) {
      const ev = [],
        p0 = pages[0]
      if (!/ÖĞRENCİ SINAV/.test(p0.text) || !/SONUÇ BELGESİ/.test(p0.text)) return { score: 0, evidence: [] }
      ev.push('"ÖĞRENCİ SINAV / SONUÇ BELGESİ" başlığı')
      const kz = pages.filter((p) => /^KAZANIMLAR$/m.test(p.text)).length
      if (kz) ev.push(`${kz} sayfada "KAZANIMLAR" tablosu (sonuç + kazanım sayfa çifti)`)
      const labs = resultSections(p0).map((s) => s.label)
      const hit = labs.filter((l) => ORTA_LABELS.some((o) => l.startsWith(o))).length
      if (hit >= 4) ev.push(`ortaokul ders başlıkları (${labs.join(', ')})`)
      const st = student(p0)
      if (st?.classGrade >= 5 && st.classGrade <= 8) ev.push(`sınıf alanı ${st.class}`)
      const sc = (kz ? 0.35 : 0) + (hit >= 4 ? 0.35 : 0) + 0.15 + (st?.classGrade >= 5 && st.classGrade <= 8 ? 0.15 : 0)
      return { score: sc, evidence: ev }
    },
    parse(pages) {
      const recs = [],
        failed = []
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i]
        if (!/ÖĞRENCİ SINAV/.test(p.text) || /^KAZANIMLAR$/m.test(p.text)) continue
        const st = student(p),
          secs = resultSections(p)
        if (!st || !secs.length) {
          failed.push({ page: p.n, error: 'Öğrenci veya ders tablosu okunamadı.' })
          continue
        }
        const kz = pages[i + 1] && /^KAZANIMLAR$/m.test(pages[i + 1].text) ? pages[i + 1] : null
        recs.push({
          page: p.n,
          pages: kz ? [p.n, kz.n] : [p.n],
          student: st,
          exam: { title: titleOf(p) },
          score: score(p),
          sections: secs,
          items: kz ? ortaItems(kz) : [],
          warnings: kz ? [] : ['KAZANIM_PAGE_MISSING'],
        })
      }
      return { recs, failed }
    },
  },
  AKBIM: {
    format: 'AKBIM_SONUC_BELGESI_V1',
    publisher: null,
    wrongPerCorrect: 3,
    inferWrongPerCorrect: true,
    title: (p) => akbimHeader(p)?.title ?? null,
    student: (p) => akbimHeader(p),
    detect(pages) {
      const p0 = pages[0],
        ev = []
      if (!akbimPage(p0)) return { score: 0, evidence: [] }
      ev.push('"SINAV SONUÇ BELGESİ" + DERSLER / SORU SAYISI / NET SAYISI tablosu')
      if (/AKBİM|Akbim ODS/.test(p0.text)) ev.push('Akbim ODS optik okuma yazılımı izi')
      const h = akbimHeader(p0)
      if (h) ev.push('MEB KODU · ŞUBE · SOYADI - ADI · SINAV ADI başlığı')
      const n = pages.filter(akbimPage).length
      ev.push(`${n}/${pages.length} sayfa aynı düzende (öğrenci başına tek sayfa)`)
      return { score: 0.5 + (/AKBİM|Akbim ODS/.test(p0.text) ? 0.25 : 0) + (h ? 0.15 : 0) + (n === pages.length ? 0.1 : 0), evidence: ev }
    },
    parse(pages) {
      const recs = [],
        elenen = [], // sayfa başına: çift işaretleme yüzünden konu tablosu tutmayan dersler
        failed = []
      for (const p of pages) {
        if (!akbimPage(p)) {
          failed.push({ page: p.n, error: 'Sayfa sonuç belgesi düzeninde değil.' })
          continue
        }
        const h = akbimHeader(p)
        const { secs } = akbimSections(p, h?.classGrade ?? null)
        if (!h || !secs.length) {
          failed.push({ page: p.n, error: 'Öğrenci veya ders tablosu okunamadı.' })
          continue
        }
        const nos = p.lines.find((l) => /\*+\s*-\s*\d+$/.test(l.t) || /^\d*\**\s*-\s*\d+$/.test(l.t))
        const number = nos ? String(+nos.t.split('-').at(-1).trim()) : null
        const pu = p.lines.find((l) => l.t === 'PUANI'),
          sc = pu ? p.lines.find((l) => Math.abs(l.y - pu.y) < 6 && l.x > pu.x + 40 && /^\d{2,3}[,.]\d+$/.test(l.t)) : null
        const date = (() => {
          const t = p.lines.find((l) => l.t === 'SINAV TARİHİ')
          const v = t && p.lines.find((l) => Math.abs(l.y - t.y) < 3 && /^\d{2}\.\d{2}\.\d{4}$/.test(l.t))
          return v ? v.t.split('.').reverse().join('-') : null
        })()
        recs.push({
          page: p.n,
          pages: [p.n],
          student: { name: h.name, number, class: h.class, classGrade: h.classGrade },
          exam: { title: h.title, date },
          score: sc ? num(sc.t) : null,
          sections: secs.map(({ raw, x, ...s }) => s),
          items: akbimItems(p, secs),
          topics: akbimTopics(p, secs),
          warnings: [],
        })
        elenen.push(akbimTekCiftIsaret(p, secs))
      }
      akbimCiftIsaretCoz(recs, elenen)
      return { recs, failed }
    },
  },
  DERS_ANALIZ: {
    format: 'DERS_ANALIZ_SONUC_BELGESI_V1',
    publisher: null,
    wrongPerCorrect: 3,
    inferWrongPerCorrect: true,
    title: (p) => daHeader(p)?.title ?? null,
    student: (p) => daHeader(p),
    ilkSayfa: (pages) => pages.find(daPage),
    detect(pages) {
      // İlk sayfa okul net listesi olabilir (ör. Kafa Dengi "OKUL NET LİSTESİ" + öğrenci sonuç belgeleri): ilk sonuç belgesine bakılır
      const p0 = pages.find(daPage),
        ev = []
      if (!p0) return { score: 0, evidence: [] }
      const ozet = pages.filter(daOzet).length
      ev.push('"SONUÇ BELGESİ" + Ders / Soru / Doğru / Yanlış / Net tablosu ve "Cevap Anh." satırları')
      if (/DERSLERE GÖRE ANALİZ/.test(p0.text)) ev.push('"DERSLERE GÖRE ANALİZ" kazanım tablosu')
      const h = daHeader(p0)
      if (h) ev.push('Öğrenci · Numara · Sınıf başlığı')
      const n = pages.filter(daPage).length
      ev.push(`${n}/${pages.length} sayfa aynı düzende (öğrenci başına tek sayfa)${ozet ? `; ${ozet} özet / net listesi sayfası atlanır` : ''}`)
      return { score: 0.5 + (/DERSLERE GÖRE ANALİZ/.test(p0.text) ? 0.2 : 0) + (h ? 0.15 : 0) + (n + ozet === pages.length ? 0.1 : 0), evidence: ev }
    },
    parse(pages) {
      const recs = [],
        failed = []
      for (const p of pages) {
        if (!daPage(p)) {
          // Okul net listesi / özet sayfası öğrenci karnesi değildir: atlanır (hata sayılmaz)
          if (!daOzet(p)) failed.push({ page: p.n, error: 'Sayfa sonuç belgesi düzeninde değil.' })
          continue
        }
        const h = daHeader(p)
        const secs = daSections(p, h?.classGrade ?? null)
        if (!h || !secs.length) {
          failed.push({ page: p.n, error: 'Öğrenci veya ders tablosu okunamadı.' })
          continue
        }
        recs.push({
          page: p.n,
          pages: [p.n],
          student: { name: h.name, number: h.number, class: h.class, classGrade: h.classGrade },
          exam: { title: h.title },
          score: daScore(p),
          sections: secs.map(({ raw, row, ...s }) => s),
          items: daItems(p, secs),
          warnings: [],
        })
      }
      return { recs, failed }
    },
    // Kazanım tablosu soru numarası vermez: soru → kazanım bağı öğrencilerin sonuçlarından çözülür (daKazanimBagla)
    finish: (recs, pages, det) => daKazanimBagla(recs, pages, det),
  },
  PARAF: {
    format: 'PARAF_SONUC_BELGESI_V1',
    publisher: 'Paraf Yayınları',
    wrongPerCorrect: 4,
    title: (p) => prHeader(p)?.title ?? null,
    student: (p) => prHeader(p),
    ilkSayfa: (pages) => pages.find(prSonuc),
    examType: (p) => (p.lines.some((l) => l.x < 60 && l.t === 'TYT') ? 'TYT' : null),
    detect(pages) {
      const p0 = pages.find(prSonuc)
      if (!p0) return { score: 0, evidence: [] }
      const h = prHeader(p0),
        konu = pages.filter(prKonu).length,
        n = pages.filter(prSonuc).length
      const ev = ['"Ders / Test" · "Puan Türü" · "Cevap Anahtarı" sonuç sayfası']
      if (h) ev.push('Öğrenci · Sınıf · Öğr.No başlığı')
      if (konu) ev.push(`${konu} sayfada konu tablosu (sonuç + konu sayfa çifti; ${n} öğrenci)`)
      return { score: 0.5 + (h ? 0.2 : 0) + (konu ? 0.25 : 0), evidence: ev }
    },
    parse(pages) {
      const recs = [],
        failed = []
      pages.forEach((p, i) => {
        if (prKonu(p) && (!pages[i - 1] || !prSonuc(pages[i - 1]))) failed.push({ page: p.n, error: 'Konu sayfasının öğrenci sonuç sayfası bulunamadı.' })
        if (!prSonuc(p)) return // okul net listesi / konu sayfası
        const h = prHeader(p),
          secs = prSections(p)
        if (!h?.name || !secs.length) return failed.push({ page: p.n, error: 'Öğrenci veya ders tablosu okunamadı.' })
        const k = pages[i + 1]
        const kz = k && prKonu(k) && prHeader(k)?.name === h.name && prHeader(k)?.number === h.number ? k : null
        recs.push({
          page: p.n,
          pages: kz ? [p.n, kz.n] : [p.n],
          student: { name: h.name, number: h.number, class: h.class, classGrade: h.classGrade },
          exam: { title: h.title },
          score: prScore(p),
          sections: secs,
          items: prItems(p, secs),
          warnings: kz ? [] : ['KAZANIM_PAGE_MISSING'],
        })
      })
      return { recs, failed }
    },
    // Konu tablosu soru numarası vermez: soru → konu bağı öğrencilerin sonuçlarından çözülür (prKonuBagla)
    finish: (recs, pages, det) => prKonuBagla(recs, pages, det),
  },
  HIZ_LISE: {
    format: 'HIZ_LISE_KARNE_V1',
    publisher: 'Hız Yayınları',
    wrongPerCorrect: 4,
    detect(pages) {
      const ev = [],
        p0 = pages[0]
      if (!/ÖĞRENCİ SINAV/.test(p0.text) || !/SONUÇ BELGESİ/.test(p0.text)) return { score: 0, evidence: [] }
      ev.push('"ÖĞRENCİ SINAV / SONUÇ BELGESİ" başlığı')
      const graph = pages.some((p) => /Sınav Karşılaştırma Grafiği/.test(p.text))
      if (graph) ev.push('"Sınav Karşılaştırma Grafiği" ve soru-kazanım listesi sayfası')
      const labs = resultSections(p0).map((s) => s.label)
      const hit = labs.filter((l) => LISE_LABELS.some((o) => l.includes(o))).length
      const lise = labs.some((l) => /FİZİK|KİMYA|BİYOLOJİ|COĞRAFYA|TÜRK DİLİ/.test(l))
      if (lise) ev.push(`lise ders başlıkları (${labs.join(', ')})`)
      const sc = (graph ? 0.4 : 0) + (lise && hit >= 5 ? 0.45 : 0) + 0.15
      return { score: sc, evidence: ev }
    },
    parse(pages) {
      const recs = [],
        failed = []
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i]
        if (!/ÖĞRENCİ SINAV/.test(p.text) || /Sınav Karşılaştırma Grafiği/.test(p.text)) continue
        const st = student(p),
          secs = resultSections(p)
        if (!st || !secs.length) {
          failed.push({ page: p.n, error: 'Öğrenci veya ders tablosu okunamadı.' })
          continue
        }
        const qs = []
        if (pages[i + 1] && /Sınav Karşılaştırma Grafiği/.test(pages[i + 1].text)) {
          for (let j = i + 1; j < pages.length; j++) {
            if (j > i + 1 && /ÖĞRENCİ SINAV/.test(pages[j].text) && !/Sınav Karşılaştırma Grafiği/.test(pages[j].text)) break
            qs.push(pages[j])
          }
        }
        const extra = namedScores(p)
        recs.push({
          page: p.n,
          pages: [p.n, ...qs.map((q) => q.n)],
          student: st,
          exam: { title: titleOf(p) },
          score: score(p) ?? (Object.keys(extra).length === 1 ? Object.values(extra)[0] : null),
          scores: Object.keys(extra).length ? extra : undefined,
          sections: secs,
          items: qs.length ? liseItems(qs) : [],
          warnings: qs.length ? [] : ['QUESTION_PAGE_MISSING'],
        })
      }
      return { recs, failed }
    },
  },
}

// ---------------------------------------------------------------- "Derslere göre analiz" sonuç belgesi (yazılım biçimi; ör. Mobese)
// Öğrenci başına tek sayfa: başlık (SONUÇ BELGESİ + sınav adı), Öğrenci · Numara · Sınıf, Puan, ders tablosu (Ders, Soru,
// Doğru, Yanlış, Net…), "Soru No" satırı, her ders için öğrenci cevabı (büyük harf doğru, küçük harf yanlış, boşluk boş) ve
// "Cevap Anh." satırı (kitapçıkla), sağda kazanım tablosu (soru kodu yok: kazanım soruya bağlanmaz).
const DA_LABEL = [
  [/^TÜRKÇE/, 'TÜRKÇE'],
  [/^MATEMAT/, 'MATEMATİK'],
  [/^DİN/, 'DİN KÜLTÜRÜ'],
  [/^FEN/, 'FEN BİLİMLERİ'],
  [/^(SOSYAL|T\.?C\.?|İNKILAP)/, 'SOS'],
  [/^(İNGİLİZCE|INGILIZCE)/, 'İNGİLİZCE'],
  [/^YABANCI/, 'YAB'],
]
const daPage = (p) => /SONUÇ BELGESİ/.test(p.text) && p.lines.some((l) => l.t === 'Ders') && p.lines.some((l) => /^Cevap Anh/.test(l.t))
// Aynı yazılımın okul özet sayfası ("OKUL NET LİSTESİ", "Genel Ortalama", "KATILIMLAR"): öğrenci karnesi değil
const daOzet = (p) => !daPage(p) && /NET LİSTESİ|SIRALI LİSTE|SONUÇ LİSTESİ/i.test(p.text) && /Ortalama/i.test(p.text)
function daHeader(p) {
  const L = (t) => p.lines.find((l) => l.t === t)
  const o = L('Öğrenci'),
    no = L('Numara'),
    sn = L('Sınıf')
  if (!o || !no || !sn) return null
  const row = p.lines.filter((l) => l.y > o.y + 6 && l.y < o.y + 22 && l.x < sn.x + 40)
  const at = (x0, x1) =>
    row
      .filter((l) => l.x >= x0 && l.x < x1)
      .map((l) => l.t)
      .join(' ')
      .trim()
  const name = at(o.x - 5, no.x - 30) || null
  const numRaw = at(no.x - 30, (no.x + sn.x) / 2)
  const clsRaw = at((no.x + sn.x) / 2, sn.x + 80).replace(/\s+/g, '')
  const m = clsRaw.match(/^(\d{1,2})[-/.]?([A-ZÇĞİÖŞÜ]{1,2})?$/i)
  const t = p.lines.find((l) => l.y < 35 && /DENEME|SINAV|SINIF/i.test(l.t) && l.t !== 'SONUÇ BELGESİ')
  return {
    title: t ? clean(t.t) : null,
    name,
    number: /^\d+$/.test(numRaw) && +numRaw > 0 ? String(+numRaw) : null,
    class: m ? (m[2] ? `${m[1]}/${m[2].toLocaleUpperCase('tr')}` : m[1]) : clsRaw || null,
    classGrade: m ? +m[1] : null,
  }
}
function daSections(p, grade) {
  const d = p.lines.find((l) => l.t === 'Ders'),
    top = p.lines.find((l) => /^Toplam/.test(l.t))
  if (!d || !top) return []
  const english = ENGLISH_TOPICS.test(p.text)
  const secs = []
  for (const r of p.lines.filter((l) => l.x <= d.x && l.y > d.y + 10 && l.y < top.y - 3).sort((a, b) => a.y - b.y)) {
    const v = p.lines
      .filter((l) => Math.abs(l.y - r.y) < 3 && l.x > r.x + 50 && l.x < 300)
      .sort((a, b) => a.x - b.x)
      .map((l) => num(l.t))
    if (v.length < 4 || v.slice(0, 4).some((x) => x === null)) continue
    const [n, dd, yy, net] = v
    const k = grade !== null && grade >= 9 ? null : DA_LABEL.find(([re]) => re.test(r.t.toLocaleUpperCase('tr')))
    const label = !k ? clean(r.t) : k[1] === 'SOS' ? (grade === 8 ? 'T.C. İNKILAP TARİHİ' : 'SOSYAL BİLGİLER') : k[1] === 'YAB' ? (english ? 'İNGİLİZCE' : 'YABANCI DİL') : k[1]
    secs.push({ label, raw: clean(r.t), row: r.y, n, d: dd, y: yy, b: n - dd - yy, net })
  }
  return secs
}
// "DERSLERE GÖRE ANALİZ" paneli: ders başına kazanım satırları; her satırda kazanım metni ve öğrencinin S (soru sayısı), D, Y'si.
export function daPanel(p) {
  const an = p.lines.find((l) => /DERSLERE GÖRE ANALİZ/.test(l.t))
  if (!an) return []
  const mid = (c) => (c.y0 + c.y1) / 2
  const heads = p.lines.filter((l) => l.t === 'S' && l.x > an.x).sort((a, b) => a.y - b.y)
  const out = []
  heads.forEach((h, i) => {
    const cx = [/^S$/, /^D$/, /^Y$/, /^B/].map((re) => p.lines.find((l) => Math.abs(l.y - h.y) < 2 && re.test(l.t) && l.x >= h.x - 1)?.x)
    if (cx.some((x) => x === undefined)) return out.push(null)
    const next = heads[i + 1]?.y ?? Infinity
    const col = (c) => cx.reduce((k, x, j) => (c.x0 >= x - 1.5 ? j : k), -1)
    // Panel sütunu: ders alt başlığının ("Türkçe", "Din K.ve A.B.") hizası; soldaki karne alanları dışarıda kalır
    const sx = Math.max(...p.lines.filter((l) => Math.abs(l.y - h.y) < 2 && l.x < h.x - 20).map((l) => l.x), an.x - 120) - 3
    const rows = []
    for (const l of p.lines.filter((l) => l.x >= sx && l.x < h.x - 20 && l.y > h.y + 2 && l.y < next).sort((a, b) => a.y - b.y)) {
      const ds = p.cs.filter((c) => Math.abs(mid(c) - (l.y + 4)) < 3 && c.x0 > h.x - 4 && /\d/.test(c.c))
      if (!ds.length) {
        // Satırı sayısız devam eden uzun kazanım metni; bir sonraki ders başlığı (sayısız, büyük harf) değilse eklenir
        if (rows.length && l.t !== l.t.toLocaleUpperCase('tr')) rows.at(-1).text += ' ' + l.t
        continue
      }
      const v = [0, 1, 2].map((j) => ds.filter((c) => col(c) === j).sort((a, b) => a.x0 - b.x0).map((c) => c.c).join(''))
      if (v.some((x) => !/^\d+$/.test(x))) return out.push(null)
      rows.push({ text: clean(l.t), s: +v[0], d: +v[1], y: +v[2] })
    }
    out.push(rows)
  })
  return out
}
// Soru → kazanım: aynı kitapçıktaki bütün öğrencilerde, her kazanımın D/Y'si o kazanıma bağlanan soruların doğru/yanlışıyla
// tutmalı. Bir soru yalnız her tutarlı çözümde aynı kazanıma düşüyorsa bağlanır (tahmin yok).
const KZ_MAX_SOL = 5000,
  KZ_MAX_STEP = 4e5
/**
 * Tutarlı atamaları gezer (en az seçeneği kalan soru önce). `gor(atama)` true dönerse durur. Dönüş: arama eksiksiz bitti mi.
 * sabit: [soru, kazanım] · harf: { key, h } — her kazanımın sorularındaki cevap harfi sayıları (h[kazanım][harf]).
 */
function kazanimGez(K, M, T, gor, { sabit = null, harf = null } = {}) {
  const nq = M[0].length,
    cap = K.map((k) => k.s),
    d = T.map((t) => t.map((x) => x.d)),
    y = T.map((t) => t.map((x) => x.y)),
    h = harf?.h.map((o) => ({ ...o })),
    asg = Array(nq).fill(-1)
  let step = 0,
    dur = false,
    tam = true
  const uygun = (q) => {
    const o = []
    for (let k = 0; k < K.length; k++) {
      if (!cap[k] || (sabit && sabit[0] === q && sabit[1] !== k) || (h && !(h[k][harf.key[q]] > 0))) continue
      let ok = true
      for (let s = 0; s < M.length && ok; s++) {
        const a = d[s][k] - (M[s][q] === '+'),
          b = y[s][k] - (M[s][q] === '-')
        if (a < 0 || b < 0 || a + b > cap[k] - 1) ok = false
      }
      if (ok) o.push(k)
    }
    return o
  }
  const koy = (q, k, x) => {
    asg[q] = x > 0 ? k : -1
    cap[k] -= x
    if (h) h[k][harf.key[q]] -= x
    for (let s = 0; s < M.length; s++) {
      if (M[s][q] === '+') d[s][k] -= x
      if (M[s][q] === '-') y[s][k] -= x
    }
  }
  const go = () => {
    if (dur) return
    if (++step > KZ_MAX_STEP) {
      tam = false
      dur = true
      return
    }
    let q = -1,
      sec = null
    for (let i = 0; i < nq; i++) {
      if (asg[i] >= 0) continue
      const c = uygun(i)
      if (!c.length) return
      if (!sec || c.length < sec.length) {
        q = i
        sec = c
      }
      if (sec.length === 1) break
    }
    if (q < 0) {
      if (gor([...asg])) dur = true
      return
    }
    for (const k of sec) {
      koy(q, k, 1)
      go()
      koy(q, k, -1)
      if (dur) return
    }
  }
  go()
  return tam
}
/** Bütün tutarlı atamalar; sınır aşılırsa null. */
function kazanimHepsi(K, M, T, harf = null) {
  const out = []
  const tam = kazanimGez(K, M, T, (a) => out.push(a) > KZ_MAX_SOL, { harf })
  return tam && out.length <= KZ_MAX_SOL ? out : null
}
/** Soru başına kesin kazanım ya da null (belirsiz). Veri hiç tutmuyorsa null. */
export function kazanimCoz(K, M, T) {
  const nq = M[0]?.length ?? 0
  if (!nq || K.reduce((a, k) => a + k.s, 0) !== nq) return null
  let ilk = null
  kazanimGez(K, M, T, (a) => ((ilk = a), true))
  if (!ilk) return null
  // Başka bir kazanımla da tutarlı çözüm varsa (ya da arama bitmediyse) soru belirsizdir
  return ilk.map((k0, q) => {
    for (let k = 0; k < K.length; k++) {
      if (k === k0) continue
      let var_ = false
      const tam = kazanimGez(K, M, T, () => (var_ = true), { sabit: [q, k] })
      if (var_ || !tam) return null
    }
    return k0
  })
}
const kzHarf = (g, a) =>
  g.K.map((_, k) => {
    const o = {}
    a.forEach((x, q) => x === k && (o[g.key[q]] = (o[g.key[q]] ?? 0) + 1))
    return o
  })
const kzImza = (o) => Object.keys(o).sort().map((k) => k + o[k]).join('')
const kzOrtak = (l) => (l.length ? l[0].map((k, q) => (l.every((a) => a[q] === k) ? k : null)) : null)
const kzSirali = (a) => {
  const gor = [...new Set(a)]
  return gor.every((k, i) => k === i)
}
/**
 * Bütün dersler ve kitapçıklar birlikte. gruplar: [{ ders, kit, K, M, T, key, fix }] (fix = kazanimCoz sonucu); fix yerinde tamamlanır.
 * 1) Kitapçıklar aynı soruların sırası değişmiş hâliyse bir kazanımın sorularının cevap harfleri iki kitapçıkta aynıdır.
 * 2) Kazanım tablosu bir kitapçıkta soruların geliş sırasıyla basılmış olabilir.
 * İkisi de varsayılmaz: aynı sınavın kendiliğinden kesin çözülen kazanımlarında hiç aykırılık yoksa ve yeterli örnek varsa kullanılır.
 */
export function kitapcikBirlikteCoz(gruplar) {
  const dersler = [...new Set(gruplar.map((g) => g.ders))]
  const ayniK = (a, b) => a.K.length === b.K.length && a.K.every((k, i) => k.text === b.K[i].text && k.s === b.K[i].s)
  const ciftler = []
  let uyan = 0,
    aykiri = 0
  for (const ders of dersler) {
    const [a, b, ...cok] = gruplar.filter((g) => g.ders === ders)
    if (!a || !b || cok.length || !a.fix || !b.fix || !ayniK(a, b)) continue
    if ([...a.key].sort().join() !== [...b.key].sort().join()) {
      aykiri++
      continue
    }
    a.K.forEach((k, i) => {
      if ([a, b].some((g) => g.fix.filter((x) => x === i).length !== k.s)) return
      if (kzImza(kzHarf(a, a.fix)[i]) === kzImza(kzHarf(b, b.fix)[i])) uyan++
      else aykiri++
    })
    ciftler.push([a, b])
  }
  if (aykiri || uyan < 10) return false
  // Harf dağılımı iki kitapçıkta da mümkün olan çözümler. sira: o kitapçıkta tablo soru sırasıyla
  const birlikte = (a, b, sira) => {
    let sa = kazanimHepsi(a.K, a.M, a.T)
    if (!sa) return false
    if (sira) sa = sa.filter(kzSirali)
    const gA = [],
      gB = [],
      bak = new Map()
    for (const x of sa) {
      const h = kzHarf(a, x),
        im = h.map(kzImza).join('|')
      if (!bak.has(im)) {
        const sb = kazanimHepsi(b.K, b.M, b.T, { key: b.key, h })
        if (!sb) return false
        bak.set(im, sb)
        gB.push(...sb)
      }
      if (bak.get(im).length) gA.push(x)
    }
    if (!gA.length) return false
    a.fix = kzOrtak(gA)
    b.fix = kzOrtak(gB)
    return true
  }
  const eksik = (g) => g.fix.some((x) => x === null)
  for (const [a, b] of ciftler) if (eksik(a) || eksik(b)) birlikte(a, b, false) || birlikte(b, a, false)
  for (const kit of new Set(gruplar.map((g) => g.kit))) {
    const tam = gruplar.filter((g) => g.kit === kit && g.fix && !eksik(g) && g.K.length >= 4)
    if (tam.length < 3 || !tam.every((g) => kzSirali(g.fix))) continue
    for (const [a, b] of ciftler) {
      if (!eksik(a) && !eksik(b)) continue
      if (a.kit === kit) birlikte(a, b, true)
      else if (b.kit === kit) birlikte(b, a, true)
    }
  }
  return true
}
function daKazanimBagla(recs, pages, det) {
  const byPage = new Map(pages.map((p) => [p.n, p]))
  const panels = new Map(recs.map((r) => [r, daPanel(byPage.get(r.page))]))
  const labels = recs[0]?.sections.map((s) => s.label) ?? []
  const qs = (r, lab) => r.items.filter((q) => q.section === lab).sort((a, b) => a.q - b.q)
  const gruplar = []
  let toplam = 0
  labels.forEach((lab, si) => {
    const kitap = (r) => r.items.find((q) => q.section === lab)?.booklet ?? null
    for (const kit of new Set(recs.map(kitap))) {
      const rs = recs.filter((r) => r.sections[si]?.label === lab && kitap(r) === kit)
      const T = rs.map((r) => panels.get(r)?.[si] ?? null)
      const K = T[0]
      toplam += rs.length ? qs(rs[0], lab).length : 0
      // Bütün öğrencilerde aynı kazanım listesi (metin + soru sayısı) ve bütün sorular okunmuş olmalı
      if (!K || !K.length || T.some((t) => !t || t.length !== K.length || t.some((x, j) => x.text !== K[j].text || x.s !== K[j].s))) continue
      if (rs.some((r) => qs(r, lab).length !== r.sections[si].n)) continue
      const M = rs.map((r) => qs(r, lab).map((q) => q.mark))
      gruplar.push({ ders: lab, kit, rs, si, K, M, T, key: qs(rs[0], lab).map((q) => q.key ?? '-'), fix: kazanimCoz(K, M, T) })
    }
  })
  const birlikte = kitapcikBirlikteCoz(gruplar)
  let bagli = 0
  for (const g of gruplar) {
    g.fix ??= g.key.map(() => null)
    bagli += g.fix.filter((x) => x !== null).length
    g.rs.forEach((r, s) => {
      qs(r, g.ders).forEach((q, i) => {
        if (g.fix[i] !== null) q.rawText = g.K[g.fix[i]].text
      })
      if (g.fix.every((x) => x !== null)) return
      // Hangi soru olduğu belirsiz kalan kazanımın öğrencideki D/Y/B'si karnede yazılıdır: ders tablosu konu özeti olarak taşınır.
      // `soru`: o satırın soru düzeyinde bağlanan kısmı (iki kez sayılmaması için; bkz. genelVeriSeti kalanKonular)
      const say = (k, m) => g.fix.filter((x, q) => x === k && g.M[s][q] === m).length
      const satir = g.K.map((x, k) => {
        const t = g.T[s][k],
          n = g.fix.filter((z) => z === k).length,
          d = say(k, '+'),
          y = say(k, '-')
        return { section: g.ders, title: x.text, n: x.s, d: t.d, y: t.y, b: x.s - t.d - t.y, soru: { n, d, y, b: n - d - y } }
      })
      const sec = r.sections[g.si]
      if (new Set(satir.map((x) => x.title)).size === satir.length && ['n', 'd', 'y', 'b'].every((k) => konuTopla(satir, k) === sec[k])) r.topics = [...(r.topics ?? []), ...satir]
    })
  }
  if (toplam)
    det.evidence.push(
      `kazanımlar soru düzeyine öğrenci sonuçlarından bağlandı: ${bagli}/${toplam} soru kesin (belirsiz olan bağlanmadı${birlikte ? '; kitapçıklar birlikte çözüldü' : ''})`,
    )
}

function daScore(p) {
  const t = p.lines.find((l) => l.t === 'Türü')
  if (!t) return null
  const v = p.lines.filter((l) => l.y > t.y + 8 && l.y < t.y + 24 && /^\d{2,3}[,.]\d+$/.test(l.t)).sort((a, b) => a.x - b.x)[0]
  return v ? num(v.t) : null
}
function daItems(p, secs) {
  const sn = p.lines.find((l) => l.t === 'Soru No')
  if (!sn) return []
  const mid = (c) => (c.y0 + c.y1) / 2
  // Soru sütunları: "Soru No" satırındaki ardışık rakamlar (sağdaki kazanım tablosunun sayıları aynı hizada olabilir: aralık büyüyünce durulur)
  const all = p.cs.filter((c) => /\d/.test(c.c) && Math.abs(mid(c) - (sn.y + 4)) < 4 && c.x0 > sn.x + 40).sort((a, b) => a.x0 - b.x0)
  const cols = all.slice(0, 1)
  for (const c of all.slice(1)) {
    const gap = c.x0 - cols.at(-1).x0
    if (cols.length > 1 && gap > (cols[1].x0 - cols[0].x0) * 1.8) break
    cols.push(c)
  }
  if (cols.length < 2) return []
  const w = (cols.at(-1).x0 - cols[0].x0) / (cols.length - 1),
    x0 = cols[0].x0 - w / 2,
    x1 = cols.at(-1).x0 + w / 2 + w * 20 // en uzun ders (ör. 40 soru) satırı da sığar; sağ panel kendi hizasından ayrılır
  const keys = p.lines.filter((l) => /^Cevap Anh/.test(l.t)).sort((a, b) => a.y - b.y)
  // Sağdaki "DERSLERE GÖRE ANALİZ" paneli: başlığının bulunduğu sütundan (en soldaki satır başı) itibaren dışarıda kalır
  const an = p.lines.find((l) => /DERSLERE GÖRE ANALİZ/.test(l.t))
  const panel = an ? Math.min(...p.lines.filter((l) => l.x > cols.at(-1).x0 + w && l.y > an.y && l.y < an.y + 30).map((l) => l.x), an.x) - 2 : Infinity
  const rowChars = (y, re = /[A-Za-z]/) => p.cs.filter((c) => Math.abs(mid(c) - (y + 4)) < 4 && c.x0 >= x0 && c.x0 < Math.min(x1, panel) && re.test(c.c)).sort((a, b) => a.x0 - b.x0)
  const items = []
  // Cevap bölümünde dersler tablodaki sırayla gelir: i. ders = i. "Cevap Anh." satırı; öğrenci cevabı hemen üstündeki satır
  secs.forEach((s, i) => {
    const k = keys[i]
    if (!k) return
    const ansLine = p.lines.filter((l) => l.y < k.y - 4 && l.y > k.y - 20 && l.x < x0).sort((a, b) => b.y - a.y)[0]
    const key = rowChars(k.y),
      ans = ansLine ? rowChars(ansLine.y, /[A-Za-z*]/) : [] // "*": birden çok şık işaretli (yanlış sayılır)
    if (key.length !== s.n) return // sayı tutmazsa soru düzeyi bağlanmaz (check ITEM_COVERAGE uyarır)
    const bk = p.lines.find((l) => Math.abs(l.y - k.y) < 3 && l.x > k.x + 30 && l.x < x0 && /^[A-D]$/.test(l.t))
    key.forEach((kc, q) => {
      // En yakın karakter: ders adı cevap satırına yapışık basılabilir ("SOSYAL BİLGİLERbBDA…")
      const a = ans.filter((c) => Math.abs(c.x0 - kc.x0) < w / 2).sort((u, v) => Math.abs(u.x0 - kc.x0) - Math.abs(v.x0 - kc.x0))[0]
      const K = kc.c.toUpperCase(),
        cancelled = !/^[A-E]$/.test(K)
      items.push({
        label: s.label,
        section: s.label,
        booklet: bk ? bk.t : null,
        q: q + 1,
        testQ: q + 1,
        key: cancelled ? null : K,
        answer: a && a.c !== '*' ? a.c.toUpperCase() : null,
        mark: cancelled ? '+' : !a ? null : a.c === '*' ? '-' : a.c === a.c.toUpperCase() ? '+' : '-',
        rawCode: null,
        rawText: null,
      })
    })
  })
  return items
}

// ---------------------------------------------------------------- Paraf sonuç belgesi (lise; TYT düzeni)
// Öğrenci başına iki sayfa: sonuç (ders tablosu + test başına soru no / cevap / "Cevap Anahtarı" satırları) ve konu tablosu
// (test → ders → konu satırı: S, D, Y, B%). Konu satırında soru numarası yoktur. Cevap anahtarında "K" iptal sorudur;
// işareti karnedeki gibi büyük/küçük harften okunur (boş bırakılan iptal soru doğru sayılmaz).
const PR_DERS = [
  // tablo adı, bölüm adı, test, testteki ilk soru
  ['Türkçe', 'Türkçe', 'TYT Türkçe', 0],
  ['Tarih-1', 'Tarih', 'TYT Sosyal', 0],
  ['Coğrafya-1', 'Coğrafya', 'TYT Sosyal', 5],
  ['Felsefe', 'Felsefe', 'TYT Sosyal', 10],
  ['Din Kül. ve Ahl. Bil.', 'Din Kültürü', 'TYT Sosyal', 15],
  ['TYT Matematik', 'Matematik', 'TYT Matematik', 0],
  ['Fizik', 'Fizik', 'TYT Fen', 0],
  ['Kimya', 'Kimya', 'TYT Fen', 7],
  ['Biyoloji', 'Biyoloji', 'TYT Fen', 14],
]
// Konu tablosundaki ders → bölüm ve bölümdeki soru aralığı (Matematik testi: Matematik-1 + Geometri)
const PR_KONU_DERS = {
  Türkçe: ['Türkçe', 0],
  'Tarih-1': ['Tarih', 0],
  'Coğrafya-1': ['Coğrafya', 0],
  Felsefe: ['Felsefe', 0],
  'Din Kül. ve Ahl. Bil.': ['Din Kültürü', 0],
  'Matematik-1': ['Matematik', 0],
  Geometri: ['Matematik', 30],
  Fizik: ['Fizik', 0],
  Kimya: ['Kimya', 0],
  Biyoloji: ['Biyoloji', 0],
}
const prBaslik = (p) => p.lines.some((l) => l.t === 'Öğr.No') && p.lines.some((l) => l.t === 'Öğrenci')
export const prSonuc = (p) => prBaslik(p) && p.lines.some((l) => l.t === 'Ders / Test') && p.lines.some((l) => l.t === 'Cevap Anahtarı')
const prKonu = (p) => prBaslik(p) && !prSonuc(p) && p.lines.some((l) => l.t === 'B%')
const prSatir = (p, y, h = 3) => p.lines.filter((l) => Math.abs(l.y - y) < h).sort((a, b) => a.x - b.x)
export function prHeader(p) {
  const L = (t) => p.lines.find((l) => l.t === t && l.y < 90)
  const o = L('Öğrenci'),
    sn = L('Sınıf'),
    no = L('Öğr.No')
  if (!o || !sn || !no) return null
  const row = prSatir(p, o.y),
    at = (a, b) => clean(row.filter((l) => l.x > a && l.x < b).map((l) => l.t).join(' ')) || null
  const cls = at(sn.x, no.x)?.replace(/\s+/g, '') ?? null,
    m = cls?.match(/^(\d{1,2})[-/.]?([A-ZÇĞİÖŞÜ]{1,2})?$/i),
    n = at(no.x, Infinity)
  const t = p.lines.filter((l) => l.y < o.y - 5).sort((a, b) => b.y - a.y)[0]
  return {
    title: t ? clean(t.t) : null,
    name: at(o.x, sn.x),
    number: n && /^\d+$/.test(n) && +n > 0 ? String(+n) : null,
    class: m ? (m[2] ? `${m[1]}/${m[2].toLocaleUpperCase('tr')}` : m[1]) : cls,
    classGrade: m ? +m[1] : null,
  }
}
function prSections(p) {
  const bas = p.lines.find((l) => l.t === 'Ders / Test'),
    secs = []
  for (const [ad, label] of PR_DERS) {
    const r = p.lines.find((l) => l.t === ad && l.x < 60 && l.y > bas.y && prSatir(p, l.y).length >= 6)
    if (!r) continue // öğrenci o teste girmemiş: satır basılmaz
    const [n, d, y, net] = prSatir(p, r.y).slice(1, 5).map((l) => num(l.t))
    if ([n, d, y, net].some((v) => v === null)) continue
    secs.push({ label, n, d, y, b: n - d - y, net })
  }
  return secs
}
export function prScore(p) {
  const pt = p.lines.find((l) => l.t === 'Puan Türü'),
    r = pt && p.lines.filter((l) => l.x < 60 && l.y > pt.y + 8 && l.y < pt.y + 40).sort((a, b) => a.y - b.y)[0]
  const v = r && prSatir(p, r.y)[1]
  return v ? num(v.t) : null
}
function prItems(p, secs) {
  const items = []
  const mid = (l) => {
    const z = p.cs.filter((c) => Math.abs(c.y0 - l.y) < 2 && c.x0 >= l.x - 0.6 && c.x0 < l.x + 14)
    return z.length ? (z[0].x0 + z[z.length > 1 && l.t.length > 1 ? Math.min(z.length, l.t.length) - 1 : 0].x1) / 2 : l.x + 3
  }
  for (const key of p.lines.filter((l) => l.t === 'Cevap Anahtarı')) {
    const ad = p.lines.filter((l) => l.x < 60 && l.y < key.y - 5 && l.y > key.y - 18)[0]
    if (!ad) continue
    const nolar = p.lines.filter((l) => l.y < ad.y - 6 && l.y > ad.y - 18 && l.x > 90 && /^\d{1,2}$/.test(l.t)).sort((a, b) => a.x - b.x)
    if (!nolar.length || nolar.some((l, i) => +l.t !== i + 1)) continue
    const cx = nolar.map(mid),
      kit = prSatir(p, key.y).find((l) => l.x > key.x + 20 && l.x < cx[0] - 6 && /^[A-D]$/.test(l.t))?.t ?? null
    const dizi = (y) => {
      const out = cx.map(() => null)
      for (const l of prSatir(p, y).filter((l) => l.x > cx[0] - 6)) {
        const c = mid(l),
          i = cx.reduce((k, x, j) => (Math.abs(x - c) < Math.abs(cx[k] - c) ? j : k), 0)
        if (l.t.length !== 1 || Math.abs(cx[i] - c) > 4 || out[i]) return null // sütuna oturmayan harf: test soru düzeyinde okunmaz
        out[i] = l.t
      }
      return out
    }
    const K = dizi(key.y),
      A = dizi(ad.y)
    if (!K || !A || K.some((k) => !k)) continue
    for (const [, label, test, ilk] of PR_DERS) {
      const s = secs.find((x) => x.label === label)
      if (test !== ad.t || !s) continue
      for (let i = 0; i < s.n; i++) {
        const k = K[ilk + i],
          a = A[ilk + i]
        if (!k) break
        items.push({
          label,
          booklet: kit,
          q: i + 1,
          testQ: ilk + i + 1,
          key: /^[A-E]$/.test(k) ? k : null,
          answer: a ? a.toUpperCase() : null,
          mark: !a ? null : a === a.toUpperCase() ? '+' : '-',
          rawCode: null,
          rawText: null,
        })
      }
    }
  }
  return items
}
/** Konu sayfası → ders başına satırlar: { ders: [{ text, s, d, y }] } */
export function prKonular(p) {
  const out = {}
  const bas = p.lines.filter((l) => l.t === 'B%')
  const orta = Math.min(...bas.filter((l) => l.x > 400).map((l) => l.x), 600) / 2 + 10
  for (const sol of [true, false]) {
    let ders = null
    const taraf = p.lines.filter((l) => l.y > 75 && l.x < orta === sol).sort((a, b) => a.y - b.y || a.x - b.x)
    for (const l of taraf) {
      const row = taraf.filter((z) => Math.abs(z.y - l.y) < 2).sort((a, b) => a.x - b.x)
      if (row[0] !== l) continue
      if (row.at(-1).t === 'B%') {
        ders = l.t
        out[ders] = []
        continue
      }
      const v = row.slice(1).flatMap((z) => z.t.split(' ').map(num)) // yakın basılan sayılar tek satır okunabilir ("10 9")
      if (ders && v.length === 4 && v.every((x) => x !== null)) out[ders].push({ text: konuYazi(l.t), s: v[0], d: v[1], y: v[2] })
    }
  }
  return out
}
/** Tamamı büyük harfli konu adını okunur yazıma çevirir (harf dışında hiçbir şey değişmez). */
export function konuYazi(t) {
  const s = clean(t).replace(/[’‘]/g, "'")
  if (s !== s.toLocaleUpperCase('tr') || !/\p{L}{3}/u.test(s)) return s
  return s
    .toLocaleLowerCase('tr')
    .replace(/(^|[^\p{L}'])(\p{L}+)/gu, (m, o, w) => (o && /^(ve|ile|ya|da|de)$/.test(w) ? m : o + w[0].toLocaleUpperCase('tr') + w.slice(1)))
}

// Soru → konu çözücü. Değişken: "kitapçık g'de q. soru k. satırdandır". Kısıtlar: satırın soru sayısı, her öğrencide satırın
// D/Y'si, kitapçıklarda satırın cevap harfleri (aynı sorular, sırası farklı) ve tablonun basıldığı kitapçıkta ilk görülme sırası.
const PR_ADIM = 60000
export function konuTablosuCoz(gruplar, { harf = false, sira = -1 } = {}) {
  const nk = gruplar[0].K.length
  const bas = [] // grup → ilk değişken
  let nv = 0
  for (const g of gruplar) {
    bas.push(nv)
    nv += g.key.length * nk
  }
  const no = (g, q, k) => bas[g] + q * nk + k
  const esit = [] // { v, c }: toplam = c
  const cift = [] // { a, b }: iki kitapçıkta toplamlar eşit
  gruplar.forEach((g, gi) => {
    g.key.forEach((_, q) => esit.push({ v: g.K.map((_, k) => no(gi, q, k)), c: 1 }))
    g.K.forEach((x, k) => {
      esit.push({ v: g.key.map((_, q) => no(gi, q, k)), c: x.s })
      g.M.forEach((m, s) => {
        for (const [i, c] of [['+', g.T[s][k].d], ['-', g.T[s][k].y]]) esit.push({ v: m.flatMap((z, q) => (z === i ? [no(gi, q, k)] : [])), c })
      })
    })
  })
  if (harf)
    for (const h of new Set(gruplar[0].key))
      for (let k = 0; k < nk; k++) cift.push([0, 1].map((gi) => gruplar[gi].key.flatMap((z, q) => (z === h ? [no(gi, q, k)] : []))))
  const deg = new Int8Array(nv).fill(-1),
    iz = []
  const kisit = Array.from({ length: nv }, () => [])
  esit.forEach((e, i) => e.v.forEach((v) => kisit[v].push(i)))
  cift.forEach((c, i) => c.forEach((t) => t.forEach((v) => kisit[v].push(esit.length + i))))
  let adim = 0
  const kuyruk = new Set()
  const koy = (v, x) => {
    if (deg[v] === x) return true
    if (deg[v] !== -1) return false
    deg[v] = x
    iz.push(v)
    for (const i of kisit[v]) kuyruk.add(i)
    return true
  }
  const say = (t) => {
    let bir = 0,
      bos = 0
    for (const v of t) deg[v] === 1 ? bir++ : deg[v] === -1 && bos++
    return [bir, bos]
  }
  const doldur = (t, x) => t.every((v) => deg[v] !== -1 || koy(v, x))
  const siraYay = () => {
    if (sira < 0) return true
    const n = gruplar[sira].key.length
    // k. satırın ilk sorusu, k-1. satırın olası ilk sorusundan sonradır
    let once = -1
    for (let k = 0; k < nk; k++) {
      let ilk = -1
      for (let q = 0; q < n; q++) {
        const v = no(sira, q, k)
        if (q <= once && deg[v] !== 0 && !koy(v, 0)) return false
        if (ilk < 0 && deg[v] !== 0) ilk = q
      }
      if (ilk < 0) return false
      once = ilk
    }
    // Kesinleşen ilk soru: önceki satırların en az bir sorusu ondan önce olmalı
    for (let k = 1; k < nk; k++) {
      const son = gruplar[sira].key.findIndex((_, q) => deg[no(sira, q, k)] === 1)
      if (son < 0) continue
      const aday = []
      for (let q = 0; q < son; q++) if (deg[no(sira, q, k - 1)] !== 0) aday.push(no(sira, q, k - 1))
      if (!aday.length || (aday.length === 1 && !koy(aday[0], 1))) return false
    }
    return true
  }
  const yay = () => {
    for (;;) {
      while (kuyruk.size) {
        const i = kuyruk.values().next().value
        kuyruk.delete(i)
        if (i < esit.length) {
          const { v, c } = esit[i],
            [bir, bos] = say(v)
          if (bir > c || bir + bos < c) return false
          if (bos && bir === c && !doldur(v, 0)) return false
          if (bos && bir + bos === c && !doldur(v, 1)) return false
        } else {
          const [a, b] = cift[i - esit.length],
            [a1, a0] = say(a),
            [b1, b0] = say(b)
          if (a1 > b1 + b0 || b1 > a1 + a0) return false
          if (a0 && a1 === b1 + b0 && !doldur(a, 0)) return false
          if (b0 && b1 === a1 + a0 && !doldur(b, 0)) return false
          if (a0 && a1 + a0 === b1 && !doldur(a, 1)) return false
          if (b0 && b1 + b0 === a1 && !doldur(b, 1)) return false
        }
      }
      const once = iz.length
      if (!siraYay()) return false
      if (iz.length === once && !kuyruk.size) return true
    }
  }
  const geri = (n) => {
    while (iz.length > n) deg[iz.pop()] = -1
    kuyruk.clear()
  }
  const ara = () => {
    if (++adim > PR_ADIM) return null
    let sec = null
    gruplar.forEach((g, gi) =>
      g.key.forEach((_, q) => {
        const o = g.K.flatMap((_, k) => (deg[no(gi, q, k)] === -1 ? [no(gi, q, k)] : []))
        if (o.length && (!sec || o.length < sec.length)) sec = o
      }),
    )
    if (!sec) return true
    for (const v of sec) {
      const n = iz.length
      const r = koy(v, 1) && yay() ? ara() : false
      if (r !== false) return r // çözüm ya da adım sınırı
      geri(n)
    }
    return false
  }
  esit.forEach((_, i) => kuyruk.add(i))
  cift.forEach((_, i) => kuyruk.add(esit.length + i))
  if (!yay()) return null
  const kok = iz.length
  const oku = () => gruplar.map((g, gi) => g.key.map((_, q) => g.K.findIndex((_, k) => deg[no(gi, q, k)] === 1)))
  const cozumler = []
  if (ara() !== true) return null
  cozumler.push(oku())
  geri(kok)
  // Her soru için bulunan çözümlerdekinden farklı ADLI bir satır da tutarlıysa soru belirsizdir
  const kesin = gruplar.map((g) => g.key.map(() => true))
  gruplar.forEach((g, gi) =>
    g.key.forEach((_, q) => {
      const ad = g.K[cozumler[0][gi][q]].text
      if (cozumler.some((c) => g.K[c[gi][q]].text !== ad)) return void (kesin[gi][q] = false)
      for (let k = 0; k < nk; k++) {
        if (g.K[k].text === ad || deg[no(gi, q, k)] === 0) continue
        adim = 0
        const n = iz.length
        const r = koy(no(gi, q, k), 1) && yay() ? ara() : false
        if (r === true) cozumler.push(oku())
        geri(n)
        if (r !== false) return void (kesin[gi][q] = false)
      }
    }),
  )
  return { cozumler, kesin }
}
const prSirali = (a) => [...new Set(a)].every((k, i) => k === i)
function prKonuBagla(recs, pages, det) {
  const byPage = new Map(pages.map((p) => [p.n, p])),
    konu = new Map(recs.map((r) => [r, r.pages[1] ? prKonular(byPage.get(r.pages[1])) : {}]))
  const qs = (r, label, ilk, n) =>
    r.items.filter((q) => q.section === label && q.q > ilk && q.q <= ilk + n).sort((a, b) => a.q - b.q)
  const kitler = [...new Set(recs.flatMap((r) => r.items.map((q) => q.booklet)))].sort()
  const dersler = []
  let toplam = 0
  for (const [ders, [label, ilk]] of Object.entries(PR_KONU_DERS)) {
    const gr = []
    for (const kit of kitler) {
      const rs = recs.filter((r) => konu.get(r)[ders]?.length && r.items.some((q) => q.section === label && q.booklet === kit))
      if (!rs.length) continue
      const T = rs.map((r) => konu.get(r)[ders]),
        K = T[0],
        n = K.reduce((a, k) => a + k.s, 0),
        Q = rs.map((r) => qs(r, label, ilk, n))
      toplam += n
      // Konu listesi bütün öğrencilerde aynı, sorular tam ve toplam D/Y cevaplarla aynı olmalı
      if (T.some((t) => t.length !== K.length || t.some((x, j) => x.text !== K[j].text || x.s !== K[j].s)) || Q.some((q) => q.length !== n)) continue
      if (T.some((t, i) => ['d', 'y'].some((a) => t.reduce((z, x) => z + x[a], 0) !== Q[i].filter((q) => q.mark === (a === 'd' ? '+' : '-')).length))) continue
      gr.push({ kit, K, T, Q, M: Q.map((q) => q.map((x) => x.mark)), key: Q[0].map((x) => x.key ?? '-') })
    }
    if (gr.length) dersler.push(gr)
  }
  // Hiçbir varsayım olmadan kesin çözülen dersler: tablo hangi kitapçığın soru sırasıyla basılmış, kitapçıklar aynı sorular mı
  const yalin = dersler.map((gr) => gr.map((g) => konuTablosuCoz([g])))
  const tam = (c) => c && c.kesin[0].every(Boolean) && c.cozumler.length === 1
  const siraKit = kitler.filter((kit) => {
    const l = dersler.flatMap((gr, i) => gr.flatMap((g, j) => (g.kit === kit && g.K.length >= 3 && tam(yalin[i][j]) ? [prSirali(yalin[i][j].cozumler[0][0])] : [])))
    return l.length >= 3 && l.every(Boolean)
  })
  let uyan = 0,
    aykiri = 0
  dersler.forEach((gr, i) => {
    if (gr.length !== 2 || !yalin[i].every(tam)) return
    const im = yalin[i].map((c, j) => gr[0].K.map((_, k) => gr[j].key.filter((_, q) => c.cozumler[0][0][q] === k).sort().join('')))
    im[0].forEach((x, k) => (x === im[1][k] ? uyan++ : aykiri++))
  })
  const harf = kitler.length === 2 && uyan >= 8 && !aykiri
  let bagli = 0,
    enYakin = 0
  dersler.forEach((gr, i) => {
    const siraNo = siraKit.length === 1 ? gr.findIndex((g) => g.kit === siraKit[0]) : -1
    const ayni = gr.length === 2 && [...gr[0].key].sort().join() === [...gr[1].key].sort().join() && gr[0].K.every((k, j) => k.text === gr[1].K[j]?.text && k.s === gr[1].K[j].s)
    const c = harf && ayni ? (konuTablosuCoz(gr, { harf: true, sira: siraNo }) ?? konuTablosuCoz(gr, { harf: true })) : null
    const son = c ? gr.map((_, j) => ({ cozumler: c.cozumler.map((x) => x[j]), kesin: c.kesin[j], ilk: c })) : yalin[i].map((y) => y && { cozumler: y.cozumler.map((x) => x[0]), kesin: y.kesin[0] })
    // Belirsiz kalan sorularda bütün çözümler her öğrencinin konu D/Y'sini aynı verir (kısıt bu); soru no ↔ konu adı için
    // iki kitapçıkta soruların yerinin en az değiştiği çözüm seçilir.
    let en = 0
    if (c && c.cozumler.length > 1) {
      const bedel = (x) => {
        let t = 0
        gr[0].K.forEach((_, k) => {
          for (const h of new Set(gr[0].key)) {
            const [a, b] = [0, 1].map((j) => gr[j].key.flatMap((z, q) => (z === h && x[j][q] === k ? [q] : [])))
            a.forEach((q, z) => (t += Math.abs(q - b[z])))
          }
        })
        return t
      }
      const bs = c.cozumler.map(bedel)
      en = bs.indexOf(Math.min(...bs))
    }
    gr.forEach((g, j) => {
      const z = son[j]
      if (!z) return
      const a = z.cozumler[c ? en : 0]
      bagli += z.kesin.filter(Boolean).length
      enYakin += z.kesin.filter((x) => !x).length
      g.Q.forEach((q) => q.forEach((x, n) => (x.rawText = g.K[a[n]].text)))
    })
  })
  if (toplam)
    det.evidence.push(
      `konular soru düzeyine öğrenci sonuçlarından bağlandı: ${bagli}/${toplam} soru kesin${enYakin ? `; ${enYakin} soruda konu adı en yakın sıraya göre (öğrencilerin konu D/Y sayıları karneyle aynı)` : ''}`,
    )
}

// ---------------------------------------------------------------- Akbim ODS sonuç belgesi (yazılım biçimi; yayından bağımsız)
// Öğrenci başına tek sayfa: üstte MEB KODU | ŞUBE | SOYADI - ADI | SINAV ADI, ders tablosu (SORU SAYISI, DOĞRU CEVAP, YANLIŞ CEVAP,
// NET SAYISI…), PUANI, ders başına "X CEV. ANAH." ve "ÖĞRENCİ CEVABI" satırları (büyük harf doğru, küçük harf yanlış, boşluk boş).
// TÖDER ve Sinan Kuzucu gibi farklı yayınların karneleri bu düzende basılır (kurumun optik okuma yazılımı).
const AKBIM_LABEL = [
  [/^TÜRKÇE/, 'TÜRKÇE'],
  [/^MATEMAT/, 'MATEMATİK'],
  [/^DİN/, 'DİN KÜLTÜRÜ'],
  [/^FEN/, 'FEN BİLİMLERİ'],
  [/^(SOS|T\.?C\.?|İNKILAP)/, 'SOS'],
  [/^(YAB|İNGİLİZCE|INGILIZCE)/, 'YAB'],
]
const ENGLISH_TOPICS = /ADVENTURES|CHORES|TEEN ?LIFE|ON THE PHONE|KITCHEN|COOKING|TOURIS|INTERNET|FRIENDSH|SCIENCE|ACCEPTING|REFUSING|CHART|NATURAL FORCES/i
const akbimPage = (p) => /SINAV SONUÇ BELGESİ/.test(p.text) && /^SORU SAYISI$/m.test(p.text) && /^NET SAYISI$/m.test(p.text) && /^DERSLER$/m.test(p.text)
function akbimHeader(p) {
  const L = (t) => p.lines.find((l) => l.t === t)
  const labs = ['MEB KODU', 'ŞUBE', 'SOYADI - ADI', 'SINAV ADI'].map((t) => ({ t, l: L(t) }))
  if (labs.some((x) => !x.l)) return null
  const y = labs[0].l.y,
    row = p.lines.filter((l) => l.y > y + 6 && l.y < y + 20)
  const cut = labs.slice(0, -1).map((x, i) => (x.l.x + labs[i + 1].l.x) / 2)
  const col = (x) => cut.filter((c) => x >= c).length
  const v = ['', '', '', '']
  for (const l of row.sort((a, b) => a.x - b.x)) v[col(l.x)] = (v[col(l.x)] + ' ' + l.t).trim()
  const cls = v[1].replace(/\s+/g, '').replace(/\/$/, '') || null
  const g = cls?.match(/^(\d{1,2})/)
  return { title: v[3] || null, name: v[2] || null, class: cls ? v[1].replace(/\s*\/\s*$/, '').trim() : null, classGrade: g ? +g[1] : null }
}
function akbimSections(p, grade) {
  const d = p.lines.find((l) => l.t === 'DERSLER'),
    tc = p.lines.find((l) => /^TC VE ÖĞRENCİ/.test(l.t))
  if (!d) return { secs: [], english: false }
  const right = tc ? tc.x - 5 : 400
  // Ders başlıkları: DERSLER satırının ±9 birim bandı; iki satıra bölünmüş başlık ("SOSYAL" / "BİLGİLER") aynı sütunda birleşir
  const heads = []
  for (const l of p.lines.filter((l) => Math.abs(l.y - d.y) < 9 && l.x > d.x + 30 && l.x < right).sort((a, b) => a.y - b.y)) {
    const h = heads.find((z) => Math.abs(z.x - l.x) < 14)
    if (h) h.t += ' ' + l.t
    else heads.push({ x: l.x, t: l.t })
  }
  heads.sort((a, b) => a.x - b.x)
  const rowOf = (label) => {
    const r = p.lines.find((l) => l.t === label)
    return r ? p.lines.filter((l) => Math.abs(l.y - r.y) < 3 && l.x > d.x + 30 && l.x < right).sort((a, b) => a.x - b.x) : []
  }
  const R = { n: rowOf('SORU SAYISI'), d: rowOf('DOĞRU CEVAP'), y: rowOf('YANLIŞ CEVAP'), net: rowOf('NET SAYISI') }
  const at = (row, x) => {
    const c = row.filter((l) => Math.abs(l.x + 8 - x) < 22).sort((a, b) => Math.abs(a.x + 8 - x) - Math.abs(b.x + 8 - x))[0]
    return c ? num(c.t) : null
  }
  const english = ENGLISH_TOPICS.test(p.text)
  const secs = []
  for (const h of heads) {
    if (/^TOPLAM/.test(h.t)) continue
    // Ortaokul başlıkları kısaltmalı basılır ("SOS BİL", "YAB. DİL"): sınıfa göre yorumlanır. Lisede (TYT/AYT) "FEN BİLİMLERİ",
    // "SOSYAL BİLİMLER" toplu testlerdir: başlık olduğu gibi kalır, şablona eşleme kontrol ekranında yapılır (tahmin yok).
    const k = grade !== null && grade >= 9 ? null : AKBIM_LABEL.find(([re]) => re.test(h.t.toLocaleUpperCase('tr')))
    const label = !k
      ? clean(h.t)
      : k[1] === 'SOS'
        ? grade === 8
          ? 'T.C. İNKILAP TARİHİ'
          : 'SOSYAL BİLGİLER'
        : k[1] === 'YAB'
          ? english
            ? 'İNGİLİZCE'
            : 'YABANCI DİL'
          : k[1]
    const cx = h.x + 10
    const n = at(R.n, cx),
      dd = at(R.d, cx),
      yy = at(R.y, cx),
      net = at(R.net, cx)
    secs.push({ label, raw: clean(h.t), x: cx, n, d: dd, y: yy, b: n !== null && dd !== null && yy !== null ? n - dd - yy : null, net })
  }
  return { secs, english }
}
// Konu tablosu soru numarası içermez. Cevaplara yapay soru-konu eşlemesi yapılmaz.
function akbimHamTopics(p, secs) {
  const heads = p.lines.filter(l => l.t === 'KONU ADI').sort((a,b) => a.x-b.x)
  const topics = []
  let section = null
  for (const head of heads) {
    const cols = ['SS','D','Y','%'].map(t => p.lines.find(l => l.t === t && Math.abs(l.y-head.y)<2 && l.x>head.x))
    if (cols.some(c => !c)) continue
    const left = head.x - (cols[0].x-head.x) + 20
    const rows = p.lines.filter(l => l.y>head.y+3 && l.x>=left && l.x<cols[0].x-5).sort((a,b)=>a.y-b.y || a.x-b.x)
    for (const line of rows) {
      const sec = secs.find(s => nl(s.raw) === nl(line.t))
      if (sec) { section = sec.label; continue }
      if (!section) continue
      const values = cols.slice(0,3).map((col,i) => {
        const cell = p.lines.filter(l => Math.abs(l.y-line.y)<2 && l.x>=col.x-3 && l.x<cols[i+1].x-3)
        return cell.length === 1 && /^\d+$/.test(cell[0].t) ? +cell[0].t : null
      })
      if (values.some(v => v === null)) continue
      const [n,d,y] = values
      if (n<=0 || d+y>n) continue
      topics.push({section, title:clean(line.t), n,d,y,b:n-d-y})
    }
  }
  return topics
}
const konuTopla = (group, k) => group.reduce((sum, x) => sum + x[k], 0)
export function akbimTopics(p, secs) {
  const topics = akbimHamTopics(p, secs)
  // Eksik/yanlış sütun okuması o dersin tamamını dışarıda bırakır; netlere dokunmaz.
  return topics.filter(t => {
    const sec=secs.find(s=>s.label===t.section), group=topics.filter(x=>x.section===t.section)
    return new Set(group.map(x=>x.title)).size===group.length &&
      ['n','d','y','b'].every(k=>konuTopla(group,k)===sec?.[k])
  })
}
// Çift işaretlenen soru cevap satırında "*" basılır; karne onu ders sonucunda boş, konu tablosunda yanlış sayar. Bu yüzden
// ders toplamı tam 1 yanlış fazla çıkar. Yalnız bu durum (tek "*", fark tam 1) aday olur; başka tutarsızlık dışarıda kalır.
function akbimTekCiftIsaret(p, secs) {
  const ham = akbimHamTopics(p, secs), out = []
  for (const sec of secs) {
    const g = ham.filter((t) => t.section === sec.label)
    if (!g.length || new Set(g.map((t) => t.title)).size !== g.length) continue
    if (konuTopla(g, 'n') !== sec.n || konuTopla(g, 'd') !== sec.d || konuTopla(g, 'y') !== sec.y + 1) continue
    if (akbimYildiz(p, sec) === 1) out.push({ label: sec.label, topics: g })
  }
  return out
}
/** "*" sorusunun konusu, aynı cevap anahtarlı öğrencilerin konu sayılarıyla çelişmeyen TEK konuysa bulunur; değilse ders dışarıda
 *  kalır (tahmin yok). Yalnız konu tablosu düzelir (o konuda 1 yanlış → 1 boş); D/Y/B/net ve cevaplara dokunulmaz. */
export function akbimCiftIsaretCoz(recs, elenen) {
  const soru = (r, label) => r.items.filter((q) => q.section === label).sort((a, b) => a.q - b.q)
  const anahtar = (qs) => qs.map((q) => q.key ?? '?').join('')
  elenen.forEach((dersler, i) => {
    for (const { label, topics } of dersler) {
      const qs = soru(recs[i], label)
      if (qs.length !== konuTopla(topics, 'n')) continue
      const adlar = topics.map((t) => t.title)
      const satir = (r, ts) => ({ isaret: soru(r, label).map((q) => q.mark), d: ts.map((t) => t.d), y: ts.map((t) => t.y) })
      const digerleri = recs
        .filter((r, j) => j !== i && anahtar(soru(r, label)) === anahtar(qs))
        .map((r) => ({ r, ts: topics.map((t) => r.topics.find((x) => x.section === label && x.title === t.title && x.n === t.n)) }))
        .filter((x) => x.ts.every(Boolean) && x.r.topics.filter((t) => t.section === label).length === adlar.length)
        .map((x) => satir(x.r, x.ts))
      if (!digerleri.length) continue
      const uyan = []
      for (let k = 0; k < topics.length; k++) {
        if (!topics[k].y) continue
        const aday = topics.map((t, m) => (m === k ? { ...t, y: t.y - 1, b: t.b + 1 } : t))
        const sonuc = konuDagilimiVar(topics.map((t) => t.n), [satir(recs[i], aday), ...digerleri])
        if (sonuc !== false) uyan.push({ aday, kesin: sonuc === true })
      }
      if (uyan.length === 1 && uyan[0].kesin) recs[i].topics.push(...uyan[0].aday)
    }
  })
}
/** Soruların konulara, bütün satırların konu başına D/Y sayılarını sağlayan bir dağılımı var mı? null: sınır aşıldı, bilinmiyor. */
function konuDagilimiVar(n, satirlar) {
  const kalan = [...n], S = satirlar.map((s) => ({ isaret: s.isaret, d: [...s.d], y: [...s.y] }))
  const dolu = (q) => S.filter((s) => s.isaret[q]).length
  const sira = S[0].isaret.map((_, q) => q).sort((a, b) => dolu(b) - dolu(a))
  let adim = 0
  const git = (i) => {
    if (i === sira.length) return S.every((s) => s.d.every((v) => !v) && s.y.every((v) => !v))
    if (++adim > 200000) return null
    const q = sira[i]
    for (let k = 0; k < kalan.length; k++) {
      if (!kalan[k]) continue
      const al = (s, x) => { if (s.isaret[q] === '+') s.d[k] += x; else if (s.isaret[q] === '-') s.y[k] += x }
      kalan[k]--
      for (const s of S) al(s, -1)
      const r = S.every((s) => s.d[k] >= 0 && s.y[k] >= 0 && s.d[k] + s.y[k] <= kalan[k]) ? git(i + 1) : false
      kalan[k]++
      for (const s of S) al(s, 1)
      if (r !== false) return r
    }
    return false
  }
  return git(0)
}

/** Dersin öğrenci cevabı satırındaki "*" (çift işaretleme) sayısı */
function akbimYildiz(p, sec) {
  const satir = akbimCevapSatiri(p, sec)
  if (!satir) return 0
  return p.cs.filter((c) => c.c === '*' && Math.abs((c.y0 + c.y1) / 2 - (satir.st.y + 4)) < 7 && c.x0 >= satir.lab.x + 60 && c.x1 <= satir.lab.x + 280).length
}
function akbimCevapSatiri(p, sec) {
  for (const lab of p.lines.filter((l) => /ANAH\.?$|CEV\.$/.test(l.t))) {
    const raw = nl(lab.t.replace(/\s*CEV\.?(\s*ANAH\.?)?$/, ''))
    if (!raw || !(nl(sec.raw).startsWith(raw) || raw.startsWith(nl(sec.raw)))) continue
    const st = p.lines.filter((l) => l.t === 'ÖĞRENCİ CEVABI' && Math.abs(l.x - lab.x) < 6 && l.y > lab.y + 4).sort((a, b) => a.y - b.y)[0]
    if (st) return { lab, st }
  }
  return null
}
function akbimItems(p, secs) {
  const items = []
  const ys = p.lines.filter((l) => /CEV\.?$|CEV\. ANAH\.$|ANAH\.$/.test(l.t) || /CEV\. ANAH\./.test(l.t))
  const students = p.lines.filter((l) => l.t === 'ÖĞRENCİ CEVABI')
  for (const lab of ys) {
    const raw = lab.t
      .replace(/\s*CEV\.?\s*ANAH\.?$/, '')
      .replace(/\s*CEV\.$/, '')
      .trim()
    const sec = secs.find((s) => nl(s.raw).startsWith(nl(raw)) || nl(raw).startsWith(nl(s.raw)))
    if (!sec) continue
    const st = students.filter((l) => Math.abs(l.x - lab.x) < 6 && l.y > lab.y + 4).sort((a, b) => a.y - b.y)[0]
    if (!st) continue
    const x0 = lab.x + 60,
      x1 = lab.x + 280
    const rowChars = (y) =>
      p.cs.filter((c) => Math.abs((c.y0 + c.y1) / 2 - (y + 4)) < 4.5 && c.x0 >= x0 && c.x1 <= x1 && /[A-Za-zİ]/.test(c.c)).sort((a, b) => a.x0 - b.x0)
    const key = rowChars(lab.y),
      ans = rowChars(st.y)
    if (key.length !== sec.n) continue // sayı tutmazsa soru düzeyi bağlanmaz (check ITEM_COVERAGE uyarır)
    key.forEach((k, i) => {
      const a = ans.find((c) => Math.abs(c.x0 - k.x0) < 2.5)
      const kc = k.c.toUpperCase(),
        cancelled = !/^[A-E]$/.test(kc)
      // İptal edilen soru (anahtarda A–E dışı harf, ör. "T"): karne herkese doğru sayar
      const mark = cancelled ? '+' : !a ? null : a.c === a.c.toUpperCase() ? '+' : '-'
      items.push({
        label: sec.label,
        section: sec.label,
        booklet: null,
        q: i + 1,
        testQ: i + 1,
        key: cancelled ? null : kc,
        answer: a ? a.c.toUpperCase() : null,
        mark,
        rawCode: null,
        rawText: null,
      })
    })
  }
  return items
}

// Ortaokul KAZANIMLAR sayfası: 3 sütun; satır = Sr | kod+metin (93 birim) | DC | ÖC | +-. Başlık "TÜRKÇE(B)".
function ortaItems(p) {
  const heads = p.lines
    .filter((l) => /^(.+?)\s*\(([AB])\)$/.test(l.t) && !/^Sr\b/.test(l.t))
    .map((l) => {
      const [, lab, bk] = l.t.match(/^(.+?)\s*\(([AB])\)$/)
      return { x: l.x, y: l.y, label: clean(lab), booklet: bk }
    })
  const out = []
  for (const l of p.lines) {
    if (!/^\d{1,2}$/.test(l.t)) continue
    const txt = p.lines.find((z) => Math.abs(z.y - l.y) < 1.5 && z.x > l.x + 8 && z.x < l.x + 30)
    if (!txt) continue
    const x0 = txt.x,
      yc = lineMid(p, txt)
    // Üstünde başlık yoksa blok bir önceki sütundan sürüyordur (ör. Matematik 2. sütunun altında başlayıp 3. sütunun üstünde biter)
    const colXs = [...new Set(heads.map((h) => Math.round(h.x)))].sort((a, b) => a - b)
    // başlık metni satır metninden birkaç birim içeride başlayabilir (3. sütun: başlık 425, satır 419)
    let head = heads.filter((h) => Math.abs(h.x - x0) < 10 && h.y < l.y).sort((a, b) => b.y - a.y)[0]
    if (!head) {
      const ci = colXs.findIndex((cx) => Math.abs(cx - x0) < 10)
      if (ci > 0) head = heads.filter((h) => Math.abs(h.x - colXs[ci - 1]) < 10).sort((a, b) => b.y - a.y)[0]
    }
    if (!head) continue
    const body = band(p, x0, x0 + 93.3, yc),
      key = band(p, x0 + 93.3, x0 + 101, yc),
      ans = band(p, x0 + 108, x0 + 124, yc),
      mark = band(p, x0 + 128, x0 + 142, yc)
    const { code, text } = ortaKonu(body)
    out.push({ label: head.label, booklet: head.booklet, q: +l.t, key: cevapHarfi(key), answer: ans || null, mark: mark || null, rawCode: code, rawText: text })
  }
  return out
}
// Lise soru listesi: 2 sütun; satır = N | D | Ö | +- | kod+metin. Başlık "… Net: 9.50 TÜRK DİLİ(A)".
export function liseItems(pages) {
  // PDF içerik sırası tablo bloklarını korur. Konuma göre bütün sayfadan karakter
  // toplamak, üst üste basılmış blokları birbirine karıştırır. Başlık ve her
  // soru satırı yalnız kendi içerik aralığından okunur; sonraki sayfa devam eder.
  const out = []
  let head = null,
    col = null
  for (const p of Array.isArray(pages) ? pages : [pages]) {
    const ls = p.lines
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i]
      if (l.t === 'N') {
        col = l.x
        head = null
        for (let j = i + 1; j < ls.length && j < i + 20; j++) {
          if (ls[j].t === 'N') break
          const m = ls[j].t.match(/^(.+?)\s*\(([AB]?)\)$/)
          if (m) {
            head = { label: clean(m[1]), booklet: m[2] || null }
            break
          }
        }
        continue
      }
      if (!head || col === null || !/^\d{1,2}$/.test(l.t) || Math.abs(l.x - col) >= 4) continue
      const cells = []
      for (let j = i + 1; j < ls.length; j++) {
        const next = ls[j]
        if (next.t === 'N' || (/^\d{1,2}$/.test(next.t) && Math.abs(next.x - col) < 4)) break
        if (Math.abs(next.y - l.y) < 2) cells.push(next)
        else break
      }
      const cell = (lo, hi) =>
        cells
          .filter((z) => z.x - col >= lo && z.x - col < hi)
          .map((z) => z.t)
          .join(' ')
          .trim()
      const body = cell(40, 290),
        key = cell(7, 18),
        answer = cell(18, 30),
        mark = cell(30, 40)
      if (!body || !/^[ABCDE]$/.test(key) || (mark && !/^[+-]$/.test(mark))) continue
      const { code, text } = splitCode(body)
      out.push({ ...head, q: +l.t, key, answer: answer || null, mark: mark || null, rawCode: code, rawText: text })
    }
  }
  return out
}

// ---------------------------------------------------------------- soruları bölümlere bağlama
// Soru listesi test başlıklarına göre olabilir ("SOSYAL BİLİMLER" = Tarih + Coğrafya + Felsefe + Din): bileşik testin soruları,
// sonuç sayfasındaki ders sırası ve soru sayılarıyla sırayla bölüştürülür. Her soru bölüm içi numara alır (q), test numarası testQ.
const nl = (t) => (t || '').toLocaleUpperCase('tr').replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '')
const sameLabel = (a, b) => {
  const x = nl(a),
    y = nl(b)
  return x === y || (x.length >= 5 && y.startsWith(x)) || (y.length >= 5 && x.startsWith(y))
}
const COMPOSITE = [
  [/^SOSYALBİLİMLER/, /^(TARİH|COĞRAFYA|FELSEFE|DİN)/],
  [/^FENBİLİMLERİ/, /^(FİZİK|KİMYA|BİYOLOJİ)/],
]
export function bindItems(sections, items) {
  const out = [],
    used = new Set()
  const groups = [...new Set(items.map((q) => q.label))]
  for (const g of groups) {
    const qs = items.filter((q) => q.label === g).sort((a, b) => a.q - b.q)
    const direct = sections.find((s) => sameLabel(s.label, g))
    if (direct) {
      qs.forEach((q, i) => out.push({ ...q, section: direct.label, testQ: q.q, q: i + 1 }))
      used.add(direct.label)
      continue
    }
    const comp = COMPOSITE.find(([re]) => re.test(nl(g)))
    const members = comp ? sections.filter((s) => comp[1].test(nl(s.label)) && !used.has(s.label)) : []
    if (!members.length || members.reduce((a, s) => a + s.n, 0) !== qs.length) {
      qs.forEach((q) => out.push({ ...q, section: null, testQ: q.q }))
      continue
    }
    let k = 0
    for (const m of members) {
      qs.slice(k, k + m.n).forEach((q, i) => out.push({ ...q, section: m.label, testQ: q.q, q: i + 1 }))
      k += m.n
      used.add(m.label)
    }
  }
  return out
}

// ---------------------------------------------------------------- tanıma
const GRADE_CODE = [
  [/\b(?:T|M|F|SB|D|E|İTA)\.(\d{1,2})\./g, 'eski program kodları'],
  [/\b(?:MAT|FB|SB|DKAB|ENG|BİY|FİZ|KİM|COĞ|TAR|FEL)\.(\d{1,2})\./g, 'TYMM kodları'],
  [/\bT\.[A-Z]\.(\d)\./g, 'yayıncı kodları'],
]
export function detect(pages, hints = {}) {
  const fam = Object.entries(FAMILIES)
    .map(([k, f]) => ({ key: k, ...f.detect(pages) }))
    .sort((a, b) => b.score - a.score)
  const best = fam[0]
  if (!best || best.score < 0.6)
    return { family: 'UNKNOWN', format: null, confidence: best?.score ?? 0, evidence: best?.evidence ?? [], message: 'Bu PDF biçimi henüz desteklenmiyor.' }
  const F = FAMILIES[best.key],
    // Başlık ve sınav türü biçimin ilk öğrenci sayfasından (özet / net listesi sayfası öndeyse atlanır)
    p0 = F.ilkSayfa?.(pages) ?? pages[0],
    who = F.student ?? student,
    title = (F.title ? F.title(p0) : titleOf(p0)) || ''
  // Sınıf: başlıktaki "N.SINIF", öğrenci sınıf alanı, kazanım kodlarındaki sınıf (ilk kayıtlardan)
  const gEv = [],
    votes = new Map()
  const vote = (g, w, why) => {
    if (!g || g < 1 || g > 12) return
    votes.set(g, (votes.get(g) || 0) + w)
    gEv.push(`${why}: ${g}`)
  }
  const tm = title.match(/(\d{1,2})\s*\.\s*SINIF/i)
  if (tm) vote(+tm[1], 0.5, 'başlıkta sınıf')
  const classGrades = pages
    .slice(0, 12)
    .map(who)
    .filter((s) => s?.classGrade)
    .map((s) => s.classGrade)
  if (classGrades.length) {
    const g = mode(classGrades),
      agree = classGrades.filter((x) => x === g).length
    vote(g, agree >= 3 && agree === classGrades.length ? 0.9 : 0.35, `öğrenci sınıf alanı (${agree}/${classGrades.length} kayıt)`)
  }
  // TYT/AYT soruları 9–12'nin kazanımlarını ölçer: kod sınıfı denemenin sınıfı için kanıt sayılmaz
  if (!/\b(TYT|AYT)\b/.test(title)) {
    const txt = pages
      .slice(0, 6)
      .map((p) => p.text)
      .join('\n')
    for (const [re, why] of GRADE_CODE) {
      const gs = [...txt.matchAll(re)].map((m) => +m[1])
      if (gs.length >= 5) vote(mode(gs), 0.15, `${why} (${gs.length})`)
    }
  }
  const ranked = [...votes].sort((a, b) => b[1] - a[1])
  let grade = ranked[0]?.[0] ?? null,
    gConf = Math.min(0.99, ranked[0]?.[1] ?? 0)
  if (ranked.length > 1 && ranked[1][1] >= 0.3) {
    gConf = Math.min(gConf, 0.5)
    gEv.push('çelişen sınıf işaretleri')
  }
  if (hints.grade && grade && hints.grade !== grade) gEv.push(`seçilen sınıf (${hints.grade}) PDF'te algılananla (${grade}) uyuşmuyor`)
  // Sınav türü
  const tEv = []
  let examType = null,
    yksPart = null,
    tConf = 0
  if (/\bTYT\b/.test(title)) {
    examType = grade === 12 ? 'YKS' : 'TYT'
    yksPart = grade === 12 ? 'TYT' : null
    tConf = 0.95
    tEv.push('başlıkta "TYT"')
  } else if (/\bAYT\b/.test(title)) {
    examType = grade === 12 ? 'YKS' : 'AYT'
    yksPart = grade === 12 ? 'AYT' : null
    tConf = 0.95
    tEv.push('başlıkta "AYT"')
  } else if (/\bLGS\b/.test(title)) {
    examType = 'LGS'
    tConf = 0.95
    tEv.push('başlıkta "LGS"')
  } else if (grade === 8 && p0.lines.some((l) => l.t === 'Türü') && p0.lines.some((l) => l.t === 'LGS')) {
    // Sonuç belgesinde "Puan Türü: LGS" (ör. Kafa Dengi): başlıkta LGS yazmasa da 8. sınıf LGS denemesi
    examType = 'LGS'
    tConf = 0.85
    tEv.push('puan türü "LGS"')
  }
  if (!examType && F.examType?.(p0)) {
    // Biçimin kendi puan türü alanı (ör. Paraf "Puan Türü: TYT"): başlıkta tür yazmasa da
    examType = grade === 12 ? 'YKS' : F.examType(p0)
    yksPart = grade === 12 ? F.examType(p0) : null
    tConf = 0.95
    tEv.push(`puan türü "${F.examType(p0)}"`)
  }
  // Yayın: başlıkta yayın adı varsa o; yoksa biçimin varsayılan yayını (düşük güven)
  let publisher = F.publisher,
    pConf = F.publisher ? 0.6 : 0,
    pEv = F.publisher ? [`biçim varsayılanı (${F.publisher})`] : ['biçim birden çok yayında kullanılıyor; başlıkta yayın adı yok']
  const named = TITLE_PUBLISHERS.find(([re]) => re.test(title))
  if (named) {
    publisher = named[1]
    pConf = 0.95
    pEv = [`başlıkta "${title.match(named[0])[0]}"`]
  }
  return {
    family: best.key,
    format: F.format,
    confidence: Math.round(best.score * 100) / 100,
    evidence: best.evidence,
    others: fam
      .slice(1)
      .filter((f) => f.score > 0)
      .map((f) => ({ family: f.key, confidence: f.score })),
    grade: { value: grade, confidence: Math.round(gConf * 100) / 100, evidence: gEv },
    examType: { value: examType, yksPart, confidence: tConf, evidence: tEv },
    publisher: { value: publisher, confidence: pConf, evidence: pEv },
    exam: { title, code: examCode(title) },
    wrongPerCorrect: F.wrongPerCorrect,
  }
}
const TITLE_PUBLISHERS = [
  [/FREKANS/i, 'Frekans Yayınları'],
  [/\bPARAF\b/i, 'Paraf Yayınları'],
  [/MOBESE/i, 'Mobese'],
  [/\bHIZ\b/i, 'Hız Yayınları'],
  [/TÖDER/i, 'TÖDER'],
  [/SİNAN\s*KUZUCU/i, 'Sinan Kuzucu Yayınları'],
  [/BENİM\s*HOCAM/i, 'Benim Hocam Yayınları'],
  [/KAFA\s*DENGİ/i, 'Kafa Dengi Yayınları'],
  [/HİPER\s*ZEKA/i, 'Hiper Zeka Yayınları'],
  [/NARTEST/i, 'Nartest Yayınları'],
  [/ÇANTA/i, 'Çanta Yayınları'],
  [/\bATA\b/i, 'ATA Yayınları'],
  [/ANKARA/i, 'Ankara Yayıncılık'],
]
function mode(a) {
  const m = new Map()
  for (const x of a) m.set(x, (m.get(x) || 0) + 1)
  return [...m].sort((x, y) => y[1] - x[1])[0][0]
}

// ---------------------------------------------------------------- doğrulama (motor içi; kural doğrulaması sunucuda tekrarlanır)
export function check(rec, wrongPerCorrect) {
  const w = [...rec.warnings]
  for (const s of rec.sections) {
    if ([s.n, s.d, s.y, s.b, s.net].some((v) => v === null || !Number.isFinite(v))) {
      w.push(`NAN:${s.label}`)
      continue
    }
    if (s.d + s.y + s.b !== s.n || Math.min(s.d, s.y, s.b) < 0) w.push(`COUNTS:${s.label}`)
    if (Math.abs(s.net - (s.d - s.y / wrongPerCorrect)) > 0.011) w.push(`NET:${s.label}`)
    const qs = rec.items.filter((q) => q.section === s.label)
    if (!rec.items.length) continue
    if (!qs.length && s.d === 0 && s.y === 0) continue // teste girmemiş öğrenci: karne anahtarı da basmaz
    if (qs.length !== s.n) {
      w.push(`ITEM_COVERAGE:${s.label}:${qs.length}/${s.n}`)
      continue
    }
    const c = { d: qs.filter((q) => q.mark === '+').length, y: qs.filter((q) => q.mark === '-').length }
    if (c.d !== s.d || c.y !== s.y) w.push(`ITEM_COUNTS:${s.label}`)
  }
  return w
}

/** Net kuralı karneden: bütün derslerin neti hangi kurala (3 ya da 4 yanlış bir doğruyu götürür) uyuyorsa o; ikisi de uymuyorsa null. */
export function inferWrongPerCorrect(recs) {
  const secs = recs.flatMap((r) => r.sections).filter((s) => [s.d, s.y, s.net].every((v) => v !== null && Number.isFinite(v)))
  const fits = [3, 4].filter((w) => secs.length && secs.every((s) => Math.abs(s.net - (s.d - s.y / w)) <= 0.011))
  if (fits.length === 1) return fits[0]
  return fits.length > 1 ? (recs.some((r) => (r.student?.classGrade ?? 0) >= 9) ? 4 : 3) : null // hiç yanlış yoksa ikisi de uyar: sınıf belirler
}

export async function parseGeneral(bytes, name, hints = {}, onProgress = () => {}) {
  const sha = [...sha256(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('')
  let pages = readPages(bytes)
  onProgress(pages.length, pages.length)
  if (!pages[0]?.text.trim())
    return {
      engine: ENGINE,
      sha256: sha,
      filename: name,
      detection: { family: 'UNKNOWN', confidence: 0, message: 'Taranmış veya metni okunamayan PDF; OCR gerekiyor.' },
      records: [],
      failedPages: [],
    }
  let det = detect(pages, hints)
  // Tanınmadıysa ve yazı tipi eşlemesi bozuksa (kontrol karakteri / okunamayan karakter) onarılmış metinle bir kez daha denenir
  if (det.family === 'UNKNOWN' && pages.some((p) => /�/.test(p.text) || p.cs.some((c) => c.c.charCodeAt(0) < 0x20))) {
    const onarili = readPages(bytes, { onar: true })
    const d2 = detect(onarili, hints)
    if (d2.family !== 'UNKNOWN') {
      d2.evidence.push('PDF yazı tipi eşlemesi bozuk: metin yazı tipinin kendi tablosundan onarıldı')
      pages = onarili
      det = d2
    }
  }
  if (det.family === 'UNKNOWN') return { engine: ENGINE, sha256: sha, filename: name, detection: det, records: [], failedPages: [] }
  const F = FAMILIES[det.family],
    { recs, failed } = F.parse(pages)
  const wpc = F.inferWrongPerCorrect ? inferWrongPerCorrect(recs) : F.wrongPerCorrect
  if (F.inferWrongPerCorrect) {
    det.wrongPerCorrect = wpc ?? undefined
    det.evidence.push(wpc ? `net kuralı karneden: ${wpc} yanlış 1 doğruyu götürür` : 'netler 3 ya da 4 yanlış kuralına uymuyor')
  }
  for (const r of recs) {
    r.items = bindItems(r.sections, r.items)
    const loose = r.items.filter((q) => !q.section).length
    r.warnings = check(r, wpc ?? F.wrongPerCorrect)
    if (!wpc && F.inferWrongPerCorrect) r.warnings.push('NET_RULE_UNKNOWN')
    if (loose) r.warnings.push(`ITEM_UNBOUND:${loose}`)
  }
  if (F.finish) F.finish(recs, pages, det)
  return { engine: ENGINE, sha256: sha, filename: name, pageCount: pages.length, detection: det, records: recs, failedPages: failed }
}

// Derece okuyucusu (derece.mjs) aynı başlık/puan okuyucularını kullanır; sonuç ayrıştırmasını etkilemez.
export { student as hizOgrenci, score as hizPuan, daPage, daHeader, daScore, akbimPage, akbimHeader }
