// Yüzdelik dilim okuyucusu: yayınevinin öğrenci karnesinde yazan Türkiye (genel) ve il sırası / katılımı. Sonuç motorlarından
// (parser.mjs, genel.mjs) ayrıdır; D/Y/B/net/puan okumaz ve değiştirmez. Okunamayan ya da tutarsız değer null kalır (tahmin yok).
// Çıktı: { sha256, kayitlar: [{ sayfa, ad, no, sinif, puan, tr, il, tek, kurumKatilim }] } — tr/il: { s: sıra, k: katılım, y: yüzde } | null; tek: ilden yalnız okulumuz katılmış; pt: sıra tek bir alan puanına göreyse o alan
import { readPages, hizOgrenci, hizPuan, namedScores, daPage, daHeader, daScore, akbimPage, akbimHeader, prSonuc, prHeader, prScore } from './genel.mjs?v=derece-3'
import { sha256 } from './hashes/sha2.js'

const tam = (t) => {
  const m = String(t ?? '').trim()
  return /^\d{1,3}(\.\d{3})+$|^\d+$/.test(m) ? Number(m.replace(/\./g, '')) : null
}
const ondalik = (t) => (/^\d+([.,]\d+)?$/.test(String(t ?? '').trim()) ? Number(String(t).trim().replace(',', '.')) : null)
const iki = (x) => Math.round(x * 100) / 100

/** Sıra ve katılımdan yüzdelik; sıra 1..katılım dışındaysa null. */
export function dilim(s, k) {
  if (!Number.isInteger(s) || !Number.isInteger(k) || s < 1 || k < 1 || s > k) return null
  return { s, k, y: Math.max(0.01, iki((s / k) * 100)) }
}

// ---- Hız (ortaokul ve lise): "ŞUBE KURUM İLÇE İL GENEL" başlıkları altında "Sıra" ve "Katılım"; ayrıca "Yüzdelik Dilim (%) 22.74"
function hiz(p) {
  const st = hizOgrenci(p)
  if (!st) return null
  const basY = p.lines.find((l) => l.t === 'İLÇE')?.y
  if (basY === undefined) return null
  const bas = p.lines.filter((l) => /^(ŞUBE|KURUM|OKUL|İLÇE|İL|GENEL)$/.test(l.t) && Math.abs(l.y - basY) < 3).sort((a, b) => a.x - b.x)
  // Değer etiketle aynı satırda ("Sıra: 182") ya da ayrı kutuda (": 5") olabilir
  const satir = (etiket) => {
    const re = new RegExp(`^${etiket}\\s*:?\\s*([\\d.]*)$`)
    return p.lines
      .filter((l) => re.test(l.t) && l.y > basY && l.y < basY + 45)
      .map((l) => {
        const ic = l.t.match(re)[1]
        const yan = ic ? null : p.lines.filter((z) => Math.abs(z.y - l.y) < 2 && z.x > l.x && z.x < l.x + 70 && /^:\s*[\d.]+$/.test(z.t)).sort((a, b) => a.x - b.x)[0]
        return { x: l.x, v: tam(ic || yan?.t.replace(/^:\s*/, '')) }
      })
      .sort((a, b) => a.x - b.x)
  }
  const sira = satir('Sıra'),
    kat = satir('Katılım')
  // Sütun sayıları birebir tutmuyorsa hangi değerin hangi başlığa ait olduğu bilinemez
  const uyum = bas.length > 0 && sira.length === bas.length && kat.length === bas.length
  const al = (ad) => {
    const i = uyum ? bas.findIndex((b) => b.t === ad) : -1
    return i < 0 ? null : { s: sira[i].v, k: kat[i].v }
  }
  const g = al('GENEL'),
    il = al('İL'),
    kurum = al('KURUM') ?? al('OKUL')
  let tr = g ? dilim(g.s, g.k) : null
  const yz = p.lines.map((l) => l.t.match(/^Yüzdelik Dilim \(%\)\s*([\d.,]+)$/)?.[1]).find(Boolean)
  const y = yz === undefined ? null : ondalik(yz)
  if (y !== null && y > 0 && y <= 100) {
    // İkisi de yazıyorsa birbirini tutmalı; tutmuyorsa hangisinin doğru olduğu bilinemez
    if (g && tr && Math.abs(tr.y - y) > 0.5) tr = null
    else if (!g) tr = { s: null, k: null, y: iki(y) }
  }
  const alanlar = namedScores(p),
    adli = Object.values(alanlar)
  return { ad: st.name, no: st.number, sinif: st.class, puan: hizPuan(p) ?? (adli.length === 1 ? adli[0] : null), tr, il: il && dilim(il.s, il.k), kurumKatilim: kurum?.k ?? null, ...(adli.length > 1 ? { alanlar } : {}) }
}

