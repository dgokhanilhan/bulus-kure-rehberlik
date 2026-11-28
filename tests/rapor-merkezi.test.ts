// Raporlar sayfası, öğretmen görünümü (0106): branş öğretmeni derse girdiği öğrencinin GÖNDERİLMİŞ veli raporunu (rehber
// yorumu dahil, veli ne gördüyse o) okur; taslağı göremez; ekleyemez, değiştiremez, silemez.
import { beforeAll, describe, expect, it } from 'vitest'
import { AYSE_CELIK, loadDataset, REHBER_ID, service, signIn } from './helpers'
import type { Dataset } from '../src/lib/analiz'

let ds: Dataset
beforeAll(async () => {
  ds = await loadDataset()
})

describe('rapor merkezi · branş öğretmeni yalnız okur', () => {
  it('taslak görünmez; gönderilince görünür; yazma yetkisi yok', async () => {
    const eid = ds.exams[1]!.id
    const svc = service()
    const temizle = () => svc.from('reports').delete().eq('type', 'veli').eq('student_id', AYSE_CELIK).eq('exam_id', eid)
    await temizle()
    try {
      const rehber = await signIn('rehber')
      const mat = await signIn('matematik')
      const { data: r, error } = await rehber
        .from('reports')
        .insert({
          type: 'veli',
          student_id: AYSE_CELIK,
          exam_id: eid,
          body: { genel: 'g', guclu: 'y', gelisim: 'z', oneriler: 'a', mentor: 'm', rehber: 'Rehber yorumu (test)' },
          created_by: REHBER_ID,
        })
        .select('id')
        .single()
      expect(error).toBeNull()
      const id = r!.id as string

      // Taslak: öğretmen göremez
      expect((await mat.from('reports_view').select('id').eq('id', id)).data).toEqual([])

      expect((await rehber.rpc('send_report', { p_report: id, p_parent: true })).error).toBeNull()

      // Gönderildi: öğretmen okur, rehber yorumu da gelir
      const oku = await mat.from('reports_view').select('id, status, rehber, body').eq('id', id)
      expect(oku.error).toBeNull()
      expect(oku.data).toHaveLength(1)
      expect(oku.data![0]!.status).toBe('sent')
      expect(oku.data![0]!.rehber).toBe('Rehber yorumu (test)')

      // Yazma yok: değiştirme ve silme hiçbir satırı etkilemez, ekleme reddedilir
      const upd = await mat.from('reports').update({ body: { genel: 'değişti' } }).eq('id', id).select('id')
      expect(upd.data ?? []).toEqual([])
      const del = await mat.from('reports').delete().eq('id', id).select('id')
      expect(del.data ?? []).toEqual([])
      const ins = await mat.from('reports').insert({ type: 'veli', student_id: AYSE_CELIK, exam_id: ds.exams[2]!.id, body: {}, created_by: REHBER_ID })
      expect(ins.error).not.toBeNull()
      const geri = await svc.from('reports').select('body').eq('id', id).single()
      expect((geri.data!.body as Record<string, string>).genel).toBe('g')

      // Öğrenci dosyası dışından: veli raporu taslağına çevrilince yeniden görünmez
      await svc.from('reports').update({ status: 'draft' }).eq('id', id)
      expect((await mat.from('reports_view').select('id').eq('id', id)).data).toEqual([])
    } finally {
      await temizle()
    }
  })
})
