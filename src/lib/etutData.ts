// Cumartesi etütleri (0051): sorgular ve yazma çağrıları. Okuma RLS'ten geçer: rehber/yönetici her şeyi, öğretmen yayındaki
// programı ve kendi taleplerini, veli/öğrenci yalnız yayındaki kendi etüdünü görür. Yazma yalnız etut_* fonksiyonlarıyla.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { pages } from './sayfali'
import { gorevKutusuMu, isCumartesi, type Hucre, type Kademe, type Saat } from './etut'
import type { EtutGrubu } from './etutGruplari'
import type { EsAyar } from './etutSinifi'
import type { EtutDeneme } from './denemeYoklama'

export interface EtutGun {
  id: string
  tarih: string
  kademe: Kademe
  saatler: Saat[]
  durum: 'taslak' | 'yayinda'
  yayin_at: string | null
}
export interface EtutOgrenciSatir {
  student_id: string
  student_name: string
  class_name: string | null
  yoklama: 'geldi' | 'gelmedi' | null
}
export interface EtutHucreRow {
  id: string
  ders: number
  teacher_id: string | null
  teacher_name: string
  tur: 'etut' | 'mesgul'
  konu: string | null
  salon: string | null
  aciklama: string | null
  talep_id: string | null
  etut_ogrenciler: EtutOgrenciSatir[]
}
export interface EtutTalep {
  id: string
  teacher_id: string | null
  teacher_name: string
  konu: string
  aciklama: string | null
  ogrenciler: string[]
  istenen_tarih: string | null
  istenen_ders: number | null
  durum: 'bekliyor' | 'planlandi' | 'reddedildi' | 'iptal'
  karar_notu: string | null
  plan_tarih: string | null
  plan_ders: number | null
  created_at: string
}
/** Veli/öğrenci ve öğretmen için tek etüt satırı (gün + hücre + öğrenci). */
export interface EtutKayit {
  id: string
  ders: number
  student_id: string
  yoklama: 'geldi' | 'gelmedi' | null
  etut_hucreler: { teacher_id?: string | null; teacher_name: string; konu: string | null; salon: string | null; aciklama?: string | null } | null
  etut_gunler: { tarih: string; saatler: Saat[]; kademe: Kademe; durum?: 'taslak' | 'yayinda' } | null
}

const ok = <T>(r: { data: unknown; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message)
  return (r.data ?? []) as T
}

