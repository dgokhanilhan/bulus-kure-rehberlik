// Denemeler → "Yüzdelikleri PDF'ten tamamla": yüklü denemelerin sonuç PDF'lerinden Türkiye / il yüzdelik dilimi eklenir.
// PDF tarayıcıda okunur; önizlemeden sonra kaydedilir. Puan, net ve cevaplar değişmez; puanı tutmayan satır kaydedilmez.
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRefresh } from '@/lib/data'
import { fmt } from '@/lib/analiz'
import { KURUM } from '@/lib/kurum'
import { ilkYuzde, type EslesmeDurumu } from '@/lib/yuzdelik'
import { dereceKaydet, dosyaOnizle, sonucKayitlari, type DosyaOnizleme } from '@/lib/yuzdelikData'
import { useToast } from './Toast'

const DURUM: Record<EslesmeDurumu, string> = {
  tamam: 'Hazır',
  puan_farkli: 'Puan farklı, kaydedilmez',
  bulunamadi: 'Öğrenci bulunamadı',
  yuzdelik_yok: 'Belgede yüzdelik yok',
}

export function YuzdelikTamamla({ denemeler }: { denemeler: { id: string; name: string }[] }) {
  const toast = useToast()
  const refresh = useRefresh()
  const [mesgul, setMesgul] = useState('')
  const [liste, setListe] = useState<(DosyaOnizleme & { kaydedilen?: number })[]>([])
  const ad = (id: string | null) => denemeler.find((e) => e.id === id)?.name ?? ''

  async function oku(files: File[]) {
    if (!files.length) return
    setListe([])
    setMesgul('Kayıtlar alınıyor…')
    try {
      const [ex, sonuclar] = await Promise.all([supabase.from('exams').select('id, source_sha256'), sonucKayitlari()])
      if (ex.error) throw new Error(ex.error.message)
      const es = ex.data.map((e) => ({ id: e.id as string, sha: e.source_sha256 as string | null }))
      const out: DosyaOnizleme[] = []
      for (const [i, f] of files.entries()) {
        setMesgul(`Okunuyor… ${i + 1} / ${files.length}`)
        out.push(await dosyaOnizle(f, es, sonuclar))
        setListe([...out])
      }
    } catch (e) {
      toast((e as Error).message || 'Dosyalar okunamadı.', 'warn')
    }
    setMesgul('')
  }

  const hazir = (d: DosyaOnizleme) => d.satirlar.filter((x) => x.durum === 'tamam').length
  const kaydedilecek = liste.filter((d) => d.exam_id && hazir(d) && d.kaydedilen === undefined)

  async function kaydet() {
    let n = 0
    for (const d of kaydedilecek) {
      setMesgul(`Kaydediliyor… ${ad(d.exam_id)}`)
      try {
        const k = await dereceKaydet(d.exam_id!, d.satirlar)
        n += k
        setListe((l) => l.map((x) => (x === d ? { ...x, kaydedilen: k } : x)))
      } catch (e) {
        toast(`${ad(d.exam_id)}: ${(e as Error).message || 'kaydedilemedi'}`, 'warn')
      }
    }
    setMesgul('')
    if (n) toast(`${n} öğrencinin yüzdelik dilimi kaydedildi`)
    refresh('dataset', 'genel-dataset', 'hedef-puanlar')
  }

  return (
    <div className="stack" data-testid="yuzdelik-tamamla">
      <p className="m" style={{ fontSize: 14, margin: 0 }}>
        Daha önce yüklenmiş denemelerin sonuç PDF'lerini seç (birden çok seçebilirsin). Türkiye ve {KURUM.il} yüzdelik dilimi karnelerden okunur ve ilgili denemeye
        eklenir; puan ve netler değişmez. Yeni yüklenen denemelerde bu kendiliğinden yapılır.
      </p>
      <label className="field" htmlFor="yzDosya">
        <span className="label">Sonuç PDF'leri</span>
        <input
          id="yzDosya"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          disabled={!!mesgul}
          onChange={(e) => {
            const fs = [...(e.target.files ?? [])]
            e.target.value = ''
            void oku(fs)
          }}
        />
      </label>
      {mesgul && (
        <p className="m" role="status">
          <span className="spinner" aria-hidden="true" /> {mesgul}
        </p>
      )}
      {liste.map((d, i) => {
        const h = hazir(d)
        return (
          <details key={i} className="card" style={{ padding: 12 }} data-testid="yuzdelik-dosya">
            <summary style={{ cursor: 'pointer', minHeight: 44 }}>
              <b>{d.hata ? d.dosya : ad(d.exam_id)}</b>{' '}
              <span className="m" style={{ fontSize: 13 }}>
                {d.hata ?? `${h} / ${d.satirlar.length} öğrenci hazır${d.kaydedilen !== undefined ? ` · ✓ ${d.kaydedilen} kaydedildi` : ''}`}
              </span>
            </summary>
            {!d.hata && (
              <div className="tbl" tabIndex={0} role="region" aria-label={`${ad(d.exam_id)} yüzdelikleri`}>
                <table>
                  <thead>
                    <tr>
                      <th>Öğrenci</th>
                      <th className="num">PDF puanı</th>
                      <th className="num">Kayıtlı puan</th>
                      <th className="num">Türkiye</th>
                      <th className="num">{KURUM.il}</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.satirlar.map((x, j) => (
                      <tr key={j}>
                        <td>{x.sonuc?.ad ?? x.kayit.ad}</td>
                        <td className="num">{x.kayit.puan === null ? '—' : fmt(x.kayit.puan, 2)}</td>
                        <td className="num">{x.sonuc?.score == null ? '—' : fmt(x.sonuc.score, 2)}</td>
                        <td className="num">{ilkYuzde(x.kayit.tr)}</td>
                        <td className="num">{ilkYuzde(x.kayit.il)}</td>
                        <td>{DURUM[x.durum]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        )
      })}
      {kaydedilecek.length > 0 && (
        <div className="btns">
          <button type="button" className="btn pri" disabled={!!mesgul} onClick={kaydet}>
            {kaydedilecek.reduce((a, d) => a + hazir(d), 0)} yüzdeliği kaydet
          </button>
        </div>
      )}
    </div>
  )
}
