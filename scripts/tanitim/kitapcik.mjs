// Tanıtım kitapçıkları: tanitim/icerik/kitapciklar.mjs'deki sayfaları HTML'e döker, ekran görüntülerini
// (tanitim/ekranlar + manifest.json) cihaz çerçevelerine yerleştirir, numaralı işaretleri çizer ve her kitapçığı
// 16:9 yatay PDF olarak yazar (seçilebilir vektör metin): tanitim/cikti/*.pdf
//
//   node scripts/tanitim/kitapcik.mjs              → dört kitapçık
//   node scripts/tanitim/kitapcik.mjs --yalniz=veli → tek kitapçık
//   node scripts/tanitim/kitapcik.mjs --html       → PDF yanında incelemek için HTML de bırakır
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { chromium } from 'playwright'
import qrcode from 'qrcode-generator'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const EKRAN = join(KOK, 'tanitim', 'ekranlar')
const CIKTI = join(KOK, 'tanitim', 'cikti')
const YEREL = join(KOK, 'tanitim', '.yerel')
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`))
const url = (p) => pathToFileURL(p).href
const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Metinde **kalın** ve satır sonu */
const md = (s) => h(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')

const { EKRANLAR } = await import(url(join(KOK, 'tanitim', 'icerik', 'ekranlar.mjs')))
const TANIM = Object.fromEntries(EKRANLAR.map((e) => [e.id, e]))
const SURUM = JSON.parse(readFileSync(join(KOK, 'tanitim', 'surum.json'), 'utf8'))
const TARIH = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${SURUM.tarih}T12:00:00`))
const manifest = existsSync(join(EKRAN, 'manifest.json')) ? JSON.parse(readFileSync(join(EKRAN, 'manifest.json'), 'utf8')) : {}
const LOGO = url(join(KOK, 'src', 'assets', 'okul-logo.jpg'))
const FONT = (aile, w) => url(join(KOK, 'node_modules', '@fontsource', aile, `${w}.css`))

function qrSvg(metin, boyut = 140) {
  const qr = qrcode(0, 'M')
  qr.addData(metin)
  qr.make()
  const n = qr.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${boyut}" height="${boyut}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1b2a2f"/></svg>`
}

// ---------------------------------------------------------------- cihazlar ve işaretler
const kayitOf = (id) => {
  const k = manifest[id]
  if (!k) throw new Error(`Ekran görüntüsü yok: ${id} (önce: node scripts/tanitim/cek.mjs --yalniz=${id})`)
  return k
}
/** Ekranın üstüne işaretler: hedef öğenin çevresine ince çerçeve + numara rozeti. */
function isaretler(liste = [], olcek, sira) {
  return liste
    .filter((m) => sira.has(m.n))
    .map((m) => ({ ...m, n: sira.get(m.n) }))
    .map((m) => {
      const w = Math.max(m.w * 100, 2)
      const hh = Math.max(m.h * 100, 2)
      const kutu = m.w < 0.9 && m.h < 0.8
      return `${kutu ? `<div class="hedef" style="left:${(m.x * 100 - w / 2).toFixed(2)}%;top:${(m.y * 100 - hh / 2).toFixed(2)}%;width:${w.toFixed(2)}%;height:${hh.toFixed(2)}%"></div>` : ''}
        <div class="rozet ${olcek}${kutu ? (m.x - m.w / 2 < 0.05 ? ' sagda' : ' solda') : ''}" style="left:${((kutu ? (m.x - m.w / 2 < 0.05 ? m.x + m.w / 2 : m.x - m.w / 2) : m.x) * 100).toFixed(2)}%;top:${(m.y * 100).toFixed(2)}%">${m.n}</div>`
    })
    .join('')
}
/** Ekranda (bilgisayar ya da telefon) bulunan işaretler 1, 2, 3… diye yeniden numaralanır: eski n → yeni n */
function siraOf(id) {
  const k = kayitOf(id)
  const bulunan = new Set([...(k.masaustu?.isaretler ?? []), ...(k.telefon?.isaretler ?? [])].map((m) => m.n))
  return new Map([...bulunan].sort((a, b) => a - b).map((n, i) => [n, i + 1]))
}
/** Kitapçık açıklama listesi: ekran tanımındaki işaretlerden görüntüde bulunanlar */
function legendOf(id) {
  const sira = siraOf(id)
  return (TANIM[id]?.isaretler ?? []).filter((_, i) => sira.has(i + 1))
}
function laptop(id, genislik, opt = {}) {
  const k = kayitOf(id)
  if (!k.masaustu) throw new Error(`${id}: bilgisayar görüntüsü yok`)
  return `<div class="laptop" style="width:${genislik}px">
    <div class="lp-ekran"><div class="lp-cam"></div><div class="shot"><div class="kirp"><img src="${url(join(EKRAN, k.masaustu.dosya))}"></div>${opt.isaretYok ? '' : isaretler(k.masaustu.isaretler, 'buyuk', siraOf(id))}</div></div>
    <div class="lp-alt"></div></div>`
}
function telefon(id, genislik, opt = {}) {
  const k = kayitOf(id)
  if (!k.telefon) throw new Error(`${id}: telefon görüntüsü yok`)
  return `<div class="telefon" style="width:${genislik}px"><div class="shot"><div class="kirp"><img src="${url(join(EKRAN, k.telefon.dosya))}"></div>${opt.isaretYok ? '' : isaretler(k.telefon.isaretler, 'kucuk', siraOf(id))}</div><div class="tf-cam"></div></div>`
}

