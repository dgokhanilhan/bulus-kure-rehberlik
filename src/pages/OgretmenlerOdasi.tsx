// Öğretmenler Odası: öğretmenlerin ortak alanı. Ad kademeye göre ("Ortaokul Öğretmenler Odası", "Ortaokul/Lise …").
// Sekmeler: Oda (özet ve "Bugün okulda"), Sohbet, Pano, Oyunlar. Öğrenci Takip Öğrenciler sayfasında (?gorunum=takip). Bölümler Yönetim → Öğretmenler Odası'ndan
// açılıp kapatılır (oda.*; kapalı bölümün verisi veritabanında da kapanır, 0071); sohbet kanalları da oradan düzenlenir. Veli ve öğrenci bu sayfayı göremez (menü + RLS).
import { lazy, Suspense, useMemo, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useCalendar, useMeals, useModules, useStudents } from '@/lib/data'
import { SoruTalepleri } from '@/components/OgrenciDestek'
import { addDays, isoDow, todayISO, trDM, trDW } from '@/lib/format'
import { kanalSirala, odaAdi } from '@/lib/oda'
import { useBugunNobet, useOdaCanli, useOdaKanalAyar, useOdaKanallari, useOdaOkunmamis } from '@/lib/odaData'
import { useAyar } from '@/lib/ayarlar'
import { useDogumGunleri, useDogumKaydet } from '@/lib/panoData'
import { yaklasanDogumGunleri } from '@/lib/pano'
import { useAuth } from '@/auth/AuthProvider'
import { useToast } from '@/components/Toast'
import { useIndicator } from '@/components/Indicator'
import { Icon } from '@/components/Icon'
import { SayfaBasligi } from '@/components/ui'
import { VeriDurumu } from '@/components/VeriDurumu'

const OdaSohbet = lazy(() => import('./OdaSohbet'))
const OdaPano = lazy(() => import('./OdaPano'))
const OdaOyunlar = lazy(() => import('./OdaOyunlar'))

const TABS = [
  ['oda', 'Oda'],
  ['sohbet', 'Sohbet'],
  ['pano', 'Pano'],
  ['oyunlar', 'Oyunlar'],
] as const
type Tab = (typeof TABS)[number][0]
/** Sekmenin bağlı olduğu bölüm ayarı (Oda her zaman açık) */
const BOLUM: Partial<Record<Tab | 'takip', string>> = {
  takip: 'oda.takip',
  sohbet: 'oda.sohbet',
  pano: 'oda.pano',
  oyunlar: 'oda.oyunlar',
}

const Bekle = () => (
  <p className="m" style={{ padding: 20 }}>
    <span className="spinner" aria-hidden="true" /> Yükleniyor…
  </p>
)