export function useEtutGunler(enabled = true) {
  return useQuery({
    queryKey: ['etut', 'gunler'],
    enabled,
    queryFn: async () => ok<EtutGun[]>(await supabase.from('etut_gunler').select('id, tarih, kademe, saatler, durum, yayin_at').order('tarih', { ascending: false }).limit(120)),
  })
}
export function useEtutHucreler(gunId: string | null | undefined) {
  return useQuery({
    queryKey: ['etut', 'hucreler', gunId ?? ''],
    enabled: !!gunId,
    queryFn: async () =>
      ok<EtutHucreRow[]>(
        await supabase
          .from('etut_hucreler')
          .select('id, ders, teacher_id, teacher_name, tur, konu, salon, aciklama, talep_id, etut_ogrenciler(student_id, student_name, class_name, yoklama)')
          .eq('gun_id', gunId!)
          .order('teacher_name')
          .order('ders'),
      ),
  })
}
export function useEtutTalepler(enabled = true) {
  return useQuery({
    queryKey: ['etut', 'talepler'],
    enabled,
    queryFn: async () => ok<EtutTalep[]>(await supabase.from('etut_talepler').select('*').order('created_at', { ascending: false }).limit(300)),
  })
}
/** Öğrencinin (veli: çocuğunun) yayınlanmış etütleri. */
export function useEtutOgrenci(studentId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['etut', 'ogrenci', studentId ?? ''],
    enabled: enabled && !!studentId,
    queryFn: async () =>
      ok<EtutKayit[]>(
        await supabase
          .from('etut_ogrenciler')
          .select('id, ders, student_id, yoklama, etut_hucreler(teacher_id, teacher_name, konu, salon, aciklama), etut_gunler(tarih, saatler, kademe, durum)')
          .eq('student_id', studentId!),
      ).sort((a, b) => (a.etut_gunler?.tarih ?? '').localeCompare(b.etut_gunler?.tarih ?? '') || a.ders - b.ders),
  })
}
/** Öğrencinin yayımlanmış etütlerini veren öğretmenlerin branşı (renk için; öğrenci profiles'ı okuyamaz) */
export function useEtutOgretmenBranslari(studentId: string | null | undefined) {
  return useQuery({
    queryKey: ['etut', 'ogretmen-brans', studentId ?? ''],
    enabled: !!studentId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('etut_ogretmen_branslari', { p_student: studentId })
      if (error) return new Map<string, string>()
      return new Map(((data ?? []) as { teacher_id: string; branch: string | null }[]).filter((r) => r.branch).map((r) => [r.teacher_id, r.branch!]))
    },
  })
}
/** Sınıfın yayınlanmış etütleri (veli toplantısı): öğrenci, tarih, konu, yoklama. */
export interface EtutKatilim {
  student_id: string
  yoklama: 'geldi' | 'gelmedi' | null
  etut_hucreler: { konu: string | null } | null
  etut_gunler: { tarih: string; durum: 'taslak' | 'yayinda' } | null
}
export function useEtutKatilimi(ids: string[], from: string, enabled = true) {
  return useQuery({
    queryKey: ['etut', 'katilim', ids.join(','), from],
    enabled: enabled && ids.length > 0,
    queryFn: () =>
      pages<EtutKatilim>((a, b) =>
        supabase
          .from('etut_ogrenciler')
          .select('student_id, yoklama, etut_hucreler(konu), etut_gunler!inner(tarih, durum)')
          .in('student_id', ids)
          .eq('etut_gunler.durum', 'yayinda')
          .gte('etut_gunler.tarih', from)
          .order('id')
          .range(a, b),
      ),
  })
}
/** Öğretmenin yayınlanmış kendi etütleri (yoklama için) + gözetmeni olduğu deneme yoklaması listeleri (0123). */
export function useEtutBenim(teacherId: string | null | undefined) {
  return useQuery({
    queryKey: ['etut', 'benim', teacherId ?? ''],
    enabled: !!teacherId,
    queryFn: async () => {
      // Gözetmeni olduğum deneme yoklamaları; okunamazsa (eski sunucu) yalnız kendi etütlerim
      const gz = await supabase.rpc('etut_deneme_gozetmen_hucreleri')
      const ids = (gz.error ? [] : ((gz.data as string[] | null) ?? [])).filter((x) => /^[0-9a-f-]{36}$/i.test(x))
      const q = supabase
        .from('etut_hucreler')
        .select(
          'id, ders, teacher_id, teacher_name, tur, konu, salon, aciklama, talep_id, etut_ogrenciler(student_id, student_name, class_name, yoklama), etut_gunler(id, tarih, kademe, saatler, durum, yayin_at)',
        )
        .eq('tur', 'etut')
      return ok<(EtutHucreRow & { etut_gunler: EtutGun | null })[]>(
        await (ids.length ? q.or(`teacher_id.eq.${teacherId!},id.in.(${ids.join(',')})`) : q.eq('teacher_id', teacherId!)),
      ).filter((h) => h.etut_gunler?.durum === 'yayinda' && !gorevKutusuMu(h))
    },
  })
}

/** Ders programından: kademe → o kademede derse giren öğretmenler (hem ortaokul hem lisede dersi olan ikisinde de) */
export function useKademeOgretmenleri() {
  return useQuery({
    queryKey: ['etut', 'kademe-ogretmen'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [t, c] = await Promise.all([
        pages<{ teacher_id: string | null; class_id: string }>((a, b) => supabase.from('timetable').select('teacher_id, class_id').not('teacher_id', 'is', null).order('id').range(a, b)),
        supabase.from('classes').select('id, level'),
      ])
      if (c.error) throw new Error(c.error.message)
      const level = new Map((c.data ?? []).map((x) => [x.id as string, x.level as string]))
      // sinif: class_id → o sınıfın dersine giren öğretmenler (Program → boş saat önerileri)
      const out: Record<Kademe, Set<string>> & { sinif: Map<string, Set<string>> } = { ortaokul: new Set(), lise: new Set(), sinif: new Map() }
      for (const r of t) {
        const lv = level.get(r.class_id)
        if (r.teacher_id && (lv === 'ortaokul' || lv === 'lise')) out[lv].add(r.teacher_id)
        if (r.teacher_id) {
          if (!out.sinif.has(r.class_id)) out.sinif.set(r.class_id, new Set())
          out.sinif.get(r.class_id)!.add(r.teacher_id)
        }
      }
      return out
    },
  })
}

