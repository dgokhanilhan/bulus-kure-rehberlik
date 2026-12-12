// Etüt → Rapor / Analiz: bir Cumartesi'nin etüt günü raporu (ortaokul ve lise ayrı). Görsel (PNG) ve PDF olarak iner.
// Hesap: lib/etutRapor.ts (saf). Veri yalnız okunur; hiçbir şey yazılmaz.
import { useEffect, useMemo, useState } from 'react'
import { useStudents } from '@/lib/data'
import { useSchoolInfo } from '@/lib/files'
import { useAyar } from '@/lib/ayarlar'
import { todayISO, trDW } from '@/lib/format'
import { KURUM } from '@/lib/kurum'
import { KADEME_TR, type Kademe } from '@/lib/etut'
import { useEtutGunler, useEtutHucreler, useEtutTalepler } from '@/lib/etutData'
import { etutRaporu, TUR_ACIKLAMA, TUR_AD, yuzde, type Rapor } from '@/lib/etutRapor'
import { Seg } from '@/components/Indicator'
import { Icon } from '@/components/Icon'
import { useToast } from '@/components/Toast'
import './EtutRaporu.css'

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

const kademeDuzeyi = (k: Kademe, grade: number | null | undefined) => (grade == null ? false : k === 'lise' ? grade >= 9 : grade >= 5 && grade <= 8)

function Bar({ deger, etiket }: { deger: number | null; etiket?: string }) {
  return (
    <span className="er-bar" role="img" aria-label={etiket ?? `Katılım ${yuzde(deger)}`}>
      <span className="er-bar-ic" style={{ width: `${Math.round((deger ?? 0) * 100)}%` }} />
    </span>
  )
}

