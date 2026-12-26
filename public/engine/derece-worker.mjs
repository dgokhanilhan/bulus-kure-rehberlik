// Yüzdelik dilim okuyucusu — Web Worker (PDF tarayıcıda okunur, sunucuya gitmez).
// Uygulama kaynağı AGPL-3.0-or-later; MuPDF (AGPL) ./mupdf altında.
const motor = import('./derece.mjs?v=derece-3')
self.onmessage = async ({ data }) => {
  try {
    const { dereceOku } = await motor
    self.postMessage({ id: data.id, result: dereceOku(data.bytes) })
  } catch (e) {
    self.postMessage({ id: data.id, error: e?.message || 'PDF okunamadı.' })
  }
}
