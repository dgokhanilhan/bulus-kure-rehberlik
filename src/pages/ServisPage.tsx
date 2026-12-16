// Servis yoklaması (0124). Servis rehberi: sabah ve okul çıkışı yoklaması (tek liste, eş zamanlı). Rehber öğretmen / yönetici:
// bütün servislerin günü, dikkat listesi, servis listelerinin düzenlenmesi ve geçmiş (Excel). Veli / öğrenci: çocuğun servisi,
// bugünkü durum ve önceden bildirim ("yarın binmeyecek" vb.).
import { useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthProvider'
import { useToast } from '@/components/Toast'
import { usePeople, useStudents } from '@/lib/data'
import { addDays, todayISO } from '@/lib/format'
import { indir } from '@/lib/bursluluk'
import {
  ANA, DIGER, DURUM_TR, TUR_TR, VELI_DURUM_TR, VELI_TUR_TR, adEslestir, aktarmaMetniOku, dikkatListesi, durumTonu, servisListesi, servisOzeti,
  varsayilanTur, type ListeSatiri, type ServisDurum, type ServisGun, type ServisTur, type VeliDurum, type VeliTur,
} from '@/lib/servis'
import {
  servisAktar, servisGonder, servisIsaretle, servisOgrenciAra, servisRapor, servisSil, servisVeliBildir, servisVeliBildirimSil,
  useServisAile, useServisGun, useServisYenile, type AktarKaydi,
} from '@/lib/servisData'
import './Servis.css'

const saat = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })
const kisaAd = (ad: string | null) => {
  if (!ad) return ''
  const p = ad.trim().split(/\s+/)
  return p.length > 1 ? `${p[0]} ${p[p.length - 1]![0]}.` : p[0]!
}

export default function ServisPage() {
  const { role } = useAuth()
  if (role === 'veli' || role === 'ogrenci') return <AileGorunumu veli={role === 'veli'} />
  return <OgretmenGorunumu yonetici={role === 'admin' || role === 'rehber'} />
}

// ---------------------------------------------------------------- Öğretmen
function OgretmenGorunumu({ yonetici }: { yonetici: boolean }) {
  const bugun = todayISO()
  const [sekme, setSekme] = useState<'bugun' | 'yonet' | 'gecmis'>('bugun')
  const benim = useServisGun(bugun, false)
  const hepsi = useServisGun(bugun, true, yonetici)
  const [secili, setSecili] = useState<string | null>(null)
  const [tur, setTur] = useState<ServisTur>(varsayilanTur())

  const benimler = benim.data ?? []
  const tum = hepsi.data ?? []
  const liste = yonetici ? tum : benimler
  const acik = liste.find((s) => s.id === secili) ?? (!yonetici && benimler.length === 1 ? benimler[0]! : null)

  const giris = (
    <header className="page-intro">
      <span className="label">Öğretmen çalışma alanı</span>
      <h1 className="hd">Servis</h1>
      <p className="m">
        {yonetici
          ? 'Servislerin sabah ve okul çıkışı yoklaması. Servis rehberleri kendi listesini işaretler; burada bütün servisleri ve dikkat isteyen öğrencileri görürsün.'
          : 'Sabah servise binişi ve okul çıkışında teslimi işaretle. Aynı servisteki diğer rehber de aynı listeyi görür.'}
      </p>
    </header>
  )

  if (benim.isLoading || (yonetici && hepsi.isLoading)) return <div className="sv">{giris}<p role="status">Yükleniyor…</p></div>
  if (benim.error || hepsi.error) return <div className="sv">{giris}<p role="alert" className="err">Servis bilgisi yüklenemedi. Tekrar dene.</p></div>

  if (!yonetici && benimler.length === 0)
    return (
      <div className="sv">
        {giris}
        <div className="empty sv-yok"><p>Herhangi bir servis rehberliğiniz bulunmamaktadır.</p></div>
      </div>
    )

  return (
    <div className="sv">
      {giris}
      {yonetici && (
        <div className="seg" role="group" aria-label="Servis bölümü">
          {([['bugun', 'Bugün'], ['yonet', 'Servis listeleri'], ['gecmis', 'Geçmiş ve Excel']] as const).map(([k, ad]) => (
            <button key={k} aria-pressed={sekme === k} onClick={() => { setSekme(k); setSecili(null) }}>{ad}</button>
          ))}
        </div>
      )}
      {sekme === 'yonet' && yonetici ? (
        <Yonetim servisler={tum} />
      ) : sekme === 'gecmis' && yonetici ? (
        <Gecmis />
      ) : acik ? (
        <Yoklama s={acik} tur={tur} setTur={setTur} geri={yonetici || benimler.length > 1 ? () => setSecili(null) : null} />
      ) : (
        <Pano servisler={liste} benim={new Set(benimler.map((s) => s.id))} tur={tur} setTur={setTur} ac={setSecili} yonetici={yonetici} />
      )}
    </div>
  )
}