export function useEtutRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['etut'] })
}

export async function etutKaydet(gunId: string | null, data: { tarih: string; kademe: Kademe; saatler: Saat[]; hucreler: Hucre[] }) {
  const { data: id, error } = await supabase.rpc('etut_kaydet', { p_gun: gunId, p_data: data })
  if (error) throw new Error(error.message)
  return id as string
}
/** Yayındaki programda son bildirimden bu yana etüdü değişen öğrenci sayısı (0118; kayıtlar sessiz). */
export function useEtutBekleyenBildirim(gunId: string | null | undefined, yayinda: boolean) {
  return useQuery({
    queryKey: ['etut', 'bekleyen-bildirim', gunId ?? ''],
    enabled: !!gunId && yayinda,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('etut_bekleyen_bildirim', { p_gun: gunId })
      if (error) throw new Error(error.message)
      return (data as number) ?? 0
    },
  })
}
/** Değişen öğrencilere ve velilerine tek bildirim; bildirim giden öğrenci sayısını döndürür. */
export async function etutDegisiklikleriBildir(gunId: string) {
  const { data, error } = await supabase.rpc('etut_degisiklikleri_bildir', { p_gun: gunId })
  if (error) throw new Error(error.message)
  return (data as number) ?? 0
}
export async function etutRpc(fn: 'etut_yayinla' | 'etut_sil', gunId: string) {
  const { error } = await supabase.rpc(fn, { p_gun: gunId })
  if (error) throw new Error(error.message)
}
export async function etutYoklama(hucreId: string, studentId: string, durum: 'geldi' | 'gelmedi' | null) {
  const { error } = await supabase.rpc('etut_yoklama', { p_hucre: hucreId, p_ogrenci: studentId, p_durum: durum })
  if (error) throw new Error(error.message)
}
export async function etutTalepEkle(p: { konu: string; aciklama: string; ogrenciler: string[]; istenen_tarih: string | null; istenen_ders: number | null }) {
  const { error } = await supabase.rpc('etut_talep_ekle', { p })
  if (error) throw new Error(error.message)
}
export async function etutTalepIptal(id: string) {
  const { error } = await supabase.rpc('etut_talep_iptal', { p_id: id })
  if (error) throw new Error(error.message)
}
export async function etutTalepReddet(id: string, not: string) {
  const { error } = await supabase.rpc('etut_talep_reddet', { p_id: id, p_not: not })
  if (error) throw new Error(error.message)
}
/** Gruba etüt (0061): seçilen öğrenciler programa (gün yoksa taslak açılır) eklenir. Çakışan öğrencilerin adları döner. */
export interface GrupSonuc {
  gun_id: string
  hucre_id: string | null
  durum: 'taslak' | 'yayinda'
  eklenen: number
  zaten: number
  cakisan: string[]
  birlesti: boolean
}
export async function etutGrupEkle(p: {
  tarih: string
  kademe: Kademe
  ders: number
  teacher_id: string
  konu: string
  aciklama: string | null
  saatler: Saat[]
  ogrenciler: string[]
}): Promise<GrupSonuc> {
  const { data, error } = await supabase.rpc('etut_grup_ekle', { p })
  if (error) throw new Error(error.message)
  return data as GrupSonuc
}
/** Bir sınıfın yaklaşan etütleri (yeni program): hücre başına öğrenciler. Rehber/yönetici taslağı da görür. */
export interface SinifEtut {
  hucre_id: string
  tarih: string
  ders: number
  saat: Saat | null
  durum: 'taslak' | 'yayinda'
  teacher_name: string
  konu: string | null
  ogrenciler: string[]
}
export function useSinifEtutleri(className: string | null | undefined, bugun: string) {
  return useQuery({
    queryKey: ['etut', 'sinif', className ?? '', bugun],
    enabled: !!className,
    queryFn: async () => {
      const rows = ok<
        { ders: number; hucre_id: string; student_name: string; etut_hucreler: { teacher_name: string; konu: string | null } | null; etut_gunler: { tarih: string; saatler: Saat[]; durum: 'taslak' | 'yayinda' } | null }[]
      >(
        await supabase
          .from('etut_ogrenciler')
          .select('ders, hucre_id, student_name, etut_hucreler(teacher_name, konu), etut_gunler!inner(tarih, saatler, durum)')
          .eq('class_name', className!)
          .gte('etut_gunler.tarih', bugun),
      )
      const by = new Map<string, SinifEtut>()
      for (const r of rows) {
        const g = r.etut_gunler
        if (!g) continue
        const e = by.get(r.hucre_id) ?? {
          hucre_id: r.hucre_id,
          tarih: g.tarih,
          ders: r.ders,
          saat: g.saatler[r.ders - 1] ?? null,
          durum: g.durum,
          teacher_name: r.etut_hucreler?.teacher_name ?? '',
          konu: r.etut_hucreler?.konu ?? null,
          ogrenciler: [],
        }
        e.ogrenciler.push(r.student_name)
        by.set(r.hucre_id, e)
      }
      return [...by.values()].sort((a, b) => a.tarih.localeCompare(b.tarih) || a.ders - b.ders)
    },
  })
}

