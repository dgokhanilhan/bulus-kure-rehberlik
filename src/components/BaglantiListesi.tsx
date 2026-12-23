// Yönetim → Veli daveti: WhatsApp'a yapıştırmaya hazır "ad soyad + kayıt bağlantısı" listesi. Veli (0103) ya da öğrenci (0127) için.
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/components/Toast'
import { baglantiListesi, davetAdresi, ogrenciDavetAdresi, sonTarih } from '@/lib/veliDavetMetin'

interface Sinif {
  id: string
  ad: string
  kademe: number | null
}
interface Satir {
  ad: string
  sinif: string
  kod: string | null
  son: string | null
  durum: 'hazir' | 'hesap' | 'bekliyor'
}
type Tur = 'veli' | 'ogrenci'

async function veliSatirlari(siniflar: Sinif[]): Promise<Satir[]> {
  const satirlar: Satir[] = []
  const ids: string[] = []
  for (const c of siniflar) {
    const { data, error } = await supabase.rpc('veli_davet_sinif', { p_class: c.id })
    if (error) throw error
    for (const o of data as { id: string; ad: string; bagli: number; bekleyen: number }[])
      if (o.bagli || o.bekleyen) satirlar.push({ ad: o.ad, sinif: c.ad, kod: null, son: null, durum: o.bagli ? 'hesap' : 'bekliyor' })
      else ids.push(o.id)
  }
  if (!ids.length) return satirlar
  const { data, error } = await supabase.rpc('veli_davet_hazirla', { p_students: ids, p_yenile: false })
  if (error) throw error
  return [...(data as Omit<Satir, 'durum'>[]).map((x) => ({ ...x, durum: 'hazir' as const })), ...satirlar]
}
async function ogrenciSatirlari(siniflar: Sinif[]): Promise<Satir[]> {
  const { data, error } = await supabase.rpc('ogrenci_davet_hazirla', { p_classes: siniflar.map((c) => c.id) })
  if (error) throw error
  return data as Satir[]
}

export function BaglantiListesi({ siniflar, onHazir }: { siniflar: Sinif[]; onHazir: () => void }) {
  const toast = useToast()
  const [tur, setTur] = useState<Tur>('veli')
  const [kapsam, setKapsam] = useState('')
  const [satirlar, setSatirlar] = useState<Satir[] | null>(null)
  const [busy, setBusy] = useState(false)
  const kademeler = [...new Set(siniflar.map((c) => c.kademe).filter((k): k is number => k != null))]

  async function hazirla() {
    setBusy(true)
    try {
      const secili = kapsam.startsWith('k:') ? siniflar.filter((c) => String(c.kademe) === kapsam.slice(2)) : siniflar.filter((c) => c.id === kapsam)
      setSatirlar(await (tur === 'veli' ? veliSatirlari : ogrenciSatirlari)(secili))
      onHazir()
    } catch (e) {
      toast((e as Error).message || 'Bağlantılar hazırlanamadı.', 'warn')
    } finally {
      setBusy(false)
    }
  }
  const kim = tur === 'veli' ? 'veli' : 'öğrenci'
  const adres = (kod: string) => (tur === 'veli' ? davetAdresi : ogrenciDavetAdresi)(window.location.origin, kod)
  const hazir = (satirlar ?? []).filter((x) => x.kod)
  const adlar = (d: Satir['durum']) => (satirlar ?? []).filter((x) => x.durum === d).map((x) => x.ad)

  return (
    <section className="card stack" style={{ padding: 16 }} aria-label="Kayıt bağlantısı listesi">
      <h3 style={{ fontSize: 16 }}>Kayıt bağlantısı listesi</h3>
      <p className="m" style={{ fontSize: 13 }}>
        Her öğrencinin adı, altında kendi bağlantısı. Kopyalayıp WhatsApp grubuna yapıştır.
      </p>
      <div className="vd-toplu">
        <div className="segm" role="group" aria-label="Kimin kaydı için">
          {(['veli', 'ogrenci'] as const).map((t) => (
            <button key={t} aria-pressed={tur === t} onClick={() => (setTur(t), setSatirlar(null))}>
              {t === 'veli' ? 'Veliler' : 'Öğrenciler'}
            </button>
          ))}
        </div>
        <label className="field" htmlFor="blKapsam">
          Hangi sınıf
          <select id="blKapsam" value={kapsam} onChange={(e) => (setKapsam(e.target.value), setSatirlar(null))}>
            <option value="">Seç</option>
            {kademeler.map((k) => (
              <option key={`k${k}`} value={`k:${k}`}>
                Tüm {k}. sınıflar
              </option>
            ))}
            {siniflar.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ad}
              </option>
            ))}
          </select>
        </label>
        <button className="btn pri" disabled={!kapsam || busy} onClick={hazirla}>
          {busy ? 'Hazırlanıyor…' : 'Listeyi hazırla'}
        </button>
      </div>
      {satirlar && !hazir.length && <p className="m">Bağlantı gereken {kim} yok.</p>}
      {[...new Set(hazir.map((x) => x.sinif))].map((sinif) => {
        const metin = baglantiListesi(
          `${sinif} ${kim} kayıt bağlantıları`,
          hazir.filter((x) => x.sinif === sinif).map((x) => ({ ad: x.ad, adres: adres(x.kod!) })),
        )
        return (
          <div key={sinif} className="stack" style={{ gap: 6 }}>
            <label className="field" htmlFor={`bl-${sinif}`}>
              {sinif}
              <textarea id={`bl-${sinif}`} readOnly rows={8} value={metin} />
            </label>
            <button
              className="btn"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                navigator.clipboard.writeText(metin).then(
                  () => toast(`${sinif} listesi kopyalandı`),
                  () => toast('Kopyalanamadı.', 'warn'),
                )
              }
            >
              {sinif} listesini kopyala
            </button>
          </div>
        )
      })}
      {hazir.length > 0 && (
        <p className="m" style={{ fontSize: 13 }}>
          Son geçerlilik: {sonTarih(hazir.reduce((a, x) => (x.son! < a ? x.son! : a), hazir[0]!.son!))}.{' '}
          {tur === 'veli' ? 'Her bağlantı anne ve baba için 2 kez kullanılır.' : 'Her bağlantı 1 kez kullanılır.'} Kayıtlar Onaylar'a düşer; onaylamadan önce
          e-postanın doğru kişiye ait olduğuna bak.
        </p>
      )}
      {adlar('hesap').length > 0 && (
        <p className="m" style={{ fontSize: 13 }}>
          {tur === 'veli' ? 'Velisi bağlı' : 'Hesabı var'}: {adlar('hesap').join(', ')}
        </p>
      )}
      {adlar('bekliyor').length > 0 && (
        <p className="m" style={{ fontSize: 13 }}>
          Onayını bekliyor: {adlar('bekliyor').join(', ')}
        </p>
      )}
    </section>
  )
}
