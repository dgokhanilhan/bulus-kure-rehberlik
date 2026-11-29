// Tanıtım ekran görüntüleri: uygulamanın (ve akıllı tahta programının) üretim derlemesini ayrı tanıtım ortamına
// (scripts/tanitim/ortam.mjs) bağlı açar, tanitim/icerik/ekranlar.mjs'deki her ekranı bilgisayar (1440×900) ve telefon
// (390×844) boyutunda 2x çözünürlükte çeker. İşaretlerin (numaralı açıklamalar) yerleri de ölçülür: tanitim/ekranlar/manifest.json.
//
//   node scripts/tanitim/cek.mjs                  → derle + hepsini çek
//   node scripts/tanitim/cek.mjs --derleme-yok    → mevcut derlemeyle çek
//   node scripts/tanitim/cek.mjs --yalniz=id1,o-*  → yalnız seçilen ekranlar (manifest korunur)
//   node scripts/tanitim/cek.mjs --dokum          → her ekranın görünen başlık/düğme metinlerini de yazar (işaret seçicisi bulmak için)
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { generateSync } from 'otplib'
import { durum, YEREL } from './ortam.mjs'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIST = join(YEREL, 'dist')
const TAHTA_DIST = join(YEREL, 'tahta-dist')
const CIKTI = join(KOK, 'tanitim', 'ekranlar')
const PORT = 5199
const BASE = `http://localhost:${PORT}`
export const BOYUT = {
  masaustu: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  telefon: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
}

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`))
const demo = JSON.parse(readFileSync(join(YEREL, 'demo.json'), 'utf8'))
const env = durum()

// ---------------------------------------------------------------- derleme ve sunucu
function derle() {
  console.log('Uygulama derleniyor (tanıtım ortamına bağlı üretim derlemesi)…')
  const e = { ...process.env, VITE_SUPABASE_URL: env.url, VITE_SUPABASE_ANON_KEY: env.anon, VITE_DEMO: '0', VITE_SURUM: 'tanitim' }
  for (const cmd of ['node scripts/prepare-program-ocr.mjs', `npx vite build --outDir "${DIST}" --emptyOutDir`]) {
    const r = spawnSync(cmd, { cwd: KOK, env: e, stdio: 'inherit', shell: true })
    if (r.status !== 0) throw new Error(`${cmd} başarısız`)
  }
  const r = spawnSync(`npx vite build --config tahta/vite.config.ts --outDir "${TAHTA_DIST}" --emptyOutDir`, { cwd: KOK, env: e, stdio: 'inherit', shell: true })
  if (r.status !== 0) throw new Error('tahta derlemesi başarısız')
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.ttf': 'font/ttf' }
function sunucu() {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      let url = decodeURIComponent((req.url ?? '/').split('?')[0])
      // /__tahta/… akıllı tahta programı; geri kalanı uygulama (bilinmeyen yol → index.html)
      const tahta = url.startsWith('/__tahta/')
      if (tahta) url = url.slice('/__tahta'.length)
      const root = (tahta ? TAHTA_DIST : DIST) + path.sep
      let file = normalize(join(root, url))
      if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
      res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
      res.end(readFileSync(file))
    }).listen(PORT, () => ok(s))
  })
}

// ---------------------------------------------------------------- oturumlar
const svc = createClient(env.url, env.service, { auth: { persistSession: false, autoRefreshToken: false } })
const oturumlar = {}
/** Hesap için oturum açar; yönetici için TOTP kaydı yapıp aal2 oturumu alır. Sonuç localStorage'a yazılacak oturumdur. */
export function oturum(hesap) {
  return (oturumlar[hesap] ??= oturumAc(hesap))
}
async function oturumAc(hesap) {
  const [email, pass] = demo.hesaplar[hesap]
  const c = createClient(env.url, env.anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: pass })
  if (error) throw new Error(`${hesap}: ${error.message}`)
  let session = data.session
  if (hesap === 'admin') {
    const f = await c.auth.mfa.listFactors()
    for (const x of f.data?.all ?? []) await svc.auth.admin.mfa.deleteFactor({ userId: data.user.id, id: x.id })
    const en = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `tanitim-${Date.now()}` })
    if (en.error) throw en.error
    const v = await c.auth.mfa.challengeAndVerify({ factorId: en.data.id, code: generateSync({ secret: en.data.totp.secret }) })
    if (v.error) throw v.error
    session = (await c.auth.getSession()).data.session
  }
  return session
}

// ---------------------------------------------------------------- çekim
const gunSaat = new Date(`${demo.gun}T${demo.saat}:00+03:00`)
async function sayfaAc(browser, boyut, ekran) {
  const ctx = await browser.newContext({ ...BOYUT[boyut], locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: 'light', reducedMotion: 'reduce' })
  const ls = {}
  const ss = {}
  let s = null
  if (ekran.hesap) {
    s = await oturum(ekran.hesap)
    ls['bk-auth'] = JSON.stringify(s)
    if (ekran.cocuk) ls['bk.cocuk'] = JSON.stringify({ uid: s.user.id, sid: typeof ekran.cocuk === 'function' ? ekran.cocuk(demo) : ekran.cocuk })
    Object.assign(ss, ekran.ss?.(s, demo))
  }
  if (ekran.tahta) ls['bk-tahta-anahtari'] = demo.tahtaAnahtar
  Object.assign(ls, ekran.ls?.(demo, s))
  await ctx.addInitScript(([v, w]) => {
    if (sessionStorage.getItem('tanitim.ls')) return
    sessionStorage.setItem('tanitim.ls', '1')
    for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x)
    for (const [k, x] of Object.entries(w)) sessionStorage.setItem(k, x)
  }, [ls, ss])
  const page = await ctx.newPage()
  if (!ekran.gercekSaat) await page.clock.setFixedTime(ekran.saat ? new Date(`${demo.gun}T${ekran.saat}:00+03:00`) : gunSaat)
  page.on('pageerror', (e) => console.warn(`  [${ekran.id}/${boyut}] sayfa hatası: ${e.message.slice(0, 160)}`))
  return { ctx, page }
}

async function bekle(page, ekran) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
  if (ekran.bekle) await page.locator(ekran.bekle).first().waitFor({ state: 'visible', timeout: 15000 })
  await page.waitForFunction(() => !document.querySelector('.spinner, [aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(ekran.sure ?? 600)
}

async function isaretOlc(page, isaretler = [], boyut) {
  const vp = page.viewportSize()
  const sonuc = []
  for (const [i, m] of isaretler.entries()) {
    const sec = typeof m.sec === 'object' ? m.sec[boyut] : m.sec
    if (!sec) continue
    const loc = page.locator(sec).locator('visible=true').first()
    const box = await loc.boundingBox({ timeout: 2000 }).catch(() => null)
    if (!box || box.width === 0 || box.y > vp.height || box.y + box.height < 0) {
      console.warn(`  işaret bulunamadı/görünmüyor (${boyut}): ${i + 1}. ${sec}`)
      continue
    }
    sonuc.push({ n: i + 1, x: (box.x + box.width / 2) / vp.width, y: (box.y + box.height / 2) / vp.height, w: box.width / vp.width, h: box.height / vp.height })
  }
  return sonuc
}

/** Görünen başlık, düğme, sekme ve bağlantılar: işaret seçicisi yazarken bakılır. */
function metinDokumu(page) {
  return page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('h1,h2,h3,h4,button,a,[role=tab],label,th,summary,.card-title,.ttl')) {
      const r = el.getBoundingClientRect()
      if (!r.width || r.bottom < 0 || r.top > innerHeight) continue
      const t = (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 70)
      if (t) out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} | ${t}`)
    }
    return out
  })
}

