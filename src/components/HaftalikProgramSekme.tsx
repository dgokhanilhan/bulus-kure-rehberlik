// Öğrenci dosyası → Takip → Haftalık program (yalnız rehberlik ve yönetim; RLS 0141). Branş öğretmeninde bu sekme yoktur.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Confirm } from './Confirm'
import { HaftaTablosu, IsFormu, ProgramPdfDugme } from './HaftalikProgramParca'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { useToast } from './Toast'
import { EylemMenusu } from './ui'
import { VeriDurumu } from './VeriDurumu'
import { DERSLER, dersSatirlari, guncelProgram, haftaAdi, haftaOku, ozetle, tasinacaklar, type HaftalikProgram, type OkunanHafta, type OkunanIs, type ProgramIsi, type YeniIs } from '@/lib/haftalikProgram'
import {
  isEkle, isGuncelle, isSil, kalaniTasi, programKaydet, programNotu, programSil, programYayinla, rehberNotu, useHaftalikIslem, useHaftalikProgramlar,
} from '@/lib/haftalikProgramData'
import { addDays, isoDow, todayISO, trD, trDW } from '@/lib/format'

type Pencere = { t: 'aktar' } | { t: 'bos' } | { t: 'kopya' } | { t: 'sil' } | { t: 'geri' } | { t: 'is'; is?: ProgramIsi; gun?: string; ders?: string } | { t: 'not'; tur: 'hafta' | 'rehber' }

