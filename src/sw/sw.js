/**
 * The service worker: what makes the site work without a connection. src/integrations/service-worker.ts
 * fills in the three values below after each build and writes the result to /sw.js.
 *
 * - Pages come from the network first, so a new release shows on the next load. The saved copy is used when
 *   the network fails, or has not answered after 3 seconds. Only the pages listed at the build (home, About and
 *   the legal pages) and opened event pages are saved.
 * - The site's own files (scripts, styles, fonts, flags, icons) come from the saved copy first.
 * - The embed, the events themselves and anything on another site are left alone.
 */
const VERSION = '__VERSION__'
const PRECACHE = [/* precache */]
/** Saved if possible; a missing one must not stop the install. */
const EXTRAS = [/* extras */]

const PREFIX = 'swim-events-'
const CACHE = `${PREFIX}${VERSION}`
const OFFLINE_PAGE = '/offline/'
const PAGE_WAIT_MS = 3000
/** The most event pages carried over to a new release. */
const KEPT_EVENT_PAGES = 30
const OWN_FILES = /^\/(_astro|fonts|flags|icons)\/|^\/(favicon\.(ico|svg)|apple-touch-icon\.png|site\.webmanifest)$/

/** Where a page is saved: a listed page, or /events/<id>/ whatever name follows the number. */
function pageKey(pathname) {
  // /about and /about/ are the same page
  const listed = pathname.endsWith('/') ? pathname : `${pathname}/`
  if (PRECACHE.includes(listed)) return listed
  const event = /^\/events\/(\d+)(\/|$)/.exec(pathname)
  return event ? `/events/${event[1]}/` : null
}

async function save(cache, path) {
  // a hashed file never changes, so an earlier release's copy does
  const kept = path.startsWith('/_astro/') ? await caches.match(path, { ignoreVary: true }) : undefined
  if (kept) return cache.put(path, kept)
  return cache.add(path)
}

async function openedEventPages() {
  const paths = new Set()
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue
    for (const request of await (await caches.open(name)).keys()) {
      const { pathname } = new URL(request.url)
      if (pathname.startsWith('/events/')) paths.add(pathname)
    }
  }
  return [...paths].slice(-KEPT_EVENT_PAGES)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await Promise.all(PRECACHE.map((path) => save(cache, path)))
      const pages = await openedEventPages()
      await Promise.allSettled([...EXTRAS, ...pages].map((path) => save(cache, path)))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      await Promise.all(old.map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

/** Saves the pages of the favourite events, so they open offline without having been visited. */
self.addEventListener('message', (event) => {
  const ids = event.data?.favourites
  if (!Array.isArray(ids)) return
  const pages = ids
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(-KEPT_EVENT_PAGES)
    .map((id) => `/events/${id}/`)
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.allSettled(pages.map((path) => cache.add(path)))),
  )
})

async function page(event, url) {
  const cache = await caches.open(CACHE)
  const key = pageKey(url.pathname)
  const saved = key ? await cache.match(key) : undefined
  const offline = async () => saved ?? (await cache.match(OFFLINE_PAGE)) ?? Response.error()

  const network = fetch(event.request).then(async (response) => {
    if (key && response.ok && !response.redirected) await cache.put(key, response.clone())
    // a removed event
    else if (key && response.status === 404) await cache.delete(key)
    return response
  })
  if (!saved) return network.catch(offline)

  // the network goes on after the wait, and saves what it gets for the next time
  event.waitUntil(network.catch(() => {}))
  const late = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS, saved.clone()))
  return Promise.race([network.catch(offline), late])
}

/** Another size of a picture that comes in several: /_astro/<name>.<hash>_<size>.webp */
async function otherSize(cache, pathname) {
  const picture = /^(\/_astro\/.+?\.[^._]+_)[^/]*\.(webp|avif|jpe?g|png)$/.exec(pathname)
  if (!picture) return undefined
  const other = (await cache.keys()).find((request) => new URL(request.url).pathname.startsWith(picture[1]))
  return other && cache.match(other, { ignoreVary: true })
}

async function ownFile(request) {
  const cache = await caches.open(CACHE)
  // ignoreVary: saved without the page's headers, asked for with them
  const saved = await cache.match(request, { ignoreVary: true })
  if (saved) return saved
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put(request, response.clone())
    return response
  } catch (error) {
    const other = await otherSize(cache, new URL(request.url).pathname)
    if (other) return other
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname === '/embed' || url.pathname.startsWith('/embed/')) return
  if (request.mode === 'navigate') event.respondWith(page(event, url))
  else if (OWN_FILES.test(url.pathname)) event.respondWith(ownFile(request))
})
