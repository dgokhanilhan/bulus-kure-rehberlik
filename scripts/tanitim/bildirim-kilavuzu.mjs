// Veli için bildirim kılavuzu (A4, yazdırılabilir / WhatsApp'ta paylaşılabilir PDF): iPhone, iPad, Android telefon,
// Android tablet ve bilgisayar için adım adım: 1) uygulama gibi ana ekrana ekle, 2) bildirimleri aç; örnek bildirimler ve
// sık sorulanlar.
//
//   node scripts/tanitim/bildirim-ekranlar.mjs   → önce gerçek uygulama ekranları (tanitim/ekranlar/bildirim-*.png)
//   node scripts/tanitim/bildirim-kilavuzu.mjs   → tanitim/cikti/Bulus-Kure-Bildirim-Kilavuzu.pdf (--html: HTML de bırakır)
//
// Uygulama ekranları gerçektir (demo veli hesabı, örnek veri). Telefon / tarayıcı arayüzleri (Safari, Chrome, sistem izin
// pencereleri, kilit ekranı) sade çizimdir; PDF'in altında bu belirtilir.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path, { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import qrcode from 'qrcode-generator'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const EKRAN = join(KOK, 'tanitim', 'ekranlar')
const CIKTI = join(KOK, 'tanitim', 'cikti')
mkdirSync(CIKTI, { recursive: true })
const url = (p) => pathToFileURL(p).href
const FONT = (aile, w) => url(join(KOK, 'node_modules', '@fontsource', aile, `${w}.css`))
const LOGO = url(join(KOK, 'public', 'apple-touch-icon.png'))
const ADRES = 'buluskurementor.com'
const AD = 'Buluş Küre Koleji'
const img = (ad) => {
  const p = join(EKRAN, `bildirim-${ad}.png`)
  if (!existsSync(p)) throw new Error(`Ekran yok: ${p} (önce node scripts/tanitim/bildirim-ekranlar.mjs)`)
  return url(p)
}

function qrSvg(metin, boyut = 96) {
  const qr = qrcode(0, 'M')
  qr.addData(metin)
  qr.make()
  const n = qr.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${boyut}" height="${boyut}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1b2a2f"/></svg>`
}

// ---------------------------------------------------------------- simgeler
const S = {
  paylas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>',
  artiKare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
  nokta3: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
  zil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15zM10 20a2 2 0 004 0"/></svg>',
  zilArti: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 5.2A6 6 0 006 11v5l-1.5 2h15L18 16v-3M10 20a2 2 0 004 0"/><path d="M19 2.5v6M16 5.5h6"/></svg>',
  kilit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  ayar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  yukle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 7v6M9 10.5l3 3 3-3M8 21h8"/></svg>',
  kitap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h6a2 2 0 012 2v12a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v12a2 2 0 012-2h6z"/></svg>',
  yildiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  ara: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
}

// ---------------------------------------------------------------- çizimler
const no = (n, stil = '') => `<b class="no" style="${stil}">${n}</b>`
const durum = (ios) => `<div class="durum ${ios ? 'ios' : 'and'}"><b>09:41</b>${ios ? '<i class="ada"></i>' : ''}<span>▂▄▆ ▮</span></div>`

/** Telefon çerçevesi (ekran 196×424 ≈ 390×844'ün yarısı) */
const telefon = (ic, ios = true) => `<div class="tel ${ios ? 'ios' : 'and'}"><div class="tel-ekran">${ic}${durum(ios)}</div></div>`
/** Tablet çerçevesi (dikey, ekran 300×432) */
const tablet = (ic, ios = true) => `<div class="tab ${ios ? 'ios' : 'and'}" style="height:${ios ? 470 : 518}px"><div class="tab-ekran" style="height:${ios ? 454 : 502}px">${ic}${durum(ios)}</div></div>`

const sayfaGorsel = (ad, ust = 22) => `<img class="ekr" src="${img(ad)}" style="top:${ust}px">`

// iPhone / iPad: Safari
const iosSafariAlt = (vurgu) => `<div class="ios-alt"><div class="ios-adres">${S.kilit}<span>${ADRES}</span></div>
  <div class="ios-tus"><span>‹</span><span>›</span><span class="${vurgu ? 'vurgu' : ''}">${S.paylas}${vurgu ? no(1, 'right:-8px;top:-10px') : ''}</span><span>${S.kitap}</span><span>▢</span></div></div>`
const iosPaylasim = () => `<div class="karart"></div><div class="ios-sheet">
  <div class="sh-bas"><img src="${LOGO}"><div><b>${AD}</b><small>${ADRES}</small></div></div>
  <div class="sh-grup"><div>Kopyala</div></div>
  <div class="sh-grup"><div>Okuma Listesine Ekle <i>${S.kitap}</i></div><div>Yer İşareti Ekle <i>${S.kitap}</i></div><div>Sık Kullanılanlara Ekle <i>${S.yildiz}</i></div><div>Sayfada Bul <i>${S.ara}</i></div>
  <div class="vurgu-satir">Ana Ekrana Ekle <i>${S.artiKare}</i>${no(2, 'right:30px;top:4px')}</div></div>
  <div class="sh-grup"><div>Yazdır</div></div></div>`
const iosEkle = () => `<div class="ios-ekle"><div class="e-nav"><span>Vazgeç</span><b>Ana Ekrana Ekle</b><span class="vurgu-yazi">Ekle${no(3, 'left:-26px;top:-2px')}</span></div>
  <div class="e-kart"><img src="${LOGO}"><div><b>${AD}</b><small>${ADRES}</small></div></div>
  <p>Bu web sitesine hızla erişebilmeniz için Ana Ekran'ınıza bir simge eklenecek.</p>
  <div class="e-kart"><span>Web Uygulaması Olarak Aç</span><i class="anahtar"></i></div></div>`