export default function OgretmenlerOdasi() {
  const [sp, setSp] = useSearchParams()
  const ayar = useAyar()
  const acik = (t: Tab | 'takip') => !BOLUM[t] || ayar.bool(BOLUM[t]!)
  const sekmeler = TABS.filter(([k]) => acik(k))
  const tab = (sekmeler.find(([k]) => k === sp.get('sekme'))?.[0] ?? 'oda') as Tab
  const setTab = (t: Tab) => setSp(t === 'oda' ? {} : { sekme: t }, { replace: true })
  const kanallar = useOdaKanallari()
  const kanalAyar = useOdaKanalAyar()
  const siraliKanallar = useMemo(() => kanalSirala(kanallar.data ?? [], kanalAyar.data), [kanallar.data, kanalAyar.data])
  const okunmamis = useOdaOkunmamis()
  const saklama = Math.max(7, Math.min(365, ayar.num('oda.saklama_gun') || 30))
  useOdaCanli(true)
  const tabs = useIndicator<HTMLDivElement>(tab)
  const toplam = Object.values(okunmamis.data ?? {}).reduce((a, b) => a + b, 0)
  // Başlık her zaman "Öğretmenler Odası"; kademeler altında küçük yazılır ("Ortaokul · Lise")
  const kademeler = kanallar.isLoading ? '' : odaAdi(kanallar.data ?? []).replace(/ ?Öğretmenler Odası$/, '').split('/').filter(Boolean).join(' · ')

  // Öğrenci Takip Öğrenciler sayfasına taşındı (S9); eski adres oraya gider
  if (sp.get('sekme') === 'takip' && acik('takip')) return <Navigate to="/ogrenciler?gorunum=takip" replace />
  return (
    <>
      <SayfaBasligi baslik="Öğretmenler Odası" alt={kademeler || undefined} />
      <div className="tabs a" style={{ ['--d' as string]: 1 }} role="tablist" aria-label="Öğretmenler Odası" ref={tabs.ref}>
        {tabs.ind}
        {sekmeler.map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {l}
            {id === 'sohbet' && toplam > 0 && tab !== 'sohbet' && (
              <span className="oda-rozet" aria-label={`${toplam} okunmamış`}>
                {toplam}
              </span>
            )}
          </button>
        ))}
      </div>
      {kanallar.isError ? (
        <VeriDurumu sorgular={[kanallar]} padding={16} />
      ) : (
        <Suspense fallback={<Bekle />}>
          {tab === 'oda' && <OdaGiris okunmamis={toplam} onTab={setTab} acik={acik} saklama={saklama} dogumGunu={ayar.bool('oda.dogum_gunu')} />}
          {tab === 'sohbet' && (kanallar.isLoading ? <Bekle /> : <OdaSohbet kanallar={siraliKanallar} ayar={kanalAyar.data} saklama={saklama} />)}
          {tab === 'pano' && <OdaPano />}
          {tab === 'oyunlar' && <OdaOyunlar />}
        </Suspense>
      )}
    </>
  )
}

const PERIOD_TR = {
  before_noon: 'Öğleden önce',
  after_noon: 'Öğleden sonra',
} as const
const LOC_TR: Record<string, string> = {
  kantin: 'Kantin',
  arka_bahce: 'Arka bahçe',
  lise_1: '1. kat lise',
  orta_56: '2. kat 5/6',
  orta_78: '2. kat 7/8',
}

