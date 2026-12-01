// BBTS e2e için sahte kurum karnesi (Hız ortaokul biçimi). Okul ve sayılar uydurmadır. Çalıştır: node e2e/fixtures/bbts/olustur.mjs
// Türkçe harfler Type1 yazı tipinde glif adlarıyla (Differences) kodlanır; MuPDF metni Unicode olarak geri okur.
import fs from 'fs'
const TR = { 'Ç': 'Ccedilla', 'ç': 'ccedilla', 'Ğ': 'Gbreve', 'ğ': 'gbreve', 'İ': 'Idotaccent', 'ı': 'dotlessi', 'Ö': 'Odieresis', 'ö': 'odieresis', 'Ş': 'Scedilla', 'ş': 'scedilla', 'Ü': 'Udieresis', 'ü': 'udieresis' }
const kod = Object.keys(TR)
const enc = (s) => [...s].map((c) => (TR[c] ? '\\' + (0o200 + kod.indexOf(c)).toString(8) : c.replace(/[()\\]/g, '\\$&'))).join('')
const dersler = [['TÜRKÇE', 12, 6, 2], ['İNKILAP TARİHİ', 7, 2.5, 0.5], ['DİN KÜLTÜRÜ', 8, 1.5, 0.5], ['İNGİLİZCE', 7, 2, 1], ['MATEMATİK', 8, 4, 8], ['FEN BİLİMLERİ', 12, 5, 3]]
const siralar = [12, 30, 25, 18, 40, 22]
const sayfa1 = ['KURUM SINAV', 'SONUÇ BELGESİ', 'TG-3', 'ÖRNEK KOLEJİ', 'Bartın - MERKEZ', 'PUAN', '330.500', 'SIRALAMA', ...dersler.map((d) => d[0]),
  ...siralar.flatMap((s) => ['İlçe Sıra:', '1', 'il Sıra:', '1', 'Genel Sıra:', String(s)])]
const n2 = (x) => x.toFixed(2)
const sayfa2 = ['KURUM SINAV', 'SONUÇ BELGESİ', 'TG-3', 'İLÇE', 'Sıra : 1', 'Katılım : 1', 'Ortalama : 330.500', 'İL', 'Sıra : 1', 'Katılım : 1', 'Ortalama : 330.500', 'GENEL', 'Sıra : 40', 'Katılım : 120', 'Ortalama : 310.250',
  ...dersler.flatMap(([ad, d, y, b]) => { const net = d - y / 3, soru = d + y + b; return [ad, `D:${n2(d)} Y:${n2(y)}`, `B:${n2(b)} N:${n2(net)} %${n2((net / soru) * 100)}`] })]
const akis = (satirlar) => 'BT /F1 9 Tf ' + satirlar.map((s, i) => `1 0 0 1 40 ${800 - i * 13} Tm (${enc(s)}) Tj`).join(' ') + ' ET'
const nesneler = []
const ekle = (s) => (nesneler.push(s), nesneler.length)
const font = ekle(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 ${kod.map((c) => '/' + TR[c]).join(' ')}] >> >>`)
const sayfalar = [sayfa1, sayfa2].map((l) => { const a = akis(l); const c = ekle(`<< /Length ${Buffer.byteLength(a, 'latin1')} >>\nstream\n${a}\nendstream`); return c })
const pagesId = nesneler.length + sayfalar.length + 1
const pageIds = sayfalar.map((c) => ekle(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${c} 0 R >>`))
ekle(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)
const katalog = ekle(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)
let out = '%PDF-1.4\n'
const ofs = []
nesneler.forEach((s, i) => { ofs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${s}\nendobj\n` })
const xref = Buffer.byteLength(out, 'latin1')
out += `xref\n0 ${nesneler.length + 1}\n0000000000 65535 f \n` + ofs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
out += `trailer\n<< /Size ${nesneler.length + 1} /Root ${katalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
fs.writeFileSync(new URL('./ornek-kurum-karnesi.pdf', import.meta.url), Buffer.from(out, 'latin1'))
