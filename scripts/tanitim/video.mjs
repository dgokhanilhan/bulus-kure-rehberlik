// Veli tanıtım videosu: tanitim/video/senaryo.mjs'deki sahneleri, kitapçık ekran görüntülerini (tanitim/ekranlar),
// ElevenLabs seslendirmelerini (tanitim/video/ses/*.mp3) ve arka plan müziğini (tanitim/video/muzik.mp3) birleştirir.
//
//   node scripts/tanitim/video.mjs            → tanitim/cikti/BK-Mentor-Veli-Tanitim.mp4 (1920×1080, 30 fps)
//                                               + BK-Mentor-Veli-Tanitim-paylasim.mp4 (720p, WhatsApp için)
//   node scripts/tanitim/video.mjs --ses       → görüntüyü yeniden çekmez, yalnız sesi yeniden karıştırır
//   node scripts/tanitim/video.mjs --kare=12.5 → yalnız o saniyenin karesini PNG olarak yazar (hızlı kontrol)
//
// Görüntü: tek bir HTML zaman çizelgesi; her kare için window.ciz(t) çağrılır, ekran görüntüsü ffmpeg'e akar.
// Ses: seslendirmeler sahne başlarına yerleşir, müzik döngüyle uzatılır ve konuşma sırasında kısılır (sidechain).
// Seslendirme ve müzik ElevenLabs kredisi harcar; mp3 dosyaları repoda tutulur (kaynakları: tanitim/video/eleven.json),
// böylece video kredi harcamadan yeniden üretilebilir. Metin değişirse o sahnenin sesi ElevenLabs'te yeniden üretilip ses/ altına konur.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path, { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import qrcode from 'qrcode-generator'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const VIDEO = join(KOK, 'tanitim', 'video')
const EKRAN = join(KOK, 'tanitim', 'ekranlar')
const CIKTI = join(KOK, 'tanitim', 'cikti')
const YEREL = join(KOK, 'tanitim', '.yerel', 'video')
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`))?.split('=')[1] ?? (process.argv.includes(`--${k}`) ? true : undefined)
const url = (p) => pathToFileURL(p).href
const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const FONT = (aile, w) => url(join(KOK, 'node_modules', '@fontsource', aile, `${w}.css`))
const LOGO = url(join(KOK, 'src', 'assets', 'okul-logo.jpg'))

const W = 1920
const H = 1080
const FPS = 30
const ON = 0.55 // sahne başında konuşmadan önceki boşluk (sn)
const SON = 0.9 // konuşmadan sonra
const GECIS = 0.7 // sahneler arası çapraz geçiş
const ILK_ON = 1.6 // ilk sahnede logo belirsin
const SON_KUYRUK = 4.0 // son sahnede konuşmadan sonra

const { SAHNELER } = await import(url(join(VIDEO, 'senaryo.mjs')))
const manifest = JSON.parse(readFileSync(join(EKRAN, 'manifest.json'), 'utf8'))

function sure(dosya) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dosya], { encoding: 'utf8' })
  const s = parseFloat(r.stdout)
  if (!Number.isFinite(s)) throw new Error(`Süre okunamadı: ${dosya}`)
  return s
}

function qrSvg(metin, boyut) {
  const qr = qrcode(0, 'M')
  qr.addData(metin)
  qr.make()
  const n = qr.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${boyut}" height="${boyut}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1b2a2f"/></svg>`
}

// ---------------------------------------------------------------- zaman çizelgesi
function zamanla() {
  let t = 0
  return SAHNELER.map((s, i) => {
    const dosya = join(VIDEO, 'ses', `${s.id}.mp3`)
    if (!existsSync(dosya)) throw new Error(`Seslendirme yok: ${dosya}`)
    const konusma = sure(dosya)
    const on = i === 0 ? ILK_ON : ON
    const son = i === SAHNELER.length - 1 ? SON_KUYRUK : SON
    const z = { ...s, dosya, bas: t, on, konusma, uzunluk: on + konusma + son }
    t += z.uzunluk - GECIS
    return z
  })
}

