// Quiz sonuçları (0131). Öğretmen: quizi açar, yanlış ve boşu girer (doğruyu sistem hesaplar, taslak kendiliğinden kaydedilir),
// önizler ve velilere gönderir; gönderilmiş sonucu düzeltebilir. Veli / öğrenci: yalnız kendi sonuçları ve kendi gelişimi.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { BosDurum, Dugme, Kart, SayfaBasligi } from '@/components/ui'
import { KisiSimge } from '@/components/Avatar'
import { ConfirmDelete } from '@/components/ConfirmDelete'
import { Seg } from '@/components/Indicator'
import { Modal } from '@/components/Modal'
import { useToast } from '@/components/Toast'
import { useStudents } from '@/lib/data'
import { localDate, localHM, todayISO, trD } from '@/lib/format'
import {
  adimla, bildirilir, dagilim, dogruSay, gelisim, oncekineGore, kayitOf, ondalik, quizMesaji, rakam, satirDurum, satirOf, sinifDersleri, siniflar, sinifOrtalamasi, sonKonular,
  type AileQuiz, type GelisimAdimi, type QuizDetay, type QuizOzet, type Satir, type SonucKaydi,
} from '@/lib/quiz'
import { quizGonder, quizKaydet, quizSil, quizSonucKaydet, useQuizAile, useQuizDetay, useQuizListe, useQuizSecenekler, useQuizYenile } from '@/lib/quizData'
import './Quiz.css'

const hataMetni = (e: unknown) => (e as Error).message || 'İşlem yapılamadı.'
const Yukleniyor = () => (
  <p className="m" role="status">
    <span className="spinner" aria-hidden="true" /> Yükleniyor…
  </p>
)

// ---------------------------------------------------------------- Ortak görünüm parçaları
/** Koyu özet paneli: rozetler, başlık, eylemler ve altında sayılar */
function Ozet({ rozetler, baslik, alt, eylem, children }: { rozetler: ReactNode; baslik: ReactNode; alt?: ReactNode; eylem?: ReactNode; children?: ReactNode }) {
  return (
    <header className="qz-ust a">
      <div className="qz-ust-bas">
        <div>
          <div className="qz-rozetler">{rozetler}</div>
          <h1 className="hd">{baslik}</h1>
          {alt && <p className="qz-soluk">{alt}</p>}
        </div>
        {eylem && <div className="btns">{eylem}</div>}
      </div>
      {children}
    </header>
  )
}
const Rozet = ({ children }: { children: ReactNode }) => <span className="qz-rozet">{children}</span>

/** Dolan halka; ortasındaki sayı aynı bilgiyi yazıyla verir */
function Halka({ oran, cap, kalin, children }: { oran: number; cap: number; kalin: number; children: ReactNode }) {
  const r = (cap - kalin) / 2
  const cevre = 2 * Math.PI * r
  const cember = { cx: cap / 2, cy: cap / 2, r, fill: 'none', strokeWidth: kalin }
  return (
    <span className="qz-halka" style={{ width: cap, height: cap }}>
      <svg width={cap} height={cap} aria-hidden="true">
        <circle {...cember} className="iz" />
        {oran > 0 && <circle {...cember} className="dolu" strokeLinecap="round" strokeDasharray={`${cevre * Math.min(oran, 1)} ${cevre}`} />}
      </svg>
      <span>{children}</span>
    </span>
  )
}
const Kutucuk = ({ sayi, children }: { sayi: ReactNode; children: ReactNode }) => (
  <div className="qz-kutucuk">
    <b>{sayi}</b>
    <span>{children}</span>
  </div>
)

export default function QuizPage() {
  const { role } = useAuth()
  const [sp, setSp] = useSearchParams()
  const secili = sp.get('quiz')
  if (role === 'veli' || role === 'ogrenci') return <Aile veli={role === 'veli'} secili={secili} />
  const ac = (id: string | null) => {
    setSp(id ? { quiz: id } : {})
    window.scrollTo(0, 0)
  }
  return secili ? <QuizEkrani key={secili} id={secili} geri={() => ac(null)} /> : <Liste ac={ac} />
}

// ---------------------------------------------------------------- Öğretmen: liste ve yeni quiz
function Liste({ ac }: { ac: (id: string) => void }) {
  const { role } = useAuth()
  const q = useQuizListe()
  const [sinif, setSinif] = useState('')
  const hepsi = q.data ?? []
  const sinifAdlari = [...new Set(hepsi.map((x) => x.sinif))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))
  const liste = hepsi.filter((x) => !sinif || x.sinif === sinif)
  const gruplar = [
    ['Yarım kalanlar', liste.filter((x) => !x.gonderildi)],
    ['Velilere gidenler', liste.filter((x) => x.gonderildi)],
  ] as const
  return (
    <div className="qz">
      <SayfaBasligi baslik="Quizler" alt="Quiz sonucunu gir, velilere tek dokunuşla gönder. Her veli yalnız kendi çocuğunun sonucunu görür." />
      <div className="qz-iki">
        <YeniQuiz ac={ac} gecmis={hepsi} />
        <section className="stack" aria-label="Son quizler">
          <div className="kv">
            <h2 className="label">Son quizler</h2>
            {sinifAdlari.length > 1 &&
              (sinifAdlari.length <= 4 ? (
                <Seg label="Sınıfa göre süz" value={sinif} onChange={setSinif} options={[['', 'Tümü'] as const, ...sinifAdlari.map((x) => [x, x] as const)]} />
              ) : (
                <select className="qz-suz" aria-label="Sınıfa göre süz" value={sinif} onChange={(e) => setSinif(e.target.value)}>
                  <option value="">Bütün sınıflar</option>
                  {sinifAdlari.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ))}
          </div>
          {q.isLoading ? (
            <Yukleniyor />
          ) : q.error ? (
            <p role="alert" className="err">Quizler yüklenemedi. Tekrar dene.</p>
          ) : liste.length ? (
            gruplar.map(
              ([ad, g]) =>
                g.length > 0 && (
                  <div key={ad} className="stack" role="group" aria-label={ad}>
                    <h3 className="qz-grup">
                      {ad} <span className="m">{g.length}</span>
                    </h3>
                    {g.map((x) => (
                      <OzetKarti key={x.id} x={x} ac={ac} ogretmenli={role === 'admin' || role === 'rehber'} />
                    ))}
                  </div>
                ),
            )
          ) : (
            <BosDurum ikon="task">Henüz quiz yok. İlk quizini açtığında burada görünür.</BosDurum>
          )}
        </section>
      </div>
    </div>
  )
}