export function HaftalikProgramSekme({ sid, ad }: { sid: string; ad: string }) {
  const q = useHaftalikProgramlar(sid)
  const islem = useHaftalikIslem()
  const toast = useToast()
  const [sp, setSp] = useSearchParams()
  const [pencere, setPencere] = useState<Pencere | null>(null)
  const kapat = () => setPencere(null)
  const l = q.data ?? []
  const p = l.find((x) => x.baslangic === sp.get('hafta')) ?? guncelProgram(l)
  const git = (baslangic: string) => setSp({ sekme: 'haftalik', hafta: baslangic }, { replace: true })
  const yap = (f: () => Promise<unknown>, mesaj?: string) =>
    islem.mutate(f, { onSuccess: () => mesaj && toast(mesaj), onError: (e) => toast((e as Error).message, 'warn') })

  if (q.isLoading || q.isError) return <VeriDurumu sorgular={[q]} />

  const acilan = (() => {
    if (!pencere) return null
    if (pencere.t === 'aktar') return <AktarPenceresi sid={sid} ad={ad} var={l} onClose={kapat} onBitti={git} />
    if (pencere.t === 'bos') return <TarihPenceresi baslik="Boş program başlat" dugme="Başlat" ilk={p ? addDays(p.baslangic, p.gun_sayisi) : todayISO()} gunSayisi={p?.gun_sayisi ?? 7} var={l} onClose={kapat}
      onKaydet={async (baslangic, gun_sayisi) => { await islem.mutateAsync(() => programKaydet({ sid, baslangic, gun_sayisi, aciklama: null, isler: [] })); git(baslangic) }} />
    if (!p) return null
    if (pencere.t === 'kopya') return <TarihPenceresi baslik="Haftayı kopyala" dugme="Kopyala" aciklama={`${haftaAdi(p)} haftasının ${p.isler.length} işi yeni haftaya taslak olarak kopyalanır. Öğrencinin işaretleri kopyalanmaz.`}
      ilk={addDays(p.baslangic, p.gun_sayisi)} gunSayisi={p.gun_sayisi} gunSabit var={l} onClose={kapat}
      onKaydet={async (baslangic) => {
        const fark = Math.round((Date.parse(baslangic) - Date.parse(p.baslangic)) / 86400_000)
        const isler = p.isler.map(({ gun, ders, konu, kaynak, aciklama }) => ({ gun: addDays(gun, fark), ders, konu, kaynak, aciklama }))
        await islem.mutateAsync(() => programKaydet({ sid, baslangic, gun_sayisi: p.gun_sayisi, aciklama: p.aciklama, isler }))
        git(baslangic)
        toast('Hafta kopyalandı. Yayınlayana kadar aile görmez.')
      }} />
    if (pencere.t === 'sil') return (
      <Confirm title="Haftayı sil" action="Haftayı sil" warn onClose={kapat} onConfirm={async () => { try { await islem.mutateAsync(() => programSil(p.id)); setSp({ sekme: 'haftalik' }, { replace: true }); return null } catch (e) { return (e as Error).message } }}>
        <p>{haftaAdi(p)} haftasının {p.isler.length} işi ve öğrencinin bu haftadaki işaretleri silinir. Bu işlem geri alınamaz.</p>
      </Confirm>
    )
    if (pencere.t === 'geri') return (
      <Confirm title="Yayından geri çek" action="Geri çek" onClose={kapat} onConfirm={async () => { try { await islem.mutateAsync(() => programYayinla(p.id, false)); return null } catch (e) { return (e as Error).message } }}>
        <p>Öğrenci ve veli bu haftayı yeniden yayınlayana kadar göremez. İşaretler silinmez.</p>
      </Confirm>
    )
    if (pencere.t === 'not') return <NotPenceresi tur={pencere.tur} ilk={(pencere.tur === 'hafta' ? p.aciklama : p.rehber_notu?.metin) ?? ''} onClose={kapat}
      onKaydet={(m) => islem.mutateAsync(() => (pencere.tur === 'hafta' ? programNotu(p.id, m) : rehberNotu(p.id, m)))} />
    const is = pencere.is
    return <IsFormu hafta={p} is={is} gun={pencere.gun} ders={pencere.ders} onClose={kapat}
      onSil={is && (async () => void (await islem.mutateAsync(() => isSil(is.id))))}
      onKaydet={async (yeni) => {
        const sira = Math.max(0, ...p.isler.map((x) => x.sira)) + 1
        await islem.mutateAsync(() => (is ? isGuncelle(is.id, yeni[0]!) : isEkle(p.id, yeni.map((x, i) => ({ ...x, sira: sira + i })))))
      }} />
  })()

  if (!p)
    return (
      <>
        <section className="card hp-not a" style={{ ['--d' as string]: 4 }}>
          <h2 className="sec">Henüz haftalık program yok</h2>
          <p className="m">Excel’de hazırladığın programı aktarabilir ya da burada sıfırdan oluşturabilirsin. Yayınlayana kadar öğrenci ve veli görmez.</p>
          <div className="btns">
            <button type="button" className="btn pri" style={{ minHeight: 44 }} onClick={() => setPencere({ t: 'aktar' })}><Icon name="up" size={18} /> Excel’den aktar</button>
            <button type="button" className="btn" style={{ minHeight: 44 }} onClick={() => setPencere({ t: 'bos' })}><Icon name="plus" size={18} /> Boş program başlat</button>
          </div>
        </section>
        {acilan}
      </>
    )

  const sirali = [...l].reverse()
  const i = sirali.indexOf(p)
  const o = ozetle(p.isler)
  const kalan = tasinacaklar(p.isler)
  const yayinda = p.durum === 'yayinda'
  return (
    <>
      <div className="kv hp-hafta a" style={{ ['--d' as string]: 4 }}>
        <div className="btns">
          <button type="button" className="btn hp-ok" aria-label="Önceki hafta" disabled={i <= 0} onClick={() => git(sirali[i - 1]!.baslangic)}><Icon name="back" size={18} /></button>
          <div>
            <h2 className="sec">{haftaAdi(p)}</h2>
            <span className="m" style={{ fontSize: 13 }}>{p.isler.length} iş · {p.gun_sayisi} gün</span>
          </div>
          <button type="button" className="btn hp-ok" aria-label="Sonraki hafta" disabled={i >= sirali.length - 1} onClick={() => git(sirali[i + 1]!.baslangic)}><Icon name="right" size={18} /></button>
          {yayinda ? <span className="chip up"><Icon name="check" size={12} stroke={3} /> Yayında</span> : <span className="chip gold">Taslak · aile görmüyor</span>}
        </div>
        <div className="btns">
          <button type="button" className="btn" onClick={() => setPencere({ t: 'aktar' })}><Icon name="up" size={18} /> Excel’den aktar</button>
          <ProgramPdfDugme p={p} ad={ad} />
          <button type="button" className="btn" disabled={!p.isler.length} onClick={() => setPencere({ t: 'kopya' })}><Icon name="repeat" size={18} /> Haftayı kopyala</button>
          <button type="button" className={`btn${yayinda ? ' pri' : ''}`} onClick={() => setPencere({ t: 'is' })}><Icon name="plus" size={18} /> İş ekle</button>
          {!yayinda && (
            <button type="button" className="btn pri" disabled={!p.isler.length || islem.isPending} onClick={() => yap(() => programYayinla(p.id, true), 'Yayınlandı. Öğrenci ve veli artık görüyor.')}>
              <Icon name="check" size={18} /> Yayınla
            </button>
          )}
          <EylemMenusu etiket="Program işlemleri" ogeler={[
            { etiket: 'Boş program başlat', ikon: 'plus', onClick: () => setPencere({ t: 'bos' }) },
            { etiket: 'Yayından geri çek', ikon: 'lock', gizli: !yayinda, onClick: () => setPencere({ t: 'geri' }) },
            { etiket: 'Haftayı sil', ikon: 'trash', tehlikeli: true, onClick: () => setPencere({ t: 'sil' }) },
          ]} />
        </div>
      </div>
      {yayinda && o.toplam > 0 && (
        <div className="hp-ozet card a" data-testid="hp-ozet" style={{ ['--d' as string]: 4 }}>
          <div>
            <div className="kv">
              <b>{o.toplam} işin {o.yapti} tanesi tamam</b>
              <span className="m">{[o.yarim && `${o.yarim} yarım`, o.yapamadi && `${o.yapamadi} kaldı`, o.soru && `${o.soru} soru`].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="hdm-cubuk"><i style={{ width: `${(o.yapti / o.toplam) * 100}%` }} /></div>
          </div>
          {kalan.length > 0 && (
            <button type="button" className="btn soft" disabled={islem.isPending} title="Yarım kalan, yapılamayan ve günü geçen işler sonraki haftaya eklenir"
              onClick={() => yap(async () => { const r = await kalaniTasi(p.id); toast(`${r.adet} iş ${trD(r.baslangic)} haftasına taşındı.`) })}>
              <Icon name="right" size={18} /> Kalanı taşı ({kalan.length})
            </button>
          )}
        </div>
      )}
      {p.isler.length ? (
        <HaftaTablosu hafta={p} isler={p.isler} anahtar={(x) => x.id} onIs={(is) => setPencere({ t: 'is', is })} onEkle={(gun, ders) => setPencere({ t: 'is', gun, ders })} />
      ) : (
        <div className="empty">Bu haftada henüz iş yok. “İş ekle” ile başlayabilirsin.</div>
      )}
      <div className="grid2">
        <section className="card hp-not">
          <span className="label">Haftanın notu</span>
          <p>{p.aciklama ?? <span className="m">Öğrenci ve veli görür. Örnek: bu haftanın kitap hedefi.</span>}</p>
          <button type="button" className="btn ghost sm" style={{ minHeight: 44 }} onClick={() => setPencere({ t: 'not', tur: 'hafta' })}><Icon name="pen" size={16} /> {p.aciklama ? 'Haftanın notunu düzenle' : 'Haftanın notunu yaz'}</button>
        </section>
        <section className="card hp-not">
          <span className="label">Rehber notu</span>
          {p.rehber_notu && <p>{p.rehber_notu.metin}</p>}
          <span className="m" style={{ fontSize: 13 }}>Yalnız rehberlik ve yönetim görür.</span>
          <button type="button" className="btn ghost sm" style={{ minHeight: 44 }} onClick={() => setPencere({ t: 'not', tur: 'rehber' })}><Icon name="pen" size={16} /> {p.rehber_notu ? 'Rehber notunu düzenle' : 'Rehber notu ekle'}</button>
        </section>
      </div>
      {acilan}
    </>
  )
}

function NotPenceresi({ tur, ilk, onKaydet, onClose }: { tur: 'hafta' | 'rehber'; ilk: string; onKaydet: (m: string) => Promise<unknown>; onClose: () => void }) {
  const [m, setM] = useState(ilk)
  const [hata, setHata] = useState<string | null>(null)
  return (
    <Modal title={tur === 'hafta' ? 'Haftanın notu' : 'Rehber notu'} sub={tur === 'hafta' ? 'Öğrenci ve veli görür' : 'Yalnız rehberlik ve yönetim görür'} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Vazgeç</button><button type="button" className="btn pri" onClick={() => onKaydet(m).then(onClose, (e: Error) => setHata(e.message))}>Kaydet</button></>}>
      <label className="field">Not<textarea value={m} maxLength={tur === 'hafta' ? 500 : 1000} onChange={(e) => setM(e.target.value)} /></label>
      {hata && <p className="err" role="alert">{hata}</p>}
    </Modal>
  )
}