export function EtutRaporu() {
  const today = todayISO()
  const gunler = useEtutGunler()
  const students = useStudents()
  const talepler = useEtutTalepler()
  const school = useSchoolInfo()
  const ayar = useAyar()
  const toast = useToast()
  const [kademe, setKademe] = useState<Kademe>('ortaokul')
  const [tarih, setTarih] = useState<string | null>(null)
  const [mesgul, setMesgul] = useState<'png' | 'pdf' | null>(null)

  const kademeGunleri = useMemo(() => (gunler.data ?? []).filter((g) => g.kademe === kademe).sort((a, b) => b.tarih.localeCompare(a.tarih)), [gunler.data, kademe])
  // Varsayılan: bugün ya da en yakın geçmiş etüt günü (yoksa en yakın gelecek)
  useEffect(() => {
    if (!kademeGunleri.length) return
    if (tarih && kademeGunleri.some((g) => g.tarih === tarih)) return
    setTarih((kademeGunleri.find((g) => g.tarih <= today) ?? kademeGunleri.at(-1)!).tarih)
  }, [kademeGunleri, tarih, today])
  const gun = kademeGunleri.find((g) => g.tarih === tarih) ?? null
  const hucreler = useEtutHucreler(gun?.id)

  const rapor: Rapor | null = useMemo(() => {
    if (!gun || !hucreler.data) return null
    return etutRaporu({
      tarih: gun.tarih,
      kademe,
      saatler: gun.saatler,
      hucreler: hucreler.data,
      ogrenciler: (students.data ?? []).filter((s) => kademeDuzeyi(kademe, s.grade)).map((s) => ({ id: s.id, full_name: s.full_name, class_name: s.class_name ?? '', grade: s.grade })),
      bekleyenTalep: (talepler.data ?? []).filter((t) => t.durum === 'bekliyor').length,
    })
  }, [gun, hucreler.data, students.data, talepler.data, kademe])
  const gunTalepleri = useMemo(() => (talepler.data ?? []).filter((t) => t.plan_tarih === tarih || t.istenen_tarih === tarih), [talepler.data, tarih])

  async function indir(tur: 'png' | 'pdf') {
    if (!rapor || !gun) return
    setMesgul(tur)
    try {
      const m = await import('@/lib/etutRaporCikti')
      const bilgi = { okul: school.data?.name ?? KURUM.ad, logo: ayar.bool('rapor.logo'), yayinda: gun.durum === 'yayinda' }
      const blob = tur === 'png' ? await m.raporPng(rapor, bilgi) : await m.raporPdf(rapor, bilgi)
      saveBlob(blob, `Etut-Raporu_${KADEME_TR[kademe]}_${gun.tarih}.${tur}`)
    } catch (e) {
      toast(`İndirilemedi: ${(e as Error).message}`, 'warn')
    } finally {
      setMesgul(null)
    }
  }

  const o = rapor?.ozet
  return (
    <div className="er" data-testid="etut-raporu">
      <section className="card et-card" aria-label="Rapor seçimi">
        <h2 className="sec">
          <Icon name="rapor" size={18} /> Etüt raporu
        </h2>
        <p className="m er-not">Seçilen Cumartesi'nin etüt günü: kim hangi etüde yazıldı, kim geldi, hangi eksikler işlendi. Yoklaması alınmayan kayıt katılıma girmez.</p>
        <div className="et-bar">
          <Seg
            value={kademe}
            options={[
              ['ortaokul', 'Ortaokul'],
              ['lise', 'Lise'],
            ]}
            onChange={(k) => setKademe(k)}
            label="Kademe"
          />
          <label className="field">
            Cumartesi
            <select value={tarih ?? ''} onChange={(e) => setTarih(e.target.value)} disabled={!kademeGunleri.length}>
              {kademeGunleri.map((g) => (
                <option key={g.id} value={g.tarih}>
                  {trDW(g.tarih)}
                  {g.durum === 'taslak' ? ' · taslak' : ''}
                </option>
              ))}
            </select>
          </label>
          <span className="er-sag">
            <button className="btn sm" onClick={() => indir('png')} disabled={!rapor || !!mesgul} data-testid="rapor-png">
              <Icon name="image" size={15} /> {mesgul === 'png' ? 'Hazırlanıyor…' : 'Görsel indir'}
            </button>
            <button className="btn sm pri" onClick={() => indir('pdf')} disabled={!rapor || !!mesgul} data-testid="rapor-pdf">
              <Icon name="doc" size={15} /> {mesgul === 'pdf' ? 'Hazırlanıyor…' : 'PDF indir'}
            </button>
          </span>
        </div>
      </section>

      {gunler.isLoading || hucreler.isLoading || students.isLoading ? (
        <p className="m">
          <span className="spinner" aria-hidden="true" /> Yükleniyor…
        </p>
      ) : !gun ? (
        <section className="card et-card">
          <p className="m">{KADEME_TR[kademe]} için henüz etüt programı yok.</p>
        </section>
      ) : !rapor || !o ? null : (
        <>
          {gun.durum === 'taslak' && (
            <p className="er-uyari" role="status">
              <Icon name="warn" size={16} /> Bu günün programı henüz yayınlanmadı (taslak).
            </p>
          )}
          <section className="er-kpi" aria-label="Özet">
            <div className="er-k">
              <b>{o.etut}</b>
              <span>etüt</span>
              <small>{o.ogretmen} öğretmen</small>
            </div>
            <div className="er-k">
              <b>{o.ogrenci}</b>
              <span>öğrenci yazıldı</span>
              <small>{o.yazilan} etüt kaydı</small>
            </div>
            <div className="er-k vurgu">
              <b>{yuzde(o.katilim)}</b>
              <span>katılım</span>
              <small>
                {o.geldi} geldi · {o.gelmedi} gelmedi{o.yoklamaYok ? ` · ${o.yoklamaYok} yoklama yok` : ''}
              </small>
            </div>
            <div className="er-k">
              <b>{o.gelenOgrenci}</b>
              <span>öğrenci en az bir etüde geldi</span>
              <small>{o.hicGelmeyen} öğrenci hiçbirine gelmedi</small>
            </div>
            <div className="er-k">
              <b>{o.yazilmayan}</b>
              <span>öğrenciye etüt yazılmadı</span>
              <small>{KADEME_TR[kademe]} genelinde</small>
            </div>
          </section>

          {rapor.yoklamasiz.length > 0 && (
            <p className="er-uyari" role="status" data-testid="rapor-yoklamasiz">
              <Icon name="warn" size={16} /> Yoklaması alınmamış {rapor.yoklamasiz.length} etüt: {rapor.yoklamasiz.join(', ')}
            </p>
          )}

          <div className="er-iki">
            <section className="card et-card" aria-label="Etüt türleri">
              <h3 className="er-h">Etüt türleri</h3>
              <ul className="er-tur">
                {rapor.turler.map((t) => (
                  <li key={t.tur} className={`er-t-${t.tur}`}>
                    <div>
                      <b>{TUR_AD[t.tur]}</b>
                      <small>{TUR_ACIKLAMA[t.tur]}</small>
                    </div>
                    <span className="er-sayi">
                      {t.etut} etüt · {t.ogrenci} öğrenci
                    </span>
                    <span className="er-katilim">
                      <Bar deger={katilim(t)} /> {yuzde(katilim(t))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card et-card" aria-label="Sınıf düzeyleri">
              <h3 className="er-h">Sınıf düzeyleri</h3>
              <table className="er-tablo">
                <thead>
                  <tr>
                    <th>Sınıf</th>
                    <th>Etüt alan</th>
                    <th>Geldi / gelmedi</th>
                    <th>Katılım</th>
                  </tr>
                </thead>
                <tbody>
                  {rapor.duzeyler.map((d) => (
                    <tr key={d.duzey}>
                      <td>{d.duzey}. sınıf</td>
                      <td>
                        {d.ogrenci} / {d.toplam}
                      </td>
                      <td>
                        {d.geldi} / {d.gelmedi}
                        {d.yoklamaYok ? <small> · {d.yoklamaYok} yoklama yok</small> : null}
                      </td>
                      <td className="er-katilim">
                        <Bar deger={d.katilim} /> {yuzde(d.katilim)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {rapor.uniteler.length > 0 && (
            <section className="card et-card" aria-label="İşlenen üniteler">
              <h3 className="er-h">Deneme eksiklerinden işlenen üniteler</h3>
              <p className="m er-not">Bu etütlere yazılan öğrenciler için ünite kapandı; gelip gelmediğine bakılmaz. Sonraki Akıllı Etüt önerisine girmez, yeni denemede yeni yanlış olursa yeniden çıkar.</p>
              <table className="er-tablo" data-testid="rapor-uniteler">
                <thead>
                  <tr>
                    <th>Sınıf</th>
                    <th>Ünite</th>
                    <th>Öğretmen</th>
                    <th>Yazılan</th>
                    <th>Geldi / gelmedi</th>
                  </tr>
                </thead>
                <tbody>
                  {rapor.uniteler.map((u, i) => (
                    <tr key={i}>
                      <td>{u.duzey ? `${u.duzey}.` : '—'}</td>
                      <td>
                        <b>{u.unite}</b>
                      </td>
                      <td>{u.ogretmen}</td>
                      <td>{u.yazilan}</td>
                      <td>
                        {u.geldi} / {u.gelmedi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="card et-card" aria-label="Öğretmenler">
            <h3 className="er-h">Öğretmenler</h3>
            <table className="er-tablo">
              <thead>
                <tr>
                  <th>Öğretmen</th>
                  <th>Etüt</th>
                  <th>Yazılan</th>
                  <th>Geldi / gelmedi</th>
                  <th>Katılım</th>
                </tr>
              </thead>
              <tbody>
                {rapor.ogretmenler.map((t) => (
                  <tr key={t.ad}>
                    <td>{t.ad}</td>
                    <td>{t.etut}</td>
                    <td>{t.yazilan}</td>
                    <td>
                      {t.geldi} / {t.gelmedi}
                      {t.yoklamaYok ? <small> · {t.yoklamaYok} yoklama yok</small> : null}
                    </td>
                    <td className="er-katilim">
                      <Bar deger={t.katilim} /> {yuzde(t.katilim)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rapor.mesgul.length > 0 && (
              <p className="m er-not">
                <b>Etüt dışı:</b> {rapor.mesgul.map((m) => `${m.ogretmen} (${m.not}, ${m.dersler.join('-')}. ders)`).join(' · ')}
              </p>
            )}
          </section>

          <details className="card et-card er-detay" open>
            <summary className="er-h">Saat saat etütler ({rapor.etutler.length})</summary>
            <table className="er-tablo" data-testid="rapor-etutler">
              <thead>
                <tr>
                  <th>Saat</th>
                  <th>Öğretmen</th>
                  <th>Konu</th>
                  <th>Tür</th>
                  <th>Salon</th>
                  <th>Geldi / yazılan</th>
                </tr>
              </thead>
              <tbody>
                {rapor.etutler.map((e) => (
                  <tr key={e.id}>
                    <td className="er-nw">
                      {e.ders}. ders <small>{e.saat}</small>
                    </td>
                    <td>{e.ogretmen}</td>
                    <td>{e.konu}</td>
                    <td>
                      <span className={`chip er-c-${e.tur}`}>{TUR_AD[e.tur].replace(/ \(.*\)$/, '')}</span>
                    </td>
                    <td>{e.salon || '—'}</td>
                    <td className="er-nw">
                      {e.geldi} / {e.yazilan}
                      {e.gelmedi ? <small> · {e.gelmedi} gelmedi</small> : null}
                      {e.yoklamaYok ? <small> · {e.yoklamaYok} yoklama yok</small> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>

          <details className="card et-card er-detay" open={rapor.gelmeyenler.length <= 25}>
            <summary className="er-h">Gelmeyen öğrenciler ({rapor.gelmeyenler.length})</summary>
            {rapor.gelmeyenler.length ? (
              <table className="er-tablo" data-testid="rapor-gelmeyenler">
                <thead>
                  <tr>
                    <th>Öğrenci</th>
                    <th>Sınıf</th>
                    <th>Gelmediği</th>
                    <th>Kaçırdığı konular</th>
                  </tr>
                </thead>
                <tbody>
                  {rapor.gelmeyenler.map((g, i) => (
                    <tr key={i}>
                      <td>
                        {g.ad}
                        {g.kacirilan === g.toplam && <span className="chip n er-hic">hiç gelmedi</span>}
                      </td>
                      <td>{g.sinif}</td>
                      <td>
                        {g.kacirilan} / {g.toplam}
                      </td>
                      <td>{g.konular.join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="m">Yoklaması alınan etütlerin hepsine gelindi.</p>
            )}
          </details>

          <details className="card et-card er-detay">
            <summary className="er-h">Etüt yazılmayan öğrenciler ({rapor.yazilmayanlar.length})</summary>
            <ul className="er-adlar">
              {rapor.yazilmayanlar.map((y, i) => (
                <li key={i}>
                  {y.ad} <small>{y.sinif}</small>
                </li>
              ))}
            </ul>
          </details>

          {(gunTalepleri.length > 0 || o.bekleyenTalep > 0) && (
            <section className="card et-card" aria-label="Etüt talepleri">
              <h3 className="er-h">Etüt talepleri</h3>
              {o.bekleyenTalep > 0 && <p className="m">Karar bekleyen {o.bekleyenTalep} talep var.</p>}
              <ul className="er-talep">
                {gunTalepleri.map((t) => (
                  <li key={t.id}>
                    <b>{t.konu}</b> · {t.teacher_name} · {t.ogrenciler.length} öğrenci ·{' '}
                    <span className="chip n">{{ bekliyor: 'bekliyor', planlandi: 'programa alındı', reddedildi: 'reddedildi', iptal: 'iptal' }[t.durum]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

const katilim = (s: { geldi: number; gelmedi: number }) => (s.geldi + s.gelmedi ? s.geldi / (s.geldi + s.gelmedi) : null)
