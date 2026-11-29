// PDF yazı tipi kaydı: her belge için yazı tipi yeni bir aile adıyla kaydedilir.
// react-pdf 4.x, Font.register ile kaydedilmiş aynı yazı tipi nesnesini sonraki belgede yeniden kullanınca önceki
// belgede geçen harflere bağlı olarak bazı harfler düşüyor (ör. "İlker"den sonra "Işık" → "şık"). Font.reset()
// güvenli değil (yükleme sözü sıfırlanmıyor, veri boş kalıyor). Bu yüzden her render taze bir yazı tipi nesnesi alır.
import { Font } from '@react-pdf/renderer'

export interface YaziTipiKaynagi {
  src: string
  fontWeight?: number
}

let sayac = 0

/** Verilen kaynaklar için bir kayıt fonksiyonu döndürür. Her çağrı yazı tipini yeni bir aile adıyla kaydeder ve
 *  bu adı döndürür; adı belgenin `Page` stiline (`fontFamily`) ver, alt öğeler onu devralır. */
export function yaziTipiAilesi(onEk: string, kaynaklar: YaziTipiKaynagi[]): () => string {
  return () => {
    const family = `${onEk}-${++sayac}`
    Font.register({ family, fonts: kaynaklar })
    return family
  }
}
