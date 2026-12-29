// Veli / öğrenci için Branş Bazlı Takip'e giriş kartı (Ana sayfa ve Özet): denemesi olan sınıflarda (5–12).
import { Link } from 'react-router-dom'
import { useModules } from '@/lib/data'
import type { Student } from '@/lib/types'
import { Icon } from './Icon'

export function BransTakipKart({ s }: { s: Pick<Student, 'grade'> }) {
  const mods = useModules()
  if (!mods.lgs || (s.grade ?? 0) < 5) return null
  return (
    <Link className="takip-kart a lift" to="/brans-takip">
      <Icon name="spark" size={26} />
      <span>
        <b>Branş Bazlı Takip</b>
        <span className="m">Her dersin netleri, deneme deneme</span>
      </span>
      <Icon name="right" size={20} />
    </Link>
  )
}