const ZARF = '<svg width="64" height="48" viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"><rect x="3" y="3" width="58" height="42" rx="6"/><path d="M5 7l27 20L59 7"/></svg>'

// ---------------------------------------------------------------- sayfa iskeleti
function kademe(k) {
  if (!k?.length) return ''
  return `<div class="kademeler">${k.map((x) => `<span class="kademe">${h(x)}</span>`).join('')}</div>`
}
function sayfa(ic, k, s, ek = '') {
  return `<section class="sayfa ${ek}">${ic}
    <footer><img src="${LOGO}"><span>Buluş Küre Mentörlük Sistemi · ${h(k.ad)}</span><span class="sag">Sürüm ${h(SURUM.surum)} · ${h(TARIH)} · ${s.no}</span></footer></section>`
}
function baslik(s, bolum) {
  return `<header class="bas">
    <div>${bolum ? `<div class="ust">${h(bolum)}</div>` : ''}<h1>${md(s.baslik)}</h1>${s.alt ? `<p class="alt">${md(s.alt)}</p>` : ''}</div>
    ${kademe(s.kademe)}</header>`
}
function aciklamaListesi(s) {
  const maddeler = [...legendOf(s.ekran), ...(s.ekIsaretler ?? [])].map(
    (m, i) => `<li><span class="no">${i + 1}</span><div><b>${md(m.ad ?? '')}</b>${m.metin ? `<span>${md(m.metin)}</span>` : ''}</div></li>`,
  )
  return `<ol class="acik">${maddeler.join('')}</ol>${s.ipucu ? `<div class="ipucu"><b class="ipb">İpucu</b>${md(s.ipucu)}</div>` : ''}${s.not ? `<div class="not">${md(s.not)}</div>` : ''}`
}

