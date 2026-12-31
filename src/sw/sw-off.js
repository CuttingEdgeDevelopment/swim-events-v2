/**
 * The off switch: built instead of sw.js when OFFLINE=off is set for the build. It deletes everything the
 * service worker saved and removes itself.
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const saved = (await caches.keys()).filter((name) => name.startsWith('swim-events-'))
      await Promise.all(saved.map((name) => caches.delete(name)))
      await self.registration.unregister()
    })(),
  )
})
