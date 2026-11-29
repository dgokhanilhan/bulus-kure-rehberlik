// npm run tanitim → dört tanıtım kitapçığını baştan üretir.
//
//   1. demo-veri.mjs   kurgusal demo verisi (tanitim/.yerel/seed.sql + demo.json)
//   2. ortam.mjs       ayrı yerel Supabase yığını "bk-tanitim" (portlar 554xx): başlat, sıfırla, tohumla
//   3. gorseller.mjs   galeri ve "Çözemedim" görselleri (yığının deposuna yüklenir)
//   4. cek.mjs         uygulamayı tanıtım yığınına bağlı derler, her ekranı bilgisayar + telefon boyutunda çeker
//   5. kitapcik.mjs    HTML şablonlarından PDF (tanitim/cikti/*.pdf)
//
// Ortak yerel veritabanına (supabase start) dokunmaz. Seçenekler:
//   --durdur          bitince tanıtım yığınını kapatır
//   --ekran-yok       ekranları yeniden çekmez; yalnız PDF'leri yeniden üretir (metin değişikliği için hızlı)
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BURA = path.dirname(fileURLToPath(import.meta.url))
const var_ = (k) => process.argv.includes(`--${k}`)

function calistir(betik, ...arg) {
  console.log(`\n▶ ${betik} ${arg.join(' ')}`)
  const r = spawnSync(process.execPath, [path.join(BURA, betik), ...arg], { stdio: 'inherit' })
  if (r.status !== 0) {
    console.error(`✗ ${betik} başarısız (çıkış ${r.status})`)
    process.exit(r.status ?? 1)
  }
}

const t0 = Date.now()
if (!var_('ekran-yok')) {
  calistir('demo-veri.mjs')
  calistir('ortam.mjs', 'baslat')
  calistir('gorseller.mjs')
  calistir('cek.mjs')
}
calistir('kitapcik.mjs')
if (var_('durdur')) calistir('ortam.mjs', 'durdur')
console.log(`\n✓ Bitti (${Math.round((Date.now() - t0) / 1000)} sn). PDF'ler: tanitim/cikti/`)