// ---------- Etüt öğrenci grupları (0062) ----------
export function useEtutGruplari(enabled = true) {
  return useQuery({
    queryKey: ['etut', 'gruplar'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_gruplari').select('id, kademe, ad, ogrenciler').order('ad')
      if (error) throw new Error(error.message)
      return (data ?? []) as EtutGrubu[]
    },
  })
}
export function useGrupYenile() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['etut', 'gruplar'] })
}
export async function grupKaydet(g: { id?: string; school_id: string; kademe: Kademe; ad: string; ogrenciler: string[] }) {
  const row = { school_id: g.school_id, kademe: g.kademe, ad: g.ad.trim(), ogrenciler: g.ogrenciler }
  const { error } = g.id ? await supabase.from('etut_gruplari').update(row).eq('id', g.id) : await supabase.from('etut_gruplari').insert(row)
  if (error) throw new Error(error.code === '23505' ? 'Bu adla bir grup zaten var.' : error.message)
}
export async function grupSil(id: string) {
  const { error } = await supabase.from('etut_gruplari').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// ---------- Etüt sınıfı (0120) ----------
export function useEtutSinifiAyar(kademe: Kademe) {
  return useQuery({
    queryKey: ['etut', 'sinif-ayar', kademe],
    queryFn: async (): Promise<EsAyar | null> => {
      const { data, error } = await supabase.from('etut_sinifi').select('aktif, salon, salon2, ogretmenler, once, ara, sonra, kapasite').eq('kademe', kademe).maybeSingle()
      if (error) throw new Error(error.message)
      return (data as EsAyar | null) ?? null
    },
  })
}
export async function etutSinifiAyarKaydet(school_id: string, kademe: Kademe, a: EsAyar) {
  const row = {
    school_id,
    kademe,
    aktif: a.aktif,
    salon: a.salon.trim(),
    salon2: a.salon2?.trim() || null,
    ogretmenler: a.ogretmenler,
    once: a.once,
    ara: a.ara,
    sonra: a.sonra,
    kapasite: Math.min(200, Math.max(1, Math.round(a.kapasite) || 30)),
    updated_at: new Date().toISOString(),
  }
  const { error } = await supabase.from('etut_sinifi').upsert(row, { onConflict: 'school_id,kademe' })
  if (error) throw new Error(error.message)
}
export function useEtutSinifiHaric(tarih: string, kademe: Kademe) {
  return useQuery({
    queryKey: ['etut', 'sinif-haric', tarih, kademe],
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_sinifi_haric').select('ders, student_id').eq('tarih', tarih).eq('kademe', kademe)
      if (error) throw new Error(error.message)
      return new Set(((data ?? []) as { ders: number; student_id: string }[]).map((r) => `${r.ders}|${r.student_id}`))
    },
  })
}
export async function etutSinifiHaricYaz(p: { school_id: string; tarih: string; kademe: Kademe; ders: number; student_id: string }, haric: boolean) {
  const { error } = haric
    ? await supabase.from('etut_sinifi_haric').upsert(p, { onConflict: 'school_id,tarih,kademe,ders,student_id', ignoreDuplicates: true })
    : await supabase.from('etut_sinifi_haric').delete().match({ tarih: p.tarih, kademe: p.kademe, ders: p.ders, student_id: p.student_id })
  if (error) throw new Error(error.message)
}

