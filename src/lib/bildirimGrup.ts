// Bildirim merkezi: aynı gün gelen aynı tür bildirimler tek satırda toplanır (yalnız görünüş; kayıtlar değişmez).
import type { Notification } from './types'
import { addDays, localDate, trD, trDY } from './format'

export interface BildirimGrubu {
  anahtar: string
  tur: string
  /** Yeniden eskiye */
  ogeler: Notification[]
}
export interface BildirimGunu {
  gun: string
  baslik: string
  gruplar: BildirimGrubu[]
}

export function gunBasligi(gun: string, bugun: string) {
  if (gun === bugun) return 'Bugün'
  if (gun === addDays(bugun, -1)) return 'Dün'
  return gun.slice(0, 4) === bugun.slice(0, 4) ? trD(gun) : trDY(gun)
}

/** `topla` kapalıyken (tek tür süzülürken) her bildirim kendi satırında kalır. Sıra: günler ve grupların en yenisi önce. */
export function bildirimGrupla(list: readonly Notification[], bugun: string, topla = true): BildirimGunu[] {
  const gunler = new Map<string, Map<string, Notification[]>>()
  for (const n of [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const gun = localDate(n.created_at)
    if (!gunler.has(gun)) gunler.set(gun, new Map())
    const g = gunler.get(gun)!
    const k = topla ? (n.type ?? 'diger') : n.id
    if (!g.has(k)) g.set(k, [])
    g.get(k)!.push(n)
  }
  return [...gunler].map(([gun, g]) => ({
    gun,
    baslik: gunBasligi(gun, bugun),
    gruplar: [...g].map(([k, ogeler]) => ({ anahtar: `${gun}|${k}`, tur: ogeler[0]!.type ?? 'diger', ogeler })),
  }))
}
