// Küçük ZIP yazıcı (sıkıştırmasız, "stored"): toplu görsel indirmede birden çok PNG'yi tek dosyada vermek için.
// PNG zaten sıkıştırılmış olduğundan sıkıştırma kazanç getirmez; kütüphane eklemeye gerek yok.

const TABLO = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TABLO[(c ^ b[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipDosyasi {
  ad: string
  veri: Uint8Array
}

/** Dosyaları tek bir ZIP'e koyar. Adlar UTF-8 yazılır (Türkçe karakterler korunur). */
export function zipOlustur(dosyalar: ZipDosyasi[], tarih = new Date()): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder()
  const dosSaat = ((tarih.getHours() << 11) | (tarih.getMinutes() << 5) | Math.floor(tarih.getSeconds() / 2)) & 0xffff
  const dosGun = (((tarih.getFullYear() - 1980) << 9) | ((tarih.getMonth() + 1) << 5) | tarih.getDate()) & 0xffff
  const yerel: Uint8Array[] = []
  const merkez: Uint8Array[] = []
  let ofset = 0
  for (const d of dosyalar) {
    const ad = enc.encode(d.ad)
    const crc = crc32(d.veri)
    const b = new Uint8Array(30 + ad.length)
    const v = new DataView(b.buffer)
    v.setUint32(0, 0x04034b50, true)
    v.setUint16(4, 20, true)
    v.setUint16(6, 0x0800, true) // UTF-8 ad
    v.setUint16(8, 0, true) // stored
    v.setUint16(10, dosSaat, true)
    v.setUint16(12, dosGun, true)
    v.setUint32(14, crc, true)
    v.setUint32(18, d.veri.length, true)
    v.setUint32(22, d.veri.length, true)
    v.setUint16(26, ad.length, true)
    v.setUint16(28, 0, true)
    b.set(ad, 30)
    yerel.push(b, d.veri)
    const m = new Uint8Array(46 + ad.length)
    const w = new DataView(m.buffer)
    w.setUint32(0, 0x02014b50, true)
    w.setUint16(4, 20, true)
    w.setUint16(6, 20, true)
    w.setUint16(8, 0x0800, true)
    w.setUint16(10, 0, true)
    w.setUint16(12, dosSaat, true)
    w.setUint16(14, dosGun, true)
    w.setUint32(16, crc, true)
    w.setUint32(20, d.veri.length, true)
    w.setUint32(24, d.veri.length, true)
    w.setUint16(28, ad.length, true)
    w.setUint32(42, ofset, true)
    m.set(ad, 46)
    merkez.push(m)
    ofset += b.length + d.veri.length
  }
  const merkezBoy = merkez.reduce((a, m) => a + m.length, 0)
  const son = new Uint8Array(22)
  const s = new DataView(son.buffer)
  s.setUint32(0, 0x06054b50, true)
  s.setUint16(8, dosyalar.length, true)
  s.setUint16(10, dosyalar.length, true)
  s.setUint32(12, merkezBoy, true)
  s.setUint32(16, ofset, true)
  const parcalar = [...yerel, ...merkez, son]
  const out = new Uint8Array(parcalar.reduce((a, p) => a + p.length, 0))
  let i = 0
  for (const p of parcalar) {
    out.set(p, i)
    i += p.length
  }
  return out
}
