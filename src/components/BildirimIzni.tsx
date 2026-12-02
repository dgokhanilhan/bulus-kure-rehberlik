// Web bildirimi (0108): girişte bir kez açılan izin penceresi, üst çubukta "Bildirim almak istiyorum" düğmesi,
// yardım (iPhone'da önce ana ekrana ekle; izin kapalıysa nasıl açılır) ve bildirime dokununca ilgili ekranı açma.
// Durum tek yerde (modül deposu): pencere, düğme ve Hesap ayarları aynı durumu görür.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import { useOpenNotification } from '@/lib/notifications'
import type { Notification } from '@/lib/types'
import {
  acikMi,
  bekleyenBildirim,
  bildirimAc,
  bildirimKapat,
  cihazTuru,
  destek,
  hazirla,
  iosMu,
  izinDurumu,
  soruldu,
  sorulduIsaretle,
  tercih,
  testteKapali,
  type Cihaz,
  type Destek,
} from '@/lib/webBildirim'
import { Icon } from './Icon'
import { useToast } from './Toast'
import { KURUM } from '@/lib/kurum'

// ---------- Durum deposu ----------
interface Durum {
  hazir: boolean
  destek: Destek
  izin: NotificationPermission
  acik: boolean
  tercih: 'acik' | 'kapali' | null
}
let durum: Durum = { hazir: false, destek: 'yok', izin: 'default', acik: false, tercih: null }
const dinleyen = new Set<() => void>()
const ayarla = (d: Partial<Durum>) => {
  durum = { ...durum, ...d }
  dinleyen.forEach((f) => f())
}
export async function bildirimDurumuYenile(uid: string) {
  ayarla({ hazir: true, destek: destek(), izin: izinDurumu(), acik: await acikMi(uid).catch(() => false), tercih: tercih(uid) })
}
export function useBildirimDurumu() {
  return useSyncExternalStore(
    (f) => {
      dinleyen.add(f)
      return () => dinleyen.delete(f)
    },
    () => durum,
  )
}

// ---------- Metinler (veliye "siz", diğerlerine "sen") ----------
const CIHAZ_EKI: Record<Cihaz, { sen: string; siz: string; ad: string; e: string; de: string }> = {
  telefon: { sen: 'telefonuna', siz: 'telefonunuza', ad: 'telefon', e: 'telefona', de: 'telefonda' },
  tablet: { sen: 'tabletine', siz: 'tabletinize', ad: 'tablet', e: 'tablete', de: 'tablette' },
  bilgisayar: { sen: 'bilgisayarına', siz: 'bilgisayarınıza', ad: 'bilgisayar', e: 'bilgisayara', de: 'bilgisayarda' },
}
function useMetin() {
  const { role } = useAuth()
  const veli = role === 'veli'
  const h = (sen: string, siz: string) => (veli ? siz : sen)
  const cihaz = CIHAZ_EKI[cihazTuru()]
  const ne =
    role === 'veli'
      ? 'Rapor, ödev, sınav, devamsızlık ve öğretmen mesajları'
      : role === 'ogrenci'
        ? 'Ödev, sınav, görev ve etüt hatırlatmaları'
        : role === 'admin'
          ? 'Kayıt onayları, öneriler ve okul bildirimleri'
          : 'Nöbet, etüt, görev ve mesaj bildirimleri'
  return { h, cihaz, ne, veli }
}

