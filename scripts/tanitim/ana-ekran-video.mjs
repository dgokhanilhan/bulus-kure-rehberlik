// "Ana ekrana ekle" videoları: iPhone (Safari) ve Android (Google Chrome), adım adım, seslendirmeli.
//
//   node scripts/tanitim/ana-ekran-video.mjs                 → ikisi de (tanitim/cikti/Bulus-Kure-Mentorluk-*-Ana-Ekran.mp4 + 720p paylaşım sürümü)
//   node scripts/tanitim/ana-ekran-video.mjs --cihaz=iphone  → yalnız biri (iphone | android)
//   node scripts/tanitim/ana-ekran-video.mjs --cihaz=android --kare=12.5 → o saniyenin karesi (PNG, tanitim/.yerel/video/)
//   --ses → görüntüyü yeniden çekmez, yalnız sesi yeniden karıştırır
//
// Senaryo ve seslendirme metinleri: tanitim/video/ana-ekran.mjs. Sesler tanitim/video/ses/<sahne>.mp3 (ElevenLabs),
// müzik veli videosuyla aynı (tanitim/video/muzik.mp3); yeniden üretmek kredi harcamaz.
// Telefon ekranları HTML ile çizilir (iOS Safari ve Android Chrome arayüzünün sade bir canlandırması); sayfa içeriği
// gerçek giriş ekranının görüntüsüdür (tanitim/ekranlar/giris-telefon.jpg, önce `npm run tanitim` çalışmış olmalı).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path, { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { birlestir, kareleriYaz, qrSvg, sesKarisimi, sure } from './video-ortak.mjs'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const VIDEO = join(KOK, 'tanitim', 'video')
const CIKTI = join(KOK, 'tanitim', 'cikti')
const YEREL = join(KOK, 'tanitim', '.yerel', 'video')
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`))?.split('=')[1] ?? (process.argv.includes(`--${k}`) ? true : undefined)
const url = (p) => pathToFileURL(p).href
const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const FONT = (aile, w) => url(join(KOK, 'node_modules', '@fontsource', aile, `${w}.css`))
const LOGO = url(join(KOK, 'src', 'assets', 'okul-logo.jpg'))
const SAYFA = url(join(KOK, 'tanitim', 'ekranlar', 'giris-telefon.jpg'))

const W = 1920
const H = 1080
const ON = 0.5
const SON = 0.8
const ILK_ON = 1.4
const SON_KUYRUK = 4.0
const OLCEK = 1.1 // telefon ekranı 390×844 → 429×928
const ADRES = 'buluskurementor.com'
const AD_UZUN = 'Buluş Küre Rehberlik & Mentörlük' // sayfanın başlığı (index.html <title>)
const AD_KISA = 'Buluş Küre'

const { VIDEOLAR } = await import(url(join(VIDEO, 'ana-ekran.mjs')))

function zamanla(sahneler) {
  let t = 0
  return sahneler.map((s, i) => {
    const dosya = join(VIDEO, 'ses', `${s.id}.mp3`)
    if (!existsSync(dosya)) throw new Error(`Seslendirme yok: ${dosya}`)
    const konusma = sure(dosya)
    const on = i === 0 ? ILK_ON : ON
    const son = i === sahneler.length - 1 ? SON_KUYRUK : SON
    const z = { ...s, dosya, bas: t, on, konusma, uzunluk: on + konusma + son }
    t += z.uzunluk
    return z
  })
}

// ---------------------------------------------------------------- olaylar (saniyeler konuşmanın başına göre; sessizlik aralıklarına oturtuldu)
function olaylar(cihaz, zaman) {
  const T = (ek, rel) => {
    const z = zaman.find((s) => s.id.slice(1, 3) === ek)
    return z.bas + z.on + rel
  }
  const bitis = (ek) => {
    const z = zaman.find((s) => s.id.slice(1, 3) === ek)
    return z.bas + z.uzunluk
  }
  if (cihaz === 'iphone') {
    const e = {
      tarayiciTap: T('02', 0.45), adresTap: T('02', 2.3), yazBas: T('02', 3.75), yazSon: T('02', 5.5), gitTap: T('02', 6.2),
      noktaTap: T('03', 2.9), paylasTap: T('03', 4.9), ipucu: [T('03', 6.1), bitis('03') + 0.2],
      kaydir: [T('04', 0.45), T('04', 1.45)], anaEkleTap: T('04', 3.0),
      adTap: T('05', 0.3), silBas: T('05', 0.65), silSon: T('05', 1.8), ekleTap: T('05', 6.4),
      ikonTap: T('06', 3.6),
    }
    e.dokun = [
      { at: e.tarayiciTap, sel: '.dock .ik-tarayici' },
      { at: e.adresTap, sel: '.ios-bar .adres' },
      { at: e.gitTap, sel: '.klavye.k1 .git' },
      { at: e.noktaTap, sel: '.ios-bar .nokta' },
      { at: e.paylasTap, sel: '.ios-menu .paylas' },
      { at: e.anaEkleTap, sel: '.paylasim .ana-ekle' },
      { at: e.adTap, sel: '.ekle-ekran .ad-alan' },
      { at: e.ekleTap, sel: '.ekle-ekran .ekle-btn' },
      { at: e.ikonTap, sel: '.ana .yeni-ikon .ik' },
    ]
    e.vurgu = [
      { bas: T('03', 3.4), son: e.paylasTap, sel: '.ios-menu .paylas' },
      { bas: T('04', 1.6), son: e.anaEkleTap, sel: '.paylasim .ana-ekle' },
      { bas: T('05', 2.4), son: T('05', 5.1), sel: '.ekle-ekran .web-satir' },
      { bas: T('06', 1.1), son: T('06', 2.9), sel: '.ana .yeni-ikon' },
      { bas: T('06', 6.9), son: T('06', 9.6), sel: '.uygulama .form' },
    ]
    return e
  }
  const e = {
    tarayiciTap: T('02', 0.6), adresTap: T('02', 2.5), yazBas: T('02', 4.25), yazSon: T('02', 6.05), gitTap: T('02', 6.75),
    noktaTap: T('03', 2.5), anaEkleTap: T('04', 1.6), ipucu: [T('04', 2.6), bitis('04') + 0.2],
    silBas: T('05', 0.35), silSon: T('05', 1.5), ekleTap: T('05', 2.2), ekle2Tap: T('05', 5.0),
    ikonTap: T('06', 3.7),
  }
  e.dokun = [
    { at: e.tarayiciTap, sel: '.dock .ik-tarayici' },
    { at: e.adresTap, sel: '.and-bar .adres' },
    { at: e.gitTap, sel: '.klavye.k1 .git' },
    { at: e.noktaTap, sel: '.and-bar .nokta' },
    { at: e.anaEkleTap, sel: '.and-menu .ana-ekle' },
    { at: e.ekleTap, sel: '.and-diyalog .ekle-btn' },
    { at: e.ekle2Tap, sel: '.sistem-diyalog .ekle-btn' },
    { at: e.ikonTap, sel: '.ana .yeni-ikon .ik' },
  ]
  e.vurgu = [
    { bas: T('03', 0.9), son: e.noktaTap, sel: '.and-bar .nokta' },
    { bas: e.noktaTap + 0.6, son: e.anaEkleTap, sel: '.and-menu .ana-ekle' },
    { bas: T('05', 3.4), son: e.ekle2Tap, sel: '.sistem-diyalog .ekle-btn' },
    { bas: T('06', 1.1), son: T('06', 2.9), sel: '.ana .yeni-ikon' },
    { bas: T('06', 6.2), son: T('06', 8.9), sel: '.uygulama .form' },
  ]
  return e
}

// ---------------------------------------------------------------- telefon parçaları
const SVG = {
  pusula: `<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="22" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M30 12 L35 30 L30 48 L25 30Z" fill="#fff"/><path d="M30 12 L35 30 L25 30Z" fill="#ff5a4f"/></svg>`,
  krom: `<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="27" fill="#2f9e5b"/><path d="M30 3 A27 27 0 0 1 53.4 16.5 L30 16.5Z" fill="#e5483c"/><path d="M30 3 A27 27 0 0 0 6.6 16.5 L18.3 37 L30 16.5Z" fill="#e5483c"/><path d="M53.4 16.5 A27 27 0 0 1 30 57 L41.7 37 L30 16.5Z" fill="#f6c443"/><circle cx="30" cy="30" r="12" fill="#fff"/><circle cx="30" cy="30" r="9" fill="#3b7de9"/></svg>`,
  balon: `<svg viewBox="0 0 60 60"><path d="M30 14c-10 0-18 6.3-18 14 0 4.5 2.6 8.4 6.7 11L17 46l8-4.2c1.6.4 3.3.6 5 .6 10 0 18-6.3 18-14S40 14 30 14z" fill="#fff"/></svg>`,
  telefon: `<svg viewBox="0 0 60 60"><path d="M22 14c1.5 0 2.6 1 3 2.4l1.6 5.6c.3 1.2 0 2.4-.9 3.2l-2.6 2.3c1.8 3.8 4.7 6.8 8.5 8.6l2.4-2.6c.8-.9 2-1.2 3.2-.9l5.6 1.6c1.4.4 2.4 1.6 2.4 3v4.6c0 1.9-1.6 3.4-3.5 3.3C26.8 44.5 15.5 33.2 14.8 18.6c-.1-1.9 1.4-3.5 3.3-3.5z" fill="#fff"/></svg>`,
  kamera: `<svg viewBox="0 0 60 60"><rect x="12" y="20" width="36" height="25" rx="5" fill="#fff"/><rect x="23" y="15" width="14" height="7" rx="2" fill="#fff"/><circle cx="30" cy="32.5" r="7.5" fill="#6c7378"/><circle cx="30" cy="32.5" r="4.5" fill="#fff"/></svg>`,
  dişli: `<svg viewBox="0 0 60 60"><g fill="#fff"><circle cx="30" cy="30" r="11"/>${Array.from({ length: 8 }, (_, i) => `<rect x="27" y="11" width="6" height="10" rx="2" transform="rotate(${i * 45} 30 30)"/>`).join('')}</g><circle cx="30" cy="30" r="5" fill="#8e9499"/></svg>`,
  nota: `<svg viewBox="0 0 60 60"><path d="M25 18l18-4v22a5 5 0 1 1-3-4.6V20.5l-12 2.7V40a5 5 0 1 1-3-4.6z" fill="#fff"/></svg>`,
  zarf: `<svg viewBox="0 0 60 60"><rect x="12" y="18" width="36" height="25" rx="4" fill="#fff"/><path d="M13 20l17 13 17-13" fill="none" stroke="#3b82f6" stroke-width="2.5"/></svg>`,
  bulut: `<svg viewBox="0 0 60 60"><circle cx="24" cy="24" r="8" fill="#ffd54a"/><path d="M22 42h20a7 7 0 0 0 0-14 9 9 0 0 0-17 2 6 6 0 0 0-3 12z" fill="#fff"/></svg>`,
  saat: `<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="19" fill="#fff"/><path d="M30 18v12l8 5" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  not: `<svg viewBox="0 0 60 60"><rect x="16" y="13" width="28" height="34" rx="4" fill="#fff"/><path d="M21 23h18M21 30h18M21 37h12" stroke="#e8b923" stroke-width="2.5"/></svg>`,
  foto: `<svg viewBox="0 0 60 60">${['#f6c443', '#f08a3c', '#e5483c', '#b04bd4', '#3b7de9', '#2fb7c9', '#2f9e5b', '#9acd32'].map((c, i) => `<ellipse cx="30" cy="19" rx="6" ry="10" fill="${c}" opacity=".85" transform="rotate(${i * 45} 30 30)"/>`).join('')}</svg>`,
  harita: `<svg viewBox="0 0 60 60"><path d="M14 18l10-4 12 4 10-4v28l-10 4-12-4-10 4z" fill="#fff"/><circle cx="34" cy="27" r="5" fill="#e5483c"/></svg>`,
  dosya: `<svg viewBox="0 0 60 60"><path d="M14 20a4 4 0 0 1 4-4h8l4 4h12a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill="#fff"/></svg>`,
  paylas: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16"/></svg>`,
  artiKare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>`,
  kitap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/></svg>`,
  yildiz: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>`,
  ara: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>`,
  kopya: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16"/></svg>`,
  geri: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>`,
  ev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5V20h-5.5v-5h-5v5H4z"/></svg>`,
  yazici: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/></svg>`,
  indir: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>`,
  bilgi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/></svg>`,
  yenile: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V9h-4.5"/></svg>`,
  ileri: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>`,
  ekleEkran: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 8.5v6M9 11.5h6"/></svg>`,
  yukle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3"/></svg>`,
  sekme: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4.5" y="4.5" width="15" height="15" rx="3"/></svg>`,
}