async function cek(browser, ekran, manifest) {
  const kayit = { id: ekran.id, baslik: ekran.baslik ?? ekran.id }
  for (const boyut of ekran.boyutlar ?? ['masaustu', 'telefon']) {
    const { ctx, page } = await sayfaAc(browser, boyut, ekran)
    try {
      const yol = typeof ekran.yol === 'function' ? await ekran.yol(demo) : ekran.yol
      await page.goto(BASE + yol, { waitUntil: 'domcontentloaded' })
      await bekle(page, ekran)
      if (ekran.eylem) await ekran.eylem(page, { boyut, demo, BASE })
      if (ekran[`eylem_${boyut}`]) await ekran[`eylem_${boyut}`](page, { boyut, demo, BASE })
      if (ekran.eylem || ekran[`eylem_${boyut}`]) await bekle(page, { ...ekran, bekle: ekran.sonra })
      if (ekran.kaydir) {
        const sec = typeof ekran.kaydir === 'object' ? ekran.kaydir[boyut] : ekran.kaydir
        if (sec) await page.locator(sec).locator('visible=true').first().evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -110) }, null, { timeout: 4000 }).catch(() => console.log(`  kaydırma öğesi yok (${boyut}): ${sec}`))
        await page.waitForTimeout(300)
      }
      // İmleç ve odak halkası görüntüye girmesin
      await page.mouse.move(0, 0).catch(() => {})
      await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null))
      const dosya = `${ekran.id}-${boyut}.jpg`
      await page.screenshot({ path: join(CIKTI, dosya), type: 'jpeg', quality: 88, animations: 'disabled', caret: 'hide' })
      kayit[boyut] = { dosya, isaretler: await isaretOlc(page, ekran.isaretler, boyut) }
      if (arg('dokum')) writeFileSync(join(CIKTI, `${ekran.id}-${boyut}.txt`), (await metinDokumu(page)).join(String.fromCharCode(10)))
    } catch (e) {
      console.error(`  ✗ ${ekran.id}/${boyut}: ${e.message.split('\n')[0]}`)
      await page.screenshot({ path: join(CIKTI, `${ekran.id}-${boyut}-HATA.png`) }).catch(() => {})
      kayit.hata = true
    } finally {
      await ctx.close()
    }
  }
  manifest[ekran.id] = kayit
  console.log(`  ${kayit.hata ? '✗' : '✓'} ${ekran.id}`)
}