// ---------------------------------------------------------------- sayfa türleri
const T = {
  kapak(s, k) {
    const ekr = k.kapakEkrani
    return `<section class="sayfa kapak">
      <div class="kp-sol">
        <img class="kp-logo" src="${LOGO}">
        <div class="kp-okul">Buluş Küre Koleji</div>
        <h1>Buluş Küre<br>Mentörlük Sistemi</h1>
        <div class="kp-ad">${h(k.ad)}</div>
        <p class="kp-kime">${h(k.kime)}</p>
        <div class="kp-alt"><div><b>Sürüm ${h(SURUM.surum)}</b><span>${h(TARIH)}</span></div><div><b>buluskurementor.com</b><span>Bilgisayar · telefon · tablet</span></div></div>
      </div>
      <div class="kp-sag">${ekr ? `<div class="kp-cihaz">${laptop(ekr, 720, { isaretYok: true })}<div class="kp-tf">${telefon(ekr, 200, { isaretYok: true })}</div></div>` : ''}</div>
    </section>`
  },
  icindekiler(s, k, ctx) {
    const b = ctx.bolumler
    const yarim = Math.ceil(b.length / 2)
    const sutun = (l) =>
      `<ol class="ic">${l.map((x) => `<li><span class="ic-no">${String(x.no).padStart(2, '0')}</span><div><b>${h(x.baslik)}</b><span>${h(x.alt ?? '')}</span></div><span class="ic-s">${x.sayfa}</span></li>`).join('')}</ol>`
    return sayfa(`${baslik({ baslik: 'İçindekiler', alt: s.alt })}<div class="ic-g">${sutun(b.slice(0, yarim))}${sutun(b.slice(yarim))}</div>`, k, s)
  },
  bolum(s, k, ctx) {
    const alt = ctx.bolumSayfalari[s.no] ?? []
    return `<section class="sayfa bolum"><div class="bl-no">${String(s.no).padStart(2, '0')}</div><div class="bl-ic"><h1>${h(s.baslik)}</h1>${s.alt ? `<p>${md(s.alt)}</p>` : ''}
      <ul>${alt.map((x) => `<li>${h(x)}</li>`).join('')}</ul></div><img class="bl-logo" src="${LOGO}"></section>`
  },
  kartlar(s, k, ctx) {
    const n = s.kartlar.length
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="kartlar k${n > 4 ? 3 : n}">${s.kartlar
        .map((c, i) => `<div class="kart"><div class="kart-no">${c.ikon ?? i + 1}</div><h3>${md(c.baslik)}</h3><p>${md(c.metin)}</p></div>`)
        .join('')}</div>${s.dip ? `<p class="dip">${md(s.dip)}</p>` : ''}`,
      k,
      s,
    )
  },
  ozellik(s, k, ctx) {
    const k2 = kayitOf(s.ekran)
    const tek = s.yalniz ?? (!k2.telefon ? 'masaustu' : !k2.masaustu ? 'telefon' : null)
    let cihaz
    if (tek === 'masaustu') cihaz = `<div class="cihaz">${laptop(s.ekran, 960)}</div>`
    else if (tek === 'telefon') cihaz = `<div class="cihaz">${telefon(s.ekran, 330)}</div>`
    else cihaz = `<div class="cihaz">${laptop(s.ekran, 820)}${telefon(s.telefonEkrani ?? s.ekran, 238)}</div>`
    return sayfa(`${baslik(s, ctx.bolum)}<div class="govde ${tek ?? 'iki'}">${cihaz}<aside>${aciklamaListesi(s)}</aside></div>`, k, s)
  },
  adimlar(s, k, ctx) {
    const n = s.adimlar.length
    const g = (n >= 4 ? 210 : 240) - (s.not ? 10 : 0)
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="adimlar">${s.adimlar
        .map(
          (a, i) => `<div class="adim">${a.ekran ? telefon(a.ekran, g, { isaretYok: true }) : `<div class="adim-bos" style="width:${g}px">${a.ikon ? `<span class="ikon">${a.ikon === 'e-posta' ? ZARF : h(a.ikon)}</span>` : ''}<div>${md(a.yerine ?? '')}</div></div>`}
            <div class="adim-m"><span class="no">${i + 1}</span><div><b>${md(a.ad)}</b><span>${md(a.metin ?? '')}</span></div></div></div>`,
        )
        .join('<div class="ok">→</div>')}</div>${s.not ? `<div class="not genis">${md(s.not)}</div>` : ''}`,
      k,
      s,
    )
  },
  ikili(s, k, ctx) {
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="ikili">${s.ekranlar
        .map((e) => `<figure>${laptop(e.ekran, 700)}<figcaption><b>${md(e.ad)}</b>${md(e.metin ?? '')}</figcaption></figure>`)
        .join('')}</div>`,
      k,
      s,
    )
  },
  telefonlar(s, k, ctx) {
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="adimlar">${s.ekranlar
        .map((e) => `<div class="adim">${telefon(e.ekran, s.ekranlar.length > 4 ? 220 : 252)}<div class="adim-m"><div><b>${md(e.ad)}</b><span>${md(e.metin ?? '')}</span></div></div></div>`)
        .join('')}</div>`,
      k,
      s,
    )
  },
  sss(s, k, ctx) {
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="sss">${s.sorular.map(([q, a]) => `<div class="soru"><h3>${md(q)}</h3><p>${md(a)}</p></div>`).join('')}</div>`,
      k,
      s,
    )
  },
  anaEkran(s, k, ctx) {
    const adim = (l) => `<ol class="ae">${l.map((x, i) => `<li><span class="no">${i + 1}</span><span class="ae-m">${md(x)}</span></li>`).join('')}</ol>`
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="ae-g">
        <div class="ae-k"><h3>iPhone · iPad (Safari)</h3>${adim(['Safari ile **buluskurementor.com** adresini açın.', 'Adres çubuğunun yanındaki **•••** düğmesine, sonra **Paylaş**’a dokunun.', 'Listeden **Ana Ekrana Ekle**’yi seçin.', 'Sağ üstte **Ekle**’ye dokunun. Simge ana ekranda.'])}</div>
        <div class="ae-k"><h3>Android (Chrome)</h3>${adim(['Chrome ile **buluskurementor.com** adresini açın.', 'Sağ üstteki **⋮** menüsüne dokunun.', '**Ana ekrana ekle** (ya da **Uygulamayı yükle**) seçin.', '**Ekle**’ye dokunun. Simgeye dokununca uygulama gibi açılır.'])}</div>
        <div class="ae-q">${qrSvg('https://buluskurementor.com', 210)}<b>buluskurementor.com</b><span>Telefonun kamerasıyla okutun</span></div>
      </div>${s.not ? `<div class="not genis">${md(s.not)}</div>` : ''}`,
      k,
      s,
    )
  },
  iletisim(s, k, ctx) {
    return sayfa(
      `${baslik(s, ctx.bolum)}<div class="ilt">${s.kisiler
        .map((x) => `<div class="ilt-k"><h3>${md(x.konu)}</h3><p class="kim">${md(x.kim)}</p><p>${md(x.nasil)}</p></div>`)
        .join('')}</div>${s.dip ? `<p class="dip">${md(s.dip)}</p>` : ''}`,
      k,
      s,
    )
  },
  kapanis(s, k) {
    return `<section class="sayfa kapanis"><img src="${LOGO}"><h1>${md(s.baslik ?? 'Hayırlı, verimli bir dönem dileriz.')}</h1><p>${md(s.alt ?? '')}</p>
      <div class="kn-q">${qrSvg('https://buluskurementor.com', 170)}<div><b>buluskurementor.com</b><span>Sürüm ${h(SURUM.surum)} · ${h(TARIH)}</span></div></div></section>`
  },
}

