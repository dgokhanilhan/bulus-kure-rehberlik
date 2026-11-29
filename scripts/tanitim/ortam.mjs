// Tanıtım kitapçıkları için AYRI yerel Supabase yığını.
// Paylaşılan geliştirme veritabanına (supabase/, 5432x portları) ve e2e test verisine dokunmaz:
// ayrı proje kimliği (bk-tanitim), ayrı Docker kapları ve 5542x portları kullanır. Her çalıştırmada sıfırdan kurulur.
//
//   node scripts/tanitim/ortam.mjs hazirla   → tanitim/.yerel/supabase (config + migration + demo seed)
//   node scripts/tanitim/ortam.mjs baslat    → yığını başlatır ve veritabanını demo verisiyle sıfırlar
//   node scripts/tanitim/ortam.mjs tohumla   → yalnız demo verisini yeniden yükler (veritabanı sıfırlanmadan önce)
//   node scripts/tanitim/ortam.mjs durdur    → yığını durdurur (veri silinir)
//   node scripts/tanitim/ortam.mjs durum     → adres ve anahtarları yazar (JSON)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const YEREL = path.join(KOK, 'tanitim', '.yerel')
const SB = path.join(YEREL, 'supabase')
export const DB_KABI = 'supabase_db_bk-tanitim'
const LF = (s) => s.split('\r\n').join('\n')

/** Ana config.toml'dan türetilir: proje kimliği ve portlar değişir, gereksiz servisler kapanır. */
export function hazirla() {
  rmSync(SB, { recursive: true, force: true })
  mkdirSync(path.join(SB, 'migrations'), { recursive: true })
  let cfg = LF(readFileSync(path.join(KOK, 'supabase', 'config.toml'), 'utf8'))
  cfg = cfg
    .replace(/^project_id = .*$/m, 'project_id = "bk-tanitim"')
    .replace(/\b543(\d\d)\b/g, '554$1')
    .replace('inspector_port = 8083', 'inspector_port = 8093')
    // Ekran görüntüsü için gerekmeyen servisler (bellek): Studio, e-posta kutusu, edge runtime
    .replace(/(\[studio\]\s*\n\s*enabled = )true/, '$1false')
    .replace(/(\[local_smtp\]\s*\n\s*enabled = )true/, '$1false')
    .replace(/(\[edge_runtime\]\s*\n\s*enabled = )true/, '$1false')
    // Uygulama tanıtım için ayrı portta açılır
    .replace('site_url = "http://localhost:5173"', 'site_url = "http://localhost:5199"')
  writeFileSync(path.join(SB, 'config.toml'), cfg)
  // Migration'lar CI'daki (Linux) gibi LF satır sonuyla kopyalanır: bazı yamalar fonksiyon metnini birebir arar
  for (const f of readdirSync(path.join(KOK, 'supabase', 'migrations')))
    writeFileSync(path.join(SB, 'migrations', f), LF(readFileSync(path.join(KOK, 'supabase', 'migrations', f), 'utf8')))
  const seed = path.join(YEREL, 'demo-seed.sql')
  if (!existsSync(seed)) throw new Error('Önce demo verisini üret: node scripts/tanitim/demo-veri.mjs')
  writeFileSync(path.join(SB, 'seed.sql'), readFileSync(seed))
}

function sb(args, opts = {}) {
  const r = spawnSync('npx', ['supabase', ...args, '--workdir', `"${YEREL}"`], { cwd: KOK, stdio: opts.sessiz ? 'pipe' : 'inherit', shell: true, encoding: 'utf8' })
  if (r.status !== 0 && !opts.hataYok) throw new Error(`supabase ${args.join(' ')} başarısız (${r.status})\n${r.stderr ?? ''}`)
  return r
}

export function acikMi() {
  return sb(['status', '-o', 'json'], { sessiz: true, hataYok: true }).status === 0
}

export function baslat() {
  hazirla()
  // Yığın açıksa yeniden başlatılmaz; veritabanı her seferinde sıfırlanır (migration'lar baştan)
  if (!acikMi()) sb(['start', '-x', 'studio,mailpit,inbucket,logflare,vector,edge-runtime,imgproxy,supavisor,postgres-meta'])
  sb(['db', 'reset', '--no-seed'])
  tohumla()
}

/** Demo seed'i doğrudan veritabanı kabına psql ile yükler (hata satırını gösterir; tek işlem: hepsi ya da hiçbiri). */
export function tohumla() {
  const sql = readFileSync(path.join(SB, 'seed.sql'))
  const r = spawnSync('docker', ['exec', '-i', DB_KABI, 'psql', '-v', 'ON_ERROR_STOP=1', '-q', '-U', 'postgres', '-d', 'postgres'], { input: sql, encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(`Demo verisi yüklenemedi:\n${r.stderr}`)
}

export function durum() {
  const r = sb(['status', '-o', 'json'], { sessiz: true })
  const j = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')))
  return { url: j.API_URL, anon: j.ANON_KEY, service: j.SERVICE_ROLE_KEY }
}

export function durdur() {
  sb(['stop', '--no-backup'], { hataYok: true })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const k = process.argv[2]
  if (k === 'hazirla') hazirla()
  else if (k === 'baslat') baslat()
  else if (k === 'tohumla') (hazirla(), tohumla())
  else if (k === 'durdur') durdur()
  else if (k === 'durum') console.log(JSON.stringify(durum(), null, 2))
  else console.log('Kullanım: node scripts/tanitim/ortam.mjs hazirla|baslat|tohumla|durdur|durum')
}