function OzetKarti({ x, ac, ogretmenli }: { x: QuizOzet; ac: (id: string) => void; ogretmenli: boolean }) {
  const kalan = x.toplam - x.girilen
  return (
    <button type="button" className={`card qz-ozet${x.gonderildi ? '' : ' taslak'}`} data-testid="quiz-kart" onClick={() => ac(x.id)}>
      <span className="qz-sinif">{x.sinif}</span>
      <span className="qz-ozet-orta">
        <b>{x.konu}</b>
        <span className="m">
          {x.ders} · {trD(x.tarih)} · {kalan > 0 ? `${kalan} öğrenci girilmedi` : `${x.soru} soru`}
          {ogretmenli && !x.benim && x.ogretmen ? ` · ${x.ogretmen}` : ''}
        </span>
        {!x.gonderildi && x.toplam > 0 && (
          <span className="qz-ilerleme">
            <Cubuk yuzde={(x.girilen / x.toplam) * 100} />
            <span className="mono" aria-hidden="true">{x.girilen} / {x.toplam}</span>
          </span>
        )}
      </span>
      {x.gonderildi ? <span className="chip up">✓ Velilere gitti</span> : <span className="chip gold">Taslak</span>}
      <span className="qz-ok" aria-hidden="true">›</span>
    </button>
  )
}

interface Bilgi {
  konu: string
  soru: string
  tarih: string
}
const SORULAR = ['5', '10', '15', '20']
function BilgiAlanlari({ v, set, konular = [] }: { v: Bilgi; set: (v: Bilgi) => void; konular?: { konu: string; soru: number }[] }) {
  return (
    <>
      <label className="field">
        Konu
        <input value={v.konu} maxLength={120} required placeholder="Ör. Kesirlerde işlemler" onChange={(e) => set({ ...v, konu: e.target.value })} />
      </label>
      {konular.length > 0 && !v.konu && (
        <div className="qz-sec" role="group" aria-label="Son konuların">
          <span className="m">Son konuların:</span>
          {konular.map((k) => (
            <button key={k.konu} type="button" className="qz-cip" onClick={() => set({ ...v, konu: k.konu, soru: String(k.soru) })}>
              {k.konu}
            </button>
          ))}
        </div>
      )}
      <div className="qz-alan">
        <span aria-hidden="true">Soru sayısı</span>
        <div className="qz-sec besli" role="group" aria-label="Hazır soru sayıları">
          {SORULAR.map((n) => (
            <button key={n} type="button" className="qz-cip" aria-label={`${n} soru`} aria-pressed={v.soru === n} onClick={() => set({ ...v, soru: n })}>
              {n}
            </button>
          ))}
          <input aria-label="Soru sayısı" placeholder="Başka" value={v.soru} inputMode="numeric" required onChange={(e) => set({ ...v, soru: rakam(e.target.value) })} />
        </div>
      </div>
      <label className="field">
        Tarih
        <input type="date" value={v.tarih} max={todayISO()} required onChange={(e) => set({ ...v, tarih: e.target.value })} />
      </label>
    </>
  )
}