function TarihPenceresi({ baslik, dugme, aciklama, ilk, gunSayisi, gunSabit, var: varolan, onKaydet, onClose }: {
  baslik: string; dugme: string; aciklama?: string; ilk: string; gunSayisi: number; gunSabit?: boolean; var: HaftalikProgram[]; onKaydet: (baslangic: string, gun: number) => Promise<void>; onClose: () => void
}) {
  const [tarih, setTarih] = useState(ilk)
  const [gun, setGun] = useState(gunSayisi)
  const [hata, setHata] = useState<string | null>(null)
  const [mesgul, setMesgul] = useState(false)
  const cakisan = varolan.some((x) => x.baslangic === tarih)
  return (
    <Modal title={baslik} width={460} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="btn pri" disabled={!tarih || cakisan || mesgul} onClick={() => { setMesgul(true); onKaydet(tarih, gun).then(onClose, (e: Error) => { setHata(e.message); setMesgul(false) }) }}>{dugme}</button></>}>
      {aciklama && <p className="m">{aciklama}</p>}
      <label className="field">Haftanın ilk günü<input type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></label>
      {tarih && isoDow(tarih) !== 1 && <p className="m" style={{ fontSize: 13 }}>{trDW(tarih)} başlar. Hafta istediğin gün başlayabilir.</p>}
      {!gunSabit && (
        <label className="field">Kaç gün
          <select value={gun} onChange={(e) => setGun(Number(e.target.value))}>{Array.from({ length: 14 }, (_, x) => x + 1).map((x) => <option key={x} value={x}>{x} gün</option>)}</select>
        </label>
      )}
      {cakisan && <p className="hp-uyari">Bu tarihte başlayan bir program zaten var.</p>}
      {hata && <p className="err" role="alert">{hata}</p>}
    </Modal>
  )
}