// ---------- Girişte bir kez ----------
/** Uygulama kabuğuna konur: durumu hazırlar, izin penceresini gerekiyorsa bir kez açar, bildirime dokununca ilgili ekranı açar. */
export function BildirimIzni() {
  const { session, profile } = useAuth()
  const uid = session?.user.id
  const d = useBildirimDurumu()
  const [pencere, setPencere] = useState(false)
  const [yardim, setYardim] = useState(false)
  const kapali = testteKapali()

  useEffect(() => {
    if (!uid || profile?.status !== 'approved' || kapali) return
    let iptal = false
    void (async () => {
      await hazirla(uid)
      if (!iptal) await bildirimDurumuYenile(uid)
    })()
    // Tarayıcı ayarlarından izin değişirse (ör. "İzin ver" yapıp geri gelince) düğme kendiliğinden güncellensin
    const odak = () => void bildirimDurumuYenile(uid)
    window.addEventListener('focus', odak)
    return () => {
      iptal = true
      window.removeEventListener('focus', odak)
    }
  }, [uid, profile?.status, kapali])

  // İzin penceresi: hiç sorulmadıysa, açık değilse, izin reddedilmemişse; başka pencere (açılış duyurusu vb.) kapanınca.
  useEffect(() => {
    if (!uid || !d.hazir || kapali || d.acik || soruldu(uid) || d.tercih === 'kapali') return
    if (d.destek === 'yok' || d.destek === 'eski-ios' || d.izin === 'denied') return
    let zaman = 0
    const dene = () => {
      if (document.querySelector('.mwrap, [role="dialog"][aria-modal="true"]')) zaman = window.setTimeout(dene, 1200)
      else setPencere(true)
    }
    zaman = window.setTimeout(dene, 1500)
    return () => window.clearTimeout(zaman)
  }, [uid, d.hazir, d.acik, d.tercih, d.destek, d.izin, kapali])

  useBildirimdenAc()

  if (!uid) return null
  return (
    <>
      {pencere && (
        <IzinPenceresi
          uid={uid}
          onKapat={() => {
            sorulduIsaretle(uid)
            setPencere(false)
          }}
          onYardim={() => {
            sorulduIsaretle(uid)
            setPencere(false)
            setYardim(true)
          }}
        />
      )}
      {yardim && <BildirimYardim onKapat={() => setYardim(false)} />}
    </>
  )
}