async function main() {
  mkdirSync(CIKTI, { recursive: true })
  if (!arg('derleme-yok') || !existsSync(join(DIST, 'index.html'))) derle()
  const { EKRANLAR } = await import(pathToFileURL(join(KOK, 'tanitim', 'icerik', 'ekranlar.mjs')).href + `?t=${Date.now()}`)
  const yalniz = arg('yalniz')?.split('=')[1]?.split(',')
  const liste = yalniz ? EKRANLAR.filter((e) => yalniz.some((y) => e.id === y || (y.endsWith('*') && e.id.startsWith(y.slice(0, -1))))) : EKRANLAR
  const mPath = join(CIKTI, 'manifest.json')
  const manifest = yalniz && existsSync(mPath) ? JSON.parse(readFileSync(mPath, 'utf8')) : {}
  const srv = await sunucu()
  const browser = await chromium.launch()
  console.log(`${liste.length} ekran çekiliyor (demo günü ${demo.gun} ${demo.saat})…`)
  try {
    // Aynı anda 3 ekran: hız
    const kuyruk = [...liste]
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (kuyruk.length) await cek(browser, kuyruk.shift(), manifest)
      }),
    )
  } finally {
    await browser.close()
    srv.close()
  }
  manifest._demo = { gun: demo.gun, saat: demo.saat, uretim: new Date().toISOString() }
  writeFileSync(mPath, JSON.stringify(manifest, null, 2))
  const hatali = liste.filter((e) => manifest[e.id]?.hata).map((e) => e.id)
  if (hatali.length) {
    console.error(`Hatalı ekranlar: ${hatali.join(', ')}`)
    process.exitCode = 1
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main()