/** Excel'den aktarma: sayfa seçimi, yazım önerileri, önizleme (iş düzeltilebilir), taslak ya da yayın. */
function AktarPenceresi({ sid, ad, var: varolan, onClose, onBitti }: { sid: string; ad: string; var: HaftalikProgram[]; onClose: () => void; onBitti: (baslangic: string) => void }) {
  const islem = useHaftalikIslem()
  const toast = useToast()
  const [sayfalar, setSayfalar] = useState<{ ad: string; satirlar: unknown[][] }[] | null>(null)
  const [secili, setSecili] = useState(0)
  const [duzelt, setDuzelt] = useState(true)
  const [degisen, setDegisen] = useState<Record<string, YeniIs | null>>({})
  const [acik, setAcik] = useState<OkunanIs | null>(null)
  const [hata, setHata] = useState<string | null>(null)
  const [okunuyor, setOkunuyor] = useState(false)
  const haftalar = useMemo(() => (sayfalar ?? []).map((s) => haftaOku(s.ad, s.satirlar, duzelt)).filter((h): h is OkunanHafta => !!h), [sayfalar, duzelt])
  const h = haftalar[secili]
  const isler = (h?.isler ?? []).flatMap((x) => { const d = degisen[`${secili}:${x.key}`]; return d === null ? [] : [d ? { ...x, ...d } : x] })
  const eski = h && varolan.find((x) => x.baslangic === h.baslangic)
  const isaretli = eski?.isler.filter((x) => x.durum).length ?? 0
  const bos = h ? DERSLER.filter((d) => !isler.some((x) => x.ders === d)) : []

  const oku = async (dosya: File | undefined) => {
    if (!dosya) return
    setHata(null)
    setOkunuyor(true)
    setSayfalar(null)
    try {
      if (!/\.xlsx$/i.test(dosya.name)) throw new Error('Yalnız Excel dosyası (.xlsx) aktarılabilir. Eski biçimdeyse Excel’de “Farklı kaydet” ile .xlsx olarak kaydet.')
      const { default: readXlsx, readSheetNames } = await import('read-excel-file')
      const adlar = await readSheetNames(dosya)
      const l = await Promise.all(adlar.map(async (x) => ({ ad: x, satirlar: (await readXlsx(dosya, { sheet: x })) as unknown[][] })))
      const okunan = l.filter((x) => haftaOku(x.ad, x.satirlar, true)?.isler.length)
      if (!okunan.length) throw new Error('Bu dosyada haftalık program bulunamadı. Gün başlıkları “30 Aralık Çarşamba” gibi, ders adları gün sütunlarının solunda olmalı.')
      setSayfalar(okunan)
      setDegisen({})
      setSecili(okunan.length - 1)
    } catch (e) {
      setHata((e as Error).message)
    } finally {
      setOkunuyor(false)
    }
  }
  const kaydet = (yayinla: boolean) => {
    if (!h) return
    setHata(null)
    islem.mutate(
      () => programKaydet({ sid, baslangic: h.baslangic, gun_sayisi: h.gun_sayisi, aciklama: h.aciklama, isler: isler.map(({ gun, ders, konu, kaynak, aciklama }) => ({ gun, ders, konu, kaynak, aciklama })), degistir: !!eski, yayinla }),
      { onSuccess: () => { toast(yayinla ? 'Yayınlandı. Öğrenci ve veli artık görüyor.' : 'Taslak kaydedildi.'); onBitti(h.baslangic); onClose() }, onError: (e) => setHata((e as Error).message) },
    )
  }
  return (
    <Modal title="Excel’den aktar" sub={`${ad} · haftalık program`} width={h ? 1120 : 560} odakPencere onClose={onClose}
      footer={h && <>
        <span className="m" style={{ marginRight: 'auto', fontSize: 13 }}>Yayınlayana kadar öğrenci ve veli görmez.</span>
        <button type="button" className="btn" disabled={islem.isPending || !isler.length} onClick={() => kaydet(false)}>Taslak olarak kaydet</button>
        <button type="button" className="btn pri" disabled={islem.isPending || !isler.length} onClick={() => kaydet(true)}><Icon name="check" size={18} /> Kontrol ettim, yayınla</button>
      </>}>
      {!h && (
        <label className="field">Excel dosyası
          <input type="file" accept=".xlsx" style={{ paddingTop: 10 }} disabled={okunuyor} onChange={(e) => void oku(e.target.files?.[0])} />
          <span className="m" style={{ fontWeight: 400 }}>{okunuyor ? 'Okunuyor…' : 'Dosyada birden çok hafta varsa hepsini bulur, sen birini seçersin.'}</span>
        </label>
      )}
      {h && (
        <>
          <div>
            <span className="label">Dosyada {haftalar.length} hafta bulundu</span>
            <div className="hp-sec" role="group" aria-label="Hafta" style={{ marginTop: 8 }}>
              {haftalar.map((x, n) => <button type="button" key={n} aria-pressed={n === secili} onClick={() => setSecili(n)}>{n === secili && <Icon name="check" size={16} stroke={2.6} />}{haftaAdi(x)}</button>)}
            </div>
          </div>
          {eski && <p className="hp-uyari">Bu haftanın programı zaten var. Kaydedersen işleri bu dosyadakilerle değişir{isaretli ? `, öğrencinin ${isaretli} işareti silinir` : ''}.</p>}
          {h.duzeltmeler.length > 0 && (
            <div className="hp-duzelt">
              <b><Icon name="pen" size={16} /> {h.duzeltmeler.length} yazım düzeltmesi önerildi</b>
              <ul>{h.duzeltmeler.map(([a, b]) => <li key={a}><s>{a}</s> → <b>{b}</b></li>)}</ul>
              <div className="hp-sec" role="group" aria-label="Yazım düzeltmeleri">
                <button type="button" aria-pressed={duzelt} onClick={() => setDuzelt(true)}>Hepsini uygula</button>
                <button type="button" aria-pressed={!duzelt} onClick={() => setDuzelt(false)}>Olduğu gibi bırak</button>
              </div>
            </div>
          )}
          {h.uyarilar.map((u) => <p key={u} className="hp-uyari">{u}</p>)}
          <HaftaTablosu hafta={h} isler={isler} anahtar={(x) => x.key} onIs={setAcik} />
          {h.aciklama && <p className="m" style={{ fontSize: 13 }}>Haftanın notu: {h.aciklama}</p>}
          <p className="m" style={{ fontSize: 13 }}>{isler.length} iş, {dersSatirlari(isler).length} ders. {bos.length ? `Bu hafta boş: ${bos.join(', ')}. ` : ''}Bir işi değiştirmek için üstüne dokun.</p>
        </>
      )}
      {hata && <p className="err" role="alert">{hata}</p>}
      {acik && h && (
        <IsFormu hafta={h} is={acik} onClose={() => setAcik(null)} onSil={() => setDegisen((d) => ({ ...d, [`${secili}:${acik.key}`]: null }))}
          onKaydet={(l) => setDegisen((d) => ({ ...d, [`${secili}:${acik.key}`]: l[0]! }))} />
      )}
    </Modal>
  )
}