const ikon = (tur, renk, ad, sinif = '') =>
  `<div class="ikon ${sinif}"><div class="ik" style="background:${renk}">${SVG[tur] ?? ''}</div><span>${h(ad)}</span></div>`

function durumCubugu(cihaz) {
  if (cihaz === 'iphone')
    return `<div class="durum ios"><b>09:41</b><div class="adacik"></div><i class="sinyal"></i><i class="pil"></i></div>`
  return `<div class="durum and"><b>09:41</b><i class="sinyal"></i><i class="pil"></i></div>`
}

function klavye(cihaz, no) {
  const satirlar = ['qwertyuıopğü', 'asdfghjklşi', 'zxcvbnmöç']
  const tus = (k) => `<i data-k="${k}">${k}</i>`
  if (cihaz === 'iphone')
    return `<div class="klavye ios k${no}">
      <div class="ks">${[...satirlar[0]].map(tus).join('')}</div>
      <div class="ks">${[...satirlar[1]].map(tus).join('')}</div>
      <div class="ks"><i class="gri gen">⇧</i>${[...satirlar[2]].map(tus).join('')}<i class="gri gen">⌫</i></div>
      <div class="ks alt"><i class="gri gen">123</i><i class="gri gen">☺</i><i class="bosluk" data-k=" ">boşluk</i><i class="${no === 1 ? 'git mavi' : 'gri'} genis">${no === 1 ? 'git' : 'bitti'}</i></div>
    </div>`
  return `<div class="klavye and k${no}">
      <div class="ks">${[...satirlar[0]].map(tus).join('')}</div>
      <div class="ks">${[...satirlar[1]].map(tus).join('')}</div>
      <div class="ks"><i class="gri gen">⇧</i>${[...satirlar[2]].map(tus).join('')}<i class="gri gen">⌫</i></div>
      <div class="ks alt"><i class="gri gen">?123</i><i class="gri">,</i><i class="bosluk" data-k=" ">Türkçe</i><i class="gri">.</i><i class="${no === 1 ? 'git' : 'tamam'} gen">${SVG.ileri}</i></div>
    </div>`
}

