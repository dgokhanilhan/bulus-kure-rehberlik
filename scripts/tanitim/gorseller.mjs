// Demo galerisi ve "Çözemedim" soru fotoğrafları: insan içermeyen çizimler üretir (SVG → JPEG, Playwright)
// ve tanıtım ortamının depolama kovalarına yükler. Liste demo-veri.mjs'in yazdığı demo.json → gorseller'dan gelir.
//
//   node scripts/tanitim/gorseller.mjs
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { durum, YEREL } from './ortam.mjs'

function mulberry(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const W = 1600
const H = 1067

// ---------------------------------------------------------------- sahneler
function bilim(k) {
  const r = mulberry(100 + k)
  const renk = ['#22c55e', '#f97316', '#3b82f6', '#e11d48', '#a855f7', '#eab308']
  const sise = (x, y, s, c) => `
    <g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-30 -160 h60 v70 l70 150 a30 30 0 0 1 -27 45 h-146 a30 30 0 0 1 -27 -45 l70 -150z" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.75)" stroke-width="6"/>
      <path d="M-62 -20 h124 l42 80 a30 30 0 0 1 -27 45 h-154 a30 30 0 0 1 -27 -45z" fill="${c}" opacity=".9"/>
      ${Array.from({ length: 6 }, () => `<circle cx="${-40 + r() * 80}" cy="${-10 + r() * 70}" r="${4 + r() * 9}" fill="rgba(255,255,255,.55)"/>`).join('')}
      <rect x="-38" y="-178" width="76" height="22" rx="8" fill="rgba(255,255,255,.8)"/>
    </g>`
  const atom = (x, y, s) => `
    <g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="5">
      <ellipse rx="120" ry="42"/><ellipse rx="120" ry="42" transform="rotate(60)"/><ellipse rx="120" ry="42" transform="rotate(-60)"/>
      <circle r="18" fill="#fbbf24" stroke="none"/>
    </g>`
  const n = 2 + (k % 3)
  return `
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${['#0f2c5c', '#123f4a', '#2b1d5c', '#0d3b3b'][k % 4]}"/><stop offset="1" stop-color="${['#1b6b8f', '#1f8a70', '#5b3fa0', '#19707a'][k % 4]}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    ${Array.from({ length: 40 }, () => `<circle cx="${r() * W}" cy="${r() * H * 0.6}" r="${1 + r() * 3}" fill="rgba(255,255,255,${0.2 + r() * 0.5})"/>`).join('')}
    <rect y="${H * 0.78}" width="${W}" height="${H * 0.22}" fill="rgba(0,0,0,.25)"/>
    ${Array.from({ length: n }, (_, i) => sise(260 + i * (1080 / n) + r() * 80, H * 0.72, 1.1 + r() * 0.6, renk[(k + i * 2) % renk.length])).join('')}
    ${atom(W * (0.72 + r() * 0.12), H * (0.22 + r() * 0.1), 1 + r() * 0.5)}
    <circle cx="${W * 0.16}" cy="${H * 0.2}" r="${70 + r() * 40}" fill="#fbbf24" opacity=".85"/>
    <ellipse cx="${W * 0.16}" cy="${H * 0.2}" rx="150" ry="28" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="6" transform="rotate(-18 ${W * 0.16} ${H * 0.2})"/>`
}

function voleybol(k) {
  const r = mulberry(200 + k)
  const top = (x, y, s) => `
    <g transform="translate(${x} ${y}) scale(${s}) rotate(${r() * 90})">
      <circle r="90" fill="#fde047" stroke="#1e3a8a" stroke-width="7"/>
      <path d="M-88 -20 C -30 -10 30 -60 50 -75 M-60 66 C -20 10 40 0 88 10 M0 -90 C 10 -20 -10 40 -40 82" fill="none" stroke="#1e3a8a" stroke-width="7"/>
      <path d="M-88 -20 C -30 -10 30 -60 50 -75 L 70 -55 C 40 -30 -20 10 -85 15z" fill="#2563eb" opacity=".85"/>
    </g>`
  const kupa = `
    <g transform="translate(${W * 0.8} ${H * 0.62}) scale(1.4)">
      <path d="M-70 -120 h140 v40 a70 70 0 0 1 -140 0z" fill="#fbbf24"/>
      <path d="M-70 -110 h-30 a30 30 0 0 0 30 50 M70 -110 h30 a30 30 0 0 1 -30 50" fill="none" stroke="#fbbf24" stroke-width="10"/>
      <rect x="-14" y="-12" width="28" height="50" fill="#f59e0b"/><rect x="-55" y="38" width="110" height="26" rx="6" fill="#92400e"/>
      <text y="-60" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="800" font-size="34" fill="#92400e">1</text>
    </g>`
  return `
    <defs>
      <linearGradient id="z" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706"/><stop offset="1" stop-color="#9a3412"/></linearGradient>
      <linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${['#1e3a8a', '#0f766e', '#334155', '#1e40af'][k % 4]}"/><stop offset="1" stop-color="#0f172a"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#d)"/>
    ${Array.from({ length: 7 }, (_, i) => `<circle cx="${120 + i * 230}" cy="70" r="26" fill="rgba(255,255,255,.85)"/><path d="M${120 + i * 230 - 60} 70 L${120 + i * 230 - 200} ${H * 0.6} L${120 + i * 230 + 200} ${H * 0.6} L${120 + i * 230 + 60} 70z" fill="rgba(255,255,255,.04)"/>`).join('')}
    <path d="M0 ${H * 0.6} L${W} ${H * 0.6} L${W} ${H} L0 ${H}z" fill="url(#z)"/>
    <path d="M${W * 0.1} ${H} L${W * 0.3} ${H * 0.6} M${W * 0.9} ${H} L${W * 0.7} ${H * 0.6} M0 ${H * 0.82} H${W}" stroke="rgba(255,255,255,.75)" stroke-width="8"/>
    <rect x="${W * 0.495}" y="${H * 0.28}" width="14" height="${H * 0.42}" fill="#e2e8f0"/>
    <g opacity=".85">${Array.from({ length: 9 }, (_, i) => `<line x1="${W * 0.18}" y1="${H * 0.3 + i * 18}" x2="${W * 0.82}" y2="${H * 0.3 + i * 18}" stroke="#f8fafc" stroke-width="2"/>`).join('')}
    ${Array.from({ length: 36 }, (_, i) => `<line x1="${W * 0.18 + i * (W * 0.64 / 35)}" y1="${H * 0.3}" x2="${W * 0.18 + i * (W * 0.64 / 35)}" y2="${H * 0.3 + 144}" stroke="#f8fafc" stroke-width="2"/>`).join('')}
    <rect x="${W * 0.18}" y="${H * 0.29}" width="${W * 0.64}" height="16" fill="#f8fafc"/></g>
    ${top(W * (0.25 + r() * 0.4), H * (0.12 + r() * 0.12), 1 + r() * 0.4)}
    ${k % 3 === 2 ? kupa : `<g transform="translate(${W * 0.06} ${H * 0.08})"><rect width="360" height="120" rx="16" fill="rgba(0,0,0,.55)"/><text x="180" y="78" text-anchor="middle" font-family="Consolas, monospace" font-size="62" font-weight="700" fill="#fbbf24">${25} – ${18 + (k % 6)}</text></g>`}`
}

function doga(k) {
  const r = mulberry(300 + k)
  const agac = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-9" y="-10" width="18" height="60" fill="#5b3a1e"/><path d="M0 -200 L70 -60 H40 L90 20 H-90 L-40 -60 H-70z" fill="${c}"/></g>`
  const yaprak = () => `<path d="M0 0 C 14 -18 36 -18 44 0 C 36 18 14 18 0 0z" fill="${['#ea580c', '#f59e0b', '#dc2626', '#ca8a04'][Math.floor(r() * 4)]}" transform="translate(${r() * W} ${r() * H}) rotate(${r() * 360}) scale(${0.8 + r()})"/>`
  return `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${['#7dd3fc', '#fdba74', '#a5b4fc', '#93c5fd'][k % 4]}"/><stop offset="1" stop-color="#fef3c7"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#s)"/>
    <circle cx="${W * (0.2 + r() * 0.6)}" cy="${H * 0.22}" r="80" fill="#fff7ed" opacity=".9"/>
    <path d="M0 ${H * 0.55} L${W * 0.22} ${H * 0.25} L${W * 0.42} ${H * 0.5} L${W * 0.62} ${H * 0.2} L${W} ${H * 0.55} V${H} H0z" fill="#64748b" opacity=".55"/>
    <path d="M${W * 0.62} ${H * 0.2} L${W * 0.56} ${H * 0.28} L${W * 0.6} ${H * 0.27} L${W * 0.64} ${H * 0.3} L${W * 0.68} ${H * 0.27}z" fill="#f8fafc"/>
    <path d="M0 ${H * 0.68} C ${W * 0.3} ${H * 0.55} ${W * 0.6} ${H * 0.75} ${W} ${H * 0.6} V${H} H0z" fill="#65a30d"/>
    <path d="M0 ${H * 0.82} C ${W * 0.35} ${H * 0.72} ${W * 0.7} ${H * 0.9} ${W} ${H * 0.78} V${H} H0z" fill="#4d7c0f"/>
    <path d="M${W * 0.45} ${H} C ${W * 0.5} ${H * 0.85} ${W * 0.62} ${H * 0.8} ${W * 0.58} ${H * 0.66}" stroke="#d6b88a" stroke-width="60" fill="none" stroke-linecap="round"/>
    ${Array.from({ length: 9 }, () => agac(r() * W, H * (0.7 + r() * 0.2), 0.7 + r() * 0.8, ['#166534', '#c2410c', '#b45309', '#15803d'][Math.floor(r() * 4)])).join('')}
    ${Array.from({ length: 26 }, yaprak).join('')}`
}

function resim(k) {
  const r = mulberry(400 + k)
  const tablo = (x, y, w, h) => {
    const c = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#0ea5e9', '#facc15']
    const ic = Array.from({ length: 6 }, () => {
      const t = r()
      const cc = c[Math.floor(r() * c.length)]
      return t < 0.5
        ? `<circle cx="${r() * w}" cy="${r() * h}" r="${20 + r() * w * 0.25}" fill="${cc}" opacity=".85"/>`
        : `<rect x="${r() * w * 0.7}" y="${r() * h * 0.7}" width="${30 + r() * w * 0.4}" height="${30 + r() * h * 0.4}" fill="${cc}" opacity=".85" transform="rotate(${r() * 30 - 15})"/>`
    }).join('')
    return `<g transform="translate(${x} ${y})">
      <rect x="-22" y="-22" width="${w + 44}" height="${h + 44}" fill="#78350f"/><rect x="-10" y="-10" width="${w + 20}" height="${h + 20}" fill="#fef3c7"/>
      <svg width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${['#fff7ed', '#ecfeff', '#f5f3ff', '#f0fdf4'][Math.floor(r() * 4)]}"/>${ic}</svg>
      <rect x="${w / 2 - 50}" y="${h + 40}" width="100" height="26" rx="4" fill="#f8fafc"/>
    </g>`
  }
  const n = 2 + (k % 2)
  const w = n === 2 ? 440 : 330
  return `
    <rect width="${W}" height="${H}" fill="${['#e7e0d4', '#dfe7ea', '#ece4f0', '#e4ebe1'][k % 4]}"/>
    <rect y="${H * 0.8}" width="${W}" height="${H * 0.2}" fill="#a16207"/>
    <rect y="${H * 0.8}" width="${W}" height="8" fill="#713f12"/>
    ${Array.from({ length: n }, (_, i) => `<path d="M${(W / n) * (i + 0.5)} 0 L${(W / n) * (i + 0.5) - 160} ${H * 0.75} H${(W / n) * (i + 0.5) + 160}z" fill="rgba(255,255,255,.35)"/>`).join('')}
    ${Array.from({ length: n }, (_, i) => tablo((W / n) * (i + 0.5) - w / 2, H * 0.2, w, w * (0.9 + r() * 0.3))).join('')}`
}

function soru(i) {
  const metin =
    i === 0
      ? `<div class="s">7) <span class="m">(2<sup>5</sup> · 2<sup>3</sup>) ÷ 4<sup>2</sup></span> işleminin sonucu kaçtır?</div>
         <div class="c">A) 8 &nbsp;&nbsp; B) 16 &nbsp;&nbsp; C) 32 &nbsp;&nbsp; D) 64</div>
         <div class="k">2<sup>8</sup> ÷ 2<sup>…</sup> = ? &nbsp; <span class="x">??</span></div>`
      : `<div class="s">12) Şekildeki kapta A ve B noktalarındaki sıvı basınçlarını karşılaştırınız.</div>
         <svg width="420" height="300" style="margin:10px 0 0 60px"><path d="M20 20 V280 H400 V20" fill="none" stroke="#1f2937" stroke-width="5"/><rect x="23" y="90" width="374" height="187" fill="#93c5fd" opacity=".7"/><circle cx="120" cy="150" r="9" fill="#1f2937"/><text x="136" y="158" font-size="30">A</text><circle cx="290" cy="240" r="9" fill="#1f2937"/><text x="306" y="248" font-size="30">B</text></svg>
         <div class="k">P = d · g · h &nbsp; → &nbsp; h<sub>A</sub> ? h<sub>B</sub> <span class="x">??</span></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:1200px;height:1600px;overflow:hidden;background:radial-gradient(circle at 30% 20%,#c8a77e,#8b6a45)}
    .kagit{position:absolute;left:110px;top:120px;width:980px;height:1340px;background:#fffef7;transform:rotate(${i ? 2.2 : -1.8}deg);box-shadow:0 30px 60px rgba(0,0,0,.35);
      background-image:linear-gradient(transparent 63px,#bfdbfe 64px);background-size:100% 64px;font-family:'Segoe Print','Comic Sans MS',cursive;color:#1e3a8a;padding:120px 70px 0 150px;box-sizing:border-box}
    .kagit:before{content:'';position:absolute;left:110px;top:0;bottom:0;width:3px;background:#fca5a5}
    .s{font-size:40px;line-height:64px}.m{font-family:'Cambria Math',serif;font-size:46px}.c{font-size:40px;line-height:64px;margin-top:64px}
    .k{font-size:38px;line-height:64px;margin-top:128px;color:#334155}.x{color:#dc2626;font-weight:700;margin-left:20px}
    .golge{position:absolute;inset:0;background:linear-gradient(120deg,rgba(255,255,255,.18),transparent 40%,rgba(0,0,0,.12))}
  </style></head><body><div class="kagit">${metin}</div><div class="golge"></div></body></html>`
}

const SAHNE = { bilim, voleybol, doga, resim }

export async function gorselleriYukle() {
  const demo = JSON.parse(readFileSync(join(YEREL, 'demo.json'), 'utf8'))
  const env = durum()
  const svc = createClient(env.url, env.service, { auth: { persistSession: false, autoRefreshToken: false } })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  let n = 0
  try {
    for (const g of demo.gorseller ?? []) {
      if (g.tur.startsWith('soru-')) {
        await page.setViewportSize({ width: 1200, height: 1600 })
        await page.setContent(soru(g.k))
      } else {
        await page.setViewportSize({ width: W, height: H })
        await page.setContent(`<!doctype html><html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${SAHNE[g.tur](g.k)}</svg></body></html>`)
      }
      const buf = await page.screenshot({ type: 'jpeg', quality: 82 })
      const { error } = await svc.storage.from(g.kova).upload(g.yol, buf, { contentType: 'image/jpeg', upsert: true })
      if (error) throw new Error(`${g.kova}/${g.yol}: ${error.message}`)
      n++
    }
  } finally {
    await browser.close()
  }
  console.log(`${n} görsel yüklendi.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await gorselleriYukle()
