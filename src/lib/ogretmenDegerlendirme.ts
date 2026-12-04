// Öğretmenin kendi değerlendirme raporu: ilk sayfa (kural tabanlı, günlük konuşma dilinde) öğretmene özeldir.
// Veli/öğrenci raporlarından ayrıdır: kaydedilmez, gönderilmez, veliye/öğrenciye gitmez. Yalnız okunan veriden metin üretir;
// D/Y/B, net ve puan exam_results'tan gelir, hiçbiri yeniden hesaplanmaz (kural 2). Konu yorumu yalnız güvenilir
// eşleşmeden (R.kzMissing false) yapılır (kural 1). Sınıf ortalaması yalnız öğretmen ekranındadır (kural 3 veli/öğrenci içindir).
import { fmt, indexResults, totalNet, type Dataset, type Subject, type SubjectDef } from './analiz'
import type { ReportData } from './rapor'

export type Yon = 'yukselis' | 'dusus' | 'sabit'

export interface DersSatiri {
  code: Subject
  ad: string
  /** Dersteki soru sayısı (veri setinden; bilinmiyorsa 0) */
  q: number
  d: number
  y: number
  b: number
  net: number
  onceki: number | null
  fark: number | null
  yon: Yon | null
  sinifOrt: number | null
  sinifFark: number | null
  /** Öğrencinin bu derste son denemelerdeki kendi ortalaması (bu deneme hariç) */
  kendiOrt: number | null
  yorum: string
}

export interface SeriNoktasi {
  deneme: string
  net: number | null
  sinifOrt: number | null
}

export interface BransBolumu {
  ad: string
  satirlar: DersSatiri[]
  seri: SeriNoktasi[]
  yorumlar: string[]
  yanlisKonular: string[]
  tekrarKonular: { konu: string; denemeler: string[] }[]
  konuNotu: string | null
  oneriler: string[]
}

export interface OgretmenDegerlendirme {
  deneme: string
  net: number
  onceki: number | null
  fark: number | null
  sinifOrt: number | null
  sinifFark: number | null
  /** Bu denemeye sınıftan giren öğrenci sayısı (öğrenci dahil) */
  giren: number
  kendiOrt: number | null
  denemeSayisi: number
  genel: string[]
  dersler: DersSatiri[]
  brans: BransBolumu | null
  /** Öğretmenin branşı denemede yoksa (rehberlik, sınıf öğretmeni…) neden branş bölümü olmadığını söyler */
  bransNotu: string | null
  oneriler: string[]
}

const ort = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const n2 = (v: number) => fmt(Math.abs(v), 2)
const ESIK = 1 // ders netinde ±1 altı değişim "aynı düzeyde" sayılır (Report.tsx'teki ok eşiğiyle aynı)
const yonu = (f: number | null): Yon | null => (f == null ? null : f > ESIK ? 'yukselis' : f < -ESIK ? 'dusus' : 'sabit')
const bul = (s: SubjectDef) => `${s.ad} dersinde`

/**
 * @param ds    raporun veri seti (LGS ya da genel)
 * @param R     reportData(ds, sid, eid) çıktısı (deneme bu öğrencinin girdiği son deneme olarak kesilmiş)
 * @param sinif öğrencinin sınıf arkadaşlarının kimlikleri (öğrenci dahil); boşsa sınıf kıyası yapılmaz
 * @param brans öğretmenin branşına karşılık gelen ders kodları (bransDersleri); boşsa branş bölümü yok
 */