function iphoneEkran() {
  const izgara = [
    ['takvim', '#fff', 'Takvim'], ['foto', '#fff', 'Fotoğraflar'], ['kamera', '#5f666c', 'Kamera'], ['harita', '#4caf6e', 'Haritalar'],
    ['bulut', '#3d8bf2', 'Hava Durumu'], ['saat', '#1c1c1e', 'Saat'], ['not', '#ffd84d', 'Notlar'], ['dişli', '#8e9499', 'Ayarlar'],
    ['dosya', '#2f80ed', 'Dosyalar'], ['zarf', '#4aa3ff', 'Posta'], ['nota', '#fa3f5b', 'Müzik'], ['balon', '#34c759', 'FaceTime'],
  ]
  const ik = izgara
    .map(([t, r, a]) => (t === 'takvim' ? `<div class="ikon"><div class="ik takvim"><small>PAZ</small><b>29</b></div><span>Takvim</span></div>` : ikon(t, r, a)))
    .join('')
  const favori = [['Okul', '#1f5f5b'], ['Haberler', '#e5483c'], ['Hava', '#3d8bf2'], ['Harita', '#4caf6e'], ['Kütüphane', '#b0742c'], ['Spor', '#7a5cd6'], ['Müze', '#d18b2c'], ['Sözlük', '#56636a']]
  return `<div class="ekran ios">
    <div class="katman ana duvar-ios">
      <div class="izgara">${ik}<div class="ikon yeni-ikon"><div class="ik logo"><img src="${LOGO}"></div><span>${h(AD_KISA)}</span></div></div>
      <div class="sayfa-nokta"><i class="a"></i><i></i></div>
      <div class="dock">${ikon('telefon', '#34c759', '')}${ikon('pusula', 'linear-gradient(160deg,#5ac8fa,#1a73e8)', '', 'ik-tarayici')}${ikon('balon', '#34c759', '')}${ikon('nota', '#fa3f5b', '')}</div>
    </div>
    <div class="katman tarayici ios-t">
      <div class="baslangic"><h4>Favoriler</h4><div class="fav">${favori.map(([a, r]) => `<div><i style="background:${r}">${a[0]}</i><span>${a}</span></div>`).join('')}</div></div>
      <img class="sayfa" src="${SAYFA}">
      <div class="ios-bar"><div class="yuvarlak geri">${SVG.geri}</div><div class="adres"><span class="ph">Ara veya web sitesi adı girin</span><span class="url">${ADRES}</span></div><div class="yuvarlak nokta">•••</div></div>
      <div class="ios-odak"><div class="adres-odak"><span class="yazi"></span><i class="imlec"></i></div></div>
      ${klavye('iphone', 1)}
      <div class="karart"></div>
      <div class="ios-menu"><div class="paylas">${SVG.paylas}<span>Paylaş</span></div><div>${SVG.kitap}<span>Okuma Listesine Ekle</span></div><div>${SVG.yildiz}<span>Sık Kullanılanlara Ekle</span></div><div>${SVG.ara}<span>Sayfada Bul</span></div><div>${SVG.kitap}<span>Okuyucuyu Göster</span></div></div>
      <div class="paylasim">
        <div class="tutamak"></div>
        <div class="p-bas"><img src="${LOGO}"><div><b>${h(AD_UZUN)}</b><span>${ADRES}</span></div><i class="kapat">✕</i></div>
        <div class="p-uyg">${[['balon', '#34c759', 'Mesajlar'], ['zarf', '#3d8bf2', 'Posta'], ['not', '#ffd84d', 'Notlar'], ['dosya', '#2f80ed', 'Dosyalar']].map(([t, r, a]) => `<div><i style="background:${r}">${SVG[t]}</i><span>${a}</span></div>`).join('')}</div>
        <div class="p-grup"><div>${'Kopyala'}<i>${SVG.kopya}</i></div></div>
        <div class="p-grup">
          <div>Okuma Listesine Ekle<i>${SVG.kitap}</i></div><div>Yer İşareti Ekle<i>${SVG.kitap}</i></div><div>Sık Kullanılanlara Ekle<i>${SVG.yildiz}</i></div><div>Sayfada Bul<i>${SVG.ara}</i></div><div class="ana-ekle">Ana Ekrana Ekle<i>${SVG.artiKare}</i></div>
        </div>
        <div class="p-grup"><div>Yazdır<i>${SVG.yazici}</i></div><div>Eylemleri Düzenle…<i></i></div></div>
      </div>
      <div class="ekle-ekran">
        <div class="e-nav"><span class="mavi">Vazgeç</span><b>Ana Ekrana Ekle</b><span class="mavi kalin ekle-btn">Ekle</span></div>
        <div class="e-kart"><img src="${LOGO}"><div class="ad-alan"><span class="yazi">${h(AD_UZUN)}</span><i class="imlec"></i><i class="sil">✕</i></div></div>
        <p class="e-acik">Bu web sitesine hızla erişebilmeniz için Ana Ekran’ınıza bir simge eklenecek.</p>
        <div class="e-kart web-satir"><span>Web Uygulaması Olarak Aç</span><i class="anahtar"><b></b></i></div>
        ${klavye('iphone', 2)}
      </div>
    </div>
    <div class="katman uygulama"><img src="${SAYFA}"><div class="form"></div></div>
    ${durumCubugu('iphone')}
    <div class="ev-cizgi"></div>
  </div>`
}

function androidEkran() {
  const izgara = [
    ['foto', '#fff', 'Galeri'], ['takvim', '#fff', 'Takvim'], ['saat', '#263238', 'Saat'], ['dişli', '#5f6a72', 'Ayarlar'],
    ['dosya', '#3b7de9', 'Dosyalar'], ['bulut', '#3d8bf2', 'Hava'], ['harita', '#2f9e5b', 'Haritalar'],
  ]
  const ik = izgara
    .map(([t, r, a]) => (t === 'takvim' ? `<div class="ikon"><div class="ik takvim"><small>PAZ</small><b>29</b></div><span>Takvim</span></div>` : ikon(t, r, a)))
    .join('')
  const kisayol = [['Okul', '#1f5f5b'], ['Haberler', '#e5483c'], ['Hava', '#3d8bf2'], ['Harita', '#2f9e5b'], ['Sözlük', '#56636a'], ['Spor', '#7a5cd6'], ['Müze', '#d18b2c'], ['Kitap', '#b0742c']]
  return `<div class="ekran and">
    <div class="katman ana duvar-and">
      <div class="saat-widget"><b>Pazar, 29 Kasım</b><span>☀ 14°</span></div>
      <div class="izgara">${ik}<div class="ikon yeni-ikon"><div class="ik logo"><img src="${LOGO}"></div><span>${h(AD_KISA)}</span></div></div>
      <div class="dock">${ikon('telefon', '#2f9e5b', '')}${ikon('balon', '#3b7de9', '')}${ikon('krom', '#fff', '', 'ik-tarayici')}${ikon('kamera', '#5f666c', '')}</div>
      <div class="arama">${SVG.ara}<span>Ara</span></div>
    </div>
    <div class="katman tarayici and-t">
      <div class="baslangic"><div class="bos-logo">${SVG.ara}<span>Arama yapın veya web adresi yazın</span></div><div class="fav">${kisayol.map(([a, r]) => `<div><i style="background:${r}">${a[0]}</i><span>${a}</span></div>`).join('')}</div></div>
      <img class="sayfa" src="${SAYFA}">
      <div class="and-bar"><div class="ev">${SVG.ev}</div><div class="adres"><span class="ph">Arama yapın veya web adresi yazın</span><span class="url">${ADRES}</span><span class="yazi"></span><i class="imlec"></i></div><div class="sekme"><b>1</b></div><div class="nokta">⋮</div></div>
      ${klavye('android', 1)}
      <div class="and-menu">
        <div class="m-ust">${SVG.ileri}${SVG.yildiz}${SVG.indir}${SVG.bilgi}${SVG.yenile}</div>
        ${['Yeni sekme', 'Yeni Gizli sekme', 'Geçmiş', 'İndirilenler', 'Yer işaretleri', 'Son sekmeler', 'Paylaş…', 'Sayfada bul', 'Çevir…'].map((m) => `<div>${m}</div>`).join('')}
        <div class="ana-ekle">${SVG.ekleEkran}<span>Ana ekrana ekle</span></div>
        <div>Masaüstü sitesi</div><div>Ayarlar</div>
      </div>
      <div class="karart"></div>
      <div class="and-diyalog"><b>Ana ekrana ekle</b><div class="d-satir"><img src="${LOGO}"><div class="ad-alan"><span class="yazi">${h(AD_UZUN)}</span><i class="imlec"></i></div></div><div class="d-btn"><span>İptal</span><span class="ekle-btn">Ekle</span></div></div>
      ${klavye('android', 2)}
      <div class="sistem-diyalog"><b>Ana ekrana ekle</b><div class="s-ikon"><img src="${LOGO}"><span>${h(AD_KISA)}</span></div><p>Dokunup basılı tutarak yerleştirebilirsiniz.</p><div class="d-btn"><span>İptal</span><span class="ekle-btn">Ekle</span></div></div>
    </div>
    <div class="katman uygulama"><div class="and-bar sabit"><div class="ev">${SVG.ev}</div><div class="adres"><span class="url" style="opacity:1">${ADRES}</span></div><div class="sekme"><b>1</b></div><div class="nokta">⋮</div></div><img src="${SAYFA}"><div class="form"></div></div>
    ${durumCubugu('android')}
    <div class="ev-cizgi"></div>
  </div>`
}