// ---------------------------------------------------------------- HTML
function cihazHtml(ekran, ikinci) {
  const k = manifest[ekran]
  const k2 = ikinci ? manifest[ikinci] : null
  const img = (kayit, boyut, sinif) => `<img class="${sinif}" src="${url(join(EKRAN, kayit[boyut].dosya))}">`
  const kutular = (k.masaustu.isaretler ?? [])
    .filter((m) => m.w < 0.9 && m.h < 0.8)
    .map((m) => `<div class="kutu" style="left:${(m.x - m.w / 2) * 100}%;top:${(m.y - m.h / 2) * 100}%;width:${m.w * 100}%;height:${m.h * 100}%"></div>`)
    .join('')
  return `<div class="cihazlar">
    <div class="laptop"><div class="lp-ekran"><div class="kirp">${img(k, 'masaustu', 'g1')}${k2 ? img(k2, 'masaustu', 'g2') : ''}<div class="kutular">${kutular}</div></div></div><div class="lp-alt"></div></div>
    <div class="telefon"><div class="kirp">${img(k, 'telefon', 'g1')}${k2 ? img(k2, 'telefon', 'g2') : ''}</div><div class="tf-cam"></div></div>
  </div>`
}

function telefonKucuk(ekran) {
  return `<div class="telefon kucuk"><div class="kirp"><img src="${url(join(EKRAN, manifest[ekran].telefon.dosya))}"></div><div class="tf-cam"></div></div>`
}

function sahneHtml(s) {
  const g = s.gorsel
  const baslik = `<header class="bas"><div class="marka"><img src="${LOGO}"><span>BK Mentör</span></div><h1 class="anim baslik">${h(g.baslik)}</h1></header>`
  switch (g.tur) {
    case 'kapak':
      return `<div class="kapak-ic"><img class="k-logo anim" src="${LOGO}"><div class="k-okul anim">Buluş Küre Koleji</div><h1 class="k-bas anim">${h(g.baslik)}</h1><p class="k-alt anim">${h(g.alt)}</p></div>`
    case 'kartlar':
      return `${baslik}<div class="kartlar n${g.kartlar.length}">${g.kartlar
        .map((k) => `<div class="kart anim sirali"><div class="k-ikon">${h(k.ikon)}</div><b>${h(k.baslik)}</b><span>${h(k.metin)}</span></div>`)
        .join('')}</div>`
    case 'telefonlar':
      return `${baslik}<div class="telefonlar">${g.ekranlar
        .map((e) => `<div class="tf-sutun anim sirali">${telefonKucuk(e.ekran)}<b>${h(e.ad)}</b></div>`)
        .join('')}</div>`
    case 'anaEkran': {
      const adimlar = (l) => `<ol>${l.map((x, i) => `<li class="anim sirali"><span class="no">${i + 1}</span><span>${x}</span></li>`).join('')}</ol>`
      return `${baslik}<div class="ae">
        <div class="ae-k"><h3>iPhone (Safari)</h3>${adimlar(['<b>buluskurementor.com</b> adresini açın', 'Alttaki <b>Paylaş</b> düğmesine dokunun', '<b>Ana Ekrana Ekle</b>’yi seçin'])}</div>
        <div class="ae-k"><h3>Android (Chrome)</h3>${adimlar(['<b>buluskurementor.com</b> adresini açın', 'Sağ üstteki <b>⋮</b> menüsüne dokunun', '<b>Ana ekrana ekle</b>’yi seçin'])}</div>
        <div class="ae-q anim">${qrSvg('https://buluskurementor.com', 250)}<b>buluskurementor.com</b></div></div>`
    }
    case 'cihaz':
      return `${baslik}${cihazHtml(g.ekran, g.ikinci)}${g.not ? `<div class="not anim">${h(g.not)}</div>` : ''}`
    case 'kapanis':
      return `<div class="kapanis-ic"><div class="kp-sol"><img class="k-logo anim" src="${LOGO}"><div class="k-okul anim">Buluş Küre Koleji · BK Mentör</div><h1 class="kp-url anim">${h(g.baslik)}</h1><p class="k-alt anim">${h(g.alt)}</p></div><div class="kp-qr anim">${qrSvg('https://buluskurementor.com', 300)}<span>Telefonunuzun kamerasıyla okutun</span></div></div>`
    default:
      throw new Error(`Bilinmeyen görsel türü: ${g.tur}`)
  }
}