export function ogretmenDegerlendirme(
  ds: Dataset,
  R: ReportData,
  sinif: readonly string[],
  brans: readonly Subject[],
  bransAdi?: string | null,
): OgretmenDegerlendirme {
  const idx = indexResults(ds.results)
  const cur = R.cur
  const eid = cur.exam_id
  const examById = new Map(ds.exams.map((e) => [e.id, e]))
  const denemeAdi = examById.get(eid)?.name ?? R.exams.at(-1)?.name ?? ''
  const sinifSonuc = (examId: string) => sinif.flatMap((id) => (idx.get(`${examId}|${id}`) ? [idx.get(`${examId}|${id}`)!] : []))
  const buSinif = sinifSonuc(eid)
  const kiyas = buSinif.length >= 2 // tek kişilik sınıfta "sınıf ortalaması" öğrencinin kendisidir; söylenmez

  const net = totalNet(cur)
  const onceki = R.prev ? totalNet(R.prev) : null
  const fark = onceki == null ? null : net - onceki
  const sinifOrt = kiyas ? ort(buSinif.map(totalNet)) : null
  const sinifFark = sinifOrt == null ? null : net - sinifOrt
  const gecmis = R.exams.slice(0, -1).slice(-5)
  const kendiOrt = ort(gecmis.map((e) => totalNet(e.result)))

  // Bu denemede gerçekten okunan dersler (genel bağlamda şablonda olmayan ders listelenmez)
  const dersler: DersSatiri[] = R.subjects
    .filter((s) => cur.subjects[s.code])
    .map((s) => {
      const q = cur.subjects[s.code]!
      const p = R.prev?.subjects[s.code]
      const f = p ? q.net - p.net : null
      const so = kiyas ? ort(buSinif.flatMap((r) => (typeof r.subjects[s.code]?.net === 'number' ? [r.subjects[s.code]!.net] : []))) : null
      const ko = ort(gecmis.flatMap((e) => (typeof e.result.subjects[s.code]?.net === 'number' ? [e.result.subjects[s.code]!.net] : [])))
      const row: DersSatiri = {
        code: s.code,
        ad: s.ad,
        q: s.q || q.d + q.y + q.b,
        d: q.d,
        y: q.y,
        b: q.b,
        net: q.net,
        onceki: p ? p.net : null,
        fark: f,
        yon: yonu(f),
        sinifOrt: so,
        sinifFark: so == null ? null : q.net - so,
        kendiOrt: ko,
        yorum: '',
      }
      row.yorum = dersYorumu(row)
      return row
    })

  // ---------- Genel yorum ----------
  const genel: string[] = []
  genel.push(`${denemeAdi} denemesinde toplam ${fmt(net, 2)} net yaptı.`)
  if (fark == null) genel.push('Bu, sistemdeki ilk denemesi; değişim yorumu bir sonraki denemeden itibaren yapılabilecek.')
  else if (fark > 3) genel.push(`Bir önceki denemeye göre ${n2(fark)} net artış var; belirgin bir yükseliş.`)
  else if (fark > ESIK) genel.push(`Bir önceki denemeye göre ${n2(fark)} net artırdı; küçük ama olumlu bir ilerleme.`)
  else if (fark >= -ESIK) genel.push(`Bir önceki denemeyle hemen hemen aynı düzeyde (${fark >= 0 ? '+' : '−'}${n2(fark)} net); sonuçları istikrarlı.`)
  else if (fark >= -3) genel.push(`Bir önceki denemeye göre ${n2(fark)} net geriledi; küçük bir düşüş, takip etmekte fayda var.`)
  else genel.push(`Bir önceki denemeye göre ${n2(fark)} net düşüş yaşadı; bu denemede neyin zorladığını birlikte konuşmak iyi olur.`)
  if (kendiOrt != null && gecmis.length >= 2) {
    const k = net - kendiOrt
    genel.push(
      Math.abs(k) <= ESIK
        ? `Son ${gecmis.length} denemedeki kendi ortalamasına (${fmt(kendiOrt, 2)}) çok yakın.`
        : k > 0
          ? `Son ${gecmis.length} denemedeki kendi ortalamasının (${fmt(kendiOrt, 2)}) ${n2(k)} net üstünde.`
          : `Son ${gecmis.length} denemedeki kendi ortalamasının (${fmt(kendiOrt, 2)}) ${n2(k)} net altında kaldı.`,
    )
  }
  const seri = R.exams.slice(-3).map((e) => totalNet(e.result))
  if (seri.length === 3) {
    if (seri[0]! < seri[1]! && seri[1]! < seri[2]!) genel.push('Son üç denemedir netleri düzenli olarak artıyor.')
    else if (seri[0]! > seri[1]! && seri[1]! > seri[2]!) genel.push('Son üç denemedir netleri art arda düşüyor; bu eğilime dikkat etmek gerekiyor.')
  }
  if (sinifOrt != null && sinifFark != null)
    genel.push(
      Math.abs(sinifFark) <= ESIK
        ? `Sınıf ortalamasıyla (${fmt(sinifOrt, 2)}) hemen hemen aynı düzeyde.`
        : sinifFark > 0
          ? `Sınıf ortalamasının (${fmt(sinifOrt, 2)}) ${n2(sinifFark)} net üstünde.`
          : `Sınıf ortalamasının (${fmt(sinifOrt, 2)}) ${n2(sinifFark)} net altında.`,
    )
  const artan = dersler.filter((d) => d.yon === 'yukselis').sort((a, b) => b.fark! - a.fark!)
  const dusen = dersler.filter((d) => d.yon === 'dusus').sort((a, b) => a.fark! - b.fark!)
  if (artan.length) genel.push(`En çok ilerlediği ${artan.length > 1 ? 'dersler' : 'ders'}: ${artan.slice(0, 3).map((d) => `${d.ad} (+${n2(d.fark!)})`).join(', ')}.`)
  if (dusen.length) genel.push(`Düşüş yaşadığı ${dusen.length > 1 ? 'dersler' : 'ders'}: ${dusen.slice(0, 3).map((d) => `${d.ad} (−${n2(d.fark!)})`).join(', ')}.`)
  const oranli = dersler.filter((d) => d.q > 0)
  if (oranli.length >= 2) {
    const o = oranli.map((d) => ({ d, r: d.net / d.q })).sort((a, b) => b.r - a.r)
    const enIyi = o[0]!
    const enAz = o.at(-1)!
    if (enIyi.r - enAz.r >= 0.15)
      genel.push(
        `Soru sayısına oranla en rahat olduğu ders ${enIyi.d.ad} (%${Math.round(Math.max(0, enIyi.r) * 100)}), en çok zorlandığı ders ${enAz.d.ad} (%${Math.round(Math.max(0, enAz.r) * 100)}).`,
      )
  }
  const topB = dersler.reduce((a, d) => a + d.b, 0)
  const topSoru = dersler.reduce((a, d) => a + d.d + d.y + d.b, 0)
  if (topSoru > 0 && topB / topSoru >= 0.2)
    genel.push(`${topSoru} sorudan ${topB} tanesi boş kaldı (%${Math.round((topB / topSoru) * 100)}); süre yönetimi ya da emin olmadığı soruda işaretlemekten kaçınma konuşulabilir.`)
  const topY = dersler.reduce((a, d) => a + d.y, 0)
  const topD = dersler.reduce((a, d) => a + d.d, 0)
  if (topD > 0 && topY / Math.max(1, topD) >= 0.5)
    genel.push(`Yanlış sayısı (${topY}) doğruların yarısını geçiyor; yanlışlar netten götürdüğü için kontrol alışkanlığı üzerinde durulabilir.`)
  if (R.kzMissing) genel.push('Bu denemede konu bilgisi güvenilir okunamadığı için konu bazlı yorum yapılmadı; yalnız ders sonuçlarına bakıldı.')
  else if (R.rep.length) genel.push(`Birden fazla denemede tekrar eden ${R.rep.length} konu var; aşağıda ayrıntıları görebilirsin.`)

  // ---------- Branş bölümü ----------
  const bransSet = new Set(brans)
  const bSatir = dersler.filter((d) => bransSet.has(d.code))
  let bransBolumu: BransBolumu | null = null
  let bransNotu: string | null = null
  if (!brans.length) bransNotu = bransAdi ? `${bransAdi} branşına karşılık gelen bir ders bu denemede yok; aşağıda bütün derslerin özeti var.` : null
  else if (!bSatir.length) bransNotu = 'Branşındaki ders bu denemede okunamadı ya da öğrenci o bölüme girmedi.'
  else {
    const ad = bSatir.map((d) => d.ad).join(' · ')
    const seriB: SeriNoktasi[] = R.exams.slice(-6).map((e) => {
      const ns = bSatir.flatMap((d) => (typeof e.result.subjects[d.code]?.net === 'number' ? [e.result.subjects[d.code]!.net] : []))
      const sinifN = kiyas
        ? sinifSonuc(e.result.exam_id).flatMap((r) => {
            const v = bSatir.flatMap((d) => (typeof r.subjects[d.code]?.net === 'number' ? [r.subjects[d.code]!.net] : []))
            return v.length ? [v.reduce((x, y) => x + y, 0)] : []
          })
        : []
      return { deneme: examById.get(e.result.exam_id)?.short_name?.trim() || e.name, net: ns.length ? ns.reduce((x, y) => x + y, 0) : null, sinifOrt: ort(sinifN) }
    })
    const yorumlar: string[] = []
    for (const d of bSatir) yorumlar.push(...bransYorumlari(d, ds.subjects.find((s) => s.code === d.code)!))
    const gecerli = seriB.filter((x) => x.net != null).map((x) => x.net!)
    if (gecerli.length >= 3) {
      const ilk = gecerli[0]!
      const son = gecerli.at(-1)!
      const enY = Math.max(...gecerli)
      const enD = Math.min(...gecerli)
      yorumlar.push(
        son - ilk > ESIK
          ? `Son ${gecerli.length} denemeye bakınca bu derste genel eğilim yukarı doğru: ${fmt(ilk, 2)} netten ${fmt(son, 2)} nete çıktı.`
          : ilk - son > ESIK
            ? `Son ${gecerli.length} denemeye bakınca bu derste genel eğilim aşağı doğru: ${fmt(ilk, 2)} netten ${fmt(son, 2)} nete indi.`
            : `Son ${gecerli.length} denemede bu dersteki netleri ${fmt(enD, 2)} ile ${fmt(enY, 2)} arasında; belirgin bir yükseliş ya da düşüş yok.`,
      )
      if (son === enY && gecerli.length >= 3 && enY - enD > ESIK) yorumlar.push('Bu deneme, bu dersteki en yüksek neti.')
      else if (son === enD && enY - enD > ESIK) yorumlar.push('Bu deneme, bu dersteki en düşük neti; geçici bir dalgalanma mı yoksa yeni bir eksik mi, takip edilebilir.')
    }
    const yanlisKonular = R.kzMissing ? [] : [...new Set(R.lastWrong.filter((w) => bransSet.has(w.subject) && !w.eksik).map((w) => w.title))]
    const tekrarKonular = R.kzMissing
      ? []
      : R.rep.filter((r) => bransSet.has(r.outcome.subject)).map((r) => ({ konu: r.outcome.fullTitle ?? r.outcome.title, denemeler: r.examNames }))
    const konuNotu = R.kzMissing
      ? 'Konu bilgisi güvenilir okunamadığı için bu derste konu listesi verilmedi; yanlış soruları öğrenciyle birlikte incelemek en sağlıklısı.'
      : !yanlisKonular.length && bSatir.every((d) => d.y === 0)
        ? 'Bu denemede bu derste yanlışı yok.'
        : !yanlisKonular.length
          ? 'Yanlış soruların konu eşleşmesi güvenilir olmadığı için konu listesi verilmedi.'
          : null
    if (tekrarKonular.length)
      yorumlar.push(
        `${tekrarKonular.length === 1 ? 'Bir konu' : `${tekrarKonular.length} konu`} birden fazla denemede tekrar yanlış yapılmış; kalıcı bir eksik olabilir, sınıf içinde kısa bir tekrar iyi gelir.`,
      )
    const oneriler: string[] = []
    if (tekrarKonular.length) oneriler.push(`Tekrar eden konulardan başlayarak (${tekrarKonular.slice(0, 3).map((t) => t.konu).join(', ')}) kısa bir pekiştirme yapılabilir.`)
    if (yanlisKonular.length && !tekrarKonular.length) oneriler.push(`Bu denemede yanlış yaptığı konulara (${yanlisKonular.slice(0, 3).join(', ')}) birkaç soruyla dönülebilir.`)
    if (bSatir.some((d) => d.q > 0 && d.b / d.q >= 0.25)) oneriler.push('Boş bıraktığı soru sayısı yüksek; süreli kısa çalışmalarla soruya başlama cesareti desteklenebilir.')
    if (bSatir.some((d) => d.d > 0 && d.y / d.d >= 0.5)) oneriler.push('Yanlışları doğrularına göre fazla; çözüm sonrası kontrol adımı alışkanlık hâline getirilebilir.')
    if (bSatir.some((d) => d.yon === 'yukselis')) oneriler.push('Bu dersteki artışını kendisine söylemek motivasyonunu destekler.')
    if (bSatir.some((d) => d.yon === 'dusus')) oneriler.push('Düşüşün nedenini (konu, süre, dikkat) kısa bir sohbetle öğrenmek faydalı olur; gerekirse rehber öğretmenle paylaşılabilir.')
    bransBolumu = { ad, satirlar: bSatir, seri: seriB, yorumlar, yanlisKonular, tekrarKonular, konuNotu, oneriler }
  }

  // ---------- Öğretmene genel öneriler ----------
  const oneriler: string[] = []
  if (dusen.length >= 2) oneriler.push('Birden fazla derste düşüş var; dönemsel bir yorgunluk ya da motivasyon durumu olabilir, rehber öğretmenle görüşmek iyi olur.')
  if (artan.length >= 2) oneriler.push('Birden fazla derste artış var; emeğini görünür kılmak için kısa bir olumlu geri bildirim verilebilir.')
  if (fark != null && fark < -3) oneriler.push('Toplam netteki düşüş belirgin; bir sonraki denemede aynı eğilim sürerse görüşme planlanabilir.')
  if (!oneriler.length) oneriler.push('Genel tablo dengeli; mevcut çalışma düzeninin sürmesi yeterli görünüyor.')

  return {
    deneme: denemeAdi,
    net,
    onceki,
    fark,
    sinifOrt,
    sinifFark,
    giren: buSinif.length,
    kendiOrt,
    denemeSayisi: R.exams.length,
    genel,
    dersler,
    brans: bransBolumu,
    bransNotu,
    oneriler,
  }
}

