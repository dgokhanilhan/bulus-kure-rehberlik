// Öğrencinin (velinin çocuğunun) yayımlanan etütleri → GunAkisi kutuları. Etüt sayfası ve ana sayfadaki "Bugünkü etütlerin" kartı kullanır.
import { useChildContacts } from '@/lib/data'
import { useEtutOgrenci, useEtutOgretmenBranslari } from '@/lib/etutData'
import type { AkisOgesi } from './GunAkisi'
import { dersEtiketi, hucreSaati } from '@/lib/denemeYoklama'

export function useOgrenciEtutAkisi(studentId: string | null | undefined, veli: boolean) {
  const q = useEtutOgrenci(studentId)
  const contacts = useChildContacts(studentId ?? undefined)
  const branslar = useEtutOgretmenBranslari(studentId)
  const all = (q.data ?? []).filter((x) => x.etut_gunler)
  type Kayit = (typeof all)[number]
  // Etüdün dersi: etüdü veren öğretmenin branşı
  const brans = (x: Kayit) => {
    const id = x.etut_hucreler?.teacher_id
    const b = id ? branslar.data?.get(id) : undefined
    if (b) return b.trim()
    const c = id ? contacts.data?.find((k) => k.id === id) : contacts.data?.find((k) => k.full_name === x.etut_hucreler?.teacher_name)
    return c?.branch?.trim() || null
  }
  const oge = (x: Kayit): AkisOgesi => {
    const h = x.etut_hucreler
    const sa = hucreSaati(x.etut_gunler!.saatler, { ders: x.ders, aciklama: h?.aciklama }) ?? { bas: '', bit: '' }
    const b = brans(x)
    return {
      id: x.id,
      bas: sa.bas,
      bit: sa.bit,
      etiket: b ?? 'Etüt',
      baslik: h?.konu || 'Etüt',
      ozet: [b, h?.konu].filter(Boolean).join(' · ') || `${x.ders}. ders etüdü`,
      alt: [dersEtiketi({ ders: x.ders, aciklama: h?.aciklama }), h?.teacher_name, h?.salon ? `Salon ${h.salon}` : null].filter(Boolean).join(' · '),
      sonra: x.yoklama === 'geldi' ? (veli ? 'Katıldı ✓' : 'Katıldın ✓') : x.yoklama === 'gelmedi' ? 'Katılmadı' : undefined,
    }
  }
  return { all, brans, oge, yukleniyor: q.isLoading }
}
