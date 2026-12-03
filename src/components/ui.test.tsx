import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { BosDurum, Cip, Dugme, Kart, SayfaBasligi } from './ui'

const html = (el: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>)

describe('ortak bileşenler', () => {
  it('Dugme: tür sınıfı, varsayılan type=button, küçük boy', () => {
    expect(html(<Dugme tur="birincil">Kaydet</Dugme>)).toBe('<button type="button" class="btn pri">Kaydet</button>')
    expect(html(<Dugme>Vazgeç</Dugme>)).toContain('class="btn"')
    expect(html(<Dugme tur="metin" kucuk>Aç</Dugme>)).toContain('class="btn ghost sm"')
    expect(html(<Dugme tur="tehlikeli">Sil</Dugme>)).toContain('class="btn tehlike"')
    expect(html(<Dugme type="submit">Gönder</Dugme>)).toContain('type="submit"')
  })
  it('Cip: yükseliş ↑, düşüş ↓ (renk tek başına anlam taşımaz); nötr ve bilgi oksuz', () => {
    expect(html(<Cip tur="yukselis">1,2 net</Cip>)).toBe('<span class="chip up">↑ 1,2 net</span>')
    expect(html(<Cip tur="dusus">Gecikmiş</Cip>)).toBe('<span class="chip down">↓ Gecikmiş</span>')
    expect(html(<Cip>3 konu</Cip>)).toBe('<span class="chip n">3 konu</span>')
    expect(html(<Cip tur="bilgi">Yeni</Cip>)).toBe('<span class="chip bilgi">Yeni</span>')
    expect(html(<Cip tur="dusus" ok={false}>Gelmedi</Cip>)).toBe('<span class="chip down">Gelmedi</span>')
  })
  it('BosDurum: cümle + yol varsa bağlantı düğmesi, tıklama varsa düğme', () => {
    const a = html(<BosDurum eylem="Günlük kontrole git" eylemYol="/gunluk-kontrol">Kayıt yok.</BosDurum>)
    expect(a).toContain('Kayıt yok.')
    expect(a).toMatch(/<a class="btn sm" href="\/gunluk-kontrol"[^>]*>Günlük kontrole git<\/a>/)
    expect(html(<BosDurum eylem="Yeni mesaj" onEylem={() => {}}>Yazışma yok.</BosDurum>)).toContain('<button type="button" class="btn sm">Yeni mesaj</button>')
    expect(html(<BosDurum>Boş.</BosDurum>)).not.toContain('btn')
  })
  it('SayfaBasligi: h1 başlık, alt bilgi, eylem ve filtre satırı', () => {
    const h = html(
      <SayfaBasligi baslik="Ödevler" alt="Ders verdiğin sınıflar" eylem={<Dugme tur="birincil">Ödev ver</Dugme>}>
        <span>filtre</span>
      </SayfaBasligi>,
    )
    expect(h).toContain('<h1 class="hd">Ödevler</h1>')
    expect(h).toContain('Ders verdiğin sınıflar')
    expect(h).toContain('sb-eylem')
    expect(h).toContain('sb-filtre')
    expect(html(<SayfaBasligi baslik="Bildirimler" />)).not.toContain('sb-filtre')
  })
  it('Kart: başlık h2', () => {
    expect(html(<Kart baslik="Etütler">içerik</Kart>)).toContain('<h2 class="sec">Etütler</h2>')
  })
})