function dersYorumu(r: DersSatiri): string {
  const p: string[] = []
  if (r.fark == null) p.push(`${r.d} doğru, ${r.y} yanlış, ${r.b} boş`)
  else if (r.yon === 'yukselis') p.push(`${n2(r.fark)} net arttı`)
  else if (r.yon === 'dusus') p.push(`${n2(r.fark)} net düştü`)
  else if (r.fark > 0.005) p.push(`küçük bir artış (+${n2(r.fark)})`)
  else if (r.fark < -0.005) p.push(`küçük bir düşüş (−${n2(r.fark)})`)
  else p.push('önceki denemeyle aynı')
  if (r.sinifFark != null && Math.abs(r.sinifFark) > ESIK) p.push(r.sinifFark > 0 ? 'sınıf ortalamasının üstünde' : 'sınıf ortalamasının altında')
  if (r.q > 0 && r.b / r.q >= 0.3) p.push('boş sayısı yüksek')
  return p.join(', ')
}

/** Branş dersi için günlük dilde ayrıntılı yorumlar (yalnız sayılardan). */
function bransYorumlari(r: DersSatiri, s: SubjectDef): string[] {
  const out: string[] = []
  const soru = r.d + r.y + r.b
  out.push(
    `${bul(s)} ${soru} soruda ${r.d} doğru, ${r.y} yanlış, ${r.b} boş var; neti ${fmt(r.net, 2)}.`.replace(/^./, (c) => c.toLocaleUpperCase('tr')),
  )
  if (r.onceki != null && r.fark != null) {
    if (r.yon === 'yukselis') out.push(`Bir önceki denemede ${fmt(r.onceki, 2)} netti; ${n2(r.fark)} net artışla güzel bir ilerleme gösterdi.`)
    else if (r.yon === 'dusus') out.push(`Bir önceki denemede ${fmt(r.onceki, 2)} netti; ${n2(r.fark)} net düşüş yaşadı.`)
    else out.push(`Bir önceki denemede ${fmt(r.onceki, 2)} netti; bu derste sonuçları istikrarlı.`)
  }
  if (r.kendiOrt != null) {
    const k = r.net - r.kendiOrt
    if (Math.abs(k) > ESIK) out.push(`Kendi ortalamasına (${fmt(r.kendiOrt, 2)}) göre ${k > 0 ? `${n2(k)} net yukarıda` : `${n2(k)} net aşağıda`}.`)
  }
  if (r.sinifOrt != null && r.sinifFark != null)
    out.push(
      Math.abs(r.sinifFark) <= ESIK
        ? `Sınıfın bu dersteki ortalaması ${fmt(r.sinifOrt, 2)}; öğrenci sınıfla aynı düzeyde.`
        : r.sinifFark > 0
          ? `Sınıfın bu dersteki ortalaması ${fmt(r.sinifOrt, 2)}; öğrenci ${n2(r.sinifFark)} net önde.`
          : `Sınıfın bu dersteki ortalaması ${fmt(r.sinifOrt, 2)}; öğrenci ${n2(r.sinifFark)} net geride.`,
    )
  if (r.q > 0) {
    const oran = Math.round((Math.max(0, r.net) / r.q) * 100)
    out.push(
      oran >= 85
        ? `Netinin soru sayısına oranı %${oran}; bu derste oldukça rahat.`
        : oran >= 60
          ? `Netinin soru sayısına oranı %${oran}; temel oturmuş, birkaç konuyla daha da yükselebilir.`
          : oran >= 35
            ? `Netinin soru sayısına oranı %${oran}; desteklendiğinde hızlı artış gösterebileceği bir aralıkta.`
            : `Netinin soru sayısına oranı %${oran}; temel konulardan başlayan adım adım bir çalışma iyi gelir.`,
    )
  }
  if (soru > 0 && r.b / soru >= 0.3) out.push(`Boş sayısı (${r.b}) dikkat çekiyor; konuyu bilmediği için mi yoksa süre yetmediği için mi boş bıraktığını sormak faydalı olur.`)
  else if (r.b === 0 && soru > 0) out.push('Hiç boş bırakmamış; bütün sorulara cevap vermeye çalışmış.')
  if (r.d > 0 && r.y / r.d >= 0.5) out.push(`Yanlış sayısı (${r.y}) doğrularının yarısını geçiyor; acele ya da işlem hatası olup olmadığına bakılabilir.`)
  else if (r.y === 0 && r.d > 0) out.push('Bu derste hiç yanlışı yok.')
  return out
}
