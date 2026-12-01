// Kurum / okul karnesi PDF okuyucu (BBTS) — Web Worker. PDF tarayıcıda okunur, hiçbir sunucuya gitmez; yalnız düz metin döner.
// Uygulama kaynağı AGPL-3.0-or-later; MuPDF (AGPL) ./mupdf altında.
// MuPDF dinamik yüklenir: dinleyici hemen kurulur, motor yüklenirken gelen dosya kaybolmaz (genel-worker.mjs ile aynı).
const motor = import('./mupdf/mupdf.js').then((m) => m.default)

self.onmessage = async ({ data }) => {
  let doc
  try {
    const mupdf = await motor
    doc = mupdf.Document.openDocument(data.bytes, 'application/pdf')
    const sayfalar = []
    const n = Math.min(doc.countPages(), 6)
    for (let i = 0; i < n; i++) {
      const page = doc.loadPage(i)
      const st = page.toStructuredText()
      sayfalar.push(st.asText())
      st.destroy()
      page.destroy()
    }
    self.postMessage({ id: data.id, sayfalar })
  } catch (e) {
    self.postMessage({ id: data.id, error: e?.message || 'PDF okunamadı.' })
  } finally {
    doc?.destroy()
  }
}