// ---------------------------------------------------------------- stil
const STIL = `
@page { size: 1600px 900px; margin: 0 }
:root { --paper:#f6f3ec; --surface:#fff; --sunken:#ece6d9; --line:#e3ddd0; --ink:#1b2a2f; --muted:#56636a; --primary:#1f5f5b; --psoft:#e1eeeb; --signal:#b5541a; --ssoft:#fbe9da; --hl:#e7c57a; --nav:#1b2a2f }
* { box-sizing: border-box }
html, body { margin: 0; background: #777 }
body { font-family: 'IBM Plex Sans', system-ui, sans-serif; color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact }
b { font-weight: 600 }
.sayfa { width: 1600px; height: 900px; position: relative; overflow: hidden; background: var(--paper); padding: 46px 60px 0; page-break-after: always; break-after: page }
footer { position: absolute; left: 60px; right: 60px; bottom: 18px; display: flex; align-items: center; gap: 12px; font-size: 15px; color: var(--muted) }
footer img { width: 26px; height: 26px; border-radius: 6px; object-fit: cover }
footer .sag { margin-left: auto; font-family: 'IBM Plex Mono', monospace; font-size: 14px }
.bas { display: flex; align-items: flex-start; gap: 24px; min-height: 120px }
.bas > div:first-child { flex: 1 }
.ust { font-size: 16px; letter-spacing: .12em; text-transform: uppercase; color: var(--primary); font-weight: 600; margin-bottom: 6px }
h1 { font-family: 'Fraunces', Georgia, serif; font-weight: 600; font-size: 46px; line-height: 1.08; margin: 0; letter-spacing: -.01em }
.alt { font-size: 23px; line-height: 1.38; color: var(--muted); margin: 10px 0 0; max-width: 1150px }
.kademeler { display: flex; flex-direction: column; gap: 8px; align-items: flex-end; padding-top: 4px }
.kademe { background: var(--hl); color: var(--nav); font-weight: 600; font-size: 16px; padding: 7px 14px; border-radius: 999px; white-space: nowrap }

/* cihazlar */
.shot { position: relative; line-height: 0 }
.shot img { width: 100%; display: block }
.laptop { flex: none }
.lp-ekran { background: #11181b; border-radius: 18px 18px 6px 6px; padding: 16px 16px 18px; position: relative; box-shadow: 0 18px 40px rgba(27,42,47,.22) }
.lp-ekran .kirp { border-radius: 4px; overflow: hidden }
.lp-cam { position: absolute; top: 6px; left: 50%; width: 6px; height: 6px; margin-left: -3px; border-radius: 50%; background: #3b4a50 }
.lp-alt { height: 18px; margin: 0 -46px; background: linear-gradient(#d9d4ca, #b9b3a7); border-radius: 0 0 22px 22px; position: relative }
.lp-alt:before { content: ''; position: absolute; left: 50%; top: 0; width: 120px; margin-left: -60px; height: 7px; background: #a8a296; border-radius: 0 0 8px 8px }
.telefon { flex: none; background: #11181b; border-radius: 40px; padding: 11px; position: relative; box-shadow: 0 18px 40px rgba(27,42,47,.25) }
.telefon .kirp { border-radius: 30px; overflow: hidden }
.shot .hedef, .shot .rozet { z-index: 3 }
.tf-cam { position: absolute; top: 19px; left: 50%; width: 70px; height: 18px; margin-left: -35px; border-radius: 10px; background: #11181b }
.hedef { position: absolute; margin: -5px; padding: 5px; box-sizing: content-box; border: 3px solid var(--hl); border-radius: 9px; box-shadow: 0 0 0 1.5px rgba(27,42,47,.6), inset 0 0 0 1.5px rgba(27,42,47,.35); pointer-events: none }
.rozet { position: absolute; transform: translate(-45%, -45%); background: var(--primary); color: #fff; font-weight: 700; border-radius: 50%; display: grid; place-items: center; border: 3px solid #fff; box-shadow: 0 3px 8px rgba(0,0,0,.35); font-family: 'IBM Plex Sans' }
.rozet.solda { transform: translate(calc(-100% - 7px), -50%) }
.rozet.sagda { transform: translate(7px, -50%) }
.rozet.buyuk { width: 36px; height: 36px; font-size: 19px }
.rozet.kucuk { width: 30px; height: 30px; font-size: 16px }

/* özellik sayfası */
.govde { display: flex; gap: 40px; margin-top: 14px; align-items: flex-start }
.govde .cihaz { display: flex; gap: 40px; align-items: flex-end; padding: 0 46px }
.govde.iki .cihaz { padding-right: 0 }
.govde.masaustu .cihaz, .govde.telefon .cihaz { padding: 0 46px }
.govde aside { flex: 1; min-width: 0; padding-top: 4px }
.acik { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px }
.acik li { display: flex; gap: 14px; align-items: flex-start }
.no { flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--primary); color: #fff; font-weight: 700; display: grid; place-items: center; font-size: 19px }
.acik b { display: block; font-size: 22px; line-height: 1.25 }
.acik span:not(.no) { display: block; font-size: 18.5px; line-height: 1.38; color: var(--muted); margin-top: 3px }
.ipucu { margin-top: 18px; background: var(--psoft); border-radius: 14px; padding: 14px 18px; font-size: 18px; line-height: 1.4 }
.ipucu b.ipb { display: block; color: var(--primary); font-size: 15px; letter-spacing: .1em; text-transform: uppercase; margin-bottom: 4px }
.not { margin-top: 14px; background: var(--ssoft); border-radius: 14px; padding: 12px 18px; font-size: 17.5px; line-height: 1.4 }
.not.genis { margin-top: 20px }

/* kapak */
.kapak { background: var(--nav); color: #f1ede4; padding: 0; display: flex }
.kapak:before { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 85% 20%, rgba(124,194,181,.22), transparent 45%), radial-gradient(circle at 10% 100%, rgba(231,197,122,.16), transparent 40%) }
.kp-sol { position: relative; width: 760px; padding: 80px 0 0 90px }
.kp-logo { width: 132px; height: 132px; border-radius: 28px; object-fit: cover; box-shadow: 0 10px 30px rgba(0,0,0,.35) }
.kp-okul { margin-top: 34px; font-size: 22px; letter-spacing: .14em; text-transform: uppercase; color: var(--hl); font-weight: 600 }
.kapak h1 { font-size: 84px; line-height: 1.02; margin-top: 10px; color: #fff }
.kp-ad { font-family: 'Fraunces'; font-size: 52px; color: var(--hl); margin-top: 8px }
.kp-kime { font-size: 25px; line-height: 1.4; color: #c9d3d2; margin: 18px 0 0; max-width: 600px }
.kp-alt { position: absolute; left: 90px; bottom: 70px; display: flex; gap: 60px }
.kp-alt div { display: flex; flex-direction: column; gap: 4px; font-size: 19px; color: #aebbbe }
.kp-alt b { color: #fff; font-size: 22px }
.kp-sag { position: relative; flex: 1 }
.kp-cihaz { position: absolute; left: 30px; top: 170px; transform: rotate(-4deg) }
.kp-tf { position: absolute; right: -40px; bottom: -60px }

/* bölüm */
.bolum { background: var(--primary); color: #fff; display: flex; align-items: center; padding: 0 110px; gap: 70px }
.bl-no { font-family: 'Fraunces'; font-size: 260px; line-height: 1; color: rgba(255,255,255,.18); font-weight: 600 }
.bl-ic h1 { font-size: 78px; color: #fff }
.bl-ic p { font-size: 26px; line-height: 1.4; color: #d7ebe7; max-width: 900px; margin: 16px 0 0 }
.bl-ic ul { margin: 34px 0 0; padding: 0; list-style: none; columns: 2; column-gap: 50px; font-size: 22px; line-height: 1.75 }
.bl-ic li:before { content: '— '; color: var(--hl) }
.bl-logo { position: absolute; right: 60px; bottom: 50px; width: 64px; height: 64px; border-radius: 14px; opacity: .9 }

/* içindekiler */
.ic-g { display: grid; grid-template-columns: 1fr 1fr; gap: 60px; margin-top: 16px }
.ic { list-style: none; margin: 0; padding: 0 }
.ic li { display: flex; gap: 20px; align-items: baseline; padding: 15px 0; border-bottom: 1px solid var(--line) }
.ic-no { font-family: 'Fraunces'; font-size: 34px; color: var(--primary); width: 50px }
.ic li div { flex: 1 }
.ic b { display: block; font-size: 25px }
.ic span:not(.ic-no):not(.ic-s) { display: block; font-size: 17.5px; color: var(--muted); margin-top: 3px }
.ic-s { font-family: 'IBM Plex Mono'; font-size: 20px; color: var(--muted) }

/* kartlar */
.kartlar { display: grid; gap: 22px; margin-top: 14px }
.kartlar.k3 { grid-template-columns: repeat(3, 1fr) }
.kartlar.k4 { grid-template-columns: repeat(2, 1fr) }
.kartlar.k2 { grid-template-columns: repeat(2, 1fr) }
.kartlar.k1 { grid-template-columns: 1fr }
.kart { background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 26px 28px }
.kart-no { width: 50px; height: 50px; border-radius: 14px; background: var(--hl); color: var(--nav); display: grid; place-items: center; font-weight: 700; font-size: 24px }
.kart h3 { font-size: 26px; margin: 16px 0 8px; line-height: 1.2 }
.kart p { font-size: 19.5px; line-height: 1.45; color: var(--muted); margin: 0 }
.dip { font-size: 19px; color: var(--muted); margin-top: 20px; line-height: 1.45 }

/* adımlar ve telefonlar */
.adimlar { display: flex; gap: 18px; justify-content: center; align-items: flex-start; margin-top: 4px }
.adim { display: flex; flex-direction: column; align-items: center; gap: 16px; max-width: 300px }
.adim-m { display: flex; gap: 10px; align-items: flex-start }
.adim-m b { display: block; font-size: 20px; line-height: 1.25 }
.adim-m span:not(.no) { display: block; font-size: 16.5px; line-height: 1.35; color: var(--muted); margin-top: 3px }
.adim .no { width: 32px; height: 32px; font-size: 17px }
.ok { align-self: center; font-size: 40px; color: var(--primary); margin-top: -90px }
.adim-bos { aspect-ratio: 390 / 844; box-sizing: border-box; border-radius: 34px; border: 3px dashed var(--line); display: flex; flex-direction: column; justify-content: center; text-align: center; padding: 18px; font-size: 17px; line-height: 1.4; color: var(--muted) }
.adim-bos .ikon { font-size: 54px; line-height: 1; margin-bottom: 14px; color: var(--primary) }
.adim-bos b { color: var(--ink); font-size: 19px }

/* ikili */
.ikili { display: flex; gap: 70px; justify-content: center; margin-top: 10px; padding: 0 40px }
.ikili figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 30px; width: 700px }
.ikili figcaption { font-size: 18.5px; color: var(--muted); line-height: 1.4; text-align: center }
.ikili figcaption b { display: block; color: var(--ink); font-size: 22px; margin-bottom: 4px }

/* sss */
.sss { columns: 2; column-gap: 50px; margin-top: 6px }
.soru { break-inside: avoid; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 18px 22px; margin-bottom: 16px }
.soru h3 { margin: 0 0 6px; font-size: 21px; line-height: 1.3 }
.soru p { margin: 0; font-size: 17.5px; line-height: 1.45; color: var(--muted) }

/* ana ekran */
.ae-g { display: grid; grid-template-columns: 1fr 1fr 300px; gap: 30px; margin-top: 14px }
.ae-k { background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 26px 30px }
.ae-k h3 { margin: 0 0 18px; font-size: 26px }
.ae { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 16px; font-size: 20.5px; line-height: 1.4 }
.ae li { display: flex; gap: 14px; align-items: flex-start }
.ae-q { display: flex; flex-direction: column; align-items: center; gap: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 26px 20px; text-align: center }
.ae-q b { font-size: 21px }
.ae-q span { font-size: 16px; color: var(--muted) }

/* iletişim */
.ilt { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; margin-top: 14px }
.ilt-k { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 22px 26px }
.ilt-k h3 { margin: 0 0 6px; font-size: 22px }
.ilt-k .kim { color: var(--primary); font-weight: 600; font-size: 19px; margin: 0 0 6px }
.ilt-k p { margin: 0; font-size: 17.5px; line-height: 1.45; color: var(--muted) }

/* kapanış */
.kapanis { background: var(--nav); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 22px }
.kapanis > img { width: 120px; height: 120px; border-radius: 26px }
.kapanis h1 { font-size: 60px; color: #fff; max-width: 1200px }
.kapanis p { font-size: 25px; color: #c9d3d2; margin: 0; max-width: 1000px; line-height: 1.4 }
.kn-q { display: flex; align-items: center; gap: 24px; margin-top: 18px; background: rgba(255,255,255,.06); padding: 18px 28px 18px 18px; border-radius: 22px; text-align: left }
.kn-q div { display: flex; flex-direction: column; gap: 6px }
.kn-q b { font-size: 26px }
.kn-q span { font-size: 18px; color: #aebbbe }
`

