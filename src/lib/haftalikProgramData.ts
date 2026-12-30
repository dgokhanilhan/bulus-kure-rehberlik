// Haftalık program (0141) veri kancaları. Yetki veritabanında: rehberlik/yönetim yazar, aile yalnız yayındakini okur,
// öğrenci yalnız haftalik_isaretle ile işaretler; branş öğretmenine hiçbir satır gelmez.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { addDays } from './format'
import type { HaftalikProgram, IsDurumu, ProgramIsi, YeniIs } from './haftalikProgram'

const SECIM = 'id, student_id, baslangic, gun_sayisi, durum, aciklama, isler:haftalik_is(*), rehber_notu:haftalik_program_not(metin)'
const sirala = (l: ProgramIsi[]) => [...l].sort((a, b) => a.gun.localeCompare(b.gun) || a.sira - b.sira || a.id.localeCompare(b.id))

/** Öğrencinin son 60 haftası, yeniden eskiye. `yayinda`: aile ekranı (rehber olan velide taslak görünmesin). */
export function useHaftalikProgramlar(sid: string | undefined, yayinda = false) {
  return useQuery({
    queryKey: ['haftalik', sid, yayinda],
    enabled: !!sid,
    queryFn: async () => {
      let q = supabase.from('haftalik_program').select(SECIM).eq('student_id', sid!).order('baslangic', { ascending: false }).limit(60)
      if (yayinda) q = q.eq('durum', 'yayinda')
      const { data, error } = await q
      if (error) throw new Error(error.message)
      return (data as unknown as HaftalikProgram[]).map((p) => ({ ...p, isler: sirala(p.isler) }))
    },
  })
}

export type TakipSatiri = Pick<HaftalikProgram, 'id' | 'student_id' | 'baslangic' | 'gun_sayisi' | 'durum'> & {
  isler: Pick<ProgramIsi, 'gun' | 'ders' | 'durum' | 'soru' | 'isaret_at' | 'tasindi_at'>[]
}
/** Bugünü içeren ve önümüzdeki iki haftada başlayacak programlar (rehberlik takip listesi). */
export function useHaftalikTakip(bugun: string, enIlk: string) {
  return useQuery({
    queryKey: ['haftalik', 'takip', bugun],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('haftalik_program')
        .select('id, student_id, baslangic, gun_sayisi, durum, isler:haftalik_is(gun, ders, durum, soru, isaret_at, tasindi_at)')
        .lte('baslangic', addDays(bugun, 14))
        .gte('baslangic', enIlk)
        .order('baslangic', { ascending: false })
      if (error) throw new Error(error.message)
      return data as unknown as TakipSatiri[]
    },
  })
}

const ok = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message)
  return data
}

export interface ProgramKaydi {
  sid: string
  baslangic: string
  gun_sayisi: number
  aciklama: string | null
  isler: YeniIs[]
  degistir?: boolean
  /** Verilirse kayıttan sonra yayın durumu da ayarlanır */
  yayinla?: boolean
}

/** Rehberlik işlemleri; her biri bittiğinde program listesi yenilenir. */
export function useHaftalikIslem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (f: () => Promise<unknown>) => f(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['haftalik'] }),
  })
}
export const programKaydet = async (p: ProgramKaydi) => {
  const id = ok(
    await supabase.rpc('haftalik_program_kaydet', {
      p_student: p.sid,
      p_baslangic: p.baslangic,
      p_gun_sayisi: p.gun_sayisi,
      p_aciklama: p.aciklama ?? '',
      p_isler: p.isler,
      p_degistir: p.degistir ?? false,
    }),
  ) as string
  if (p.yayinla !== undefined) await programYayinla(id, p.yayinla)
  return id
}
export const programYayinla = async (id: string, yayinda: boolean) => ok(await supabase.rpc('haftalik_yayinla', { p_id: id, p_yayinda: yayinda }))
export const programSil = async (id: string) => ok(await supabase.from('haftalik_program').delete().eq('id', id))
export const programNotu = async (id: string, aciklama: string) => ok(await supabase.from('haftalik_program').update({ aciklama: aciklama.trim() || null }).eq('id', id))
export const rehberNotu = async (id: string, metin: string) =>
  ok(
    metin.trim()
      ? await supabase.from('haftalik_program_not').upsert({ program_id: id, metin: metin.trim() })
      : await supabase.from('haftalik_program_not').delete().eq('program_id', id),
  )
export const isEkle = async (programId: string, isler: (YeniIs & { sira: number })[]) => ok(await supabase.from('haftalik_is').insert(isler.map((x) => ({ ...x, program_id: programId }))))
export const isGuncelle = async (id: string, x: Partial<YeniIs>) => ok(await supabase.from('haftalik_is').update(x).eq('id', id))
export const isSil = async (id: string) => ok(await supabase.from('haftalik_is').delete().eq('id', id))
export const kalaniTasi = async (id: string) => ok(await supabase.rpc('haftalik_kalani_tasi', { p_id: id })) as { adet: number; baslangic: string }

export interface Isaret {
  id: string
  durum: IsDurumu | null
  soru?: number | null
  zorluk?: ProgramIsi['zorluk']
  kitap?: string | null
  sayfa?: number | null
}
/** Öğrencinin işareti: ekranda hemen değişir, kaydedilemezse geri döner. */
export function useIsaretle(sid: string | undefined) {
  const qc = useQueryClient()
  const key = ['haftalik', sid, true]
  return useMutation({
    mutationFn: async (x: Isaret) =>
      ok(
        await supabase.rpc('haftalik_isaretle', {
          p_is: x.id, p_durum: x.durum, p_soru: x.soru ?? null, p_zorluk: x.zorluk ?? null, p_kitap: x.kitap ?? null, p_sayfa: x.sayfa ?? null,
        }),
      ),
    onMutate: async (x) => {
      await qc.cancelQueries({ queryKey: key })
      const once = qc.getQueryData<HaftalikProgram[]>(key)
      const { id, ...alan } = x
      qc.setQueryData<HaftalikProgram[]>(key, (l) =>
        l?.map((p) => ({ ...p, isler: p.isler.map((i) => (i.id === id ? { ...i, soru: null, zorluk: null, kitap: null, sayfa: null, ...alan } : i)) })),
      )
      return { once }
    },
    onError: (_e, _x, c) => c?.once && qc.setQueryData(key, c.once),
    onSettled: () => qc.invalidateQueries({ queryKey: ['haftalik'] }),
  })
}
