// Checks that the built site works without a connection and that a new release replaces the old one.
// Usage: npm run build && npm run test:offline
// It serves dist/ itself and answers the events call with tests/fixtures/events.json, so it needs no Supabase.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}
const fixtures = JSON.parse(await readFile('tests/fixtures/events.json', 'utf8'))
// an event the build doesn't have, so only the saved list can show it offline
const added = { ...fixtures[0], id: 999_001, name: 'Offline Test Meet', dateStart: '2099-03-01', dateEnd: '2099-03-02' }

let worker = await readFile('dist/sw.js', 'utf8')
let down = false
let noEvents = false
let slow = false

const server = createServer(async (request, response) => {
  if (down) return request.socket.destroy()
  const { pathname } = new URL(request.url, 'http://localhost')
  if (slow && request.headers.accept?.includes('text/html')) await new Promise((done) => setTimeout(done, 8000))
  // /events/<id>/<name> is answered with /events/<id>/, as netlify.toml does
  const path = pathname.replace(/^(\/events\/\d+)\/[^/]+$/, '$1/')
  let file = join('dist', decodeURIComponent(path))
  let status = 200
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
    await stat(file)
  } catch {
    file = 'dist/404.html'
    status = 404
  }
  response.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
  response.end(pathname === '/sw.js' ? worker : await readFile(file))
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const base = `http://localhost:${server.address().port}`

const browser = await chromium.launch()
const context = await browser.newContext({ timezoneId: 'Europe/Zurich' })
await context.route(
  (url) => url.origin !== base,
  (route) => {
    if (!route.request().url().endsWith('/functions/v1/events')) return route.abort()
    if (down) return route.abort('internetdisconnected')
    if (noEvents) return route.abort()
    return route.fulfill({ json: [...fixtures, added], headers: { 'access-control-allow-origin': '*' } })
  },
)
const page = await context.newPage()

const offline = async (on) => {
  down = on
  await context.setOffline(on)
}
const bar = page.locator('.offline-bar')
const submitLinks = page.locator('li[data-auth] a[href="/submit"], .submit-hint a')
const visibleCount = async (locator) =>
  (await Promise.all((await locator.all()).map((one) => one.isVisible()))).filter(Boolean).length
const savedFiles = () =>
  page.evaluate(async () => {
    const found = {}
    for (const name of await caches.keys()) {
      found[name] = (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname)
    }
    return found
  })
/** Waits for something only the browser's caches can tell; `waitForFunction` doesn't await a promise. */
const until = async (check, what) => {
  for (let tries = 0; tries < 100; tries++) {
    if (await page.evaluate(check)) return
    await page.waitForTimeout(100)
  }
  assert.fail(what)
}
const step = (name) => console.log(`✔ ${name}`)

try {
  await page.goto(base)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByText('Offline Test Meet').first().waitFor()
  assert.equal(await bar.textContent(), '')
  assert.ok((await visibleCount(submitLinks)) > 0, 'Submit is offered online')

  const eventPath = await page.locator('a[href^="/events/"]').first().getAttribute('href')
  await page.goto(base + eventPath)
  await page.locator('h1').waitFor()
  step('the first visit saves the site')

  // a favourite's page is saved without being opened. Its event is taken from the built list (the events call
  // fails, nothing saved), as CI builds with the real events and their pages may not match the sample ones.
  noEvents = true
  await page.evaluate(() => localStorage.clear())
  await page.goto(`${base}/`)
  const card = page.locator('#upcoming-events .ev-card').first()
  const heart = card.locator('.favourite')
  await heart.waitFor()
  const favouriteId = await card.getAttribute('data-event-id')
  assert.notEqual(`/events/${favouriteId}`, eventPath.replace(/\/[^/]*$/, ''), 'not the page opened above')
  await heart.click()
  assert.equal(await heart.getAttribute('aria-pressed'), 'true')
  await page.getByRole('tab', { name: /Favourites/ }).waitFor()
  await until(`caches.match('/events/${favouriteId}/').then(Boolean)`, 'the favourite page is saved')
  step('a favourite gets its own tab and its page is saved')
  // the sample events again, so the list saved on the device is theirs
  noEvents = false
  await page.goto(`${base}/`)
  await page.getByText('Offline Test Meet').first().waitFor()

  await offline(true)
  await page.goto(`${base}/`)
  await page.getByText('Offline Test Meet').first().waitFor()
  await page.getByText(/You’re offline\. List from/).waitFor()
  assert.equal(await visibleCount(submitLinks), 0, 'Submit is hidden offline')
  assert.equal(await page.locator('.refresh-notice__text:visible').count(), 0, 'no second notice')
  step('offline, the home page shows the saved list and hides Submit')

  await page.goto(base + eventPath)
  await page.locator('h1').waitFor()
  await page.getByText('You’re offline.').first().waitFor()
  assert.equal(await page.getByText('This page isn’t saved').count(), 0)
  step('offline, an opened event page shows')

  await page.goto(`${base}/events/${favouriteId}/`)
  await page.locator('h1').waitFor()
  assert.equal(await page.getByText('This page isn’t saved').count(), 0)
  assert.equal(await page.locator('.favourite').getAttribute('aria-pressed'), 'true')
  step('offline, a favourite’s page shows without having been opened')

  for (const [path, heading] of [
    ['/about', 'About'],
    ['/privacy', 'Privacy'],
    ['/terms', 'Terms'],
    ['/security', 'Security'],
  ]) {
    await page.goto(base + path)
    await page.getByRole('heading', { level: 1, name: new RegExp(heading, 'i') }).waitFor()
  }
  step('offline, About and the legal pages show without having been opened')
  await page.goto(`${base}/about`)
  const pictures = await page
    .locator('main img')
    .evaluateAll((images) =>
      Promise.all(
        images.map(async (image) => {
          image.loading = 'eager'
          await image.decode().catch(() => {})
          return image.naturalWidth
        }),
      ),
    )
  assert.ok(pictures.length >= 2 && pictures.every((width) => width > 0), 'every picture on About shows')
  // a sharper screen asks for a size that isn't saved, and gets the saved one
  const largest = await page.evaluate(async () => {
    const image = document.querySelector('main img[srcset]')
    const path = image.srcset.split(',').at(-1).trim().split(' ')[0]
    const response = await fetch(path)
    return { ok: response.ok, saved: !!(await caches.match(path, { ignoreVary: true })) }
  })
  assert.deepEqual(largest, { ok: true, saved: false })
  step('offline, the pictures on About show')

  for (const path of ['/events/999999/never-opened', '/submit', '/account']) {
    await page.goto(base + path)
    await page.getByText('This page isn’t saved on your device yet.').waitFor()
  }
  step('offline, other pages say they are not saved')
  // in a tab of its own: the browser's error page would interrupt the next step
  const embed = await context.newPage()
  await assert.rejects(embed.goto(`${base}/embed/`), 'the embed gets no offline support')
  await embed.close()
  step('the embed is left alone')

  // online for a moment: the embed has no heart
  await offline(false)
  const widget = await context.newPage()
  await widget.goto(`${base}/embed/`)
  await widget.getByText('Offline Test Meet').first().waitFor()
  assert.equal(await widget.locator('.favourite').count(), 0)
  await widget.close()
  await offline(true)
  step('the embed has no heart')

  await page.goto(`${base}/`)
  await bar.getByText(/offline/).waitFor()
  await offline(false)
  await page.waitForFunction(() => document.querySelector('.offline-bar').textContent === '')
  assert.ok((await visibleCount(submitLinks)) > 0, 'Submit is back')
  step('back online, the bar goes and Submit returns')

  slow = true
  const before = Date.now()
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' })
  const waited = Date.now() - before
  assert.ok(waited > 2500 && waited < 6000, `slow connection: the saved page after about 3 s, not ${waited} ms`)
  slow = false
  step('on a very slow connection the saved page shows after 3 seconds')

  const [oldName] = Object.keys(await savedFiles())
  worker = worker.replace(/const VERSION = "[^"]+"/, 'const VERSION = "next"')
  await page.goto(`${base}/`)
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update())
  await until(async () => (await caches.keys()).join() === 'swim-events-next', 'the new release takes over')
  const after = await savedFiles()
  assert.ok(!(oldName in after))
  assert.ok(after['swim-events-next'].some((path) => path.startsWith('/events/')), 'opened event pages are kept')
  step('a new release replaces the old copy and keeps opened event pages')

  worker = await readFile('src/sw/sw-off.js', 'utf8')
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update())
  await until(
    async () => (await caches.keys()).length === 0 && (await navigator.serviceWorker.getRegistrations()).length === 0,
    'nothing stays saved or registered',
  )
  step('the off switch removes everything')
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
