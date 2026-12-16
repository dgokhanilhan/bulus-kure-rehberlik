// Servis yoklaması (0124): veri erişimi. Yazma yalnız RPC ile (yetki veritabanında).
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { ServisDurum, ServisGun, ServisTur, VeliDurum, VeliTur } from './servis'

const hata = (e: { message: string } | null) => {
  if (e) throw new Error(e.message)
}

/** Günün servisleri: hepsi = rehber öğretmen / yönetici panosu; değilse yalnız rehberi olduğum servisler */
export function useServisGun(day: string, hepsi: boolean, enabled = true) {
  return useQuery({
    queryKey: ['servis', 'gun', day, hepsi],
    enabled,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('servis_gun', { p_day: day, p_hepsi: hepsi })
      hata(error)
      return (data ?? []) as ServisGun[]
    },
  })
}

export interface ServisAile {
  student_id: string
  ad: string
  servis: string
  durak: string | null
  rehberler: string[]
  bugun: { tur: ServisTur; durum: ServisDurum; servis: string; at: string }[]
  bildirimler: { id: string; day: string; tur: VeliTur; durum: VeliDurum; not: string | null; benim: boolean }[]
}
export function useServisAile(enabled = true) {
  return useQuery({
    queryKey: ['servis', 'aile'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('servis_aile')
      hata(error)
      return (data ?? []) as ServisAile[]
    },
  })
}

export function useServisYenile() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['servis'] })
}

export async function servisIsaretle(p: { servis: string; student: string; tur: ServisTur; durum: ServisDurum | null; not?: string | null; day?: string | null }) {
  const { error } = await supabase.rpc('servis_isaretle', {
    p_servis: p.servis,
    p_student: p.student,
    p_tur: p.tur,
    p_durum: p.durum,
    p_not: p.not ?? null,
    p_day: p.day ?? null,
  })
  hata(error)
}
export async function servisGonder(servis: string, tur: ServisTur, day?: string | null) {
  const { data, error } = await supabase.rpc('servis_gonder', { p_servis: servis, p_tur: tur, p_day: day ?? null })
  hata(error)
  return (data as number) ?? 0
}
export async function servisOgrenciAra(q: string) {
  const { data, error } = await supabase.rpc('servis_ogrenci_ara', { p_q: q })
  hata(error)
  return (data ?? []) as { id: string; full_name: string; class_name: string | null; servis: string | null }[]
}
export async function servisVeliBildir(p: { student: string; day: string; tur: VeliTur; durum: VeliDurum; not: string }) {
  const { error } = await supabase.rpc('servis_veli_bildir', { p_student: p.student, p_day: p.day, p_tur: p.tur, p_durum: p.durum, p_not: p.not })
  hata(error)
}
export async function servisVeliBildirimSil(id: string) {
  const { error } = await supabase.rpc('servis_veli_bildirim_sil', { p_id: id })
  hata(error)
}
export interface AktarKaydi {
  ad: string
  sira: number
  rehberler: string[]
  ogrenciler: { student_id: string; durak: string | null }[]
}
export async function servisAktar(p: AktarKaydi[]) {
  const { data, error } = await supabase.rpc('servis_aktar', { p })
  hata(error)
  return (data as number) ?? 0
}
export async function servisSil(id: string) {
  const { error } = await supabase.from('servisler').delete().eq('id', id)
  hata(error)
}
export interface RaporSatiri {
  day: string
  tur: ServisTur
  servis: string
  ogrenci: string
  sinif: string | null
  ev_servis: string | null
  durum: ServisDurum
  not_metni: string | null
  isaretleyen: string | null
  saat: string
}
export async function servisRapor(bas: string, bit: string) {
  const { data, error } = await supabase.rpc('servis_rapor', { p_bas: bas, p_bit: bit })
  hata(error)
  return (data ?? []) as RaporSatiri[]
}