const anaEkran = (ios, n = ios ? 4 : 3) => {
  const renk = ['#3d8bf2', '#34c759', '#ff9f0a', '#8e9499', '#fa3f5b', '#5ac8fa', '#af52de', '#ffd60a', '#30b0c7', '#ff6b35', '#64d2ff']
  const ad = ['Hava', 'Mesaj', 'Notlar', 'Ayarlar', 'Müzik', 'Harita', 'Podcast', 'Fotoğraf', 'Saat', 'Kitap', 'Dosyalar']
  return `<div class="ana ${ios ? 'duvar-ios' : 'duvar-and'}"><div class="izgara">${ad.map((a, i) => `<div class="ik"><i style="background:${renk[i]}"></i><span>${a}</span></div>`).join('')}
    <div class="ik bizim"><img src="${LOGO}"><span>${AD}</span>${no(n, 'right:-6px;top:-8px')}</div></div>
    <div class="dock">${['#34c759', '#3d8bf2', '#fa3f5b', '#5f666c'].map((r) => `<i style="background:${r}"></i>`).join('')}</div></div>`
}
const iosIzin = (ad, kucuk = false) => `${sayfaGorsel(ad)}<div class="karart"></div><div class="ios-uyari ${kucuk ? 'kucuk' : ''}"><b>“${AD}” Size Bildirim Göndermek İstiyor</b>
  <p>Bildirimler; uyarılar, sesler ve simge işaretleri içerebilir. Bunları Ayarlar'dan yapılandırabilirsiniz.</p>
  <div class="ua-tus"><span>İzin Verme</span><span class="vurgu-yazi kalin">İzin Ver${no(2, 'right:-4px;top:-14px')}</span></div></div>`

// Android: Chrome
const chromeUst = (vurgu) => `<div class="cr-ust"><span class="cr-ev">⌂</span><div class="cr-adres">${S.kilit}<span>${ADRES}</span></div><span class="cr-sekme">1</span><span class="cr-nokta ${vurgu ? 'vurgu' : ''}">${S.nokta3}${vurgu ? no(1, 'right:-10px;top:-8px') : ''}</span></div>`
const chromeMenu = () => `<div class="cr-menu"><div class="m-ust">→ ☆ ⤓ ⓘ ↻</div>${['Yeni sekme', 'Yeni Gizli sekme', 'Geçmiş', 'İndirilenler', 'Yer işaretleri', 'Paylaş…', 'Sayfada bul'].map((m) => `<div>${m}</div>`).join('')}
  <div class="vurgu-satir">${S.yukle}<span>Ana ekrana ekle</span>${no(2, 'right:6px;top:4px')}</div><div>Masaüstü sitesi</div><div>Ayarlar</div></div>`
const andYukle = (ad) => `${sayfaGorsel(ad, 50)}${chromeUst(false)}<div class="karart"></div><div class="and-diyalog"><b>Ana ekrana ekle</b>
  <div class="d-satir"><img src="${LOGO}"><div><b>${AD}</b><small>${ADRES}</small></div></div>
  <div class="d-tus"><span>İptal</span><span class="vurgu-yazi">Yükle${no(3, 'right:-16px;top:-12px')}</span></div></div>`
const andIzin = (ad) => `${sayfaGorsel(ad)}<div class="karart"></div><div class="and-izin"><i class="zil">${S.zil}</i><b>${AD} uygulamasının size bildirim göndermesine izin verilsin mi?</b>
  <div class="iz-tus vurgu-kutu">İzin ver${no(2, 'right:-8px;top:-10px')}</div><div class="iz-tus">İzin verme</div></div>`

// Bilgisayar: tarayıcı penceresi
const pencere = (ic, { kabarcik = false, yukle = false } = {}) => `<div class="pc"><div class="pc-ust"><i></i><i></i><i></i><div class="pc-adres">${S.kilit}<span>${ADRES}</span>${yukle ? `<b class="pc-yukle">${S.yukle}</b>` : ''}</div></div>
  <div class="pc-ekran">${ic}${kabarcik ? `<div class="pc-kabarcik"><b>${ADRES} şunu yapmak istiyor:</b><div class="kb-satir">${S.zil}<span>Bildirimleri göster</span></div><div class="kb-tus"><span class="vurgu-kutu">İzin ver${no(2, 'right:-10px;top:-10px')}</span><span>Engelle</span></div></div>` : ''}</div></div>`

// Örnek bildirimler
const ORNEK_IOS = [
  ['şimdi', 'Yeni rapor', 'Öğretmeniniz yeni bir gelişim raporu gönderdi.'],
  ['12 dk önce', 'Deneme sonucu', 'LGS Deneme 4 sonucu sisteme girildi.'],
  ['1 sa önce', 'Yaklaşan sınav', 'Yarın: Matematik 1. yazılı.'],
]
const ORNEK_AND = [
  ['şimdi', 'Yeni ödev', 'Fen Bilimleri: Basınç konu tekrarı (cuma teslim).'],
  ['20 dk', 'Devamsızlık', 'Öğrenciniz bugün 1. derste derse katılmadı.'],
  ['2 sa', 'Yeni mesaj', 'Sınıf öğretmeninden yeni bir mesajınız var.'],
]
const kilitEkrani = () => `<div class="kilit"><div class="k-tarih">Pazartesi 30 Kasım</div><div class="k-saat">9:41</div>
  <div class="k-liste">${ORNEK_IOS.map(([z, t, m]) => `<div class="k-bil"><img src="${LOGO}"><div><div class="kb-bas"><b>${AD}</b><small>${z}</small></div><b>${t}</b><p>${m}</p></div></div>`).join('')}</div></div>`
const andPanel = () => `<div class="panel"><div class="p-saat">09:41</div><div class="p-tarih">Pzt, 30 Kasım</div>
  <div class="p-liste">${ORNEK_AND.map(([z, t, m]) => `<div class="p-bil"><img src="${LOGO}"><div><small><b>${AD}</b> · ${z}</small><b>${t}</b><p>${m}</p></div></div>`).join('')}</div></div>`
const pcBildirim = () => `<div class="toast" style="bottom:138px"><div class="t-bas"><img src="${LOGO}"><span>${AD}</span><small>${ADRES}</small><i>✕</i></div><b>Yeni rapor</b><p>Öğretmeniniz yeni bir gelişim raporu gönderdi.</p></div><div class="toast"><div class="t-bas"><img src="${LOGO}"><span>${AD}</span><small>${ADRES}</small><i>✕</i></div><b>Görüşme</b><p>Rehber öğretmenle görüşmeniz yarın 14:00'te.</p></div>`