// ---------------------------------------------------------------- sayfa
function sayfaHtml(cihaz, video, zaman, toplam, e) {
  const adimli = zaman.filter((z) => z.adim)
  const ipucu =
    cihaz === 'iphone'
      ? `<div class="ipucu"><span>Eski görünümde alttaki çubuk:</span><div class="eski-bar"><i>${SVG.geri}</i><i style="transform:scaleX(-1)">${SVG.geri}</i><i class="vur">${SVG.paylas}</i><i>${SVG.kitap}</i><i>${SVG.sekme}</i></div></div>`
      : `<div class="ipucu"><span>Bazı telefonlarda menüde:</span><div class="yukle-satir">${SVG.yukle}<b>Uygulamayı yükle</b></div></div>`
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
  ${['400', '500', '600', '700'].map((w) => `<link rel="stylesheet" href="${FONT('ibm-plex-sans', w)}">`).join('')}
  <link rel="stylesheet" href="${FONT('fraunces', '600')}">
  <style>
  :root { --paper:#f6f3ec; --surface:#fff; --line:#e3ddd0; --ink:#1b2a2f; --muted:#56636a; --primary:#1f5f5b; --psoft:#e1eeeb; --hl:#e7c57a; --nav:#1b2a2f; --mavi:#0a84ff }
  * { box-sizing: border-box }
  html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--paper); font-family: 'IBM Plex Sans', system-ui, sans-serif; color: var(--ink) }
  body:before { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 18% 30%, rgba(31,95,91,.10), transparent 40%), radial-gradient(circle at 85% 90%, rgba(231,197,122,.18), transparent 42%) }
  h1 { font-family: 'Fraunces', Georgia, serif; font-weight: 600; margin: 0; letter-spacing: -.01em }
  /* telefon */
  .telefon { position: absolute; left: 330px; top: 62px; width: ${390 * OLCEK + 28}px; height: ${844 * OLCEK + 28}px; background: #11181b; border-radius: 66px; padding: 14px; box-shadow: 0 40px 90px rgba(27,42,47,.32), inset 0 0 0 2px #2a3236 }
  .cerceve { width: ${390 * OLCEK}px; height: ${844 * OLCEK}px; border-radius: 54px; overflow: hidden; position: relative; background: #000 }
  .ekran { position: absolute; left: 0; top: 0; width: 390px; height: 844px; transform: scale(${OLCEK}); transform-origin: 0 0; overflow: hidden; font-family: 'IBM Plex Sans', system-ui, sans-serif }
  .katman { position: absolute; inset: 0; opacity: 0 }
  .durum { position: absolute; left: 0; right: 0; top: 0; height: 50px; display: flex; align-items: center; padding: 0 30px 0 44px; gap: 6px; z-index: 30; font-size: 16px; color: #fff; mix-blend-mode: normal }
  .durum b { flex: 1; font-weight: 600 }
  .durum.and { height: 34px; padding: 0 22px; font-size: 14px }
  .adacik { position: absolute; left: 50%; top: 11px; width: 122px; height: 35px; margin-left: -61px; background: #000; border-radius: 20px }
  .sinyal { width: 18px; height: 11px; background: linear-gradient(90deg, currentColor 0 3px, transparent 3px 5px, currentColor 5px 8px, transparent 8px 10px, currentColor 10px 13px, transparent 13px 15px, currentColor 15px 18px); clip-path: polygon(0 100%, 100% 0, 100% 100%) }
  .pil { width: 25px; height: 12px; border: 1.5px solid currentColor; border-radius: 4px; position: relative; opacity: .95 }
  .pil:after { content: ''; position: absolute; inset: 1.5px; right: 5px; background: currentColor; border-radius: 1.5px }
  .ekran.koyu-durum .durum { color: #111 }
  .ev-cizgi { position: absolute; left: 50%; bottom: 8px; width: 134px; height: 5px; margin-left: -67px; border-radius: 3px; background: #fff; z-index: 31; opacity: .9 }
  .ekran.koyu-durum .ev-cizgi { background: #111 }
  /* ana ekran */
  .duvar-ios { background: radial-gradient(circle at 20% 15%, #4f9c94, transparent 55%), radial-gradient(circle at 90% 80%, #d6a85a, transparent 50%), linear-gradient(170deg, #1f5f5b, #24434f 60%, #3b3a4a) }
  .duvar-and { background: radial-gradient(circle at 80% 10%, #6fb3a8, transparent 50%), radial-gradient(circle at 10% 90%, #e2b866, transparent 45%), linear-gradient(200deg, #2a6d66, #1f3f49 65%, #2f3442) }
  .izgara { position: absolute; left: 22px; right: 22px; top: 72px; display: grid; grid-template-columns: repeat(4, 1fr); row-gap: 22px }
  .ikon { display: flex; flex-direction: column; align-items: center; gap: 6px }
  .ikon .ik { width: 62px; height: 62px; border-radius: 15px; display: grid; place-items: center; overflow: hidden; box-shadow: 0 2px 6px rgba(0,0,0,.18) }
  .ikon .ik svg { width: 62px; height: 62px }
  .ikon span { font-size: 12px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.35); white-space: nowrap }
  .ik.takvim { background: #fff; display: flex; flex-direction: column; gap: 0 }
  .ik.takvim small { color: #e5483c; font-size: 10px; font-weight: 700; margin-top: 4px }
  .ik.takvim b { font-size: 30px; line-height: 1; color: #111; font-weight: 500 }
  .ik.logo { background: #fff }
  .ik.logo img { width: 100%; height: 100%; object-fit: cover }
  .yeni-ikon { opacity: 0 }
  .sayfa-nokta { position: absolute; left: 0; right: 0; bottom: 120px; display: flex; justify-content: center; gap: 8px }
  .sayfa-nokta i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.45) } .sayfa-nokta i.a { background: #fff }
  .ios .dock { position: absolute; left: 12px; right: 12px; bottom: 16px; height: 92px; border-radius: 34px; background: rgba(255,255,255,.22); backdrop-filter: blur(20px); display: flex; justify-content: space-around; align-items: center; padding: 0 10px }
  .dock .ikon span { display: none }
  .and .ikon .ik { border-radius: 50% }
  .and .ik.takvim { border-radius: 50% }
  .and .izgara { top: 420px; row-gap: 26px }
  .and .dock { position: absolute; left: 22px; right: 22px; bottom: 104px; display: grid; grid-template-columns: repeat(4, 1fr); justify-items: center }
  .saat-widget { position: absolute; left: 28px; top: 84px; color: #fff; display: flex; flex-direction: column; gap: 4px }
  .saat-widget b { font-size: 26px; font-weight: 500 } .saat-widget span { font-size: 18px; opacity: .9 }
  .arama { position: absolute; left: 20px; right: 20px; bottom: 34px; height: 52px; border-radius: 26px; background: rgba(255,255,255,.88); display: flex; align-items: center; gap: 12px; padding: 0 20px; color: #5f6368; font-size: 17px }
  .arama svg { width: 22px; height: 22px }
  /* tarayıcı ortak */
  .tarayici { background: #fff }
  .baslangic { position: absolute; inset: 0; background: #f2f2f7; padding: 76px 24px 0 }
  .baslangic h4 { margin: 0 0 18px; font-size: 22px; color: #111 }
  .fav { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px 10px }
  .fav div { display: flex; flex-direction: column; align-items: center; gap: 7px; font-size: 12px; color: #3c3c43 }
  .fav i { width: 62px; height: 62px; border-radius: 14px; display: grid; place-items: center; color: #fff; font-style: normal; font-size: 26px; font-weight: 600 }
  .sayfa { position: absolute; left: 0; width: 390px; opacity: 0 }
  .ios-t .sayfa { top: 50px }
  .karart { position: absolute; inset: 0; background: rgba(0,0,0,.32); opacity: 0 }
  /* iOS Safari */
  .ios-bar { position: absolute; left: 12px; right: 12px; bottom: 34px; height: 52px; display: flex; gap: 8px; align-items: center }
  .ios-bar .yuvarlak, .ios-bar .adres { height: 52px; border-radius: 26px; background: rgba(255,255,255,.92); box-shadow: 0 6px 20px rgba(0,0,0,.14), inset 0 0 0 1px rgba(0,0,0,.05); display: grid; place-items: center; color: #111 }
  .ios-bar .yuvarlak { width: 52px; flex: none; font-size: 15px; font-weight: 700; letter-spacing: 1px }
  .ios-bar .yuvarlak svg { width: 22px; height: 22px }
  .ios-bar .adres { flex: 1; position: relative; font-size: 16px }
  .ios-bar .adres span { position: absolute }
  .ios-bar .ph { color: #8a8a8e } .ios-bar .url { opacity: 0; font-weight: 500 }
  .ios-odak { position: absolute; left: 0; right: 0; top: 0; bottom: 291px; opacity: 0 }
  .adres-odak { position: absolute; left: 12px; right: 12px; bottom: 10px; height: 50px; border-radius: 25px; background: #fff; box-shadow: 0 6px 20px rgba(0,0,0,.14), inset 0 0 0 2px var(--mavi); display: flex; align-items: center; padding: 0 20px; font-size: 17px; color: #111 }
  .imlec { display: inline-block; width: 2px; height: 22px; background: var(--mavi); margin-left: 1px; vertical-align: middle }
  .klavye { position: absolute; left: 0; right: 0; bottom: 0; transform: translateY(100%) }
  .klavye.ios { height: 291px; background: #d1d4da; padding: 8px 3px 0 }
  .klavye .ks { display: flex; justify-content: center; gap: 5px; margin-bottom: 11px }
  .klavye i { font-style: normal; height: 43px; flex: 0 0 27px; display: grid; place-items: center; background: #fff; border-radius: 6px; font-size: 20px; color: #111; box-shadow: 0 1px 0 rgba(0,0,0,.3) }
  .klavye i.gri { background: #abb0ba; font-size: 15px } .klavye i.gen { flex-basis: 42px } .klavye i.genis { flex-basis: 88px; font-size: 16px }
  .klavye i.bosluk { flex: 1; font-size: 15px }
  .klavye i.mavi { background: var(--mavi); color: #fff }
  .klavye i.bas { background: #9ea3ad; transform: scale(.94) }
  .klavye.and { height: 270px; background: #eef0f3; padding: 10px 4px 0 }
  .klavye.and i { border-radius: 8px; box-shadow: none; height: 46px } .klavye.and i.gri { background: #d6dbe1 }
  .klavye.and .ks { margin-bottom: 9px; gap: 5px }
  .klavye.and i.git, .klavye.and i.tamam { background: #1a73e8; color: #fff; flex-basis: 56px; border-radius: 22px }
  .klavye.and i svg { width: 22px; height: 22px }
  .ios-menu { position: absolute; right: 12px; bottom: 96px; width: 262px; border-radius: 22px; background: rgba(250,250,252,.97); box-shadow: 0 16px 50px rgba(0,0,0,.28); overflow: hidden; opacity: 0; transform-origin: 95% 100% }
  .ios-menu div { display: flex; align-items: center; gap: 14px; height: 50px; padding: 0 18px; font-size: 17px; color: #111; border-top: 1px solid rgba(0,0,0,.07) }
  .ios-menu div:first-child { border-top: 0 }
  .ios-menu svg { width: 22px; height: 22px; flex: none }
  .paylasim { position: absolute; left: 0; right: 0; top: 0; height: 900px; background: #f2f2f7; border-radius: 16px 16px 0 0; transform: translateY(844px); box-shadow: 0 -6px 30px rgba(0,0,0,.15); padding: 0 16px }
  .tutamak { width: 40px; height: 5px; border-radius: 3px; background: #c7c7cc; margin: 8px auto 6px }
  .p-bas { display: flex; align-items: center; gap: 12px; padding: 8px 0 16px; border-bottom: 1px solid #d8d8dc }
  .p-bas img { width: 48px; height: 48px; border-radius: 10px } .p-bas div { flex: 1; display: flex; flex-direction: column; min-width: 0 }
  .p-bas b { font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis } .p-bas span { font-size: 13px; color: #8a8a8e }
  .kapat { font-style: normal; width: 30px; height: 30px; border-radius: 50%; background: #e3e3e8; display: grid; place-items: center; color: #6c6c70; font-size: 14px }
  .p-uyg { display: flex; justify-content: space-around; padding: 16px 0 }
  .p-uyg div { display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; color: #3c3c43 }
  .p-uyg i { width: 60px; height: 60px; border-radius: 14px; display: grid; place-items: center } .p-uyg svg { width: 60px; height: 60px }
  .p-grup { background: #fff; border-radius: 12px; margin-bottom: 14px; overflow: hidden }
  .p-grup div { height: 48px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; font-size: 17px; color: #111; border-top: 1px solid #e5e5ea }
  .p-grup div:first-child { border-top: 0 }
  .p-grup i { color: #111 } .p-grup svg { width: 22px; height: 22px }
  .ekle-ekran { position: absolute; left: 0; right: 0; top: 58px; bottom: 0; background: #f2f2f7; border-radius: 14px 14px 0 0; transform: translateY(844px); box-shadow: 0 -6px 30px rgba(0,0,0,.18) }
  .e-nav { display: flex; justify-content: space-between; align-items: center; height: 56px; padding: 0 18px; font-size: 17px }
  .mavi { color: var(--mavi) } .kalin { font-weight: 600 }
  .e-kart { margin: 14px 16px 0; background: #fff; border-radius: 12px; display: flex; align-items: center; gap: 14px; padding: 14px 16px }
  .e-kart img { width: 62px; height: 62px; border-radius: 14px; flex: none }
  .ad-alan { flex: 1; display: flex; align-items: center; font-size: 17px; color: #111; border-bottom: 1px solid #e5e5ea; padding: 8px 0; min-width: 0; white-space: nowrap; overflow: hidden }
  .ad-alan .sil { font-style: normal; margin-left: auto; width: 20px; height: 20px; border-radius: 50%; background: #c7c7cc; color: #fff; font-size: 11px; display: grid; place-items: center; flex: none }
  .ad-alan .imlec { opacity: 0 }
  .e-acik { margin: 10px 30px 0; font-size: 13px; color: #6c6c70; line-height: 1.4 }
  .web-satir { justify-content: space-between; font-size: 17px; margin-top: 22px; height: 56px }
  .anahtar { width: 52px; height: 32px; border-radius: 16px; background: #34c759; position: relative }
  .anahtar b { position: absolute; right: 2px; top: 2px; width: 28px; height: 28px; border-radius: 50%; background: #fff; box-shadow: 0 2px 4px rgba(0,0,0,.2) }
  .uygulama img { width: 390px; display: block }
  .form { position: absolute; left: 14px; right: 14px; top: 498px; height: 166px }
  /* Android Chrome */
  .and-bar { position: absolute; left: 0; right: 0; top: 34px; height: 60px; background: #fff; display: flex; align-items: center; gap: 10px; padding: 0 10px; border-bottom: 1px solid #eceff1; z-index: 2 }
  .and-bar .ev, .and-bar .nokta, .and-bar .sekme { width: 36px; height: 36px; display: grid; place-items: center; color: #444; flex: none }
  .and-bar .ev svg { width: 24px; height: 24px }
  .and-bar .nokta { font-size: 26px; font-weight: 700; line-height: 1 }
  .and-bar .sekme b { width: 22px; height: 22px; border: 2px solid #444; border-radius: 5px; font-size: 12px; display: grid; place-items: center }
  .and-bar .adres { flex: 1; height: 44px; border-radius: 22px; background: #f1f3f4; position: relative; display: flex; align-items: center; padding: 0 16px; font-size: 15px; color: #202124; overflow: hidden; white-space: nowrap }
  .and-bar .adres .ph { color: #5f6368; position: absolute; left: 16px } .and-bar .adres .url { position: absolute; left: 16px; opacity: 0 }
  .and-bar .adres .yazi { opacity: 0 } .and-bar .adres .imlec { opacity: 0; background: #1a73e8 }
  .and-bar.sabit { position: relative; top: 0 }
  .and-t .sayfa { top: 94px }
  .and-t .baslangic { background: #fff; padding-top: 140px }
  .bos-logo { margin: 0 4px 40px; height: 52px; border-radius: 26px; background: #f1f3f4; display: flex; align-items: center; gap: 12px; padding: 0 18px; color: #5f6368; font-size: 15px } .bos-logo svg { width: 22px; height: 22px }
  .and-t .fav i { border-radius: 50% }
  .uygulama { background: #fff }
  .and .uygulama { padding-top: 34px }
  .and .uygulama .form { top: ${498 + 94}px }
  .ios .uygulama { padding-top: 50px; background: #f6f3ec }
  .ios .uygulama .form { top: 548px }
  .and-menu { position: absolute; right: 6px; top: 38px; width: 248px; background: #fff; border-radius: 14px; box-shadow: 0 10px 40px rgba(0,0,0,.28); padding: 4px 0 8px; opacity: 0; transform-origin: 100% 0; z-index: 5 }
  .and-menu .m-ust { display: flex; justify-content: space-around; padding: 10px 6px 12px; border-bottom: 1px solid #eceff1; height: auto; color: #444 }
  .and-menu .m-ust svg { width: 22px; height: 22px }
  .and-menu div { height: 46px; display: flex; align-items: center; gap: 12px; padding: 0 18px; font-size: 16px; color: #202124 }
  .and-menu .ana-ekle svg { width: 22px; height: 22px; color: #444 }
  .and-diyalog, .sistem-diyalog { position: absolute; left: 26px; right: 26px; background: #fff; border-radius: 26px; padding: 24px 24px 14px; box-shadow: 0 20px 60px rgba(0,0,0,.3); opacity: 0; z-index: 6 }
  .and-diyalog { top: 250px } .sistem-diyalog { top: 300px; text-align: center }
  .and-diyalog > b, .sistem-diyalog > b { font-size: 22px; font-weight: 500; color: #202124 }
  .d-satir { display: flex; align-items: center; gap: 14px; margin-top: 22px }
  .d-satir img { width: 46px; height: 46px; border-radius: 50%; flex: none }
  .d-satir .ad-alan { border-bottom: 2px solid #1a73e8; font-size: 16px }
  .d-satir .ad-alan .imlec { background: #1a73e8 }
  .d-btn { display: flex; justify-content: flex-end; gap: 6px; margin-top: 22px }
  .d-btn span { padding: 10px 16px; border-radius: 20px; color: #1a73e8; font-weight: 600; font-size: 15px }
  .sistem-diyalog .d-btn span.ekle-btn { background: #1a73e8; color: #fff }
  .s-ikon { display: flex; flex-direction: column; align-items: center; gap: 8px; margin: 22px 0 6px }
  .s-ikon img { width: 70px; height: 70px; border-radius: 50%; box-shadow: 0 2px 8px rgba(0,0,0,.18) } .s-ikon span { font-size: 15px; color: #202124 }
  .sistem-diyalog p { font-size: 14px; color: #5f6368; margin: 12px 0 0 }
  .and .klavye.k2 { z-index: 7 }
  /* parmak ve vurgu */
  .parmak { position: absolute; left: 0; top: 0; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%; background: rgba(255,255,255,.45); border: 3px solid #fff; box-shadow: 0 4px 16px rgba(0,0,0,.35), 0 0 0 2px rgba(27,42,47,.35); opacity: 0; z-index: 40; pointer-events: none }
  .dalga { position: absolute; left: 0; top: 0; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%; border: 3px solid var(--hl); opacity: 0; z-index: 39 }
  .vurgu { position: absolute; border: 4px solid var(--hl); border-radius: 14px; box-shadow: 0 0 0 2px rgba(27,42,47,.45), 0 0 26px rgba(231,197,122,.85); opacity: 0; z-index: 38; pointer-events: none }
  /* sağ taraf */
  .sag { position: absolute; left: 960px; right: 110px; top: 0; bottom: 0 }
  .marka { position: absolute; top: 84px; left: 0; display: flex; align-items: center; gap: 16px; font-size: 28px; font-weight: 600; color: var(--primary); letter-spacing: .01em }
  .marka img { width: 58px; height: 58px; border-radius: 14px }
  .etiket { position: absolute; top: 168px; left: 0; display: inline-flex; gap: 10px; align-items: center; background: var(--psoft); color: var(--primary); border-radius: 999px; padding: 10px 22px; font-size: 24px; font-weight: 600 }
  .giris-blok { position: absolute; top: 300px; left: 0; right: 0 }
  .giris-blok h1 { font-size: 104px; line-height: 1.02 }
  .giris-blok p { font-size: 42px; color: var(--muted); margin: 26px 0 0 }
  .adim { position: absolute; top: 290px; left: 0; right: 0; opacity: 0 }
  .adim .no-satir { display: flex; align-items: center; gap: 22px; font-size: 30px; color: var(--muted); font-weight: 600 }
  .adim .no { width: 112px; height: 112px; border-radius: 50%; background: var(--primary); color: #fff; font-family: 'Fraunces', Georgia, serif; font-size: 64px; display: grid; place-items: center }
  .adim h1 { font-size: 78px; line-height: 1.06; margin-top: 34px }
  .adim p { font-size: 38px; color: var(--muted); margin: 24px 0 0; line-height: 1.3 }
  .adim p.adres-p { font-family: 'IBM Plex Sans'; color: var(--primary); font-weight: 600; font-size: 46px }
  .ipucu { position: absolute; left: 0; top: 760px; display: flex; align-items: center; gap: 24px; background: #fff; border: 1px solid var(--line); border-radius: 26px; padding: 22px 30px; font-size: 28px; color: var(--muted); box-shadow: 0 16px 40px rgba(27,42,47,.1); opacity: 0 }
  .eski-bar { display: flex; gap: 26px; background: #f7f7f9; border-radius: 16px; padding: 12px 22px; color: var(--mavi) }
  .eski-bar i { width: 40px; height: 40px } .eski-bar svg { width: 40px; height: 40px }
  .eski-bar i.vur { outline: 4px solid var(--hl); outline-offset: 6px; border-radius: 8px }
  .yukle-satir { display: flex; align-items: center; gap: 14px; background: #f7f7f9; border-radius: 16px; padding: 12px 22px; color: #202124; font-size: 30px }
  .yukle-satir svg { width: 36px; height: 36px; color: #444 }
  .ilerleme-adim { position: absolute; left: 0; right: 0; bottom: 92px; display: flex; gap: 14px }
  .ilerleme-adim div { flex: 1; height: 12px; border-radius: 6px; background: #e3ddd0; overflow: hidden }
  .ilerleme-adim div b { display: block; height: 100%; width: 0; background: var(--primary) }
  /* kapanış */
  .kapanis { position: absolute; inset: 0; background: var(--nav); color: #f1ede4; opacity: 0; z-index: 70; display: flex; align-items: center; justify-content: center; gap: 140px; padding: 0 140px }
  .kapanis:before { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 80% 20%, rgba(124,194,181,.25), transparent 45%), radial-gradient(circle at 12% 95%, rgba(231,197,122,.2), transparent 42%) }
  .kp-sol { position: relative; display: flex; flex-direction: column; align-items: flex-start }
  .kp-sol img { width: 160px; height: 160px; border-radius: 36px; box-shadow: 0 20px 60px rgba(0,0,0,.45) }
  .kp-sol .k-okul { margin-top: 36px; font-size: 28px; letter-spacing: .14em; text-transform: uppercase; color: var(--hl); font-weight: 600 }
  .kp-sol h1 { font-size: 92px; color: #fff; margin-top: 14px }
  .kp-sol p { font-size: 38px; color: #c9d3d2; margin: 18px 0 0 }
  .kp-qr { position: relative; display: flex; flex-direction: column; align-items: center; gap: 22px; background: rgba(255,255,255,.07); border-radius: 36px; padding: 40px; font-size: 26px; color: #c9d3d2 }
  .kp-qr svg { border-radius: 16px }
  #ilerleme { position: absolute; left: 0; bottom: 0; height: 8px; background: var(--hl); width: 0; z-index: 80 }
  #karanlik { position: absolute; inset: 0; background: #000; opacity: 1; z-index: 90; pointer-events: none }
  </style></head><body>
  <div class="telefon"><div class="cerceve">${cihaz === 'iphone' ? iphoneEkran() : androidEkran()}</div></div>
  <div class="sag">
    <div class="marka"><img src="${LOGO}"><span>Buluş Küre Mentörlük Sistemi</span></div>
    <div class="etiket">${cihaz === 'iphone' ? 'iPhone · Safari' : 'Android · Google Chrome'}</div>
    <div class="giris-blok"><h1>${h(video.baslik)}</h1><p>${h(video.alt)}</p></div>
    ${adimli
      .map(
        (z) =>
          `<div class="adim" data-id="${z.id}"><div class="no-satir"><span class="no">${z.adim.no}</span><span>Adım ${z.adim.no} / ${adimli.length}</span></div><h1>${h(z.adim.baslik)}</h1><p class="${z.adim.alt === ADRES ? 'adres-p' : ''}">${h(z.adim.alt)}</p></div>`,
      )
      .join('')}
    ${ipucu}
    <div class="ilerleme-adim">${adimli.map(() => '<div><b></b></div>').join('')}</div>
  </div>
  <div class="kapanis"><div class="kp-sol"><img src="${LOGO}"><div class="k-okul">Buluş Küre Mentörlük Sistemi</div><h1>${ADRES}</h1><p>Sorularınız için okulumuz her zaman yanınızda.</p></div><div class="kp-qr">${qrSvg(`https://${ADRES}`, 300)}<span>Telefonunuzun kamerasıyla okutun</span></div></div>
  <div id="ilerleme"></div><div id="karanlik"></div>
  <script>
  const CIHAZ = ${JSON.stringify(cihaz)};
  const Z = ${JSON.stringify(zaman.map((z) => ({ id: z.id, bas: z.bas, on: z.on, konusma: z.konusma, uzunluk: z.uzunluk, adim: z.adim?.no ?? 0, ekran: z.ekran })))};
  const E = ${JSON.stringify(e)};
  const TOPLAM = ${toplam};
  const OLCEK = ${OLCEK};
  const ADRES = ${JSON.stringify(ADRES)};
  const AD_UZUN = ${JSON.stringify(AD_UZUN)};
  const AD_KISA = ${JSON.stringify(AD_KISA)};
  ${istemciJs}
  </script></body></html>`
}

// Tarayıcıda çalışan kısım: her kare için ciz(t).
const istemciJs = String.raw`
  const kis = (x) => Math.min(1, Math.max(0, x));
  const yum = (x) => { x = kis(x); return 1 - Math.pow(1 - x, 3) };
  const p = (t, a, d) => yum((t - a) / d);
  const ara = (t, a, b, d = 0.25) => Math.min(p(t, a, d), 1 - p(t, b, d));
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const op = (s, v) => { const el = typeof s === 'string' ? $(s) : s; if (el) el.style.opacity = v };
  const tf = (s, v) => { const el = typeof s === 'string' ? $(s) : s; if (el) el.style.transform = v };
  const ekran = $('.ekran');
  const cerceve = $('.cerceve');
  // ekran içi koordinat (390×844)
  function kutu(sel) {
    const el = $(sel); if (!el) return null;
    const r = el.getBoundingClientRect(), c = cerceve.getBoundingClientRect();
    return { x: (r.left - c.left) / OLCEK, y: (r.top - c.top) / OLCEK, w: r.width / OLCEK, h: r.height / OLCEK };
  }
  const parmak = document.createElement('div'); parmak.className = 'parmak'; ekran.appendChild(parmak);
  const dalga = document.createElement('div'); dalga.className = 'dalga'; ekran.appendChild(dalga);
  const vurgular = E.vurgu.map((v) => { const d = document.createElement('div'); d.className = 'vurgu'; ekran.appendChild(d); return d });
  function yazdir(el, metin, t, a, b) {
    const n = Math.round(metin.length * kis((t - a) / (b - a)));
    el.textContent = metin.slice(0, n);
    return n;
  }
  function tusBas(klavyeSel, ch, aktif) {
    $$(klavyeSel + ' i').forEach((k) => k.classList.toggle('bas', aktif && k.dataset.k === ch));
  }
  function klavyeKonum(sel, gorunur) { tf(sel, 'translateY(' + ((1 - gorunur) * 100) + '%)') }

  function parmakCiz(t) {
    let aktif = null;
    for (const d of E.dokun) if (t > d.at - 0.7 && t < d.at + 0.45) aktif = d;
    if (E.kaydir && t > E.kaydir[0] - 0.4 && t < E.kaydir[1] + 0.35) {
      const k = yum((t - E.kaydir[0]) / (E.kaydir[1] - E.kaydir[0]));
      parmak.style.left = '196px'; parmak.style.top = (720 - 300 * k) + 'px';
      op(parmak, ara(t, E.kaydir[0] - 0.4, E.kaydir[1] + 0.1, 0.25)); tf(parmak, 'scale(0.9)'); op(dalga, 0);
      return;
    }
    if (!aktif) { op(parmak, 0); op(dalga, 0); return }
    const b = kutu(aktif.sel); if (!b) return;
    const x = b.x + b.w / 2, y = b.y + b.h / 2;
    parmak.style.left = x + 'px'; parmak.style.top = y + 'px';
    dalga.style.left = x + 'px'; dalga.style.top = y + 'px';
    const yaklas = p(t, aktif.at - 0.7, 0.35), bas = t >= aktif.at - 0.08 && t < aktif.at + 0.12;
    op(parmak, yaklas * (1 - p(t, aktif.at + 0.2, 0.25)));
    tf(parmak, 'scale(' + (bas ? 0.78 : 1.15 - 0.15 * yaklas) + ')');
    const dk = kis((t - aktif.at) / 0.45);
    op(dalga, t >= aktif.at ? (1 - dk) : 0); tf(dalga, 'scale(' + (1 + 1.4 * dk) + ')');
  }
  function vurguCiz(t) {
    E.vurgu.forEach((v, i) => {
      const a = ara(t, v.bas, v.son, 0.3);
      const d = vurgular[i];
      if (a <= 0) { d.style.opacity = 0; return }
      const b = kutu(v.sel); if (!b) return;
      const pad = 5;
      d.style.left = (b.x - pad) + 'px'; d.style.top = (b.y - pad) + 'px'; d.style.width = (b.w + 2 * pad) + 'px'; d.style.height = (b.h + 2 * pad) + 'px';
      const nabiz = 1 + 0.03 * Math.sin((t - v.bas) * 6);
      d.style.opacity = a; d.style.transform = 'scale(' + nabiz + ')';
    });
  }

  function iphone(t) {
    const tarayiciAc = E.tarayiciTap + 0.25, eveDon = E.ekleTap + 0.3, uygAc = E.ikonTap + 0.2;
    // ana ekran
    const anaGor = Math.max(1 - p(t, tarayiciAc, 0.35), p(t, eveDon, 0.35) * (1 - p(t, uygAc + 0.35, 0.2)));
    op('.ana', anaGor);
    tf('.ana', 'scale(' + (1 + 0.06 * p(t, tarayiciAc, 0.35) * (t < eveDon ? 1 : 0)) + ')');
    // tarayıcı (simgeden büyüyerek açılır)
    const tg = p(t, tarayiciAc, 0.35) * (1 - p(t, eveDon, 0.3));
    op('.tarayici', tg);
    tf('.tarayici', 'scale(' + (0.35 + 0.65 * p(t, tarayiciAc, 0.4)) + ')');
    $('.tarayici').style.transformOrigin = '152px 782px';
    const yuklendi = E.gitTap + 0.35;
    op('.ios-t .baslangic', 1 - p(t, yuklendi, 0.3));
    op('.ios-t .sayfa', p(t, yuklendi, 0.4));
    // adres çubuğu ve klavye
    const odak = ara(t, E.adresTap + 0.15, E.gitTap + 0.1, 0.25);
    op('.ios-bar', 1 - odak);
    op('.ios-odak', odak);
    klavyeKonum('.klavye.k1', odak);
    const n = yazdir($('.adres-odak .yazi'), ADRES, t, E.yazBas, E.yazSon);
    tusBas('.klavye.k1', ADRES[n - 1], t > E.yazBas && t < E.yazSon + 0.05 && n > 0);
    $('.klavye.k1 .git').classList.toggle('bas', t > E.gitTap - 0.06 && t < E.gitTap + 0.14);
    op('.adres-odak .imlec', Math.floor(t * 2.2) % 2 ? 1 : 0.15);
    op('.ios-bar .ph', 1 - p(t, yuklendi, 0.2)); op('.ios-bar .url', p(t, yuklendi, 0.2));
    // sayfa menüsü
    const menu = ara(t, E.noktaTap + 0.18, E.paylasTap + 0.2, 0.22);
    op('.ios-menu', menu); tf('.ios-menu', 'scale(' + (0.85 + 0.15 * menu) + ')');
    // paylaşım sayfası
    const sheetAc = E.paylasTap + 0.2, addAc = E.anaEkleTap + 0.2;
    const sg = p(t, sheetAc, 0.45);
    const kay = yum((t - E.kaydir[0]) / (E.kaydir[1] - E.kaydir[0]));
    const ust = 844 - (844 - 400) * sg - 270 * kay;
    tf('.paylasim', 'translateY(' + (t < addAc + 0.4 ? ust : 900) + 'px)');
    op('.paylasim', 1 - p(t, addAc + 0.15, 0.25));
    op('.karart', Math.max(0.6 * menu, Math.min(sg, 1 - p(t, eveDon - 0.1, 0.25))));
    // ana ekrana ekle ekranı
    const eg = p(t, addAc, 0.4) * (1 - p(t, E.ekleTap + 0.1, 0.35));
    tf('.ekle-ekran', 'translateY(' + ((1 - eg) * 844) + 'px)');
    const kl2 = ara(t, E.adTap + 0.15, E.ekleTap + 0.05, 0.25);
    klavyeKonum('.klavye.k2', kl2);
    const ad = $('.ekle-ekran .yazi');
    const silN = Math.round((AD_UZUN.length - AD_KISA.length) * kis((t - E.silBas) / (E.silSon - E.silBas)));
    ad.textContent = AD_UZUN.slice(0, AD_UZUN.length - silN);
    op('.ekle-ekran .imlec', t > E.adTap && t < E.ekleTap ? (Math.floor(t * 2.2) % 2 ? 1 : 0.15) : 0);
    // yeni simge
    const yeni = p(t, eveDon + 0.35, 0.45);
    op('.ana .yeni-ikon', yeni); tf('.ana .yeni-ikon', 'scale(' + (0.4 + 0.6 * yeni + 0.12 * Math.sin(Math.PI * yeni)) + ')');
    // uygulama açılır
    const ug = p(t, uygAc, 0.45);
    op('.uygulama', ug);
    const ik = kutu('.ana .yeni-ikon .ik');
    if (ik) $('.uygulama').style.transformOrigin = (ik.x + ik.w / 2) + 'px ' + (ik.y + ik.h / 2) + 'px';
    tf('.uygulama', 'scale(' + (0.16 + 0.84 * ug) + ')');
    // durum çubuğu rengi: tarayıcı/uygulama açıkken koyu
    ekran.classList.toggle('koyu-durum', tg > 0.5 || ug > 0.5);
  }

  function android(t) {
    const tarayiciAc = E.tarayiciTap + 0.25, eveDon = E.ekle2Tap + 0.25, uygAc = E.ikonTap + 0.2;
    const anaGor = Math.max(1 - p(t, tarayiciAc, 0.35), p(t, eveDon, 0.35) * (1 - p(t, uygAc + 0.35, 0.2)));
    op('.ana', anaGor);
    const tg = p(t, tarayiciAc, 0.35) * (1 - p(t, eveDon, 0.3));
    op('.tarayici', tg);
    tf('.tarayici', 'scale(' + (0.35 + 0.65 * p(t, tarayiciAc, 0.4)) + ')');
    const ikT = kutu('.dock .ik-tarayici');
    if (ikT && t < tarayiciAc + 0.5) $('.tarayici').style.transformOrigin = (ikT.x + ikT.w / 2) + 'px ' + (ikT.y + ikT.h / 2) + 'px';
    const yuklendi = E.gitTap + 0.35;
    op('.and-t .baslangic', 1 - p(t, yuklendi, 0.3));
    op('.and-t .sayfa', p(t, yuklendi, 0.4));
    const odak = ara(t, E.adresTap + 0.15, E.gitTap + 0.1, 0.25);
    klavyeKonum('.klavye.k1', odak);
    const yazi = $('.tarayici .and-bar .yazi');
    const n = yazdir(yazi, ADRES, t, E.yazBas, E.yazSon);
    tusBas('.klavye.k1', ADRES[n - 1], t > E.yazBas && t < E.yazSon + 0.05 && n > 0);
    $('.klavye.k1 .git').classList.toggle('bas', t > E.gitTap - 0.06 && t < E.gitTap + 0.14);
    const odakAktif = t > E.adresTap + 0.1 && t < E.gitTap + 0.1;
    op('.tarayici .and-bar .ph', t < E.adresTap + 0.1 ? 1 : 0);
    op(yazi, odakAktif ? 1 : 0);
    op('.tarayici .and-bar .imlec', odakAktif ? (Math.floor(t * 2.2) % 2 ? 1 : 0.15) : 0);
    op('.tarayici .and-bar .url', p(t, yuklendi, 0.2));
    $('.tarayici .and-bar .adres').style.background = odakAktif ? '#fff' : '#f1f3f4';
    $('.tarayici .and-bar .adres').style.boxShadow = odakAktif ? 'inset 0 0 0 2px #1a73e8' : 'none';
    // menü
    const menu = ara(t, E.noktaTap + 0.18, E.anaEkleTap + 0.2, 0.22);
    op('.and-menu', menu); tf('.and-menu', 'scale(' + (0.85 + 0.15 * menu) + ')');
    // Chrome diyaloğu
    const dAc = E.anaEkleTap + 0.2, sAc = E.ekleTap + 0.25;
    const dg = ara(t, dAc, E.ekleTap + 0.15, 0.25);
    op('.and-diyalog', dg); tf('.and-diyalog', 'scale(' + (0.92 + 0.08 * dg) + ')');
    klavyeKonum('.klavye.k2', ara(t, dAc + 0.1, E.ekleTap + 0.05, 0.25));
    const silN = Math.round((AD_UZUN.length - AD_KISA.length) * kis((t - E.silBas) / (E.silSon - E.silBas)));
    $('.and-diyalog .yazi').textContent = AD_UZUN.slice(0, AD_UZUN.length - silN);
    op('.and-diyalog .imlec', t > dAc && t < E.ekleTap ? (Math.floor(t * 2.2) % 2 ? 1 : 0.15) : 0);
    // sistem diyaloğu
    const sg = ara(t, sAc, E.ekle2Tap + 0.15, 0.25);
    op('.sistem-diyalog', sg); tf('.sistem-diyalog', 'translateY(' + ((1 - sg) * 40) + 'px)');
    op('.karart', Math.max(dg, sg, 0.5 * menu));
    // yeni simge
    const yeni = p(t, eveDon + 0.35, 0.45);
    op('.ana .yeni-ikon', yeni); tf('.ana .yeni-ikon', 'scale(' + (0.4 + 0.6 * yeni + 0.12 * Math.sin(Math.PI * yeni)) + ')');
    const ug = p(t, uygAc, 0.45);
    op('.uygulama', ug);
    const ik = kutu('.ana .yeni-ikon .ik');
    if (ik) $('.uygulama').style.transformOrigin = (ik.x + ik.w / 2) + 'px ' + (ik.y + ik.h / 2) + 'px';
    tf('.uygulama', 'scale(' + (0.16 + 0.84 * ug) + ')');
    ekran.classList.toggle('koyu-durum', tg > 0.5 || ug > 0.5);
  }

  function sagCiz(t) {
    const simdi = Z.findIndex((z) => t >= z.bas && t < z.bas + z.uzunluk);
    const ilk = Z[0];
    const g = 1 - p(t, ilk.bas + ilk.uzunluk - 0.3, 0.4);
    const gb = $('.giris-blok');
    op(gb, p(t, 0.5, 0.8) * g); tf(gb, 'translateY(' + ((1 - p(t, 0.5, 0.8)) * 40) + 'px)');
    op('.marka', p(t, 0.3, 0.7)); op('.etiket', p(t, 0.7, 0.7));
    let enSonAdim = 0;
    Z.forEach((z) => {
      if (!z.adim) return;
      const el = $('.adim[data-id="' + z.id + '"]');
      const son = z.bas + z.uzunluk;
      const a = Math.min(p(t, z.bas + 0.05, 0.45), 1 - p(t, son - 0.15, 0.3));
      op(el, a); tf(el, 'translateY(' + ((1 - p(t, z.bas + 0.05, 0.45)) * 40) + 'px)');
      if (t >= z.bas) enSonAdim = Math.max(enSonAdim, z.adim);
    });
    $$('.ilerleme-adim b').forEach((b, i) => {
      const z = Z.find((x) => x.adim === i + 1);
      b.style.width = (100 * kis((t - z.bas) / 0.6)) + '%';
    });
    op('.ilerleme-adim', p(t, Z[1].bas - 0.2, 0.5));
    const ip = ara(t, E.ipucu[0], E.ipucu[1], 0.35);
    op('.ipucu', ip); tf('.ipucu', 'translateY(' + ((1 - ip) * 30) + 'px)');
  }

  window.ciz = function (t) {
    if (CIHAZ === 'iphone') iphone(t); else android(t);
    parmakCiz(t);
    vurguCiz(t);
    sagCiz(t);
    const kp = Z[Z.length - 1];
    op('.kapanis', p(t, kp.bas, 0.7));
    document.getElementById('ilerleme').style.width = (100 * kis(t / TOPLAM)) + '%';
    document.getElementById('karanlik').style.opacity = Math.max(1 - kis(t / 0.8), kis((t - (TOPLAM - 1.2)) / 1.2));
  };
`

// ---------------------------------------------------------------- ana
async function uret(cihaz) {
  const video = VIDEOLAR[cihaz]
  if (!video) throw new Error(`Bilinmeyen cihaz: ${cihaz} (iphone | android)`)
  const zaman = zamanla(video.sahneler)
  const sonZ = zaman.at(-1)
  const toplam = sonZ.bas + sonZ.uzunluk
  console.log(`\n${cihaz}: ${zaman.length} sahne, ${toplam.toFixed(1)} sn`)
  for (const z of zaman) console.log(`  ${z.bas.toFixed(1).padStart(6)} sn  ${z.id}  (konuşma ${(z.bas + z.on).toFixed(1)}–${(z.bas + z.on + z.konusma).toFixed(1)})`)
  const e = olaylar(cihaz, zaman)
  const htmlYol = join(YEREL, `ana-ekran-${cihaz}.html`)
  writeFileSync(htmlYol, sayfaHtml(cihaz, video, zaman, toplam, e))

  const goruntu = join(YEREL, `ana-ekran-${cihaz}.mp4`)
  const ses = join(YEREL, `ana-ekran-${cihaz}.wav`)
  const cikti = join(CIKTI, `${video.dosya}.mp4`)
  const kucuk = join(CIKTI, `${video.dosya}-paylasim.mp4`)
  const bitir = () => {
    sesKarisimi(zaman, toplam, ses, join(VIDEO, 'muzik.mp3'), { muzikSeviye: 0.3 })
    birlestir(goruntu, ses, cikti, kucuk)
    console.log(`✓ ${path.relative(KOK, cikti)}\n✓ ${path.relative(KOK, kucuk)}`)
  }
  if (arg('ses') && existsSync(goruntu)) return bitir()

  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  await page.goto(url(htmlYol))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  const kare = arg('kare')
  if (kare && kare !== true) {
    for (const k of String(kare).split(',')) {
      await page.evaluate((t) => window.ciz(t), parseFloat(k))
      const yol = join(YEREL, `ae-${cihaz}-${k}.png`)
      await page.screenshot({ path: yol })
      console.log(yol)
    }
    await browser.close()
    return
  }
  await kareleriYaz(page, toplam, goruntu)
  await browser.close()
  bitir()
}

mkdirSync(YEREL, { recursive: true })
mkdirSync(CIKTI, { recursive: true })
const secim = arg('cihaz')
for (const c of secim && secim !== true ? [secim] : ['iphone', 'android']) await uret(c)