function sayfaHtml(zaman, toplam) {
  const koyu = (s) => s.gorsel.tur === 'kapak' || s.gorsel.tur === 'kapanis'
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
  ${['400', '500', '600', '700'].map((w) => `<link rel="stylesheet" href="${FONT('ibm-plex-sans', w)}">`).join('')}
  <link rel="stylesheet" href="${FONT('fraunces', '600')}">
  <style>
  :root { --paper:#f6f3ec; --surface:#fff; --line:#e3ddd0; --ink:#1b2a2f; --muted:#56636a; --primary:#1f5f5b; --psoft:#e1eeeb; --ssoft:#fbe9da; --hl:#e7c57a; --nav:#1b2a2f }
  * { box-sizing: border-box }
  html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #000; font-family: 'IBM Plex Sans', system-ui, sans-serif; color: var(--ink) }
  .sahne { position: absolute; inset: 0; background: var(--paper); opacity: 0; overflow: hidden; padding: 70px 110px }
  .sahne.koyu { background: var(--nav); color: #f1ede4; padding: 0 }
  .sahne.koyu:before { content: ''; position: absolute; inset: -10%; background: radial-gradient(circle at 80% 20%, rgba(124,194,181,.25), transparent 45%), radial-gradient(circle at 12% 95%, rgba(231,197,122,.2), transparent 42%); transform: scale(var(--bgz, 1)) }
  .anim { will-change: transform, opacity }
  .bas { display: flex; flex-direction: column; gap: 14px }
  .marka { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 600; color: var(--primary); letter-spacing: .02em }
  .marka img { width: 46px; height: 46px; border-radius: 10px }
  h1 { font-family: 'Fraunces', Georgia, serif; font-weight: 600; margin: 0; letter-spacing: -.01em }
  .baslik { font-size: 84px; line-height: 1.02 }
  /* kapak */
  .kapak-ic { position: relative; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center }
  .k-logo { width: 220px; height: 220px; border-radius: 44px; box-shadow: 0 20px 60px rgba(0,0,0,.45) }
  .k-okul { margin-top: 44px; font-size: 30px; letter-spacing: .18em; text-transform: uppercase; color: var(--hl); font-weight: 600 }
  .k-bas { font-size: 168px; color: #fff; margin-top: 6px }
  .k-alt { font-size: 40px; color: #c9d3d2; margin: 10px 0 0 }
  /* kartlar */
  .kartlar { display: grid; gap: 36px; margin-top: 120px }
  .kartlar.n4 { grid-template-columns: repeat(4, 1fr) }
  .kartlar.n3 { grid-template-columns: repeat(3, 1fr) }
  .kart { background: var(--surface); border: 1px solid var(--line); border-radius: 32px; padding: 50px 40px; min-height: 560px; display: flex; flex-direction: column; gap: 18px; box-shadow: 0 20px 50px rgba(27,42,47,.08) }
  .k-ikon { width: 110px; height: 110px; border-radius: 28px; background: var(--psoft); display: grid; place-items: center; font-size: 60px; color: var(--primary); font-weight: 700; margin-bottom: 14px }
  .kart b { font-size: 48px; line-height: 1.12 }
  .kart span { font-size: 34px; line-height: 1.35; color: var(--muted) }
  /* cihazlar */
  .cihazlar { position: absolute; left: 0; right: 0; top: 245px; display: flex; justify-content: center; align-items: flex-end; gap: 80px; transform-origin: 50% 60% }
  .kirp { position: relative; overflow: hidden; line-height: 0 }
  .kirp img { width: 100%; display: block }
  .kirp .g2 { position: absolute; inset: 0; opacity: 0 }
  .laptop { width: 1080px }
  .lp-ekran { background: #11181b; border-radius: 26px 26px 8px 8px; padding: 22px 22px 26px; box-shadow: 0 30px 70px rgba(27,42,47,.28) }
  .lp-ekran .kirp { border-radius: 6px }
  .lp-alt { height: 26px; margin: 0 -66px; background: linear-gradient(#d9d4ca, #b9b3a7); border-radius: 0 0 30px 30px }
  .telefon { width: 285px; background: #11181b; border-radius: 52px; padding: 14px; position: relative; box-shadow: 0 30px 70px rgba(27,42,47,.3) }
  .telefon .kirp { border-radius: 40px }
  .tf-cam { position: absolute; top: 24px; left: 50%; width: 92px; height: 24px; margin-left: -46px; border-radius: 14px; background: #11181b }
  .kutular { position: absolute; inset: 0 }
  .kutu { position: absolute; margin: -6px; padding: 6px; box-sizing: content-box; border: 4px solid var(--hl); border-radius: 10px; box-shadow: 0 0 0 2px rgba(27,42,47,.5), 0 0 24px rgba(231,197,122,.7); opacity: 0 }
  .not { position: absolute; left: 50%; bottom: 46px; transform: translateX(-50%); background: var(--primary); color: #fff; font-size: 34px; font-weight: 600; padding: 20px 40px; border-radius: 999px; white-space: nowrap; box-shadow: 0 16px 40px rgba(27,42,47,.3) }
  /* telefonlar */
  .telefonlar { display: flex; justify-content: center; gap: 110px; margin-top: 40px }
  .tf-sutun { display: flex; flex-direction: column; align-items: center; gap: 26px }
  .telefon.kucuk { width: 310px }
  .tf-sutun b { font-size: 36px }
  /* ana ekran */
  .ae { display: grid; grid-template-columns: 1fr 1fr 380px; gap: 40px; margin-top: 80px }
  .ae-k { background: var(--surface); border: 1px solid var(--line); border-radius: 32px; padding: 46px 46px }
  .ae-k h3 { margin: 0 0 30px; font-size: 42px }
  .ae ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 30px }
  .ae li { display: flex; gap: 20px; align-items: flex-start; font-size: 33px; line-height: 1.3 }
  .no { flex: none; width: 54px; height: 54px; border-radius: 50%; background: var(--primary); color: #fff; font-weight: 700; display: grid; place-items: center; font-size: 28px }
  .ae-q { background: var(--surface); border: 1px solid var(--line); border-radius: 32px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; font-size: 28px }
  /* kapanış */
  .kapanis-ic { position: relative; height: 100%; display: flex; align-items: center; justify-content: center; gap: 140px; padding: 0 140px }
  .kp-sol { display: flex; flex-direction: column; align-items: flex-start }
  .kp-sol .k-logo { width: 170px; height: 170px; border-radius: 36px }
  .kp-url { font-size: 96px; color: #fff; margin-top: 18px }
  .kp-qr { display: flex; flex-direction: column; align-items: center; gap: 22px; background: rgba(255,255,255,.07); border-radius: 36px; padding: 40px; font-size: 26px; color: #c9d3d2 }
  .kp-qr svg { border-radius: 16px }
  #ilerleme { position: absolute; left: 0; bottom: 0; height: 8px; background: var(--hl); width: 0; z-index: 50 }
  #karanlik { position: absolute; inset: 0; background: #000; opacity: 1; z-index: 60; pointer-events: none }
  </style></head><body>
  ${zaman.map((s, i) => `<section class="sahne ${koyu(s) ? 'koyu' : ''} t-${s.gorsel.tur}" id="s${i}" style="z-index:${i + 1}">${sahneHtml(s)}</section>`).join('\n')}
  <div id="ilerleme"></div><div id="karanlik"></div>
  <script>
  const Z = ${JSON.stringify(zaman.map((s) => ({ bas: s.bas, on: s.on, konusma: s.konusma, uzunluk: s.uzunluk, tur: s.gorsel.tur, ikinci: !!s.gorsel.ikinci })))};
  const TOPLAM = ${toplam};
  const GECIS = ${GECIS};
  const kis = (x) => Math.min(1, Math.max(0, x));
  const yumusak = (x) => 1 - Math.pow(1 - kis(x), 3);
  const p = (t, bas, sure) => yumusak((t - bas) / sure);
  function belir(el, k, dy = 40, olcek = 1) {
    el.style.opacity = k;
    el.style.transform = 'translateY(' + ((1 - k) * dy) + 'px) scale(' + (olcek + (1 - olcek) * k) + ')';
  }
  window.ciz = function (t) {
    Z.forEach((z, i) => {
      const el = document.getElementById('s' + i);
      const lt = t - z.bas;
      if (lt < 0 || lt > z.uzunluk) { el.style.opacity = 0; el.style.visibility = 'hidden'; return }
      el.style.visibility = 'visible';
      el.style.opacity = i === 0 ? 1 : kis(lt / GECIS);
      const k0 = z.on, kd = z.konusma;
      el.style.setProperty('--bgz', 1 + 0.06 * (lt / z.uzunluk));
      const bas = el.querySelector('.baslik'); if (bas) belir(bas, p(lt, 0.05, 0.7), 30);
      const marka = el.querySelector('.marka'); if (marka) marka.style.opacity = p(lt, 0, 0.5);
      const sirali = [...el.querySelectorAll('.sirali')];
      sirali.forEach((s, j) => belir(s, p(lt, 0.35 + j * (kd * 0.75) / Math.max(1, sirali.length), 0.6), 60, 0.96));
      if (z.tur === 'kapak') {
        const [logo, okul, b, alt] = el.querySelectorAll('.anim');
        belir(logo, p(lt, 0.3, 1.0), 0, 0.8); belir(okul, p(lt, 0.9, 0.8), 24); belir(b, p(lt, 1.1, 0.9), 36); belir(alt, p(lt, 1.5, 0.9), 24);
      }
      if (z.tur === 'kapanis') {
        const [logo, okul, u, alt, qr] = el.querySelectorAll('.anim');
        belir(logo, p(lt, 0.2, 0.8), 0, 0.85); belir(okul, p(lt, 0.4, 0.7), 24); belir(u, p(lt, 0.6, 0.8), 30); belir(alt, p(lt, k0 + kd * 0.75, 0.9), 24); belir(qr, p(lt, 0.9, 0.9), 40, 0.9);
      }
      if (z.tur === 'anaEkran') belir(el.querySelector('.ae-q'), p(lt, 0.6, 0.8), 40, 0.94);
      if (z.tur === 'cihaz') {
        const c = el.querySelector('.cihazlar');
        const g = p(lt, 0.1, 0.9);
        c.style.opacity = g;
        c.style.transform = 'translateY(' + ((1 - g) * 80) + 'px) scale(' + (1 + 0.045 * (lt / z.uzunluk)) + ')';
        const kutular = [...el.querySelectorAll('.kutu')];
        const degis = z.ikinci ? k0 + kd * 0.52 : 1e9;
        kutular.forEach((k, j) => { const a = p(lt, k0 + 0.3 + j * (kd * 0.7) / Math.max(1, kutular.length), 0.5) * (1 - p(lt, degis - 0.4, 0.4)); k.style.opacity = a });
        if (z.ikinci) el.querySelectorAll('.g2').forEach((g2) => (g2.style.opacity = p(lt, degis, 0.7)));
        const not = el.querySelector('.not'); if (not) { const a = p(lt, k0 + kd * 0.45, 0.7); not.style.opacity = a; not.style.transform = 'translate(-50%, ' + ((1 - a) * 30) + 'px)' }
      }
    });
    document.getElementById('ilerleme').style.width = (100 * kis(t / TOPLAM)) + '%';
    document.getElementById('karanlik').style.opacity = Math.max(1 - kis(t / 0.8), kis((t - (TOPLAM - 1.2)) / 1.2));
  };
  </script></body></html>`
}

// ---------------------------------------------------------------- ses
function sesKarisimi(zaman, toplam, hedef) {
  const muzik = join(VIDEO, 'muzik.mp3')
  const md = sure(muzik)
  const XF = 4
  const kopya = Math.max(1, Math.ceil((toplam - md) / (md - XF)) + 1)
  const girdiler = []
  zaman.forEach((z) => girdiler.push('-i', z.dosya))
  for (let i = 0; i < kopya; i++) girdiler.push('-i', muzik)
  const n = zaman.length
  const f = []
  zaman.forEach((z, i) => {
    const ms = Math.round((z.bas + z.on) * 1000)
    f.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`)
  })
  f.push(`${zaman.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0:dropout_transition=0,apad,atrim=0:${toplam.toFixed(3)}[ses]`)
  let son = `[${n}:a]`
  for (let i = 1; i < kopya; i++) {
    f.push(`${son}[${n + i}:a]acrossfade=d=${XF}:c1=tri:c2=tri[m${i}]`)
    son = `[m${i}]`
  }
  f.push(`${son}aresample=48000,aformat=channel_layouts=stereo,atrim=0:${toplam.toFixed(3)},volume=0.34,afade=t=in:d=1.2,afade=t=out:st=${(toplam - 3.5).toFixed(3)}:d=3.5[muz]`)
  f.push(`[ses]asplit=2[ses1][ses2]`)
  f.push(`[muz][ses1]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=650:makeup=1[kisik]`)
  f.push(`[kisik][ses2]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[cikis]`)
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...girdiler, '-filter_complex', f.join(';'), '-map', '[cikis]', '-c:a', 'pcm_s16le', hedef], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('Ses karışımı başarısız')
}

// ---------------------------------------------------------------- ana
async function main() {
  mkdirSync(YEREL, { recursive: true })
  mkdirSync(CIKTI, { recursive: true })
  const zaman = zamanla()
  const sonZ = zaman.at(-1)
  const toplam = sonZ.bas + sonZ.uzunluk
  console.log(`${zaman.length} sahne, ${toplam.toFixed(1)} sn`)
  for (const z of zaman) console.log(`  ${z.bas.toFixed(1).padStart(6)} sn  ${z.id}  (konuşma ${z.konusma.toFixed(1)} sn)`)
  const htmlYol = join(YEREL, 'video.html')
  writeFileSync(htmlYol, sayfaHtml(zaman, toplam))

  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  await page.goto(url(htmlYol))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')

  const kare = arg('kare')
  if (kare && kare !== true) {
    await page.evaluate((t) => window.ciz(t), parseFloat(kare))
    const yol = join(YEREL, `kare-${kare}.png`)
    await page.screenshot({ path: yol })
    console.log(yol)
    await browser.close()
    return
  }

  const goruntu = join(YEREL, 'goruntu.mp4')
  if (arg('ses') && existsSync(goruntu)) {
    await browser.close()
    return birlestir(zaman, toplam, goruntu)
  }
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', goruntu], { stdio: ['pipe', 'inherit', 'inherit'] })
  const bitti = new Promise((ok, red) => ff.on('close', (c) => (c === 0 ? ok() : red(new Error(`ffmpeg ${c}`)))))
  const kareSayisi = Math.ceil(toplam * FPS)
  const t0 = Date.now()
  for (let i = 0; i < kareSayisi; i++) {
    await page.evaluate((t) => window.ciz(t), i / FPS)
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 })
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
    if (i % (FPS * 10) === 0) process.stdout.write(`\r  kare ${i}/${kareSayisi} (${Math.round((Date.now() - t0) / 1000)} sn)`)
  }
  ff.stdin.end()
  await bitti
  await browser.close()
  console.log(`\r  ${kareSayisi} kare yazıldı.                    `)

  return birlestir(zaman, toplam, goruntu)
}

function birlestir(zaman, toplam, goruntu) {
  const ses = join(YEREL, 'ses.wav')
  sesKarisimi(zaman, toplam, ses)
  const cikti = join(CIKTI, 'BK-Mentor-Veli-Tanitim.mp4')
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', goruntu, '-i', ses, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', cikti], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('Birleştirme başarısız')
  console.log(`✓ ${path.relative(KOK, cikti)}`)
  // WhatsApp ve e-posta için küçük sürüm (720p)
  const kucuk = join(CIKTI, 'BK-Mentor-Veli-Tanitim-paylasim.mp4')
  const r2 = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', cikti, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', kucuk], { stdio: 'inherit' })
  if (r2.status !== 0) throw new Error('Küçük sürüm başarısız')
  console.log(`✓ ${path.relative(KOK, kucuk)}`)
}

await main()
