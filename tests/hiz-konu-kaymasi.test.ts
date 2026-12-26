// 0135: kodu ve metni olan takma ad yalnız ikisi birden tutunca geçer (Hız 7. sınıf Türkçe numara kayması).
import { afterAll, beforeAll, expect, it } from 'vitest'
import { service } from './helpers'

const svc = service()
const SCHOOL = '00000000-0000-4000-8000-000000000001'
let vers = ''
let ids: Record<string, string> = {}
const bul = async (kod: string | null, metin: string | null) => {
  const { data, error } = await svc.rpc('resolve_outcome_in', { p_subject: 'TUR', p_vers: [vers], p_code: kod, p_text: metin, p_school: SCHOOL })
  expect(error).toBeNull()
  const r = (data as { learning_outcome_id: string; method: string }[])[0]
  return r ? `${Object.keys(ids).find((k) => ids[k] === r.learning_outcome_id)} ${r.method}` : null
}
const sil = () => svc.from('learning_outcome_aliases').delete().eq('school_id', SCHOOL).eq('raw_text', 'Metindeki söz sanatl')

beforeAll(async () => {
  await sil()
  vers = (await svc.from('curriculum_versions').select('id').eq('curriculum_type', 'TYMM').eq('grade', 7).eq('subject_code', 'TUR').eq('active', true).single()).data!.id
  const { data } = await svc.from('learning_outcomes').select('id, code').eq('curriculum_version_id', vers).in('code', ['T.O.7.18', 'T.O.7.19'])
  ids = Object.fromEntries(data!.map((x) => [x.code, x.id]))
  const { error } = await svc
    .from('learning_outcome_aliases')
    .insert({ school_id: SCHOOL, subject_code: 'TUR', grade: 7, curriculum_version_id: vers, raw_code: 'T.O.7.19', raw_text: 'Metindeki söz sanatl', learning_outcome_id: ids['T.O.7.18'] })
  expect(error).toBeNull()
})
afterAll(async () => {
  await sil()
})

it('kod ve metin tutunca düzeltilmiş çıktı; yalnız kod tutunca MEB kodu geçer', async () => {
  expect(await bul('T.O.7.19', 'Metindeki söz sanatl')).toBe('T.O.7.18 ALIAS')
  expect(await bul('T.O.7.19', 'Metinde kullanılan ikna')).toBe('T.O.7.19 CODE_EXACT')
  expect(await bul('T.O.7.18', 'Metindeki söz sanatlarını')).toBe('T.O.7.18 CODE_EXACT')
})