// ---------------------------------------------------------------- sayfa parçaları
const adim = (n, baslik, aciklama) => `<div class="adim"><b class="adim-no">${n}</b><div><h3>${baslik}</h3>${aciklama ? `<p>${aciklama}</p>` : ''}</div></div>`
const kare = (gorsel, alt) => `<figure>${gorsel}<figcaption>${alt}</figcaption></figure>`
const dizi = (...k) => `<div class="dizi">${k.join(`<i class="ok">${S.ok}</i>`)}</div>`
const ust = (etiket, baslik, alt) => `<header class="s-ust"><img src="${LOGO}"><div><small>${etiket}</small><h2>${baslik}</h2>${alt ? `<p>${alt}</p>` : ''}</div></header>`
const ayak = (n) => `<footer class="s-ayak"><span>${AD} · Bildirim kılavuzu</span><span>Telefon ve tarayıcı ekranları temsilîdir; cihazınıza göre küçük farklar olabilir.</span><b>${n}</b></footer>`

function sayfalar() {
  const s = []
  // 1 — Kapak
  s.push(`<section class="sayfa kapak">
    <div class="kp-logo"><img src="${LOGO}"></div>
    <small class="kp-etiket">VELİ KILAVUZU</small>
    <h1>Okuldan haberler<br>telefonunuza anında gelsin</h1>
    <p class="kp-alt">Rapor, ödev, sınav, devamsızlık ve öğretmen mesajları için uygulamayı açmanıza gerek kalmaz: bildirim telefonunuzun ekranına düşer.</p>
    <div class="kp-iki">
      <div><b>1</b><h3>Uygulama gibi ekleyin</h3><p>Siteyi telefonunuzun ana ekranına ekleyin. ${AD} simgesi diğer uygulamalarınızın yanında durur.</p></div>
      <div><b>2</b><h3>Bildirimleri açın</h3><p>Uygulamayı simgeden açın, çıkan pencerede <em>Bildirimleri aç</em>’a, ardından <em>İzin ver</em>’e dokunun.</p></div>
    </div>
    <div class="kp-cihaz">
      <h3>Cihazınızı seçin</h3>
      <ol><li><span>iPhone</span><b>2</b></li><li><span>iPad</span><b>3</b></li><li><span>Android telefon</span><b>4</b></li><li><span>Android tablet</span><b>5</b></li><li><span>Bilgisayar (Chrome, Edge)</span><b>6</b></li><li><span>Örnek bildirimler</span><b>7</b></li><li><span>Sık sorulanlar</span><b>8</b></li></ol>
    </div>
    <div class="kp-qr">${qrSvg(`https://${ADRES}`, 104)}<div><b>${ADRES}</b><p>Telefonunuzun kamerasıyla okutun, site açılsın.</p></div></div>
    ${ayak(1)}</section>`)

  // 2 — iPhone
  s.push(`<section class="sayfa">${ust('iPhone', 'iPhone’da bildirimleri açma', 'iOS 16.4 ya da daha yeni bir sürüm gerekir (Ayarlar → Genel → Hakkında). Safari ile açın.')}
    ${adim(1, 'Ana ekrana ekleyin', `Safari’de <b>${ADRES}</b> adresini açın.`)}
    ${dizi(
      kare(telefon(sayfaGorsel('giris-telefon') + iosSafariAlt(true)), '<b>1</b> Alttaki <b>Paylaş</b> düğmesine dokunun.'),
      kare(telefon(sayfaGorsel('giris-telefon') + iosPaylasim()), '<b>2</b> Listeyi kaydırıp <b>Ana Ekrana Ekle</b>’yi seçin.'),
      kare(telefon(iosEkle()), '<b>3</b> Sağ üstteki <b>Ekle</b>’ye dokunun.'),
    )}
    ${adim(2, 'Simgeden açıp bildirimleri açın', 'Bildirim izni yalnız ana ekrandaki simgeden açınca sorulur.')}
    ${dizi(
      kare(telefon(anaEkran(true)), `<b>4</b> Ana ekrandaki <b>${AD}</b> simgesine dokunun, giriş yapın.`),
      kare(telefon(sayfaGorsel('pencere-iphone')), '<b>1</b> Çıkan pencerede <b>Bildirimleri aç</b>’a dokunun.'),
      kare(telefon(iosIzin('pencere-iphone')), '<b>2</b> <b>İzin Ver</b>’e dokunun. Bu kadar.'),
    )}
    ${ayak(2)}</section>`)

  // 3 — iPad
  s.push(`<section class="sayfa">${ust('iPad', 'iPad’de bildirimleri açma', 'iPadOS 16.4 ya da daha yeni bir sürüm gerekir. Safari ile açın.')}
    ${adim(1, 'Ana ekrana ekleyin', `iPad’de <b>Paylaş</b> düğmesi adres çubuğunun sağındadır.`)}
    <div class="dizi">
      ${kare(tablet(sayfaGorsel('pencere-ipad').replace('pencere-ipad', 'pencere-ipad') + `<div class="karart"></div>` + `<div class="ipad-ust"><span>‹ ›</span><div class="ios-adres">${S.kilit}<span>${ADRES}</span></div><span class="vurgu">${S.paylas}${no(1, 'right:-10px;top:-10px')}</span><span>＋</span></div>` + `<div class="ipad-pop">${iosPaylasim().replace('<div class="karart"></div>', '')}</div>`), '<b>1</b> Sağ üstteki <b>Paylaş</b>’a, <b>2</b> sonra <b>Ana Ekrana Ekle</b>’ye dokunun; <b>3</b> <b>Ekle</b> deyin.')}
      <i class="ok">${S.ok}</i>
      ${kare(tablet(anaEkran(true)), `<b>4</b> Ana ekrandaki <b>${AD}</b> simgesinden açın.`)}
    </div>
    ${adim(2, 'Bildirimleri açın', '')}
    <div class="dizi">
      ${kare(tablet(sayfaGorsel('pencere-ipad')), '<b>1</b> <b>Bildirimleri aç</b>’a dokunun.')}
      <i class="ok">${S.ok}</i>
      ${kare(tablet(iosIzin('pencere-ipad', true)), '<b>2</b> <b>İzin Ver</b>’e dokunun.')}
    </div>
    ${ayak(3)}</section>`)

  // 4 — Android telefon
  s.push(`<section class="sayfa">${ust('Android telefon', 'Android telefonda bildirimleri açma', 'Google Chrome ile açın. Samsung İnternet’te de menüde “Ana ekrana ekle” vardır.')}
    ${adim(1, 'Ana ekrana ekleyin', `Chrome’da <b>${ADRES}</b> adresini açın.`)}
    ${dizi(
      kare(telefon(sayfaGorsel('giris-telefon', 50) + chromeUst(true), false), '<b>1</b> Sağ üstteki <b>⋮</b> menüsüne dokunun.'),
      kare(telefon(sayfaGorsel('giris-telefon', 50) + chromeUst(false) + `<div class="karart acik"></div>` + chromeMenu(), false), '<b>2</b> <b>Ana ekrana ekle</b>’yi seçin (bazı telefonlarda <b>Uygulamayı yükle</b>).'),
      kare(telefon(andYukle('giris-telefon'), false), '<b>3</b> <b>Yükle</b> (ya da <b>Ekle</b>) deyin.'),
    )}
    ${adim(2, 'Simgeden açıp bildirimleri açın', '')}
    ${dizi(
      kare(telefon(anaEkran(false, 4), false), `<b>4</b> Ana ekrandaki <b>${AD}</b> simgesinden açın, giriş yapın.`),
      kare(telefon(sayfaGorsel('pencere-android'), false), '<b>1</b> <b>Bildirimleri aç</b>’a dokunun.'),
      kare(telefon(andIzin('pencere-android'), false), '<b>2</b> <b>İzin ver</b>’e dokunun. Bu kadar.'),
    )}
    ${ayak(4)}</section>`)

  // 5 — Android tablet
  s.push(`<section class="sayfa">${ust('Android tablet', 'Android tablette bildirimleri açma', 'Adımlar telefonla aynıdır. Google Chrome ile açın.')}
    ${adim(1, 'Ana ekrana ekleyin', 'Sağ üstteki <b>⋮</b> menüsünden <b>Ana ekrana ekle</b> (ya da <b>Uygulamayı yükle</b>) → <b>Yükle</b>.')}
    <div class="dizi">
      ${kare(tablet(sayfaGorsel('giris-telefon', 50).replace('x', 'x') + chromeUst(false).replace('cr-nokta ', 'cr-nokta vurgu ') + `<div class="karart acik"></div>` + chromeMenu(), false), '<b>1</b> <b>⋮</b> menüsü, <b>2</b> <b>Ana ekrana ekle</b>.')}
      <i class="ok">${S.ok}</i>
      ${kare(tablet(anaEkran(false), false), `<b>3</b> Ana ekrandaki <b>${AD}</b> simgesinden açın.`)}
    </div>
    ${adim(2, 'Bildirimleri açın', '')}
    <div class="dizi">
      ${kare(tablet(sayfaGorsel('pencere-android-tablet'), false), '<b>1</b> <b>Bildirimleri aç</b>’a dokunun.')}
      <i class="ok">${S.ok}</i>
      ${kare(tablet(andIzin('pencere-android-tablet'), false), '<b>2</b> <b>İzin ver</b>’e dokunun.')}
    </div>
    ${ayak(5)}</section>`)

  // 6 — Bilgisayar
  s.push(`<section class="sayfa">${ust('Bilgisayar', 'Bilgisayarda bildirimleri açma', 'Google Chrome, Microsoft Edge, Firefox ya da Mac’te Safari. Bilgisayarda ana ekrana eklemek gerekmez.')}
    ${adim(1, 'Siteyi açıp giriş yapın', `<b>${ADRES}</b> adresini açın. Giriş yapınca bildirim penceresi kendiliğinden çıkar.`)}
    ${kare(pencere(sayfaGorsel('pencere-pc', 0)), '<b>1</b> <b>Bildirimleri aç</b>’a tıklayın.')}
    ${adim(2, 'Tarayıcıya izin verin', 'Adres çubuğunun altında küçük bir kutu açılır.')}
    ${kare(pencere(`${sayfaGorsel('pencere-pc', 0)}<div class="karart"></div>`, { kabarcik: true }), '<b>2</b> <b>İzin ver</b>’e tıklayın. Bildirimler ekranın sağ altında görünür; tarayıcı açıkken (simge durumunda bile) gelir.')}
    <p class="not-kutu"><b>İsterseniz uygulama gibi kurun:</b> Chrome ve Edge’de adres çubuğunun sağındaki <span class="satir-ik">${S.yukle}</span> <b>Yükle</b> simgesiyle ${AD} ayrı bir pencerede, masaüstü simgesiyle açılır.</p>
    ${ayak(6)}</section>`)

  // 7 — Örnek bildirimler
  s.push(`<section class="sayfa">${ust('Örnekler', 'Bildirimler nasıl görünür?', 'Bildirime dokununca uygulama ilgili sayfada açılır: rapor, ödev, takvim, mesaj…')}
    <div class="ornek-uc">
      ${kare(telefon(kilitEkrani()), '<strong>iPhone</strong> · kilit ekranı')}
      ${kare(telefon(andPanel(), false), '<strong>Android</strong> · bildirim paneli')}
      <figure class="ornek-pc"><div class="masaustu">${pcBildirim()}</div><figcaption><strong>Bilgisayar</strong> · ekranın sağ altı (Windows)</figcaption></figure>
    </div>
    <div class="ornek-liste"><h3>Hangi bildirimler gelir?</h3>
      <ul><li><b>Raporlar</b> · öğretmen yeni gelişim raporu gönderince</li><li><b>Deneme sonuçları</b> · sonuç sisteme girilince</li><li><b>Ödev</b> · yeni ödev, kontrol ve hatırlatma</li><li><b>Sınav ve etkinlik</b> · yaklaşan yazılılar, okul etkinlikleri</li><li><b>Devamsızlık</b> · öğrenci derse katılmadığında</li><li><b>Mesaj ve duyuru</b> · öğretmen mesajları, okul duyuruları</li><li><b>Görüşme</b> · rehberlik görüşmesi planlanınca</li></ul>
      <p>Uygulama içindeki zil simgesine düşen her bildirim telefonunuza da gelir. Bildirimin içeriği şifreli gönderilir.</p>
    </div>
    ${ayak(7)}</section>`)

  // 8 — Sık sorulanlar
  s.push(`<section class="sayfa">${ust('Sık sorulanlar', 'Sık sorulanlar', '')}
    <div class="sss">
      <div class="sss-k"><h3>“Şimdi değil” dedim, sonra nasıl açarım?</h3><p>Üstteki zilin solunda <b>Bildirim almak istiyorum</b> düğmesi durur. Telefonda yalnız simge olarak görünür.</p>
        <div class="kirp" style="height:62px"><img src="${img('dugme-telefon')}" style="width:100%"></div><div class="kirp" style="height:58px"><img src="${img('dugme-pc')}" style="width:260%;margin-left:-160%"></div></div>
      <div class="sss-k"><h3>Yanlışlıkla “İzin verme” dedim.</h3><p><b>iPhone / iPad:</b> Ayarlar → Bildirimler → ${AD} → <b>Bildirimlere İzin Ver</b>.<br><b>Android:</b> simgeye basılı tutun → Uygulama bilgisi → Bildirimler → aç.<br><b>Bilgisayar:</b> adres çubuğundaki ${S.ayar.replace('<svg', '<svg class="satir-svg"')} simgesi → Bildirimler → İzin ver.</p></div>
      <div class="sss-k"><h3>Bildirimleri kapatmak istiyorum.</h3><p>Sağ üstte adınıza dokunun → <b>Hesap ayarları</b> → <b>Bildirimler</b> → <b>Bu telefonda kapat</b>.</p>
        <div class="kirp" style="height:150px"><img src="${img('ayar-telefon')}" style="width:100%"></div></div>
      <div class="sss-k"><h3>Bildirim gelmiyor.</h3><p>• iPhone’da siteyi Safari’den değil, <b>ana ekrandaki simgeden</b> açtığınızdan emin olun.<br>• <b>Rahatsız Etme / Odak</b> modu açıksa bildirimler sessiz gelir.<br>• <b>Çıkış yaparsanız</b> o cihaza bildirim gelmez; yeniden giriş yapınca kendiliğinden açılır.<br>• Pil tasarrufu modu bazı Android telefonlarda bildirimi geciktirebilir.</p></div>
      <div class="sss-k"><h3>Telefonum, tabletim ve bilgisayarım var.</h3><p>Her cihaz ayrı açılır. Hangisinde açarsanız bildirim oraya gelir; hepsinde açabilirsiniz.</p></div>
      <div class="sss-k"><h3>Ücretli mi? Uygulama mağazasından mı?</h3><p>Hayır. Ücretsizdir; App Store ya da Google Play gerekmez. Güncellemeler kendiliğinden gelir.</p></div>
    </div>
    ${ayak(8)}</section>`)
  return s.join('\n')
}

// ---------------------------------------------------------------- stil
const CSS = `
@import url('${FONT('fraunces', '500')}');@import url('${FONT('fraunces', '600')}');
@import url('${FONT('ibm-plex-sans', '400')}');@import url('${FONT('ibm-plex-sans', '500')}');@import url('${FONT('ibm-plex-sans', '600')}');
:root{--paper:#f6f3ec;--surface:#fff;--ink:#1b2a2f;--muted:#56636a;--line:#e3ddd0;--primary:#1f5f5b;--primary-soft:#e1eeeb;--hl:#e7c57a;--signal:#b5541a}
*{box-sizing:border-box;margin:0;padding:0}
@page{size:A4;margin:0}
html,body{background:#888}
body{font-family:'IBM Plex Sans',system-ui,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sayfa{width:210mm;height:297mm;background:var(--paper);position:relative;overflow:hidden;padding:34px 40px 50px;page-break-after:always;display:flex;flex-direction:column;gap:10px}
h1,h2,h3{font-family:Fraunces,Georgia,serif;font-weight:600}
.s-ust{display:flex;gap:14px;align-items:center;padding-bottom:10px;border-bottom:1.5px solid var(--line)}
.s-ust img{width:46px;height:46px;border-radius:11px;box-shadow:0 2px 8px rgba(0,0,0,.12)}
.s-ust small{font-size:11px;font-weight:600;letter-spacing:.8px;text-transform:uppercase;color:var(--primary)}
.s-ust h2{font-size:25px;line-height:30px}
.s-ust p{font-size:12.5px;color:var(--muted);margin-top:2px}
.s-ayak{position:absolute;left:40px;right:40px;bottom:18px;display:flex;justify-content:space-between;gap:12px;font-size:9px;color:var(--muted);border-top:1px solid var(--line);padding-top:7px}
.s-ayak b{font-size:11px;color:var(--ink)}
.adim{display:flex;gap:12px;align-items:center;margin-top:6px}
.adim-no{width:32px;height:32px;border-radius:50%;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;flex:none}
.adim h3{font-size:18px;line-height:22px}
.adim p{font-size:12.5px;color:var(--muted)}
.dizi{display:flex;align-items:flex-start;justify-content:space-between;gap:6px}
.dizi .ok{width:22px;height:22px;color:var(--primary);flex:none;align-self:center;margin-top:-30px}
figure{display:flex;flex-direction:column;align-items:center;gap:7px;flex:1}
figcaption{font-size:11.5px;line-height:15px;text-align:center;max-width:210px;color:var(--ink)}
figcaption b:first-child{display:inline-flex;width:17px;height:17px;border-radius:50%;background:var(--hl);color:var(--ink);align-items:center;justify-content:center;font-size:10.5px;margin-right:2px}
.no{position:absolute;width:20px;height:20px;border-radius:50%;background:var(--hl);color:var(--ink);font:700 11px/20px 'IBM Plex Sans';text-align:center;box-shadow:0 0 0 2px #fff,0 2px 6px rgba(0,0,0,.3);z-index:9}
.vurgu{position:relative;outline:2.5px solid var(--hl);outline-offset:2px;border-radius:8px;background:rgba(231,197,122,.25)}
.vurgu-satir{position:relative;outline:2.5px solid var(--hl);outline-offset:-2px;background:rgba(231,197,122,.22)!important;font-weight:600}
.vurgu-yazi{position:relative;font-weight:600;outline:2.5px solid var(--hl);outline-offset:3px;border-radius:6px}
.vurgu-kutu{position:relative;outline:2.5px solid var(--hl);outline-offset:3px}
/* telefon */
.tel{zoom:.84;width:206px;height:436px;border-radius:34px;background:#111;padding:5px;box-shadow:0 10px 24px rgba(0,0,0,.22);flex:none}
.tel.and{border-radius:26px}
.tel-ekran{position:relative;width:196px;height:426px;border-radius:29px;overflow:hidden;background:#fff}
.tel.and .tel-ekran{border-radius:21px}
.tab{zoom:.7;width:316px;height:446px;border-radius:22px;background:#111;padding:8px;box-shadow:0 10px 24px rgba(0,0,0,.22);flex:none}
.tab-ekran{position:relative;width:300px;height:430px;border-radius:14px;overflow:hidden;background:#fff}

img.ekr{position:absolute;left:0;width:100%;height:auto;max-width:none}

.durum{position:absolute;top:0;left:0;right:0;height:22px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;font-size:9px;font-weight:600;z-index:8;color:#000;pointer-events:none}
.durum.ios .ada{position:absolute;left:50%;top:5px;transform:translateX(-50%);width:56px;height:15px;border-radius:9px;background:#000}
.durum span{font-size:7px;letter-spacing:-.5px}
.karart{position:absolute;inset:0;background:rgba(0,0,0,.42);z-index:3}
.karart.acik{background:rgba(0,0,0,.18)}
/* iOS Safari */
.ios-alt{position:absolute;left:0;right:0;bottom:0;background:rgba(247,247,247,.97);border-top:1px solid #ddd;padding:6px 8px 12px;z-index:4}
.ios-adres{display:flex;align-items:center;justify-content:center;gap:4px;height:24px;border-radius:9px;background:#e8e8ea;font-size:9px;color:#222}
.ios-adres svg{width:9px;height:9px}
.ios-tus{display:flex;justify-content:space-around;margin-top:7px;color:#0a7aff;font-size:14px}
.ios-tus span{display:flex;width:22px;height:22px;align-items:center;justify-content:center}
.ios-tus svg{width:17px;height:17px}
.ios-sheet{position:absolute;left:6px;right:6px;bottom:8px;background:#f2f2f7;border-radius:14px;padding:8px;z-index:5;font-size:9.5px;display:flex;flex-direction:column;gap:6px}
.sh-bas{display:flex;gap:7px;align-items:center;padding:3px 3px 6px;border-bottom:1px solid #ddd}
.sh-bas img{width:28px;height:28px;border-radius:7px}
.sh-bas b{display:block;font-size:9.5px}.sh-bas small{font-size:8px;color:#777}
.sh-grup{background:#fff;border-radius:9px;overflow:hidden}
.sh-grup>div{position:relative;display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border-bottom:1px solid #eee}
.sh-grup>div:last-child{border-bottom:0}
.sh-grup i{display:flex;width:13px;height:13px;color:#333}.sh-grup i svg{width:13px;height:13px}
.ios-ekle{position:absolute;inset:0;background:#f2f2f7;padding:30px 8px 0;font-size:9.5px;z-index:2}
.e-nav{display:flex;justify-content:space-between;align-items:center;color:#0a7aff;margin-bottom:12px}
.e-nav b{color:#000;font-size:10px}
.e-nav .vurgu-yazi{color:#0a7aff}
.e-kart{display:flex;gap:8px;align-items:center;background:#fff;border-radius:10px;padding:8px;margin-bottom:8px;justify-content:space-between}
.e-kart img{width:40px;height:40px;border-radius:9px}
.e-kart>div{flex:1}.e-kart b{display:block;font-size:10px}.e-kart small{font-size:8px;color:#777}
.ios-ekle p{font-size:8.5px;color:#666;margin:0 4px 10px}
.anahtar{width:30px;height:18px;border-radius:9px;background:#34c759;position:relative}
.anahtar::after{content:"";position:absolute;right:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#fff}
.ios-uyari{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:150px;background:rgba(242,242,247,.97);border-radius:12px;text-align:center;z-index:5;font-size:9px;overflow:visible}
.ios-uyari.kucuk{width:170px}
.ios-uyari b{display:block;padding:11px 10px 3px;font-size:9.5px}
.ios-uyari p{font-size:8px;color:#333;padding:0 10px 9px;line-height:11px}
.ua-tus{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #ccc}
.ua-tus span{padding:8px 0;color:#0a7aff}
.ua-tus span:first-child{border-right:1px solid #ccc}
.kalin{font-weight:700}
/* ana ekran */
.ana{position:absolute;inset:0;padding:40px 12px 0;z-index:1}
.duvar-ios{background:linear-gradient(160deg,#2f6f8f,#1f3f66 50%,#141c33)}
.duvar-and{background:linear-gradient(170deg,#3a4d63,#24313f 60%,#1b222b)}
.izgara{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 6px}
.ik{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px}
.ik i,.ik img{width:36px;height:36px;border-radius:9px}
.duvar-and .ik i,.duvar-and .ik img{border-radius:50%}
.ik span{font-size:7px;color:#fff;white-space:nowrap;max-width:46px;overflow:hidden;text-overflow:ellipsis}
.ik.bizim img{background:#fff;outline:2.5px solid var(--hl);outline-offset:2px}
.ik.bizim span{font-weight:700;max-width:60px}
.dock{position:absolute;left:10px;right:10px;bottom:12px;height:52px;border-radius:18px;background:rgba(255,255,255,.22);display:flex;justify-content:space-around;align-items:center}
.dock i{width:36px;height:36px;border-radius:9px}
.duvar-and .dock{background:transparent}.duvar-and .dock i{border-radius:50%}
.tab .izgara{grid-template-columns:repeat(6,1fr);gap:16px 8px;padding:10px 10px 0}
/* Chrome */
.cr-ust{position:absolute;top:22px;left:0;right:0;height:30px;background:#fff;display:flex;align-items:center;gap:6px;padding:0 8px;border-bottom:1px solid #e3e3e3;z-index:4;font-size:12px;color:#444}
.cr-adres{flex:1;display:flex;align-items:center;gap:4px;height:22px;border-radius:11px;background:#eef0f3;padding:0 8px;font-size:9px}
.cr-adres svg{width:9px;height:9px}
.cr-sekme{width:15px;height:15px;border:1.6px solid #444;border-radius:4px;font-size:8px;display:flex;align-items:center;justify-content:center;font-weight:700}
.cr-nokta{display:flex;width:18px;height:22px;align-items:center;justify-content:center;position:relative}
.cr-nokta svg{width:14px;height:14px}
.cr-menu{position:absolute;top:26px;right:4px;width:150px;background:#fff;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.3);z-index:6;font-size:9px;padding:4px 0}
.cr-menu>div{position:relative;padding:6.5px 12px;display:flex;gap:7px;align-items:center}
.cr-menu .m-ust{justify-content:space-between;color:#444;border-bottom:1px solid #eee;font-size:11px}
.cr-menu svg{width:12px;height:12px}
.tab .cr-menu{width:170px}
.and-diyalog{position:absolute;left:14px;right:14px;top:36%;background:#fff;border-radius:20px;padding:14px;z-index:5;font-size:9.5px}
.and-diyalog>b{font-size:12px;display:block;margin-bottom:10px}
.d-satir{display:flex;gap:8px;align-items:center;border-bottom:1.5px solid var(--primary);padding-bottom:6px}
.d-satir img{width:30px;height:30px;border-radius:50%}
.d-satir b{display:block}.d-satir small{font-size:8px;color:#777}
.d-tus{display:flex;justify-content:flex-end;gap:18px;margin-top:14px;color:#1a73e8;font-weight:600}
.and-izin{position:absolute;left:12px;right:12px;top:30%;background:#f3f1f6;border-radius:22px;padding:16px 14px 12px;z-index:5;text-align:center;font-size:9.5px}
.and-izin .zil{display:inline-flex;width:22px;height:22px;color:#4b5fa8;margin-bottom:6px}
.and-izin b{display:block;font-size:10.5px;line-height:14px;margin-bottom:10px;font-weight:500}
.iz-tus{position:relative;background:#dfe3f5;border-radius:16px;padding:8px;margin-top:6px;color:#1b2a5c;font-weight:600}
/* iPad */
.ipad-ust{position:absolute;top:22px;left:0;right:0;height:28px;background:#f7f7f7;border-bottom:1px solid #ddd;display:flex;align-items:center;gap:8px;padding:0 10px;z-index:4;color:#0a7aff;font-size:11px}
.ipad-ust .ios-adres{flex:1}
.ipad-ust span{display:flex;align-items:center;justify-content:center;min-width:18px;height:18px}
.ipad-ust svg{width:14px;height:14px}
.ipad-pop{position:absolute;top:54px;right:6px;width:170px;height:250px;z-index:5}
.ipad-pop .ios-sheet{position:absolute;inset:auto 0 auto 0;top:0;box-shadow:0 8px 24px rgba(0,0,0,.3)}
/* bilgisayar */
.pc{width:100%;max-width:560px;border-radius:10px;overflow:hidden;box-shadow:0 10px 26px rgba(0,0,0,.22);background:#fff;border:1px solid #cfcfcf;align-self:center}
.pc-ust{height:28px;background:#e8eaed;display:flex;align-items:center;gap:6px;padding:0 10px}
.pc-ust>i{width:9px;height:9px;border-radius:50%;background:#c4c7cc}
.pc-adres{flex:1;margin-left:10px;height:19px;border-radius:10px;background:#fff;display:flex;align-items:center;gap:5px;padding:0 9px;font-size:9px;color:#333;position:relative}
.pc-adres svg{width:9px;height:9px}
.pc-yukle{margin-left:auto;display:flex;width:14px;height:14px}
.pc-ekran{position:relative;height:300px;overflow:hidden}
.pc-ekran img.ekr{top:0}
.pc-kabarcik{position:absolute;left:46px;top:6px;width:210px;background:#fff;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.3);padding:11px;z-index:6;font-size:9.5px}
.pc-kabarcik b{display:block;font-size:10px;margin-bottom:8px}
.kb-satir{display:flex;gap:6px;align-items:center;margin-bottom:10px}
.kb-satir svg{width:13px;height:13px}
.kb-tus{display:flex;gap:8px;justify-content:flex-end}
.kb-tus span{position:relative;padding:5px 12px;border-radius:14px;border:1px solid #ccc;color:#1a73e8;font-weight:600}
.kb-tus span.vurgu-kutu{background:#1a73e8;color:#fff;border-color:#1a73e8}
.not-kutu{background:var(--primary-soft);border-radius:12px;padding:12px 14px;font-size:12px;line-height:17px;color:var(--ink);margin-top:6px}
.satir-ik{display:inline-flex;width:14px;height:14px;vertical-align:-2px;color:var(--primary)}
.satir-ik svg{width:14px;height:14px}
.satir-svg{width:13px;height:13px;vertical-align:-2px}
/* örnekler */
.ornek-uc{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;margin-top:6px}
.ornek-pc{flex:1.15}
.masaustu{width:100%;height:366px;border-radius:10px;background:linear-gradient(150deg,#1d4e6e,#0f2a40 60%,#0a1a29);position:relative;box-shadow:0 10px 24px rgba(0,0,0,.22)}
.toast{position:absolute;right:10px;bottom:46px;left:10px;background:#2b2b2b;color:#fff;border-radius:8px;padding:10px;font-size:9.5px;box-shadow:0 8px 20px rgba(0,0,0,.4)}
.t-bas{display:flex;gap:6px;align-items:center;font-size:8.5px;color:#ccc;margin-bottom:6px}
.t-bas img{width:14px;height:14px;border-radius:3px}.t-bas small{opacity:.7}.t-bas i{margin-left:auto;font-style:normal}
.toast b{font-size:10.5px}.toast p{color:#ddd;margin-top:2px;line-height:13px}
.masaustu::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34px;background:rgba(30,30,30,.85);border-radius:0 0 10px 10px}
.kilit{position:absolute;inset:0;background:linear-gradient(160deg,#2f6f8f,#1f3f66 45%,#141c33);color:#fff;padding-top:42px}
.k-tarih{text-align:center;font-size:10px;font-weight:600;opacity:.9}
.k-saat{text-align:center;font-size:46px;font-weight:700;line-height:1;letter-spacing:-1px}
.k-liste{position:absolute;left:6px;right:6px;bottom:40px;display:flex;flex-direction:column;gap:5px}
.k-bil{display:flex;gap:6px;background:rgba(245,245,250,.8);color:#111;border-radius:13px;padding:7px}
.k-bil img{width:22px;height:22px;border-radius:5px;flex:none}
.k-bil>div{flex:1;min-width:0;font-size:8.5px;line-height:11px}
.kb-bas{display:flex;justify-content:space-between}.kb-bas small{color:#666;font-size:7.5px}
.k-bil p{margin:0}
.panel{position:absolute;inset:0;background:#1b1c20;color:#e4e2e6;padding:30px 8px 0}
.p-saat{font-size:30px;padding-left:6px}.p-tarih{font-size:9px;color:#c6c5d0;padding-left:6px;margin-bottom:10px}
.p-liste{display:flex;flex-direction:column;gap:2px;border-radius:16px;overflow:hidden}
.p-bil{display:flex;gap:8px;background:#2a2b31;padding:9px}
.p-bil img{width:24px;height:24px;border-radius:50%;background:#fff;flex:none}
.p-bil>div{font-size:8.5px;line-height:11.5px}.p-bil small{color:#c6c5d0;font-size:7.5px;display:block}.p-bil small b{color:#e4e2e6}
.p-bil p{color:#c6c5d0;margin:0}
.ornek-liste{background:#fff;border-radius:14px;padding:14px 18px;margin-top:6px}
.ornek-liste h3{font-size:16px;margin-bottom:6px}
.ornek-liste ul{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;font-size:11.5px;line-height:15px}
.ornek-liste li b{color:var(--primary)}
.ornek-liste p{font-size:11px;color:var(--muted);margin-top:8px}
/* SSS */
.sss{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}
.sss-k{background:#fff;border-radius:14px;padding:12px 14px}
.sss-k h3{font-size:14px;line-height:18px;margin-bottom:5px;color:var(--primary)}
.sss-k p{font-size:11px;line-height:15.5px}
.sss-gorsel{display:flex;gap:6px;margin-top:8px;align-items:center}
.kesit{border-radius:8px;border:1px solid var(--line);max-width:100%}
.tel-kesit{width:42%}.sss-gorsel .kesit:not(.tel-kesit):not(.kart-kesit){width:56%;object-fit:cover;object-position:right}
.kart-kesit{width:100%}
.kirp{overflow:hidden;border-radius:8px;border:1px solid var(--line);margin-top:8px;background:#fff}
.kirp img{display:block;max-width:none}
figcaption strong{font-weight:600}
/* kapak */
.kapak{padding:50px 48px 60px;gap:14px}
.kp-logo img{width:92px;height:92px;border-radius:22px;box-shadow:0 8px 24px rgba(0,0,0,.15)}
.kp-etiket{font-size:12px;font-weight:600;letter-spacing:1.4px;color:var(--primary);margin-top:8px}
.kapak h1{font-size:40px;line-height:46px;letter-spacing:-.5px}
.kp-alt{font-size:15px;line-height:22px;color:var(--muted);max-width:560px}
.kp-iki{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px}
.kp-iki>div{background:#fff;border-radius:16px;padding:16px;position:relative}
.kp-iki b{display:flex;width:34px;height:34px;border-radius:50%;background:var(--primary);color:#fff;align-items:center;justify-content:center;font-size:18px;margin-bottom:8px}
.kp-iki h3{font-size:18px;margin-bottom:4px}.kp-iki p{font-size:12.5px;line-height:18px}
.kp-iki em{font-style:normal;font-weight:600;color:var(--primary)}
.kp-cihaz{background:#fff;border-radius:16px;padding:16px 18px}
.kp-cihaz h3{font-size:16px;margin-bottom:8px}
.kp-cihaz ol{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:6px 22px}
.kp-cihaz li{display:flex;justify-content:space-between;font-size:13px;border-bottom:1px dotted var(--line);padding-bottom:4px}
.kp-cihaz li b{color:var(--primary)}
.kp-qr{display:flex;gap:16px;align-items:center;margin-top:auto;margin-bottom:12px}
.kp-qr svg{border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1)}
.kp-qr b{font-size:16px}.kp-qr p{font-size:12px;color:var(--muted)}
`

const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${AD} · Bildirim kılavuzu</title><style>${CSS}</style></head><body>${sayfalar()}</body></html>`
const htmlYol = join(CIKTI, 'bildirim-kilavuzu.html')
writeFileSync(htmlYol, html)
const b = await chromium.launch()
const p = await b.newPage()
await p.goto(url(htmlYol), { waitUntil: 'networkidle' })
await p.evaluate(() => document.fonts.ready)
const pdf = join(CIKTI, 'Bulus-Kure-Bildirim-Kilavuzu.pdf')
await p.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true })
// Kontrol için sayfa görüntüleri
if (process.argv.includes('--png')) {
  await p.setViewportSize({ width: 794, height: 1123 })
  const n = await p.locator('section.sayfa').count()
  for (let i = 0; i < n; i++) await p.locator('section.sayfa').nth(i).screenshot({ path: join(CIKTI, `bildirim-kilavuzu-${i + 1}.png`) })
}
await b.close()
if (!process.argv.includes('--html') && !process.argv.includes('--png')) {
  const { rmSync } = await import('node:fs')
  rmSync(htmlYol)
}
console.log(`kılavuz: ${path.relative(KOK, pdf)}`)
