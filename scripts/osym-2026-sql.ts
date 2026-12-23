// 2026-YKS hedef programları migration'ı: ÖSYM Tablo-4 (lisans) ya da Tablo-3 (ön lisans) + başarı sırası.
// Kullanım: npx jiti scripts/osym-2026-sql.ts <tablo.xlsx> <sira.json {"kod": sıra}> <kaynak-url> <"Tablo-4"|"Tablo-3"> > supabase/migrations/….sql
// Sıra, ÖSYM'nin yığınsal puan dağılımına uymuyorsa ya da kaynakta yoksa boş bırakılır; tahmin edilmez.
import { readFileSync } from 'node:fs'
import readXlsxFile from 'read-excel-file/node'
import { YKS_ADAY_2026, osymTablo4, type PuanTuru } from '../src/lib/hedef'

const [file, siraF, kaynak, tablo] = process.argv.slice(2) as [string, string, string, string]
// "2026-YKS Yerleştirme Puanlarının Yığınsal Dağılımı": P[i] ve üstü aday sayısı. Boşluk (null): PDF metninde okunamayan satır, denetlenmez.
const P = [550, 530, 510, 490, 470, 450, 430, 410, 390, 370, 350, 330, 310, 290, 270, 250, 230, 210, 190, 170, 150, 130, 115]
const D: Partial<Record<PuanTuru, (number | null)[]>> = {
  TYT: [112, 2045, 8638, 22600, 45313, 76021, 115071, 163211, 225038, 305570, 412011, 553526, 735519, 961261, 1219171, 1499060, 1782951, 2033331, 2166477, 2186977, 2187734, 2187742, 2187743],
  SAY: [154, 3500, 12887, 27402, 44919, 63669, 83511, 105112, 129485, 157778, 191247, 232317, 282213, 344726, 425443, 533920, 681176, 858167, 1019046, 1117304, 1135198, 1135713, 1135718],
  EA: [12, 98, 394, 1118, 2482, 5299, 12363, 29700, 58772, 97839, 148570, 215631, 307918, 429479, 585271, 775922, 990764, 1196809, 1347025, 1412649, 1421093, 1421289, 1421290],
  DIL: [14, 231, 942, 2252, 4241, 7472, 12254, 18566, 26352, 34585, 43129, 51784, 60948, 70670, 81109, 92274, 104127, 116152, 125789, 131233, 132714, 132825, 132826],
}
const raw = (await readXlsxFile(readFileSync(file))) as unknown as { data: unknown[][] }[] | unknown[][]
const rows = (Array.isArray(raw[0]) ? raw : (raw[0] as { data: unknown[][] }).data) as unknown[][]
const { programlar: hepsi, atlanan, hata } = osymTablo4(rows, 2026)
// Yalnız KKTC vatandaşlarının ya da meslek lisesi mezunlarının (M.T.O.K.) yerleşebildiği kontenjanlar öğrencilere önerilmesin
const programlar = hepsi.filter((p) => !/\(KKTC Uyruklu\)|\(M\.T\.O\.K\.\)/.test(p.program ?? ''))
if (hata) throw new Error(hata)
const sira = JSON.parse(readFileSync(siraF, 'utf8')) as Record<string, number>
let uymayan = 0
const sirali = programlar.map((p) => {
  const s = sira[p.kod]
  if (!s || p.taban_puan === null) return { ...p, s: null, y: null }
  const d = D[p.puan_turu!]
  if (d) {
    const i = P.findIndex((x) => x <= p.taban_puan!)
    const alt = i < 1 ? 0 : d[i - 1]!, ust = i < 0 ? d.at(-1)! : d[i]!
    if (s < alt! * 0.97 || s > ust! * 1.03) {
      uymayan++
      return { ...p, s: null, y: null }
    }
  }
  return { ...p, s, y: Math.max(0.0001, Math.round((s / YKS_ADAY_2026[p.puan_turu!]) * 1e6) / 1e4) }
})
process.stderr.write(`${programlar.length} program, ${atlanan} atlanan, ${sirali.filter((p) => p.s).length} sıralı, ${uymayan} dağılıma uymayan, il yok ${programlar.filter((p) => !p.il).length}\n`)
// 2026 tablosunda fakülte adları tamamen büyük harf: "MÜHENDİSLİK FAKÜLTESİ" → "Mühendislik Fakültesi"
const baslik = (v: string | null) =>
  v &&
  v
    .split(' ')
    .map((w, i) => {
      const k = w.toLocaleLowerCase('tr')
      return i > 0 && /^(ve|ile)$/.test(k) ? k : k.replace(/(^|[(\-/.])(\p{L})/gu, (_, a: string, h: string) => a + h.toLocaleUpperCase('tr'))
    })
    .join(' ')
    .replace(/\bKktc\b/g, 'KKTC')
const q = (v: string | null | undefined) => (v == null ? 'null' : `'${v.replace(/'/g, "''")}'`)
const n = (v: number | null | undefined) => (v == null ? 'null' : String(v))
const out = [
  `-- 2026-YKS programları: ÖSYM "En Küçük ve En Büyük Puanlar (${tablo.toUpperCase()})", genel kontenjan. Yerleşik satırlar (school_id boş). Yalnız ekleme.`,
  `-- Kaynak: ${kaynak} (18.08.2026)`,
  `-- Başarı sırası: YÖK Atlas 2026 (github.com/niedy707/osym derlemesi), ÖSYM puan dağılımıyla denetlendi; yoksa boş. Yüzdelik = sıra / o puan türünde puanı hesaplanan aday.`,
  `-- ${programlar.length} program, ${sirali.filter((p) => p.s).length} programda başarı sırası. Üretim: scripts/osym-2026-sql.ts`,
]
for (let i = 0; i < sirali.length; i += 500) {
  out.push('insert into hedef_programlar (school_id, sinav, yil, kod, kurum, il, birim, program, puan_turu, taban_puan, tavan_puan, basari_sirasi, yuzdelik, kontenjan, yerlesen, kaynak) values')
  out.push(sirali.slice(i, i + 500)
    .map((p) => `(null,'YKS',2026,${q(p.kod)},${q(p.kurum)},${q(p.il)},${q(baslik(p.birim))},${q(p.program)},${q(p.puan_turu)},${n(p.taban_puan)},${n(p.tavan_puan)},${n(p.s)},${n(p.y)},${n(p.kontenjan)},${n(p.yerlesen)},'ÖSYM 2026 ${tablo} · YÖK Atlas')`)
    .join(',\n'))
  out.push(`on conflict (coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid), sinav, yil, kod) do nothing;`)
}
process.stdout.write(out.join('\n') + '\n')