/** Birden çok alan puanı yazan karnede (AYT) Türkiye sırası bunlardan yalnız birine göredir ve belgede hangisi olduğu yazmaz.
 *  Dosyadaki öğrencilerin sırası tam olarak tek bir alan puanının sırasını izliyorsa o alandır; yoksa yüzdelik boş bırakılır. */
export function siraAlani(kayitlar) {
  const l = kayitlar.filter((r) => r.alanlar && r.tr?.s)
  if (l.length < 4) return null
  const uyan = ['SAY', 'EA', 'SOZ', 'DIL'].filter((k) => {
    if (l.some((r) => typeof r.alanlar[k] !== 'number')) return false
    const s = [...l].sort((a, b) => a.tr.s - b.tr.s)
    return s.every((r, i) => i === 0 || r.alanlar[k] < s[i - 1].alanlar[k] || (r.alanlar[k] === s[i - 1].alanlar[k] && r.tr.s === s[i - 1].tr.s))
  })
  return uyan.length === 1 ? uyan[0] : null
}

// ---- "SONUÇ BELGESİ" (ATA, Mobese, Kafa Dengi): "Snf Kurum İlçe İl Genel" başlıkları, altında öğrencinin dereceleri, "Katılımlar:" satırı
function dersAnaliz(p) {
  const h = daHeader(p)
  const kt = p.lines.find((l) => /^Katılımlar/.test(l.t))
  if (!h || !kt) return null
  const ust = p.lines.find((l) => l.t === 'Dereceler' && l.y < kt.y && l.y > kt.y - 70)
  const dal = ust && p.lines.filter((l) => /^(Snf|Sınıf|Kurum|Okul|İlçe|İl|Genel)$/.test(l.t) && l.y > ust.y + 5 && l.y < kt.y && l.x > kt.x + 30 && l.x < kt.x + 190).sort((a, b) => a.x - b.x)
  if (!dal || dal.length !== 5) return null
  const sayilar = (y0, y1) =>
    p.lines
      .filter((l) => l.y > y0 && l.y < y1 && l.x > kt.x + 35 && l.x < kt.x + 190 && tam(l.t) !== null)
      .sort((a, b) => a.x - b.x)
      .map((l) => tam(l.t))
  const sira = sayilar(dal[0].y + 6, kt.y - 6),
    kat = sayilar(kt.y - 4, kt.y + 4)
  const uyum = sira.length === 5 && kat.length === 5
  const al = (re) => (uyum ? dilim(sira[dal.findIndex((l) => re.test(l.t))], kat[dal.findIndex((l) => re.test(l.t))]) : null)
  return { ad: h.name, no: h.number, sinif: h.class, puan: daScore(p), tr: al(/^Genel$/), il: al(/^İl$/), kurumKatilim: uyum ? kat[1] : null }
}