function YeniQuiz({ ac, gecmis }: { ac: (id: string) => void; gecmis: QuizOzet[] }) {
  const { role } = useAuth()
  const sec = useQuizSecenekler()
  const toast = useToast()
  const yenile = useQuizYenile()
  const [sinif, setSinif] = useState('')
  const [ders, setDers] = useState('')
  const [v, setV] = useState<Bilgi>({ konu: '', soru: '10', tarih: todayISO() })
  const [mesgul, setMesgul] = useState(false)
  const l = sec.data ?? []
  const yonetici = role === 'admin'
  const sl = siniflar(l)
  const secili = sinif || (sl.length === 1 ? sl[0]!.class_id : '')
  const sinifAdi = sl.find((x) => x.class_id === secili)?.sinif ?? ''
  const dersler = sinifDersleri(l, secili, yonetici, gecmis.find((x) => x.benim && x.class_id === secili)?.ders)
  // Kendi dersi kendiliğinden gelir; kendi dersi olmayan sınıfta (yönetici, sınıf öğretmeni) ders seçilir
  const o = dersler.find((x) => x.course_id === ders) ?? (dersler[0]?.benim || dersler.length === 1 ? dersler[0] : undefined)
  const kutulu = dersler.length > 4
  async function basla(e: React.FormEvent) {
    e.preventDefault()
    if (!o || mesgul) return
    setMesgul(true)
    try {
      const id = await quizKaydet({ id: null, class_id: o.class_id, course_id: o.course_id, konu: v.konu, soru: Number(v.soru), tarih: v.tarih, not: null })
      void yenile()
      ac(id)
    } catch (x) {
      toast(hataMetni(x), 'warn')
      setMesgul(false)
    }
  }
  return (
    <Kart className="qz-yeni">
      <div className="qz-yeni-bas">
        <h2>Yeni quiz</h2>
        <p>Sınıfı seç, konuyu yaz, başla</p>
      </div>
      {sec.isLoading ? (
        <Yukleniyor />
      ) : sec.error ? (
        <p role="alert" className="err">Sınıf listesi yüklenemedi. Tekrar dene.</p>
      ) : !l.length ? (
        <p className="m">Adına tanımlı sınıf ve ders bulunmuyor. Ders ataman yapılınca buradan quiz açabilirsin.</p>
      ) : (
        <form className="stack" onSubmit={basla}>
          <div className="qz-alan" role="group" aria-labelledby="qz-sinif">
            <span id="qz-sinif">Sınıf</span>
            <div className="qz-sec">
              {sl.map((x) => (
                <button
                  key={x.class_id}
                  type="button"
                  className="qz-cip sinif"
                  aria-pressed={x.class_id === secili}
                  onClick={() => {
                    setSinif(x.class_id)
                    setDers('')
                  }}
                >
                  {x.sinif}
                </button>
              ))}
            </div>
          </div>
          {dersler.length > 1 &&
            (kutulu ? (
              <label className="field">
                Ders
                <select value={o?.course_id ?? ''} required onChange={(e) => setDers(e.target.value)}>
                  <option value="" disabled>Dersi seç</option>
                  {dersler.map((x) => (
                    <option key={x.course_id} value={x.course_id}>
                      {x.ders}
                      {x.ogretmen ? ` · ${x.ogretmen}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="qz-alan" role="group" aria-labelledby="qz-ders">
                <span id="qz-ders">Ders</span>
                <div className="qz-sec">
                  {dersler.map((x) => (
                    <button key={x.course_id} type="button" className="qz-cip" aria-pressed={x === o} onClick={() => setDers(x.course_id)}>
                      {x.ders}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          {o && (
            <p className="qz-secilen" data-testid="quiz-secilen">
              <b>
                {o.sinif} · {o.ders}
              </b>
              <span className="m"> · {o.ogrenci} öğrenci</span>
            </p>
          )}
          <BilgiAlanlari v={v} set={setV} konular={o ? sonKonular(gecmis, o.ders, sinifAdi) : []} />
          <Dugme type="submit" tur="birincil" className="qz-buyuk" disabled={!o || v.konu.trim().length < 2 || !Number(v.soru) || !v.tarih || mesgul}>
            {mesgul ? 'Açılıyor…' : 'Sonuç girmeye başla'}
          </Dugme>
        </form>
      )}
    </Kart>
  )
}

// ---------------------------------------------------------------- Öğretmen: tek quiz
function QuizEkrani({ id, geri }: { id: string; geri: () => void }) {
  const q = useQuizDetay(id)
  const yenile = useQuizYenile()
  const [ekran, setEkran] = useState<'giris' | 'onizle'>('giris')
  const [bilgi, setBilgi] = useState(false)
  const [sil, setSil] = useState(false)
  const d = q.data
  const geriDugme = (
    <button type="button" className="linkbtn qz-geri" onClick={geri}>
      ← Quizler
    </button>
  )
  if (!d)
    return (
      <div className="qz">
        {geriDugme}
        {q.isLoading ? <Yukleniyor /> : <p role="alert" className="err">Bu quiz açılamadı. Silinmiş olabilir ya da görme yetkin yok.</p>}
      </div>
    )
  const git = async (e: typeof ekran) => {
    await q.refetch()
    setEkran(e)
    window.scrollTo(0, 0)
  }
  const araclar = d.yaz && (
    <>
      <Dugme kucuk ikon="pen" onClick={() => setBilgi(true)}>Bilgileri düzenle</Dugme>
      <Dugme kucuk ikon="trash" onClick={() => setSil(true)}>Sil</Dugme>
    </>
  )
  return (
    <div className="qz">
      {geriDugme}
      {!d.yaz || d.gonderildi ? (
        <Gonderilen d={d} araclar={araclar} tazele={async () => void (await yenile())} />
      ) : ekran === 'onizle' ? (
        <Onizleme d={d} geri={() => void git('giris')} birak={geri} bitti={() => {
          window.scrollTo(0, 0)
          void yenile()
        }} />
      ) : (
        <Giris key={d.soru} d={d} araclar={araclar} onizle={() => git('onizle')} birak={geri} />
      )}
      {bilgi && <BilgiDuzenle d={d} kapat={() => setBilgi(false)} tazele={async () => void (await yenile())} />}
      {sil && (
        <ConfirmDelete
          title="Quizi sil"
          name={d.konu}
          onClose={() => setSil(false)}
          onConfirm={async () => {
            try {
              await quizSil(d.id)
            } catch (e) {
              return hataMetni(e)
            }
            geri()
            void yenile()
            return null
          }}
        >
          {d.gonderildi
            ? 'Quiz ve bütün sonuçları silinir; veli ve öğrenci ekranından da kalkar. Velilere giden bildirimler geri alınmaz.'
            : 'Quiz taslağı ve girilen sonuçlar silinir. Velilere bildirim gitmemişti.'}
        </ConfirmDelete>
      )}
    </div>
  )
}

function BilgiDuzenle({ d, kapat, tazele }: { d: QuizDetay; kapat: () => void; tazele: () => Promise<void> }) {
  const toast = useToast()
  const [v, setV] = useState<Bilgi>({ konu: d.konu, soru: String(d.soru), tarih: d.tarih })
  const [mesgul, setMesgul] = useState(false)
  async function kaydet() {
    setMesgul(true)
    try {
      await quizKaydet({ id: d.id, class_id: d.class_id, course_id: d.course_id, konu: v.konu, soru: Number(v.soru), tarih: v.tarih, not: d.ortak_not })
      await tazele()
      kapat()
      toast('Quiz bilgileri kaydedildi')
    } catch (e) {
      toast(hataMetni(e), 'warn')
      setMesgul(false)
    }
  }
  return (
    <Modal
      title="Quiz bilgileri"
      sub={`${d.sinif} · ${d.ders}`}
      onClose={kapat}
      footer={
        <>
          <Dugme onClick={kapat}>Vazgeç</Dugme>
          <Dugme tur="birincil" disabled={mesgul || v.konu.trim().length < 2 || !Number(v.soru) || !v.tarih} onClick={() => void kaydet()}>
            Kaydet
          </Dugme>
        </>
      }
    >
      <div className="stack">
        <BilgiAlanlari v={v} set={setV} />
        {d.gonderildi && Number(v.soru) !== d.soru && (
          <p className="m">Soru sayısı değişince doğru sayıları da değişir; sonucu gönderilmiş öğrencilerin velilerine “sonuç güncellendi” bildirimi gider.</p>
        )}
      </div>
    </Modal>
  )
}

// ---------- Sonuç satırları (taslak girişi ve düzeltme aynı listeyi kullanır) ----------
type Satirlar = Record<string, Satir>
function SonucListesi({ d, satirlar, degis }: { d: QuizDetay; satirlar: Satirlar; degis: (id: string, s: Satir) => void }) {
  const ref = useRef<HTMLUListElement>(null)
  /** Enter: aynı sütunda alt satır */
  function altSatir(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const l = [...(ref.current?.querySelectorAll<HTMLInputElement>(`input[data-alan="${e.currentTarget.dataset.alan}"]:not([disabled])`) ?? [])]
    const s = l[l.indexOf(e.currentTarget) + 1]
    s?.focus()
    s?.select()
  }
  return (
    <div className="card qz-tablo">
      <div className="qz-bas" aria-hidden="true">
        <span>Öğrenci</span>
        <span>Yanlış</span>
        <span>Boş</span>
        <span>Doğru</span>
        <span>Girmedi</span>
        <span>Not (isteğe bağlı)</span>
      </div>
      <ul ref={ref}>
        {d.ogrenciler.map((o) => (
          <SonucSatiri key={o.id} ad={o.ad} soru={d.soru} s={satirlar[o.id] ?? satirOf(o)} degis={(s) => degis(o.id, s)} onKey={altSatir} />
        ))}
      </ul>
    </div>
  )
}

function SonucSatiri({ ad, soru, s, degis, onKey }: { ad: string; soru: number; s: Satir; degis: (s: Satir) => void; onKey: (e: React.KeyboardEvent<HTMLInputElement>) => void }) {
  const [notAcik, setNotAcik] = useState(!!s.n)
  const durum = satirDurum(s, soru)
  const dogru = dogruSay(s, soru)
  const sayac = (alan: 'y' | 'b', etiket: string) => (
    <span className="qz-sayac">
      <span className="qz-et" aria-hidden="true">{etiket}</span>
      <button type="button" aria-label={`${ad}: ${etiket} azalt`} disabled={s.g} onClick={() => degis(adimla(s, alan, -1, soru))}>−</button>
      <input
        inputMode="numeric"
        autoComplete="off"
        data-alan={alan}
        aria-label={`${ad}: ${etiket}`}
        aria-invalid={durum === 'fazla' || undefined}
        placeholder="–"
        disabled={s.g}
        value={s[alan]}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => degis({ ...s, [alan]: rakam(e.target.value) })}
        onKeyDown={onKey}
      />
      <button type="button" aria-label={`${ad}: ${etiket} artır`} disabled={s.g} onClick={() => degis(adimla(s, alan, 1, soru))}>+</button>
    </span>
  )
  return (
    <li data-testid="quiz-satir" className={`qz-satir ${durum}`}>
      <b className="qz-ad">
        <KisiSimge ad={ad} boyut={34} />
        {ad}
      </b>
      {sayac('y', 'Yanlış')}
      {sayac('b', 'Boş')}
      <span className="qz-dogru">
        {durum === 'yok' ? (
          <button type="button" className="linkbtn" aria-label={`${ad}: hepsi doğru`} onClick={() => degis({ ...s, y: '0', b: '0' })}>
            Hepsi doğru
          </button>
        ) : dogru !== null ? (
          <span className="chip up">{dogru} doğru</span>
        ) : (
          <span className="m">{durum === 'girmedi' ? '–' : ''}</span>
        )}
      </span>
      <button type="button" className="qz-girmedi" aria-pressed={s.g} aria-label={`${ad}: girmedi`} onClick={() => degis(s.g ? { ...s, g: false } : { ...s, g: true, y: '', b: '' })}>
        {s.g ? '✓ Girmedi' : 'Girmedi'}
      </button>
      <span className={`qz-not${notAcik ? ' acik' : ''}`}>
        <button type="button" className="linkbtn" aria-label={`${ad}: not ekle`} onClick={() => setNotAcik(true)}>Not ekle</button>
        <input aria-label={`${ad}: not`} placeholder="Not ekle" maxLength={300} value={s.n} onChange={(e) => degis({ ...s, n: e.target.value })} />
      </span>
      {durum === 'fazla' && <span className="err qz-uyari">Yanlış ve boş toplamı {soru} soruyu geçemez.</span>}
      {durum === 'eksik' && <span className="m qz-uyari">{s.y === '' ? 'Yanlış' : 'Boş'} sayısını da yaz (yoksa 0).</span>}
      {durum === 'yok' && s.n.trim() && <span className="m qz-uyari">Notun kaydedilmesi için sonucu da gir.</span>}
    </li>
  )
}

const ilkSatirlar = (d: QuizDetay): Satirlar => Object.fromEntries(d.ogrenciler.map((o) => [o.id, satirOf(o)]))

// ---------- Taslak girişi: değişiklik kısa aradan sonra kendiliğinden kaydedilir ----------
function Giris({ d, araclar, onizle, birak }: { d: QuizDetay; araclar: React.ReactNode; onizle: () => Promise<void>; birak: () => void }) {
  const toast = useToast()
  const yenile = useQuizYenile()
  const [satirlar, setSatirlar] = useState(() => ilkSatirlar(d))
  const [kayit, setKayit] = useState<'bos' | 'bekliyor' | 'tamam' | 'hata'>(d.ogrenciler.some((o) => o.girildi) ? 'tamam' : 'bos')
  const [mesgul, setMesgul] = useState(false)
  const son = useRef(satirlar)
  const bekleyen = useRef(new Set<string>())
  const sayac = useRef<ReturnType<typeof setTimeout>>(undefined)
  const suren = useRef<Promise<boolean> | null>(null)

  const kaydet = useCallback((): Promise<boolean> => {
    clearTimeout(sayac.current)
    // Kayıtlar sırayla gider: süren kayıt bitmeden yenisi başlamaz, sonuç ekrandakinin gerisinde kalmaz
    if (suren.current) return suren.current
    const is = async () => {
      while (bekleyen.current.size) {
        const ids = [...bekleyen.current]
        bekleyen.current.clear()
        const items = ids.map((x) => kayitOf(x, son.current[x]!, d.soru)).filter((x): x is SonucKaydi => !!x)
        try {
          if (items.length) await quizSonucKaydet(d.id, items)
        } catch (e) {
          ids.forEach((x) => bekleyen.current.add(x))
          setKayit('hata')
          toast(hataMetni(e), 'warn')
          return false
        }
      }
      setKayit((k) => (k === 'bos' ? k : 'tamam'))
      return true
    }
    suren.current = is().finally(() => {
      suren.current = null
    })
    return suren.current
  }, [d.id, d.soru, toast])

  function degis(id: string, s: Satir) {
    son.current = { ...son.current, [id]: s }
    setSatirlar(son.current)
    bekleyen.current.add(id)
    setKayit('bekliyor')
    clearTimeout(sayac.current)
    sayac.current = setTimeout(() => void kaydet(), 600)
  }
  // Sayfadan çıkarken ya da telefon kilitlenince bekleyen değişiklik kaybolmaz
  const kaydetRef = useRef({ kaydet, yenile })
  kaydetRef.current = { kaydet, yenile }
  useEffect(() => {
    const gizlenince = () => document.visibilityState === 'hidden' && bekleyen.current.size && void kaydetRef.current.kaydet()
    document.addEventListener('visibilitychange', gizlenince)
    return () => {
      document.removeEventListener('visibilitychange', gizlenince)
      const { kaydet: k, yenile: y } = kaydetRef.current
      void k().then(y) // liste, kaydedilmiş son hâli göstersin
    }
  }, [])

  const durumlar = d.ogrenciler.map((o) => satirDurum(satirlar[o.id] ?? satirOf(o), d.soru))
  const say = (x: string) => durumlar.filter((y) => y === x).length
  const girilen = say('tamam')
  const girmedi = say('girmedi')
  const hatali = say('fazla') + say('eksik')
  async function devam(sonra: () => void | Promise<void>) {
    setMesgul(true)
    if (await kaydet()) await sonra()
    setMesgul(false)
  }
  return (
    <>
      <Ozet
        rozetler={<><Rozet>{d.sinif}</Rozet><Rozet>{d.ders}</Rozet><Rozet>Taslak</Rozet></>}
        baslik={d.konu}
        alt={`${trD(d.tarih)} · ${d.soru} soru · yalnız yanlış ve boşu gir, doğruyu sistem hesaplar`}
        eylem={araclar}
      >
        {d.ogrenciler.length > 0 && <Cubuk yuzde={((girilen + girmedi) / d.ogrenciler.length) * 100} />}
      </Ozet>
      {!d.ogrenciler.length ? (
        <BosDurum ikon="users">Bu sınıfta kayıtlı öğrenci yok.</BosDurum>
      ) : (
        <>
          <SonucListesi d={d} satirlar={satirlar} degis={degis} />
          <div className="qz-alt">
            <div className="qz-alt-bilgi">
              <span>
                <b>{girilen + girmedi} / {d.ogrenciler.length}</b> öğrenci girildi{girmedi ? ` (${girmedi} girmedi)` : ''}
              </span>
              <span className={kayit === 'hata' ? 'err' : 'm'} role="status">
                {{ bos: '', bekliyor: 'Kaydediliyor…', tamam: '✓ Taslak kaydedildi', hata: 'Kaydedilemedi, bağlantını kontrol et' }[kayit]}
              </span>
              <span className="m qz-enter">Enter ile alt satıra geçilir</span>
            </div>
            {hatali > 0 && <p className="err">{hatali} öğrencinin sonucu eksik ya da hatalı. Göndermeden önce düzelt.</p>}
            <div className="btns">
              <Dugme disabled={mesgul} onClick={() => void devam(birak)}>Taslak bırak</Dugme>
              <Dugme tur="birincil" disabled={!girilen || hatali > 0 || mesgul} onClick={() => void devam(onizle)}>
                Önizle ve gönder
              </Dugme>
            </div>
          </div>
        </>
      )}
    </>
  )
}

// ---------- Önizleme ----------
function Onizleme({ d, geri, birak, bitti }: { d: QuizDetay; geri: () => void; birak: () => void; bitti: () => void }) {
  const toast = useToast()
  const [not, setNot] = useState(d.ortak_not ?? '')
  const [mesgul, setMesgul] = useState(false)
  const girilen = d.ogrenciler.filter((o) => o.girildi && !o.girmedi)
  const girmedi = d.ogrenciler.filter((o) => o.girmedi)
  const yok = d.ogrenciler.filter((o) => !o.girildi)
  const velisiz = girilen.filter((o) => !o.veli)
  const ornek = girilen.find((o) => o.veli) ?? girilen[0]
  async function calistir(is: () => Promise<void>) {
    setMesgul(true)
    try {
      if (not.trim() !== (d.ortak_not ?? '')) await quizKaydet({ id: d.id, class_id: d.class_id, course_id: d.course_id, konu: d.konu, soru: d.soru, tarih: d.tarih, not })
      await is()
    } catch (e) {
      toast(hataMetni(e), 'warn')
      setMesgul(false)
    }
  }
  return (
    <>
      <Ozet
        rozetler={<><Rozet>{d.sinif}</Rozet><Rozet>{d.ders}</Rozet><Rozet>Taslak</Rozet></>}
        baslik="Göndermeden önce bak"
        alt={`${d.konu} · ${trD(d.tarih)} · ${d.soru} soru`}
      >
        <div className="qz-kutucuklar">
          <Kutucuk sayi={d.veli_sayisi}>bildirim gidecek veli</Kutucuk>
          <Kutucuk sayi={girilen.length}>sonucu girilen öğrenci</Kutucuk>
          {girmedi.length > 0 && <Kutucuk sayi={girmedi.length}>Girmedi (velisine bildirim gitmez)</Kutucuk>}
          {yok.length > 0 && <Kutucuk sayi={yok.length}>Girilmedi (velisine bildirim gitmez)</Kutucuk>}
        </div>
      </Ozet>
      <div className="qz-onizle">
        {velisiz.length > 0 && (
          <div className="card kart qz-dikkat">
            <b>{velisiz.length} öğrencinin velisi henüz kayıtlı değil</b>
            <p>{velisiz.map((o) => o.ad).join(', ')}. Sonucu kaydedilir; velisi kayıt olunca sayfada görür. Gönderdikten sonra WhatsApp mesajını kopyalayabilirsin.</p>
          </div>
        )}
        {ornek && (
          <Kart>
            <span className="label">Veliye gidecek mesaj (örnek)</span>
            <p className="qz-balon" data-testid="quiz-mesaj">{quizMesaji(ornek.ad, d.ders, d.soru, ornek.yanlis!, ornek.bos!, d.konu)}</p>
          </Kart>
        )}
        <label className="field">
          Sınıfa ortak not (isteğe bağlı)
          <textarea value={not} maxLength={500} placeholder="Ör. Payda eşitlemeyi derste tekrar edeceğiz." onChange={(e) => setNot(e.target.value)} />
        </label>
        <div className="stack">
          <Dugme tur="birincil" className="qz-buyuk" disabled={mesgul} onClick={() => void calistir(async () => {
            const n = await quizGonder(d.id)
            toast(n ? `${n} veliye gönderildi` : 'Sonuçlar yayınlandı')
            bitti()
          })}>
            {mesgul ? 'Gönderiliyor…' : d.veli_sayisi ? `${d.veli_sayisi} veliye gönder` : 'Sonuçları yayınla'}
          </Dugme>
          <Dugme className="qz-buyuk" disabled={mesgul} onClick={() => void calistir(async () => birak())}>Taslak olarak bırak</Dugme>
          <Dugme tur="metin" disabled={mesgul} onClick={() => void calistir(async () => geri())}>← Sonuçlara dön</Dugme>
        </div>
      </div>
    </>
  )
}

// ---------- Gönderildikten sonra (rehber öğretmen taslağı da buradan okur) ----------
function Gonderilen({ d, araclar, tazele }: { d: QuizDetay; araclar: React.ReactNode; tazele: () => Promise<void> }) {
  const toast = useToast()
  const [satirlar, setSatirlar] = useState<Satirlar | null>(null)
  const [sira, setSira] = useState<'ad' | 'dogru'>('ad')
  const [mesgul, setMesgul] = useState(false)
  const ort = sinifOrtalamasi(d)
  const velisiz = d.ogrenciler.filter((o) => o.girildi && !o.girmedi && !o.veli)
  const eksik = d.ogrenciler.filter((o) => !o.girildi).length

  if (satirlar) {
    const ilk = ilkSatirlar(d)
    const degisen = d.ogrenciler.filter((o) => satirlar[o.id] && JSON.stringify(satirlar[o.id]) !== JSON.stringify(ilk[o.id]))
    // Gönderilmiş sonuç silinmez: boşaltılan ya da yarım bırakılan satır düzeltilmeden kaydedilmez
    const items = degisen.map((o) => kayitOf(o.id, satirlar[o.id] ?? satirOf(o), d.soru))
    const hatali = items.some((x) => !x || 'sil' in x)
    const gidecek = degisen.filter((o) => bildirilir(o, satirlar[o.id]!)).length
    const kaydet = async () => {
      setMesgul(true)
      try {
        const n = await quizSonucKaydet(d.id, items as SonucKaydi[])
        await tazele()
        setSatirlar(null)
        toast(n ? `Kaydedildi, ${n} veliye gönderildi` : 'Kaydedildi')
      } catch (e) {
        toast(hataMetni(e), 'warn')
      } finally {
        setMesgul(false)
      }
    }
    return (
      <>
        <Ozet
          rozetler={<><Rozet>{d.sinif}</Rozet><Rozet>{d.ders}</Rozet></>}
          baslik={eksik ? 'Eksik sonuçları gir' : 'Sonucu düzelt'}
          alt={`${d.konu} · ${trD(d.tarih)} · ${d.soru} soru`}
        />
        <SonucListesi d={d} satirlar={satirlar} degis={(id, s) => setSatirlar({ ...satirlar, [id]: s })} />
        <div className="qz-alt">
          <p className="m">
            {eksik > 0 && 'Yeni girdiğin öğrencinin velisine sonucu gider. '}Sonucunu değiştirdiğin öğrencinin velisine “sonuç güncellendi” bildirimi gider; ötekilere bir şey gitmez.
          </p>
          {hatali && <p className="err">Değiştirdiğin bir öğrencinin sonucu eksik ya da hatalı.</p>}
          <div className="btns">
            <Dugme disabled={mesgul} onClick={() => setSatirlar(null)}>Vazgeç</Dugme>
            <Dugme tur="birincil" disabled={!degisen.length || hatali || mesgul} onClick={() => void kaydet()}>
              {gidecek && !hatali ? `Kaydet ve velilere gönder (${gidecek} öğrenci)` : 'Kaydet'}
            </Dugme>
          </div>
        </div>
      </>
    )
  }

  const kopyala = (o: QuizDetay['ogrenciler'][number]) => {
    const notlar = [d.ortak_not, o.not].filter(Boolean).join(' ')
    const metin = `${quizMesaji(o.ad, d.ders, d.soru, o.yanlis!, o.bos!, d.konu)}${notlar ? `\nÖğretmenin notu: ${notlar}` : ''}`
    navigator.clipboard.writeText(metin).then(
      () => toast(`${o.ad} için mesaj kopyalandı`),
      () => toast('Kopyalanamadı.', 'warn'),
    )
  }
  const girilen = d.ogrenciler.filter((o) => o.girildi && !o.girmedi)
  const dogruOf = (o: QuizDetay['ogrenciler'][number]) => (o.girildi && !o.girmedi ? d.soru - o.yanlis! - o.bos! : -1)
  const sirali = sira === 'ad' ? d.ogrenciler : [...d.ogrenciler].sort((a, b) => dogruOf(b) - dogruOf(a))
  const dag = dagilim(d)
  const enCok = Math.max(1, ...dag.map((x) => x.n))
  return (
    <>
      <Ozet
        rozetler={
          <>
            <Rozet>{d.sinif}</Rozet>
            <Rozet>{d.ders}</Rozet>
            <Rozet>{d.gonderildi ? `✓ Velilere gitti · ${trD(localDate(d.gonderildi))} ${localHM(d.gonderildi)}` : 'Taslak'}</Rozet>
          </>
        }
        baslik={d.konu}
        alt={`${trD(d.tarih)} · ${d.soru} soru${d.ogretmen ? ` · ${d.ogretmen}` : ''}`}
        eylem={araclar}
      >
        {ort && (
          <div className="qz-ozet-sayi">
            <div className="qz-ort">
              <Halka oran={ort.ort / d.soru} cap={112} kalin={11}>
                <b>{ondalik(ort.ort)}</b>
                <span>/ {d.soru}</span>
              </Halka>
              <p>
                <b>Sınıf ortalaması</b> <span className="qz-soluk">(yalnız öğretmenler görür)</span>
              </p>
            </div>
            <div className="qz-kutucuklar">
              <Kutucuk sayi={`${ort.n}/${d.ogrenciler.length}`}>öğrenci katıldı</Kutucuk>
              <Kutucuk sayi={ondalik(girilen.reduce((t, o) => t + o.yanlis!, 0) / ort.n)}>ortalama yanlış</Kutucuk>
              <Kutucuk sayi={`${ort.n - velisiz.length}/${ort.n}`}>velisi kayıtlı</Kutucuk>
            </div>
            {dag.length > 0 && (
              <div className="qz-kutucuk qz-dagilim" role="img" aria-label={`Doğru sayısı dağılımı: ${dag.map((x) => `${x.ad} doğru ${x.n} öğrenci`).join(', ')}`}>
                <span>Doğru sayısı dağılımı</span>
                <div>
                  {dag.map((x) => (
                    <span key={x.ad}>
                      <small>{x.n || ''}</small>
                      <i className={x.n ? 'dolu' : ''} style={{ height: x.n ? 8 + (34 * x.n) / enCok : 3 }} />
                      <small>{x.ad}</small>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Ozet>
      <div className="qz-sonuc-iki">
        <Kart className="qz-ogrenciler">
          <div className="kv">
            <h2 className="sec">Öğrenciler</h2>
            {girilen.length > 1 && <Seg label="Sıralama" value={sira} onChange={setSira} options={[['ad', 'Ada göre'], ['dogru', 'Doğruya göre']] as const} />}
          </div>
          <ul className="qz-sonuclar">
            {sirali.map((o) => {
              const var_ = o.girildi && !o.girmedi
              return (
                <li key={o.id} data-testid="quiz-sonuc" className={var_ ? '' : 'yok'}>
                  <KisiSimge ad={o.ad} boyut={38} />
                  <span className="qz-kisi">{o.ad}</span>
                  {var_ ? (
                    <>
                      <span className="qz-dilim" aria-hidden="true">
                        {([['d', dogruOf(o)], ['y', o.yanlis!], ['o', o.bos!]] as const).map(([k, n]) => n > 0 && <i key={k} className={k} style={{ width: `${(n / d.soru) * 100}%` }} />)}
                      </span>
                      <Dyb dogru={dogruOf(o)} yanlis={o.yanlis!} bos={o.bos!} />
                      {d.gonderildi && <span className={`qz-veli${o.veli ? '' : ' eksik'}`}>{o.veli ? '✓ Velisi görür' : 'Velisi kayıtsız'}</span>}
                    </>
                  ) : (
                    <span className="m">{o.girmedi ? 'Girmedi' : 'Girilmedi'}</span>
                  )}
                  {o.not && <span className="m qz-ogr-not">Not: {o.not}</span>}
                </li>
              )
            })}
          </ul>
        </Kart>
        <div className="stack">
          {d.yaz && d.gonderildi && (
            <Kart>
              <p className="m">
                {eksik ? 'Yalnız yeni girdiğin ya da değiştirdiğin öğrencinin velisine bildirim gider.' : 'Düzeltirsen yalnız o öğrencinin velisine “sonuç güncellendi” bildirimi gider.'}
              </p>
              <Dugme tur="birincil" ikon="pen" className="qz-buyuk" onClick={() => setSatirlar(ilkSatirlar(d))}>
                {eksik ? `Eksik ${eksik} öğrenciyi gir ve gönder` : 'Sonucu düzelt'}
              </Dugme>
            </Kart>
          )}
          {d.gonderildi && velisiz.length > 0 && (
            <Kart>
              <div className="kv">
                <h2 className="sec">Velisi kayıtlı olmayanlar</h2>
                <span className="chip gold">{velisiz.length}</span>
              </div>
              <p className="m">Mesajı kopyalayıp velisine WhatsApp’tan sen gönderebilirsin.</p>
              {velisiz.map((o) => (
                <div key={o.id} className="kv">
                  <span className="qz-ad">
                    <KisiSimge ad={o.ad} boyut={34} />
                    {o.ad}
                  </span>
                  <Dugme onClick={() => kopyala(o)} aria-label={`${o.ad}: WhatsApp mesajını kopyala`}>Kopyala</Dugme>
                </div>
              ))}
            </Kart>
          )}
          {d.ortak_not && (
            <Kart baslik="Sınıfa ortak not">
              <p className="qz-balon">{d.ortak_not}</p>
            </Kart>
          )}
        </div>
      </div>
    </>
  )
}

const Dyb = ({ dogru, yanlis, bos }: { dogru: number; yanlis: number; bos: number }) => (
  <span className="mono qz-dyb" role="text" aria-label={`${dogru} doğru, ${yanlis} yanlış, ${bos} boş`}>
    <span className="d">{dogru}D</span> <span className="y">{yanlis}Y</span> <span>{bos}B</span>
  </span>
)
const Cubuk = ({ yuzde }: { yuzde: number }) => (
  <span className="qz-cubuk" aria-hidden="true">
    <i style={{ width: `${yuzde}%` }} />
  </span>
)

// ---------------------------------------------------------------- Veli / öğrenci
function Aile({ veli, secili }: { veli: boolean; secili: string | null }) {
  const { profile, activeStudent, switchStudent } = useAuth()
  const students = useStudents()
  const list = students.data ?? []
  const s = veli ? (list.find((x) => x.id === activeStudent?.id) ?? list[0]) : list.find((x) => x.id === profile?.student_id)
  const q = useQuizAile(s?.id)
  if (!s) return students.isLoading ? <Yukleniyor /> : <div className="empty">Bağlı öğrenci bulunamadı.</div>
  const l = q.data ?? []
  const one = l.find((x) => x.id === secili) ?? l[0]
  const digerleri = l.filter((x) => x !== one)
  const dersler = [...new Set([one?.ders, ...l.map((x) => x.ders)])].filter((d): d is string => !!d && gelisim(l, d).length > 1)
  return (
    <div className="qz qz-aile">
      <SayfaBasligi baslik="Quiz sonuçları" alt={`${s.full_name} · ${s.class_name}`} />
      {veli && list.length > 1 && (
        <Seg label="Çocuk" value={s.id} onChange={switchStudent} options={list.map((x) => [x.id, x.full_name.split(' ')[0]!] as const)} style={{ alignSelf: 'flex-start' }} />
      )}
      {q.isLoading ? (
        <Yukleniyor />
      ) : q.error ? (
        <p role="alert" className="err">{veli ? 'Quiz sonuçları yüklenemedi. Tekrar deneyin.' : 'Quiz sonuçları yüklenemedi. Tekrar dene.'}</p>
      ) : !one ? (
        <BosDurum ikon="task">{veli ? 'Henüz quiz sonucu yok. Öğretmen sonuç gönderdiğinde burada görürsünüz.' : 'Henüz quiz sonucun yok. Öğretmenin sonuç gönderdiğinde burada görürsün.'}</BosDurum>
      ) : (
        <div className="qz-aile-iki">
          <div className="stack">
            <section className="qz-ust a" data-testid="quiz-son">
              <div className="kv">
                <Rozet>{one.ders}</Rozet>
                <span className="qz-soluk">{trD(one.tarih)}</span>
              </div>
              <div className="qz-ort">
                {!one.girmedi && (
                  <Halka oran={one.dogru! / one.soru} cap={100} kalin={10}>
                    <b aria-hidden="true">{one.dogru}</b>
                    <span aria-hidden="true">{one.soru} soruda</span>
                  </Halka>
                )}
                <div>
                  <h2>{one.konu}</h2>
                  <p className="qz-soluk">{one.girmedi ? `Bu quize katılmadı${veli ? '' : 'n'}.` : (oncekineGore(l, one) ?? `${one.soru} soru`)}</p>
                </div>
              </div>
              {!one.girmedi && (
                <div className="qz-kutucuklar uclu">
                  <Kutucuk sayi={one.dogru}>doğru</Kutucuk>
                  <Kutucuk sayi={one.yanlis}>yanlış</Kutucuk>
                  <Kutucuk sayi={one.bos}>boş</Kutucuk>
                </div>
              )}
            </section>
            {(one.ortak_not || one.not) && (
              <Kart>
                <Notlar x={one} balon />
              </Kart>
            )}
          </div>
          <div className="stack">
            {dersler.map((d) => (
              <Gelisim key={d} ders={d} adimlar={gelisim(l, d)} veli={veli} />
            ))}
            {digerleri.length > 0 && (
              <section className="card kart" aria-labelledby="qz-diger">
                <h2 className="sec" id="qz-diger">Diğer quizler</h2>
                <ul className="qz-diger">
                  {digerleri.map((x) => (
                    <li key={x.id} data-testid="quiz-onceki">
                      <Halka oran={x.girmedi ? 0 : x.dogru! / x.soru} cap={48} kalin={5}>
                        <b aria-hidden="true">{x.girmedi ? '–' : x.dogru}</b>
                      </Halka>
                      <div className="qz-ozet-orta">
                        <b>{x.konu}</b>
                        <span className="m">{x.ders} · {trD(x.tarih)} · {x.soru} soru</span>
                      </div>
                      {x.girmedi ? <span className="m">Katılmadı{veli ? '' : 'n'}</span> : <Dyb dogru={x.dogru!} yanlis={x.yanlis!} bos={x.bos!} />}
                      <Notlar x={x} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Yalnız öğrencinin kendi quizleri: doğru oranı, eskiden yeniye */
function Gelisim({ ders, adimlar, veli }: { ders: string; adimlar: GelisimAdimi[]; veli: boolean }) {
  const n = adimlar.length
  const nokta = adimlar.map((g, i) => ({ g, x: 9 + (82 * i) / (n - 1), y: 100 - g.yuzde }))
  const yol = nokta.map((p) => `${p.x},${p.y}`).join(' ')
  const yon = adimlar[n - 1]!.yon
  return (
    <Kart data-testid="quiz-gelisim">
      <div className="kv">
        <h2 className="sec">{ders} · {veli ? 'kendi gelişimi' : 'kendi gelişimin'}</h2>
        {yon === 'yukselis' && <span className="chip up">↑ yükseldi</span>}
        {yon === 'dusus' && <span className="chip dusus">↓ düştü</span>}
      </div>
      <div className="qz-grafik" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {[0, 50, 100].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} className={y === 100 ? 'taban' : ''} />)}
          <polygon points={`9,100 ${yol} 91,100`} />
          <polyline points={yol} />
        </svg>
        {nokta.map((p) => (
          <span key={p.g.id} style={{ left: `${p.x}%`, '--y': `${p.y}%` } as CSSProperties}>
            <b>{p.g.dogru}/{p.g.soru}</b>
            <i />
            <small>{trD(p.g.tarih)}</small>
          </span>
        ))}
      </div>
      <ul className="sr-only">
        {adimlar.map((g) => (
          <li key={g.id}>{trD(g.tarih)}: {g.dogru} / {g.soru} doğru</li>
        ))}
      </ul>
    </Kart>
  )
}

function Notlar({ x, balon }: { x: AileQuiz; balon?: boolean }) {
  const n = [x.ortak_not, x.not].filter(Boolean)
  if (!n.length) return null
  return (
    <p className={`qz-notu${balon ? ' qz-balon' : ''}`}>
      <b>Öğretmenin notu:</b> {n.join(' ')}
    </p>
  )
}