function OdaGiris(p: { okunmamis: number; onTab: (t: Tab) => void; acik: (t: Tab | 'takip') => boolean; saklama: number; dogumGunu: boolean }) {
  const { okunmamis, onTab, acik } = p
  const nav = useNavigate()
  const mods = useModules()
  const bugun = todayISO()
  const nobet = useBugunNobet(isoDow(bugun))
  const yemek = useMeals(bugun, bugun)
  const takvim = useCalendar(bugun, addDays(bugun, 7))
  const ogle = mods.yemek ? (yemek.data ?? []).find((m) => m.day === bugun) : undefined
  const olaylar = mods.takvim ? (takvim.data ?? []).slice(0, 6) : []
  const ogrenciler = useStudents()
  const ogrenciAdi = (sid: string) => ogrenciler.data?.find((x) => x.id === sid)?.full_name ?? 'Öğrenci'

  return (
    <div className="oda-giris">
      <div className="oda-kutucuklar">
        {acik('takip') && (
          <button type="button" className="card oda-kutu a" style={{ ['--d' as string]: 2 }} onClick={() => nav('/ogrenciler?gorunum=takip')}>
            <span className="oda-ikon">
              <Icon name="users" size={22} />
            </span>
            <b>Öğrenci Takip</b>
            <span className="m">Öğrenciler sayfasında: seçtiğin sınıflarda net, ödev, devamsızlık, günlük kontrol ve notlar tek tabloda.</span>
            <span className="oda-git">
              Aç <Icon name="right" size={16} />
            </span>
          </button>
        )}
        {acik('sohbet') && (
          <button type="button" className="card oda-kutu a" style={{ ['--d' as string]: 3 }} onClick={() => onTab('sohbet')}>
            <span className="oda-ikon">
              <Icon name="chat" size={22} />
            </span>
            <b>Sohbet</b>
            <span className="m">Öğretmenler arasında canlı sohbet: genel, kademe ve zümre kanalları. Mesajlar {p.saklama} gün saklanır.</span>
            <span className="oda-git">
              {okunmamis > 0 ? <span className="chip gold">{okunmamis} yeni mesaj</span> : 'Aç'} <Icon name="right" size={16} />
            </span>
          </button>
        )}
        {acik('pano') && (
          <button type="button" className="card oda-kutu a" style={{ ['--d' as string]: 4 }} onClick={() => onTab('pano')}>
            <span className="oda-ikon">
              <Icon name="clip" size={22} />
            </span>
            <b>Pano</b>
            <span className="m">Duyuru notları, hızlı anket, teşekkür kartları ve ders/nöbet değişimi.</span>
            <span className="oda-git">
              Aç <Icon name="right" size={16} />
            </span>
          </button>
        )}
        {acik('oyunlar') && (
          <button type="button" className="card oda-kutu a" style={{ ['--d' as string]: 5 }} onClick={() => onTab('oyunlar')}>
            <span className="oda-ikon">
              <Icon name="play" size={22} />
            </span>
            <b>Oyunlar</b>
            <span className="m">Teneffüs için günün sudokusu, günün kelimesi ve kısa oyunlar; dostça skor tablosu ve haftalık lig.</span>
            <span className="oda-git">
              Aç <Icon name="right" size={16} />
            </span>
          </button>
        )}
      </div>

      <section className="card a oda-bugun" style={{ ['--d' as string]: 6 }}>
        <div className="kv">
          <h2 className="sec">Bugün okulda</h2>
          <span className="m" style={{ fontSize: 13 }}>
            {trDW(bugun)}
          </span>
        </div>
        <ul className="oda-bugun-liste">
          <li>
            <span className="oda-bugun-ikon">
              <Icon name="flag" size={18} />
            </span>
            <span>
              <b>Nöbetin</b>
              <span className="m" style={{ display: 'block' }}>
                {nobet.isLoading
                  ? 'Yükleniyor…'
                  : nobet.data?.length
                    ? nobet.data.map((d) => `${PERIOD_TR[d.period]} · ${LOC_TR[d.location] ?? d.location}`).join(', ')
                    : 'Bugün nöbetin yok.'}
              </span>
            </span>
          </li>
          {mods.yemek && (
            <li>
              <span className="oda-bugun-ikon">
                <Icon name="sun" size={18} />
              </span>
              <span>
                <b>Öğle yemeği</b>
                <span className="m" style={{ display: 'block' }}>
                  {yemek.isLoading
                    ? 'Yükleniyor…'
                    : ogle
                      ? ogle.items
                          .split(/\r?\n|,/)
                          .map((x) => x.trim())
                          .filter(Boolean)
                          .join(' · ')
                      : 'Bugün için yemek listesi girilmemiş.'}
                </span>
              </span>
            </li>
          )}
          {mods.takvim && (
            <li>
              <span className="oda-bugun-ikon">
                <Icon name="cal" size={18} />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <b>Önümüzdeki 7 gün</b>
                {takvim.isLoading ? (
                  <span className="m" style={{ display: 'block' }}>
                    Yükleniyor…
                  </span>
                ) : olaylar.length ? (
                  <span className="oda-olaylar">
                    {olaylar.map((e) => (
                      <span key={e.id} className="oda-olay">
                        <span className="mono m">
                          {e.starts_on === bugun ? 'Bugün' : trDM(e.starts_on)}
                          {e.starts_at ? ` ${e.starts_at.slice(0, 5)}` : ''}
                        </span>
                        <span className="oda-kirp">{e.title}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="m" style={{ display: 'block' }}>
                    Takvimde yaklaşan etkinlik yok.
                  </span>
                )}
              </span>
            </li>
          )}
          {p.dogumGunu && <DogumGunleri bugun={bugun} />}
        </ul>
      </section>
      <SoruTalepleri adOf={ogrenciAdi} />
    </div>
  )
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

/** Doğum günleri: yalnız kendi isteğiyle paylaşan öğretmenler görünür; yıl tutulmaz. */
function DogumGunleri({ bugun }: { bugun: string }) {
  const { profile } = useAuth()
  const toast = useToast()
  const dg = useDogumGunleri()
  const kaydet = useDogumKaydet()
  const [acik, setAcik] = useState(false)
  const [ay, setAy] = useState<number | ''>('')
  const [gun, setGun] = useState<number | ''>('')
  const benim = (dg.data ?? []).find((d) => d.user_id === profile?.id)
  const yakin = yaklasanDogumGunleri(
    (dg.data ?? []).filter((d) => d.goster),
    bugun,
  )
  const gunSayisi = ay ? new Date(Date.UTC(2024, ay, 0)).getUTCDate() : 31
  const ac = () => {
    setAy(benim?.ay ?? '')
    setGun(benim?.gun ?? '')
    setAcik(true)
  }
  const bitti = (m: string) => () => (setAcik(false), toast(m))
  const hata = (e: unknown) => toast((e as Error).message, 'warn')

  return (
    <li>
      <span className="oda-bugun-ikon">
        <Icon name="spark" size={18} />
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <b>Doğum günleri</b>
        {dg.isLoading ? (
          <span className="m" style={{ display: 'block' }}>
            Yükleniyor…
          </span>
        ) : yakin.length ? (
          <span className="oda-dogum">
            {yakin.map((d) => (
              <span key={d.user_id} className={d.kalan === 0 ? 'chip gold' : 'chip'}>
                {d.kalan === 0 ? '🎂 Bugün · ' : `${d.gun} ${AYLAR[d.ay - 1]} · `}
                {d.p?.full_name ?? 'Öğretmen'}
              </span>
            ))}
          </span>
        ) : (
          <span className="m" style={{ display: 'block' }}>
            Önümüzdeki 7 günde paylaşılmış doğum günü yok.
          </span>
        )}
        {!acik ? (
          <button type="button" className="btn ghost sm oda-dogum-ac" onClick={ac}>
            {benim ? `Doğum günün: ${benim.gun} ${AYLAR[benim.ay - 1]} · Değiştir` : 'Doğum gününü paylaş (isteğe bağlı)'}
          </button>
        ) : (
          <span className="oda-dogum-form">
            <label className="field">
              Ay
              <select value={ay} onChange={(e) => setAy(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Seç</option>
                {AYLAR.map((a, i) => (
                  <option key={a} value={i + 1}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Gün
              <select value={gun} onChange={(e) => setGun(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Seç</option>
                {Array.from({ length: gunSayisi }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <span className="oda-dogum-dugmeler">
              <button
                type="button"
                className="btn pri sm"
                disabled={!ay || !gun || Number(gun) > gunSayisi || kaydet.isPending}
                onClick={() =>
                  kaydet.mutate(
                    { ay: Number(ay), gun: Number(gun), goster: true },
                    {
                      onSuccess: bitti('Doğum günün odada görünecek'),
                      onError: hata,
                    },
                  )
                }
              >
                Odada göster
              </button>
              {benim && (
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={kaydet.isPending}
                  onClick={() =>
                    kaydet.mutate(null, {
                      onSuccess: bitti('Doğum günün kaldırıldı'),
                      onError: hata,
                    })
                  }
                >
                  Kaldır
                </button>
              )}
              <button type="button" className="btn ghost sm" onClick={() => setAcik(false)}>
                Vazgeç
              </button>
            </span>
            <span className="m oda-dogum-not">Yalnız gün ve ay saklanır; yalnız okulundaki öğretmenler görür. İstediğin zaman kaldırabilirsin.</span>
          </span>
        )}
      </span>
    </li>
  )
}
