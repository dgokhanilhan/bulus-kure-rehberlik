import { describe, expect, it } from 'vitest'
import { uniteleriBul, type KazanimGirdi } from '../src/lib/etutUnite'

const k = (title: string, grade: number): KazanimGirdi => ({ id: `${grade}|${title}`, subject: 'ING', grade, unit: null, theme: null, code: null, title })

describe('Akıllı Etüt: İngilizce konu adları', () => {
  // Benzerlik komşusu olabilecek kazanımlar: ortak sözcükler (school, rules, talk about) yanlış üniteye taşımamalı
  const katalog = [
    k('Students will be able to talk about school rules at a national day party', 5),
    k('Students will be able to talk about family members and learning activities in daily routines', 6),
    k('Students will be able to understand short and simple texts about a party', 8),
  ]
  const bul = (title: string, grade: number) => {
    const g = k(title, grade)
    return uniteleriBul([g], [...katalog, g]).get(g.id)!
  }

  it.each([
    ['ENG.5.1.V5. Rules at School', 5, 'Classroom Rules'],
    ['ENG.5.1.V3. People at School', 5, 'People at School'],
    ['ENG.5.2.V1. School Subjects', 5, 'School Subjects'],
    ['ENG.5.0.R1. Simple Present Ten', 5, 'Simple Present Tense'],
    ['ENG.5.1.W2. Introducing Onese', 5, 'Introducing Oneself'],
    ['Roles and responsib', 6, 'Roles and Responsibilities'],
    ["Family members' job", 6, "Family Members' Jobs"],
    ['Learning activities', 6, 'Learning Activities'],
    ['National days and c', 6, 'Celebrations'],
    ['Students will be able to understand short and simple texts about friendship.', 8, 'Friendship'],
    ['Describing simple pro', 8, 'In the Kitchen'],
  ])('%s (%i. sınıf) → %s', (baslik, sinif, ad) => {
    expect(bul(baslik, sinif).ad).toBe(ad)
  })

  it('kuralı olmayan konu tahminle taşınmaz, kendi adıyla kalır', () => {
    expect(bul('ENG.5.9.V1. School Party Rules Talk', 5).kaynak).not.toBe('benzer')
    expect(bul('ENG.5.1.V1. Countries', 5)).toEqual({ ad: 'Countries', kaynak: 'baslik' })
  })
})