// ---------- Cumartesi programında deneme (0121) ----------
export function useEtutDenemeleri(tarih: string, kademe: Kademe) {
  return useQuery({
    queryKey: ['etut', 'deneme', tarih, kademe],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('etut_denemeler')
        .select('id, tarih, kademe, ad, takvim_id, class_ids, oturumlar')
        .eq('tarih', tarih)
        .eq('kademe', kademe)
        .order('updated_at')
      if (error) throw new Error(error.message)
      return (data ?? []) as EtutDeneme[]
    },
  })
}
/** Takvime bağlı denemeler (tarihi değişti mi denetimi için; bütün tarihler) */
export function useEtutDenemeTakvimBaglari(kademe: Kademe) {
  return useQuery({
    queryKey: ['etut', 'deneme-takvim', kademe],
    queryFn: async () => {
      const { data, error } = await supabase.from('etut_denemeler').select('id, tarih, takvim_id').eq('kademe', kademe).not('takvim_id', 'is', null)
      if (error) throw new Error(error.message)
      return (data ?? []) as { id: string; tarih: string; takvim_id: string }[]
    },
  })
}
export async function etutDenemeKaydet(school_id: string, d: Omit<EtutDeneme, 'id'> & { id?: string }) {
  const row = { school_id, tarih: d.tarih, kademe: d.kademe, ad: d.ad.trim(), takvim_id: d.takvim_id, class_ids: d.class_ids, oturumlar: d.oturumlar, updated_at: new Date().toISOString() }
  const { error } = d.id ? await supabase.from('etut_denemeler').update(row).eq('id', d.id) : await supabase.from('etut_denemeler').insert(row)
  if (error) throw new Error(error.message)
}
/** Rehber / yönetici: yaklaşan (3 gün içindeki) Cumartesinin deneme eksikleri (0134) */
export function useDenemeEksiklerim(acik: boolean) {
  return useQuery({
    queryKey: ['etut', 'deneme-eksik'],
    enabled: acik,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('etut_deneme_eksiklerim')
      return error ? [] : ((data ?? []) as { tarih: string; tur: string; kademe: Kademe | null; metin: string }[])
    },
  })
}
/** Öğretmenin bugünkü, elle yazılmış gözetmenlik hücreleri (yoklama listesi yoksa kendisi açar) */
export function useBugunGozetmenlik(teacherId: string | null | undefined, bugun: string) {
  return useQuery({
    queryKey: ['etut', 'gozetmenlik', teacherId ?? '', bugun],
    enabled: !!teacherId && isCumartesi(bugun),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('etut_hucreler')
        .select('id, ders, tur, konu, aciklama, etut_gunler!inner(tarih, durum)')
        .eq('teacher_id', teacherId!)
        .eq('tur', 'mesgul')
        .eq('etut_gunler.tarih', bugun)
        .eq('etut_gunler.durum', 'yayinda')
        .order('ders')
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as { id: string; ders: number; tur: string; konu: string | null; aciklama: string | null }[]
    },
  })
}
export const etutGozetmenListeAc = async (hucre: string, siniflar: string[]) => {
  const { error } = await supabase.rpc('etut_gozetmen_liste_ac', { p_hucre: hucre, p_siniflar: siniflar })
  if (error) throw new Error(error.message)
}
export async function etutDenemeSil(id: string) {
  const { error } = await supabase.from('etut_denemeler').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
/** Gözetmen Bul'da (0048) o gün kademenin sınavı varsa oturum saatleri: deneme penceresinin varsayılanı. Modül kapalıysa null. */
export function useGozetmenBulOturumlari(tarih: string, kademe: Kademe) {
  return useQuery({
    queryKey: ['etut', 'gozetmen-bul', tarih, kademe],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gozetmen_sinavlar')
        .select('title, exam_type, gozetmen_oturumlar(name, starts, ends, sort)')
        .eq('exam_date', tarih)
        .in('exam_type', kademe === 'ortaokul' ? ['ortaokul'] : ['tyt', 'ayt'])
        .limit(1)
      if (error || !data?.length) return null
      const s = data[0] as { title: string; gozetmen_oturumlar: { name: string; starts: string; ends: string; sort: number }[] }
      const dk = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
      const oturumlar = [...s.gozetmen_oturumlar]
        .sort((a, b) => a.sort - b.sort || a.starts.localeCompare(b.starts))
        .slice(0, 4)
        .map((o) => ({ ad: (o.name.replace(/^\d+\.\s*Oturum\s*·\s*/i, '').trim() || o.name).slice(0, 30), bas: o.starts.slice(0, 5), sure: dk(o.ends) - dk(o.starts) }))
        .filter((o) => o.sure >= 10 && o.sure <= 300)
      return oturumlar.length ? { ad: s.title, oturumlar } : null
    },
  })
}
