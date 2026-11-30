// Web bildirimi arka plan betiği (0108). YALNIZ bildirim gösterir ve tıklanınca uygulamayı açar.
// Bilerek fetch dinleyicisi ve önbellek YOK: sayfa ve dosya istekleri her zaman ağdan gelir (yayın sonrası "sonsuz açılış
// ekranı" önlemleri — _headers, boot-check.js — aynen geçerli kalır).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    d = { govde: e.data ? e.data.text() : '' }
  }
  const goster = self.registration.showNotification(d.baslik || 'Buluş Küre Koleji', {
    body: d.govde || '',
    icon: '/icon-192.png',
    badge: '/bildirim-rozet.png',
    tag: d.id || undefined,
    lang: 'tr',
    data: { id: d.id || null, url: d.url || '/' },
  })
  // Açık sekme varsa zil sayacını hemen yenilesin
  const haber = self.clients.matchAll({ type: 'window' }).then((l) => l.forEach((c) => c.postMessage({ tur: 'bildirim-geldi' })))
  e.waitUntil(Promise.all([goster, haber]))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { id, url } = e.notification.data || {}
  const hedef = new URL(url || '/', self.location.origin).href
  e.waitUntil(
    (async () => {
      const acik = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const c = acik.find((x) => new URL(x.url).origin === self.location.origin)
      if (c) {
        await c.focus()
        c.postMessage({ tur: 'bildirim-ac', id })
        return
      }
      await self.clients.openWindow(hedef)
    })(),
  )
})