// ---- Akbim (Sinan Kuzucu, TÖDER): "TÜRKİYE DERECESİ / İL DERECESİ / … / OKUL DERECESİ" satırları; solda derece, sağda sınava giren sayısı
function akbim(p) {
  const h = akbimHeader(p)
  const d = p.lines.find((l) => l.t === 'DERECELER'),
    g = p.lines.find((l) => l.t === 'SINAVA GİREN')
  if (!h || !d || !g) return null
  const satir = (re) => {
    const e = p.lines.filter((l) => re.test(l.t) && l.x < d.x && l.x > d.x - 90 && l.y > d.y)
    if (!e.length) return null
    const v = p.lines.filter((l) => Math.abs(l.y - e[0].y) < 9 && l.x > d.x - 15 && tam(l.t) !== null).sort((a, b) => a.x - b.x)
    return v.length === 2 && v[0].x < g.x - 10 && v[1].x > g.x - 5 ? { s: tam(v[0].t), k: tam(v[1].t) } : null
  }
  const pu = p.lines.find((l) => l.t === 'PUANI'),
    sc = pu && p.lines.find((l) => Math.abs(l.y - pu.y) < 6 && l.x > pu.x + 40 && /^\d{2,3}[,.]\d+$/.test(l.t))
  const nos = p.lines.find((l) => /^\d*\**\s*-\s*\d+$/.test(l.t))
  const tr = satir(/^TÜRKİYE( DERECESİ)?$/),
    il = satir(/^İL( DERECESİ)?$/),
    okul = satir(/^OKUL DERECESİ$/)
  return {
    ad: h.name,
    no: nos ? String(+nos.t.split('-').at(-1).trim()) : null,
    sinif: h.class,
    puan: sc ? ondalik(sc.t) : null,
    tr: tr && dilim(tr.s, tr.k),
    il: il && dilim(il.s, il.k),
    kurumKatilim: okul?.k ?? null,
  }
}

// ---- Paraf: "Sınıf Kurum İlçe İl Genel" başlıkları, altında puan türü satırında (TYT) sıralar, "Katılımlar" satırında katılım
function paraf(p) {
  const h = prHeader(p),
    kt = p.lines.find((l) => l.t === 'Katılımlar'),
    ilce = kt && p.lines.find((l) => l.t === 'İlçe' && l.y < kt.y && l.y > kt.y - 60)
  if (!h || !ilce) return null
  const bas = p.lines.filter((l) => /^(Sınıf|Kurum|İlçe|İl|Genel)$/.test(l.t) && Math.abs(l.y - ilce.y) < 3 && l.x > kt.x + 30).sort((a, b) => a.x - b.x)
  const tur = p.lines.filter((l) => l.x < 60 && l.y > ilce.y + 5 && l.y < kt.y - 5)
  // Tek puan türü satırı ve tam beş sütun yoksa değerin hangi başlığa ait olduğu bilinemez
  if (bas.length !== 5 || tur.length !== 1) return null
  const sayilar = (y) =>
    p.lines
      .filter((l) => Math.abs(l.y - y) < 4 && l.x > bas[0].x - 25 && tam(l.t) !== null)
      .sort((a, b) => a.x - b.x)
      .map((l) => tam(l.t))
  const sira = sayilar(tur[0].y),
    kat = sayilar(kt.y)
  const uyum = sira.length === 5 && kat.length === 5
  const al = (ad) => (uyum ? dilim(sira[bas.findIndex((l) => l.t === ad)], kat[bas.findIndex((l) => l.t === ad)]) : null)
  return { ad: h.name, no: h.number, sinif: h.class, puan: prScore(p), tr: al('Genel'), il: al('İl'), kurumKatilim: uyum ? kat[1] : null }
}

export function dereceKayitlari(pages) {
  const out = []
  for (const p of pages) {
    const r = prSonuc(p) ? paraf(p) : daPage(p) ? dersAnaliz(p) : akbimPage(p) ? akbim(p) : /ÖĞRENCİ SINAV/.test(p.text) && !/^KAZANIMLAR$|Sınav Karşılaştırma Grafiği/m.test(p.text) ? hiz(p) : null
    if (r?.ad) out.push({ sayfa: p.n, ...r })
  }
  // İlden yalnız kendi okulumuz katıldıysa il yüzdeliği okul sıralaması olur: gösterilmez, saklanmaz
  for (const r of out) if (r.il && r.il.k <= Math.max(r.kurumKatilim ?? 0, out.length)) {
      r.il = null
      r.tek = true
    }
  const alan = siraAlani(out)
  for (const r of out) {
    if (!r.alanlar) continue
    if (alan) r.pt = alan
    else r.tr = r.il = null
    delete r.alanlar
  }
  return out
}

export function dereceOku(bytes) {
  const sha = [...sha256(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('')
  let kayitlar = dereceKayitlari(readPages(bytes))
  // Gömülü yazı tipi eşlemesi bozuk karneler (ör. ATA): yazı tipinin kendi tablosundan onarılmış metinle
  if (!kayitlar.length) kayitlar = dereceKayitlari(readPages(bytes, { onar: true }))
  return { sha256: sha, kayitlar }
}