// ---------------------------------------------------------------- derleme
function derleKitapcik(k) {
  const sayfalar = [{ tur: 'kapak' }, ...k.sayfalar]
  // Numaralar ve bölüm listeleri
  const ctx = { bolumler: [], bolumSayfalari: {} }
  let bolumNo = 0
  let bolum = null
  sayfalar.forEach((s, i) => {
    s.no = i + 1
    if (s.tur === 'bolum') {
      bolumNo++
      s.no2 = bolumNo
      bolum = s
      ctx.bolumler.push({ no: bolumNo, baslik: s.baslik, alt: s.kisa, sayfa: i + 1 })
      ctx.bolumSayfalari[bolumNo] = []
    } else if (bolum && s.baslik && !['kapanis'].includes(s.tur)) ctx.bolumSayfalari[bolumNo].push(s.listeAd ?? s.baslik.replace(/\*\*/g, ''))
    s.bolumAd = bolum?.baslik
  })
  const html = sayfalar
    .map((s) => {
      const f = T[s.tur]
      if (!f) throw new Error(`Bilinmeyen sayfa türü: ${s.tur}`)
      if (s.tur === 'bolum') return f({ ...s, no: s.no2 }, k, ctx)
      return f(s, k, { ...ctx, bolum: s.bolumAd })
    })
    .join('\n')
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Buluş Küre Mentörlük Sistemi · ${h(k.ad)}</title>
    ${['400', '500', '600', '700'].map((w) => `<link rel="stylesheet" href="${FONT('ibm-plex-sans', w)}">`).join('')}
    <link rel="stylesheet" href="${FONT('fraunces', '600')}"><link rel="stylesheet" href="${FONT('ibm-plex-mono', '400')}">
    <style>${STIL}</style></head><body>${html}</body></html>`
}

export async function kitapciklariUret() {
  const { KITAPCIKLAR } = await import(url(join(KOK, 'tanitim', 'icerik', 'kitapciklar.mjs')) + `?t=${Date.now()}`)
  const yalniz = arg('yalniz')?.split('=')[1]?.split(',')
  const liste = yalniz ? KITAPCIKLAR.filter((k) => yalniz.includes(k.id)) : KITAPCIKLAR
  mkdirSync(CIKTI, { recursive: true })
  mkdirSync(YEREL, { recursive: true })
  const browser = await chromium.launch()
  try {
    for (const k of liste) {
      const html = derleKitapcik(k)
      const dosyaHtml = join(YEREL, `kitapcik-${k.id}.html`)
      writeFileSync(dosyaHtml, html)
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
      await page.goto(url(dosyaHtml), { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      const pdf = join(CIKTI, `${k.dosya}.pdf`)
      await page.pdf({ path: pdf, width: '1600px', height: '900px', printBackground: true, preferCSSPageSize: true })
      await page.close()
      console.log(`  ✓ ${path.relative(KOK, pdf)} (${k.sayfalar.length + 1} sayfa)`)
    }
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await kitapciklariUret()