function IzinPenceresi({ uid, onKapat, onYardim }: { uid: string; onKapat: () => void; onYardim: () => void }) {
  const d = useBildirimDurumu()
  const { h, cihaz, ne } = useMetin()
  const toast = useToast()
  const [bekliyor, setBekliyor] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const anaEkran = d.destek === 'ana-ekran'

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('.btn.pri')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onKapat()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function ac() {
    setBekliyor(true)
    const s = await bildirimAc(uid)
    await bildirimDurumuYenile(uid)
    setBekliyor(false)
    if (s === 'acildi') {
      toast(h(`Bildirimler açıldı. Artık ${cihaz.sen} gelecek.`, `Bildirimler açıldı. Artık ${cihaz.siz} gelecek.`), 'bell')
      onKapat()
    } else if (s === 'reddedildi') onYardim()
    else if (s === 'hata') toast(h('Bildirimler açılamadı. Biraz sonra tekrar dene.', 'Bildirimler açılamadı. Biraz sonra tekrar deneyin.'), 'warn')
    else onKapat()
  }

  return createPortal(
    <div className="mwrap">
      <div className="modal bzn" role="dialog" aria-modal="true" aria-labelledby="bzn-b" aria-describedby="bzn-m" style={{ ['--mw' as string]: '440px' }} ref={ref} data-testid="bildirim-izni">
        <div className="modal-b">
          <div className="bzn-simge" aria-hidden="true">
            <img src="/icon-192.png" alt="" width={56} height={56} />
            <span className="bzn-zil">
              <Icon name="bell" size={18} stroke={2.2} />
            </span>
          </div>
          {anaEkran ? (
            <>
              <h2 id="bzn-b" className="bzn-baslik">
                {h('Bildirim için önce ana ekrana ekle', 'Bildirim için önce ana ekrana ekleyin')}
              </h2>
              <p id="bzn-m" className="bzn-metin">
                {h(
                  `iPhone ve iPad'de bildirim, site ana ekrana eklenince açılır. ${ne} o zaman ${cihaz.sen} anında gelir.`,
                  `iPhone ve iPad'de bildirim, site ana ekrana eklenince açılır. ${ne} o zaman ${cihaz.siz} anında gelir.`,
                )}
              </p>
              <AnaEkranAdimlari />
            </>
          ) : (
            <>
              <h2 id="bzn-b" className="bzn-baslik">
                Bildirimleri açalım mı?
              </h2>
              <p id="bzn-m" className="bzn-metin">
                {h(`${ne} ${cihaz.sen} anında gelsin; uygulamayı açmana gerek kalmaz.`, `${ne} ${cihaz.siz} anında gelsin; uygulamayı açmanıza gerek kalmaz.`)}
              </p>
              {bekliyor && (
                <p className="bzn-ipucu" role="status">
                  {h('Açılan küçük pencerede “İzin ver”e dokun.', 'Açılan küçük pencerede “İzin ver”e dokunun.')}
                </p>
              )}
              <p className="m" style={{ fontSize: 13, margin: 0 }}>
                {h('İstediğin zaman Hesap ayarlarından kapatabilirsin.', 'İstediğiniz zaman Hesap ayarlarından kapatabilirsiniz.')}
              </p>
            </>
          )}
        </div>
        <div className="modal-f">
          {anaEkran ? (
            <button type="button" className="btn pri" onClick={onKapat}>
              Tamam
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={onKapat} disabled={bekliyor}>
                Şimdi değil
              </button>
              <button type="button" className="btn pri" onClick={ac} disabled={bekliyor}>
                <Icon name="bell" size={18} />
                Bildirimleri aç
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function AnaEkranAdimlari() {
  const { h } = useMetin()
  return (
    <ol className="bzn-adim">
      <li>
        {/CriOS|EdgiOS|FxiOS/.test(navigator.userAgent) ? 'Tarayıcının adres çubuğundaki ' : 'Safari’de alttaki '}
        <b>Paylaş</b>
        <span className="bzn-paylas" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" />
          </svg>
        </span>
        {h(' düğmesine dokun.', ' düğmesine dokunun.')}
      </li>
      <li>
        <b>Ana Ekrana Ekle</b>
        {h('’yi seç, sonra Ekle’ye dokun.', '’yi seçin, sonra Ekle’ye dokunun.')}
      </li>
      <li>
        {h('Ana ekrandaki ', 'Ana ekrandaki ')}
        <b>{KURUM.ekranAdi}</b>
        {h(' simgesinden aç; bildirim izni orada sorulur.', ' simgesinden açın; bildirim izni orada sorulur.')}
      </li>
    </ol>
  )
}

/** Yardım: iPhone'da ana ekran, iOS eski, ya da izin tarayıcıda kapalı. */
export function BildirimYardim({ onKapat }: { onKapat: () => void }) {
  const d = useBildirimDurumu()
  const { h } = useMetin()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('.btn')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onKapat()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onKapat])
  const ios = iosMu()
  return createPortal(
    <div className="mwrap" onMouseDown={(e) => e.target === e.currentTarget && onKapat()}>
      <div className="modal bzn" role="dialog" aria-modal="true" aria-labelledby="bzy-b" style={{ ['--mw' as string]: '460px' }} ref={ref} data-testid="bildirim-yardim">
        <div className="modal-b">
          {d.destek === 'ana-ekran' ? (
            <>
              <h2 id="bzy-b" className="bzn-baslik">
                {h('Önce ana ekrana ekle', 'Önce ana ekrana ekleyin')}
              </h2>
              <AnaEkranAdimlari />
            </>
          ) : d.destek === 'eski-ios' ? (
            <>
              <h2 id="bzy-b" className="bzn-baslik">
                {h('iOS’u güncellemen gerekiyor', 'iOS’u güncellemeniz gerekiyor')}
              </h2>
              <p className="bzn-metin">
                {h(
                  'Bildirim için iOS 16.4 ya da daha yenisi gerekir. Ayarlar → Genel → Yazılım Güncelleme’den güncelledikten sonra uygulamayı ana ekrandan yeniden aç.',
                  'Bildirim için iOS 16.4 ya da daha yenisi gerekir. Ayarlar → Genel → Yazılım Güncelleme’den güncelledikten sonra uygulamayı ana ekrandan yeniden açın.',
                )}
              </p>
            </>
          ) : (
            <>
              <h2 id="bzy-b" className="bzn-baslik">
                {h('Bildirim izni kapalı', 'Bildirim izni kapalı')}
              </h2>
              <p className="bzn-metin">
                {h('Bu cihazda bildirime izin verilmemiş. Açmak için:', 'Bu cihazda bildirime izin verilmemiş. Açmak için:')}
              </p>
              <ol className="bzn-adim">
                {ios ? (
                  <li>
                    <b>Ayarlar → Bildirimler → {KURUM.ekranAdi}</b>
                    {h('’ye gir ve Bildirimlere İzin Ver’i aç.', '’ye girin ve Bildirimlere İzin Ver’i açın.')}
                  </li>
                ) : (
                  <>
                    <li>
                      {h('Adres çubuğunun solundaki ', 'Adres çubuğunun solundaki ')}
                      <b>kilit / ayar simgesine</b>
                      {h(' dokun.', ' dokunun.')}
                    </li>
                    <li>
                      <b>Bildirimler</b>
                      {h(' satırını İzin ver yap.', ' satırını İzin ver yapın.')}
                    </li>
                    <li>{h('Sayfaya dön; düğme kendiliğinden güncellenir.', 'Sayfaya dönün; düğme kendiliğinden güncellenir.')}</li>
                  </>
                )}
              </ol>
              <p className="m" style={{ fontSize: 13, margin: 0 }}>
                {h(
                  'Android’de ana ekrandaki uygulama için: simgeye basılı tut → Uygulama bilgisi → Bildirimler.',
                  'Android’de ana ekrandaki uygulama için: simgeye basılı tutun → Uygulama bilgisi → Bildirimler.',
                )}
              </p>
            </>
          )}
        </div>
        <div className="modal-f">
          <button type="button" className="btn pri" onClick={onKapat}>
            Tamam
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ---------- Üst çubuk düğmesi ----------
/** Zilin solunda: bildirim almayanlar için. Telefonda yalnız simge (dar alan), tablette ve bilgisayarda yazılı. */
export function BildirimDugmesi() {
  const { session } = useAuth()
  const uid = session?.user.id
  const d = useBildirimDurumu()
  const { h } = useMetin()
  const toast = useToast()
  const [yardim, setYardim] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  if (!uid || !d.hazir || testteKapali() || d.acik || d.tercih === 'kapali' || d.destek === 'yok') return null

  async function tikla() {
    if (d.destek !== 'var' || d.izin === 'denied') return setYardim(true)
    setBekliyor(true)
    const s = await bildirimAc(uid!)
    await bildirimDurumuYenile(uid!)
    setBekliyor(false)
    if (s === 'acildi') toast('Bildirimler açıldı.', 'bell')
    else if (s === 'reddedildi') setYardim(true)
    else if (s === 'hata') toast(h('Bildirimler açılamadı. Biraz sonra tekrar dene.', 'Bildirimler açılamadı. Biraz sonra tekrar deneyin.'), 'warn')
  }
  return (
    <>
      <button type="button" className="bzn-dugme" onClick={tikla} disabled={bekliyor} aria-label="Bildirim almak istiyorum" title="Bildirim almak istiyorum" data-testid="bildirim-dugmesi">
        <Icon name="bellplus" size={20} stroke={2} />
        <span className="bzn-dugme-yazi" aria-hidden="true">
          Bildirim almak istiyorum
        </span>
      </button>
      {yardim && <BildirimYardim onKapat={() => setYardim(false)} />}
    </>
  )
}

// ---------- Bildirime dokununca ----------
function useBildirimdenAc() {
  const { session } = useAuth()
  const openN = useOpenNotification()
  const qc = useQueryClient()
  const openRef = useRef(openN)
  openRef.current = openN
  useEffect(() => {
    if (!session) return
    const ac = async (id: string) => {
      const { data } = await supabase.from('notifications').select('id, text, link, read_at, created_at, type').eq('id', id).maybeSingle()
      if (!data) return
      if (!data.read_at) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
      qc.invalidateQueries({ queryKey: ['notifications'] })
      openRef.current(data as Notification)
    }
    const id = bekleyenBildirim()
    if (id) void ac(id)
    const mesaj = (e: MessageEvent) => {
      if (e.data?.tur === 'bildirim-ac' && typeof e.data.id === 'string') void ac(e.data.id)
      if (e.data?.tur === 'bildirim-geldi') qc.invalidateQueries({ queryKey: ['notifications'] })
    }
    navigator.serviceWorker?.addEventListener('message', mesaj)
    return () => navigator.serviceWorker?.removeEventListener('message', mesaj)
  }, [session, qc])
}

// ---------- Hesap ayarları ----------
/** Hesap ayarları → Bildirimler: bu cihazda aç / kapat. Mobil pakette ve desteklemeyen tarayıcıda açıklama gösterir. */
export function BildirimAyarKarti() {
  const { session } = useAuth()
  const uid = session!.user.id
  const d = useBildirimDurumu()
  const { h, cihaz } = useMetin()
  const toast = useToast()
  const [yardim, setYardim] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  useEffect(() => {
    void bildirimDurumuYenile(uid)
  }, [uid])
  if (d.destek === 'yok' && !d.hazir) return null

  async function ac() {
    if (d.destek !== 'var' || d.izin === 'denied') return setYardim(true)
    setBekliyor(true)
    const s = await bildirimAc(uid)
    await bildirimDurumuYenile(uid)
    setBekliyor(false)
    if (s === 'acildi') toast('Bildirimler açıldı.', 'bell')
    else if (s === 'reddedildi') setYardim(true)
    else if (s === 'hata') toast(h('Bildirimler açılamadı. Biraz sonra tekrar dene.', 'Bildirimler açılamadı. Biraz sonra tekrar deneyin.'), 'warn')
  }
  async function kapat() {
    setBekliyor(true)
    await bildirimKapat(uid)
    await bildirimDurumuYenile(uid)
    setBekliyor(false)
    toast(`Bu ${cihaz.ad} artık bildirim almayacak.`, 'check')
  }
  return (
    <section className="card stack" style={{ padding: 20 }} aria-labelledby="bznAyar" data-testid="bildirim-ayar">
      <h2 id="bznAyar">Bildirimler</h2>
      {d.destek === 'yok' ? (
        <p className="m">{h('Bu tarayıcı bildirim desteklemiyor. Chrome, Safari, Edge ya da Firefox ile açabilirsin.', 'Bu tarayıcı bildirim desteklemiyor. Chrome, Safari, Edge ya da Firefox ile açabilirsiniz.')}</p>
      ) : d.acik ? (
        <>
          <p data-testid="bildirim-ayar-durum">
            <span className="chip up" style={{ marginRight: 8 }}>
              <Icon name="check" size={14} stroke={2.4} /> Açık
            </span>
            {`Bildirimler bu ${cihaz.e} anında geliyor.`}
          </p>
          <button className="btn" onClick={kapat} disabled={bekliyor}>
            Bu {cihaz.de} kapat
          </button>
        </>
      ) : (
        <>
          <p data-testid="bildirim-ayar-durum">
            {d.destek === 'ana-ekran'
              ? h('iPhone ve iPad’de bildirim için siteyi önce ana ekrana ekle, sonra oradan aç.', 'iPhone ve iPad’de bildirim için siteyi önce ana ekrana ekleyin, sonra oradan açın.')
              : d.izin === 'denied'
                ? h('Bu cihazda bildirim izni kapalı. Nasıl açılacağını görmek için dokun.', 'Bu cihazda bildirim izni kapalı. Nasıl açılacağını görmek için dokunun.')
                : h(`Bildirimler bu ${cihaz.e} gelmiyor. Açarsan uygulamayı açmadan haberin olur.`, `Bildirimler bu ${cihaz.e} gelmiyor. Açarsanız uygulamayı açmadan haberiniz olur.`)}
          </p>
          <button className="btn pri" onClick={ac} disabled={bekliyor}>
            <Icon name="bell" size={18} />
            {d.destek === 'var' && d.izin !== 'denied' ? 'Bildirimleri aç' : 'Nasıl açılır?'}
          </button>
        </>
      )}
      <p className="m" style={{ fontSize: 13 }}>
        {h(
          'Her cihaz ayrı açılır (telefon, tablet, bilgisayar). Çıkış yapınca o cihaza bildirim gelmez.',
          'Her cihaz ayrı açılır (telefon, tablet, bilgisayar). Çıkış yapınca o cihaza bildirim gelmez.',
        )}
      </p>
      {yardim && <BildirimYardim onKapat={() => setYardim(false)} />}
    </section>
  )
}