function TurSecimi({ tur, setTur }: { tur: ServisTur; setTur: (t: ServisTur) => void }) {
  return (
    <div className="seg" role="group" aria-label="Yoklama">
      {(['sabah', 'aksam'] as const).map((t) => (
        <button key={t} aria-pressed={tur === t} onClick={() => setTur(t)}>{TUR_TR[t]}</button>
      ))}
    </div>
  )
}

function Pano({ servisler, benim, tur, setTur, ac, yonetici }: { servisler: ServisGun[]; benim: Set<string>; tur: ServisTur; setTur: (t: ServisTur) => void; ac: (id: string) => void; yonetici: boolean }) {
  const dikkat = yonetici ? dikkatListesi(servisler, tur) : []
  if (!servisler.length)
    return <div className="empty"><p>Henüz servis tanımlı değil.</p>{yonetici && <p className="m">"Servis listeleri" bölümünden servisleri ve öğrencilerini ekle.</p>}</div>
  return (
    <>
      <div className="sv-bar"><TurSecimi tur={tur} setTur={setTur} /></div>
      {yonetici && (
        <section className="card sv-dikkat" aria-label="Dikkat">
          <h2 className="sec">Dikkat · {TUR_TR[tur]}</h2>
          {dikkat.length ? (
            <ul>{dikkat.map((d, i) => <li key={i}><b>{d.ad}</b> <span className="m">{d.sinif ?? ''} · {d.servis}</span> <span className="chip down">{d.neden}</span></li>)}</ul>
          ) : (
            <p className="m">Şu an dikkat isteyen öğrenci yok.</p>
          )}
        </section>
      )}
      <div className="sv-kartlar">
        {servisler.map((s) => {
          const o = servisOzeti(s, tur)
          return (
            <button key={s.id} className="card sv-kart" onClick={() => ac(s.id)}>
              <span className="sv-kart-ad">{s.ad}{benim.has(s.id) && <span className="chip up">Rehberisin</span>}</span>
              <span className="m">{s.rehberler.map((r) => r.ad).join(', ') || 'Rehber atanmadı'}</span>
              <span className="sv-sayi">
                <b>{o.isaretli}/{o.toplam}</b> işaretli
                {o.no > 0 && <span className="chip down">{o.no} binmedi</span>}
                {o.gonderildi ? <span className="chip up">{tur === 'sabah' ? 'Gönderildi' : 'Tur bitti'}</span> : <span className="chip n">{tur === 'sabah' ? 'Gönderilmedi' : 'Sürüyor'}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}

function Yoklama({ s, tur, setTur, geri }: { s: ServisGun; tur: ServisTur; setTur: (t: ServisTur) => void; geri: (() => void) | null }) {
  const toast = useToast()
  const yenile = useServisYenile()
  const [mesgul, setMesgul] = useState<string | null>(null)
  const [diger, setDiger] = useState<string | null>(null)
  const [not, setNot] = useState('')
  const satirlar = servisListesi(s, tur)
  const o = servisOzeti(s, tur)
  const gonderim = s.gonderim.find((g) => g.tur === tur)

  async function isaretle(x: ListeSatiri, durum: ServisDurum | null, notMetni: string | null = null) {
    setMesgul(x.id)
    try {
      await servisIsaretle({ servis: s.id, student: x.id, tur, durum, not: notMetni })
      await yenile()
      setDiger(null)
      setNot('')
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(null)
    }
  }
  async function kalanlari() {
    const kalan = satirlar.filter((x) => !x.yk && !x.baskaServiste && !x.veli.length)
    if (!kalan.length) return
    if (!window.confirm(`İşaretlenmemiş ${kalan.length} öğrenci "${DURUM_TR[tur][ANA[tur][0]]}" işaretlensin mi?`)) return
    setMesgul('hepsi')
    try {
      for (const x of kalan) await servisIsaretle({ servis: s.id, student: x.id, tur, durum: ANA[tur][0] })
      await yenile()
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(null)
    }
  }
  async function gonder() {
    if (o.isaretli < o.toplam && !window.confirm(`${o.toplam - o.isaretli} öğrenci işaretlenmedi. Yine de ${tur === 'sabah' ? 'gönderilsin' : 'tur bitirilsin'} mi?`)) return
    setMesgul('gonder')
    try {
      const n = await servisGonder(s.id, tur)
      await yenile()
      toast(tur === 'sabah' ? `Yoklama gönderildi · ${n} veliye bildirim` : 'Tur bitti olarak kaydedildi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(null)
    }
  }

  return (
    <section className="sv-yk">
      <div className="sv-bar">
        {geri && <button className="btn" onClick={geri}>← Servisler</button>}
        <h2 className="sec">{s.ad}</h2>
        <TurSecimi tur={tur} setTur={setTur} />
      </div>
      <p className="m sv-ozet" role="status">
        {o.isaretli}/{o.toplam} işaretli · {o.ok} {tur === 'sabah' ? 'bindi' : 'teslim / ailesi aldı'}{o.no ? ` · ${o.no} binmedi` : ''}{o.bilgi ? ` · ${o.bilgi} diğer` : ''}
        {gonderim && <> · {tur === 'sabah' ? 'Gönderildi' : 'Tur bitti'} {saat(gonderim.at)}{gonderim.kim ? ` (${kisaAd(gonderim.kim)})` : ''}</>}
      </p>
      {tur === 'sabah' && !gonderim && <p className="m sv-ipucu">"Bindi" bildirimleri "Yoklamayı gönder" deyince velilere toplu gider; ondan sonraki işaretler anında gider.</p>}
      {tur === 'aksam' && <p className="m sv-ipucu">"Teslim edildi" ve "Ailesi aldı" işaretlenince veliye hemen bildirim gider.</p>}
      <ul className="sv-liste">
        {satirlar.map((x) => {
          const d = x.yk?.durum ?? null
          const ton = d ? durumTonu(tur, d) : null
          return (
            <li key={x.id} className={`sv-satir${ton ? ` ${ton}` : ''}${x.baskaServiste ? ' bilgi' : ''}`}>
              <div className="sv-kim">
                <b>{x.ad}</b>
                <span className="m">
                  {[x.sinif, x.durak].filter(Boolean).join(' · ')}
                  {x.misafir && <span className="chip n">Misafir</span>}
                </span>
                {x.veli.map((v) => <span key={v.id} className="chip down">Veli: {VELI_DURUM_TR[v.durum]}{v.not ? ` · ${v.not}` : ''}</span>)}
                {x.baskaServiste && <span className="chip n">Bugün {x.baskaServiste} servisinde</span>}
                {x.yk && (
                  <span className="m sv-iz">
                    {DURUM_TR[tur][x.yk.durum]}{x.yk.not ? ` · ${x.yk.not}` : ''} · {kisaAd(x.yk.kim)} {saat(x.yk.at)}{x.yk.bildirildi ? ' · veliye bildirildi' : ''}
                  </span>
                )}
              </div>
              {!x.baskaServiste && (
                <div className="sv-dugmeler">
                  {ANA[tur].map((k) => (
                    <button key={k} className={`btn sv-d ${durumTonu(tur, k)}`} aria-pressed={d === k} disabled={!!mesgul} onClick={() => isaretle(x, d === k ? null : k)}>
                      {DURUM_TR[tur][k]}
                    </button>
                  ))}
                  <button className="btn sv-d" aria-pressed={!!d && !ANA[tur].includes(d)} aria-expanded={diger === x.id} disabled={!!mesgul} onClick={() => { setDiger(diger === x.id ? null : x.id); setNot(x.yk?.not ?? '') }}>
                    Diğer
                  </button>
                </div>
              )}
              {diger === x.id && (
                <div className="sv-diger">
                  {DIGER[tur].map((k) => (
                    <button key={k} className="btn" aria-pressed={d === k} disabled={!!mesgul} onClick={() => isaretle(x, k, not)}>{DURUM_TR[tur][k]}</button>
                  ))}
                  <label className="field">Not (isteğe bağlı)<input value={not} maxLength={200} onChange={(e) => setNot(e.target.value)} placeholder="Ör. teyzesi aldı" /></label>
                  {d && <button className="btn" disabled={!!mesgul} onClick={() => isaretle(x, null)}>İşareti kaldır</button>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <MisafirEkle s={s} tur={tur} />
      <div className="btns sv-alt">
        <button className="btn" disabled={!!mesgul} onClick={kalanlari}>Kalanları "{DURUM_TR[tur][ANA[tur][0]]}" işaretle</button>
        <button className="btn pri" disabled={!!mesgul} onClick={gonder}>{tur === 'sabah' ? (gonderim ? 'Yeniden gönder' : 'Yoklamayı gönder') : gonderim ? 'Turu yeniden bitir' : 'Turu bitir'}</button>
      </div>
    </section>
  )
}

function MisafirEkle({ s, tur }: { s: ServisGun; tur: ServisTur }) {
  const toast = useToast()
  const yenile = useServisYenile()
  const [q, setQ] = useState('')
  const [sonuc, setSonuc] = useState<Awaited<ReturnType<typeof servisOgrenciAra>>>([])
  const [acik, setAcik] = useState(false)
  async function ara(v: string) {
    setQ(v)
    if (v.trim().length < 2) return setSonuc([])
    try {
      setSonuc(await servisOgrenciAra(v))
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  async function ekle(id: string) {
    try {
      await servisIsaretle({ servis: s.id, student: id, tur, durum: ANA[tur][0], not: 'Misafir' })
      await yenile()
      setQ('')
      setSonuc([])
      setAcik(false)
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  if (!acik) return <button className="btn sv-misafir" onClick={() => setAcik(true)}>+ Başka servisten öğrenci (misafir)</button>
  return (
    <div className="card sv-misafir-kutu">
      <label className="field">Öğrenci ara<input autoFocus value={q} onChange={(e) => ara(e.target.value)} placeholder="Adın en az 2 harfi" /></label>
      <ul>
        {sonuc.filter((r) => !s.ogrenciler.some((o) => o.id === r.id)).map((r) => (
          <li key={r.id}><button className="btn" onClick={() => ekle(r.id)}>{r.full_name} <span className="m">{r.class_name ?? ''}{r.servis ? ` · ${r.servis}` : ''}</span></button></li>
        ))}
      </ul>
      <button className="btn" onClick={() => setAcik(false)}>Vazgeç</button>
    </div>
  )
}

// ---------------------------------------------------------------- Yönetim (içe aktarma)
function servisMetni(servisler: ServisGun[]) {
  return servisler
    .map((s) => [`# ${s.ad}`, `Rehber: ${s.rehberler.map((r) => r.ad).join(', ')}`, ...s.ogrenciler.map((o) => (o.durak ? `${o.ad} | ${o.durak}` : o.ad))].join('\n'))
    .join('\n\n')
}

function Yonetim({ servisler }: { servisler: ServisGun[] }) {
  const toast = useToast()
  const yenile = useServisYenile()
  const ogr = useStudents()
  const kisi = usePeople()
  const [metin, setMetin] = useState('')
  const [mesgul, setMesgul] = useState(false)
  const ogrHavuz = useMemo(() => (ogr.data ?? []).map((x) => ({ ad: x.full_name, id: x.id, sinif: x.class_name })), [ogr.data])
  const ogretmenHavuz = useMemo(
    () =>
      (kisi.data ?? [])
        .filter((p) => ['ogretmen', 'admin'].includes(p.role) || (p.roles ?? []).some((r) => r === 'ogretmen' || r === 'admin'))
        .map((p) => ({ ad: p.full_name, id: p.id })),
    [kisi.data],
  )
  const okunan = useMemo(() => aktarmaMetniOku(metin), [metin])
  const onizleme = useMemo(
    () =>
      okunan.map((s) => ({
        ad: s.ad,
        rehberler: s.rehberler.map((r) => ({ ad: r, e: adEslestir(r, ogretmenHavuz) })),
        ogrenciler: s.ogrenciler.map((o) => ({ ...o, e: adEslestir(o.ad, ogrHavuz) })),
      })),
    [okunan, ogretmenHavuz, ogrHavuz],
  )
  const sorun = onizleme.reduce((n, s) => n + s.rehberler.filter((r) => !r.e.kayit).length + s.ogrenciler.filter((o) => !o.e.kayit).length, 0)

  async function kaydet() {
    const kayit: AktarKaydi[] = onizleme.map((s) => ({
      ad: s.ad,
      sira: (okunan.findIndex((x) => x.ad === s.ad) + 1) * 10,
      rehberler: s.rehberler.flatMap((r) => (r.e.kayit ? [r.e.kayit.id] : [])),
      ogrenciler: s.ogrenciler.flatMap((o) => (o.e.kayit ? [{ student_id: o.e.kayit.id, durak: o.durak }] : [])),
    }))
    if (sorun && !window.confirm(`${sorun} ad eşleşmedi; bunlar kaydedilmeyecek. Devam edilsin mi?`)) return
    setMesgul(true)
    try {
      const n = await servisAktar(kayit)
      await yenile()
      toast(`${n} servis kaydedildi`)
      setMetin('')
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(false)
    }
  }
  async function sil(s: ServisGun) {
    if (!window.confirm(`"${s.ad}" servisi ve bütün yoklama geçmişi silinsin mi? Bu geri alınamaz.`)) return
    try {
      await servisSil(s.id)
      await yenile()
      toast('Servis silindi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }

  return (
    <div className="sv-yonet">
      <section className="card">
        <h2 className="sec">Servis listesi ekle ya da düzenle</h2>
        <p className="m">
          Her servis "# Servis adı" satırıyla başlar. "Rehber:" satırına servis rehberlerini virgülle yaz. Sonra her satıra bir öğrenci; durağı "|" ya da
          sekmeyle ayır (Excel'den iki sütun kopyalanabilir). Kaydedilen servisin rehberleri ve öğrencileri bu listeyle değişir; diğer servisler olduğu gibi kalır.
        </p>
        <div className="btns">
          <button className="btn" onClick={() => setMetin(servisMetni(servisler))} disabled={!servisler.length}>Mevcut listeyi düzenlemek için getir</button>
        </div>
        <label className="field">
          Liste
          <textarea rows={12} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder={'# 6 TOKİ\nRehber: Ad Soyad, Ad Soyad\nÖğrenci Adı Soyadı | Durak\nÖğrenci Adı Soyadı | Durak'} />
        </label>
        {onizleme.length > 0 && (
          <div className="sv-onizleme">
            {onizleme.map((s) => (
              <div key={s.ad} className="sv-on-servis">
                <b>{s.ad}</b>
                <p className="m">
                  Rehber:{' '}
                  {s.rehberler.length ? s.rehberler.map((r, i) => <span key={i} className={`chip ${r.e.kayit ? 'up' : 'down'}`}>{r.e.kayit ? r.e.kayit.ad : `${r.ad} (bulunamadı)`}</span>) : '—'}
                </p>
                <ul>
                  {s.ogrenciler.map((o, i) => (
                    <li key={i} className={o.e.kayit ? '' : 'yok'}>
                      {o.e.kayit ? <>{o.e.kayit.ad} <span className="m">{o.e.kayit.sinif}</span>{o.e.tur === 'kismi' && <span className="chip n">"{o.ad}" yazılmıştı</span>}</> : <>{o.ad} <span className="chip down">{o.e.tur === 'belirsiz' ? 'birden çok öğrenci' : 'bulunamadı'}</span></>}
                      {o.durak && <span className="m"> · {o.durak}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="btns">
              <button className="btn pri" disabled={mesgul || ogr.isLoading || kisi.isLoading} onClick={kaydet}>{onizleme.length} servisi kaydet</button>
            </div>
          </div>
        )}
      </section>
      <section className="card">
        <h2 className="sec">Servisler</h2>
        {servisler.length ? (
          <ul className="sv-servisler">
            {servisler.map((s) => (
              <li key={s.id}>
                <b>{s.ad}</b> <span className="m">{s.ogrenciler.length} öğrenci · {s.rehberler.map((r) => r.ad).join(', ') || 'rehber yok'}</span>
                <button className="btn" onClick={() => sil(s)}>Sil</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m">Henüz servis yok.</p>
        )}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- Geçmiş ve Excel
function Gecmis() {
  const toast = useToast()
  const bugun = todayISO()
  const [bas, setBas] = useState(addDays(bugun, -30))
  const [bit, setBit] = useState(bugun)
  const [mesgul, setMesgul] = useState(false)
  async function excel() {
    setMesgul(true)
    try {
      const rows = await servisRapor(bas, bit)
      if (!rows.length) return toast('Bu aralıkta servis yoklaması yok.', 'warn')
      const ExcelJS = (await import('exceljs')).default
      const book = new ExcelJS.Workbook()
      const sh = book.addWorksheet('Servis yoklaması')
      sh.columns = [
        { header: 'Tarih', width: 12 }, { header: 'Yoklama', width: 13 }, { header: 'Servis', width: 22 }, { header: 'Öğrenci', width: 26 },
        { header: 'Sınıf', width: 8 }, { header: 'Kayıtlı servisi', width: 22 }, { header: 'Durum', width: 22 }, { header: 'Not', width: 26 },
        { header: 'İşaretleyen', width: 22 }, { header: 'Saat', width: 8 },
      ]
      sh.getRow(1).font = { bold: true }
      for (const r of rows)
        sh.addRow([r.day.split('-').reverse().join('.'), TUR_TR[r.tur], r.servis, r.ogrenci, r.sinif ?? '', r.ev_servis ?? '', DURUM_TR[r.tur][r.durum] ?? r.durum, r.not_metni ?? '', r.isaretleyen ?? '', saat(r.saat)].map(String))
      sh.eachRow((row) => row.eachCell((c) => { c.numFmt = '@' }))
      const buf = await book.xlsx.writeBuffer()
      indir(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `servis-yoklamasi-${bas}-${bit}.xlsx`)
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(false)
    }
  }
  return (
    <section className="card">
      <h2 className="sec">Geçmiş</h2>
      <p className="m">Servis yoklamaları kalıcı olarak saklanır. Tarih aralığı seçip bütün servislerin kayıtlarını Excel olarak indir (en çok 3 ay).</p>
      <div className="sv-tarih">
        <label className="field">Başlangıç<input type="date" value={bas} max={bit} onChange={(e) => setBas(e.target.value)} /></label>
        <label className="field">Bitiş<input type="date" value={bit} min={bas} max={bugun} onChange={(e) => setBit(e.target.value)} /></label>
      </div>
      <div className="btns"><button className="btn pri" disabled={mesgul} onClick={excel}>Excel indir</button></div>
    </section>
  )
}

// ---------------------------------------------------------------- Veli / öğrenci
function AileGorunumu({ veli }: { veli: boolean }) {
  const q = useServisAile()
  const toast = useToast()
  const yenile = useServisYenile()
  const bugun = todayISO()
  const [form, setForm] = useState<{ sid: string; day: string; tur: VeliTur; durum: VeliDurum; not: string } | null>(null)
  const [mesgul, setMesgul] = useState(false)
  async function gonder() {
    if (!form) return
    setMesgul(true)
    try {
      await servisVeliBildir({ student: form.sid, day: form.day, tur: form.tur, durum: form.durum, not: form.not })
      await yenile()
      setForm(null)
      toast('Bildirim servis rehberine iletildi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    } finally {
      setMesgul(false)
    }
  }
  async function geriAl(id: string) {
    try {
      await servisVeliBildirimSil(id)
      await yenile()
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  const giris = (
    <header className="page-intro">
      <span className="label">Okul</span>
      <h1 className="hd">Servis</h1>
      <p className="m">{veli ? 'Çocuğunuzun servise binişi ve okul çıkışında teslimi. Servise binmeyecekse önceden bildirebilirsiniz.' : 'Servis bilgin ve bugünkü yoklaman.'}</p>
    </header>
  )
  if (q.isLoading) return <div className="sv">{giris}<p role="status">Yükleniyor…</p></div>
  if (q.error) return <div className="sv">{giris}<p role="alert" className="err">Servis bilgisi yüklenemedi. Tekrar deneyin.</p></div>
  if (!q.data?.length) return <div className="sv">{giris}<div className="empty"><p>{veli ? 'Çocuğunuz için kayıtlı servis bulunmuyor.' : 'Kayıtlı servisin bulunmuyor.'}</p></div></div>
  return (
    <div className="sv">
      {giris}
      {q.data.map((c) => (
        <section key={c.student_id} className="card sv-aile">
          <h2 className="sec">{c.ad} · {c.servis}</h2>
          <p className="m">{c.durak ? `Durak: ${c.durak} · ` : ''}Servis rehberi: {c.rehberler.join(', ') || '—'}</p>
          <div className="sv-bugun">
            {(['sabah', 'aksam'] as const).map((t) => {
              const y = c.bugun.find((b) => b.tur === t)
              return (
                <div key={t} className={`sv-bugun-k${y ? ` ${durumTonu(t, y.durum)}` : ''}`}>
                  <span className="label">Bugün · {TUR_TR[t]}</span>
                  <b>{y ? DURUM_TR[t][y.durum] : 'Henüz işaretlenmedi'}</b>
                  {y && <span className="m">{saat(y.at)}{y.servis !== c.servis ? ` · ${y.servis}` : ''}</span>}
                </div>
              )
            })}
          </div>
          {c.bildirimler.length > 0 && (
            <ul className="sv-vb">
              {c.bildirimler.map((b) => (
                <li key={b.id}>
                  <b>{b.day.split('-').reverse().join('.')}</b> · {VELI_TUR_TR[b.tur]} · {VELI_DURUM_TR[b.durum]}{b.not ? ` · ${b.not}` : ''}
                  {veli && b.benim && <button className="btn" onClick={() => geriAl(b.id)}>Geri al</button>}
                </li>
              ))}
            </ul>
          )}
          {veli &&
            (form?.sid === c.student_id ? (
              <div className="sv-form">
                <label className="field">Tarih<input type="date" value={form.day} min={bugun} max={addDays(bugun, 14)} onChange={(e) => setForm({ ...form, day: e.target.value })} /></label>
                <label className="field">Ne zaman<select value={form.tur} onChange={(e) => setForm({ ...form, tur: e.target.value as VeliTur })}>{Object.entries(VELI_TUR_TR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="field">Durum<select value={form.durum} onChange={(e) => setForm({ ...form, durum: e.target.value as VeliDurum })}>{Object.entries(VELI_DURUM_TR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="field">Not (isteğe bağlı)<input value={form.not} maxLength={200} onChange={(e) => setForm({ ...form, not: e.target.value })} placeholder="Ör. 3 numaralı servisle dönecek" /></label>
                <div className="btns">
                  <button className="btn" onClick={() => setForm(null)}>Vazgeç</button>
                  <button className="btn pri" disabled={mesgul} onClick={gonder}>Servis rehberine bildir</button>
                </div>
              </div>
            ) : (
              <button className="btn" onClick={() => setForm({ sid: c.student_id, day: addDays(bugun, 1), tur: 'ikisi', durum: 'binmeyecek', not: '' })}>Servis rehberine önceden bildir</button>
            ))}
        </section>
      ))}
    </div>
  )
}
