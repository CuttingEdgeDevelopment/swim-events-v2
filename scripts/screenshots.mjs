// Photographs every page and state with sample events and a fixed date, so a change that should be invisible (or
// should change one thing only) can be checked against the version before it. Next to each PNG it saves the computed
// style of every element, which also catches differences too small to see.
//
//   node scripts/screenshots.mjs take <dir>              builds the site and writes the pictures into <dir>
//   node scripts/screenshots.mjs compare <before> <after>  lists what differs; exits 1 if anything does
//
// Take both sets on the same machine. ONLY=home,embed limits `take` to views whose name contains one of the words.
// Nothing outside the machine is contacted: events, sign-in and the spam check are answered by this script.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

/** The day the sample events were written for: built with it, their dates stay as they are in the file. */
const BUILD_DAY = '2026-12-05'
const QUIET = `${BUILD_DAY}T10:00:00+01:00`
/** A day with an event running ("Happening now"). */
const RUNNING = '2026-12-19T10:00:00+01:00'

const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 900 } }
const themes = {
  light: { colorScheme: 'light' },
  dark: { colorScheme: 'dark' },
  forced: { colorScheme: 'dark', forcedColors: 'active' },
}

const events = JSON.parse(await readFile(new URL('../tests/fixtures/events.json', import.meta.url), 'utf8'))

const submission = (id, status, extra = {}) => ({
  id,
  kind: 'new',
  event_id: null,
  name: `Sample submission ${id}`,
  city: 'Basel',
  country: 'SUI',
  dateStart: '2027-02-06',
  dateEnd: '2027-02-07',
  status,
  review_note: null,
  created_at: '2026-12-01T10:00:00Z',
  reviewed_at: status === 'pending' ? null : '2026-12-03T10:00:00Z',
  ...extra,
})

/** Answers for the signed-in pages, by table. */
const tables = {
  profiles: [
    {
      id: 'sample-user',
      display_name: 'Sam Sample',
      organisation: 'Sample Swim Club',
      terms_accepted_at: '2026-11-01T10:00:00Z',
      level: 'new',
      blocked: false,
    },
  ],
  event_submissions: [
    submission(1, 'pending'),
    submission(2, 'approved'),
    submission(3, 'rejected', { review_note: 'Please add a link to the official announcement.' }),
    submission(4, 'withdrawn'),
  ],
  event_owners: [{ events: events[0] }],
  federations: [{ id: 1, name: 'World Aquatics', abbreviation: 'WA' }],
  series: [{ id: 1, name: 'World Cup' }],
}

const click = (selector) => async (page) => page.locator(selector).filter({ visible: true }).first().click()

/**
 * name, path, and what is special: `now` (the visitor's clock), `events` ('fail' or a list), `signedIn`,
 * `act` (clicks before the picture), `only` (one size).
 */
const views = [
  { name: 'home', path: '/' },
  { name: 'home-running', path: '/', now: RUNNING },
  { name: 'home-past', path: '/', act: click('[role="tab"]:has-text("Past")') },
  { name: 'home-filters', path: '/', act: click('.filters-open') },
  { name: 'home-details', path: '/', now: RUNNING, act: click('.ev-card__more') },
  { name: 'home-share', path: '/', act: click('.event-actions button[aria-label*="Share"], .share-button') },
  { name: 'home-no-match', path: '/?q=zzzz' },
  { name: 'home-nothing-upcoming', path: '/', events: [events[6]] },
  { name: 'home-load-failed', path: '/', events: 'fail' },
  {
    name: 'home-focus',
    path: '/',
    act: async (page) => {
      // a key press first, so the browser shows the focus ring as it does for keyboard users
      await page.keyboard.press('Tab')
      await page.locator('.ev-card .event-link').first().focus()
    },
  },
  { name: 'menu', path: '/', only: 'phone', act: click('.responsive-toggle, button:has-text("Menu")') },
  { name: 'event', path: '/events/1/' },
  { name: 'event-running', path: '/events/2/', now: RUNNING },
  { name: 'event-removed', path: '/events/1/', events: events.slice(1) },
  { name: 'about', path: '/about/' },
  { name: 'privacy', path: '/privacy/' },
  { name: 'terms', path: '/terms/' },
  { name: 'security', path: '/security/' },
  { name: 'not-found', path: '/no-such-page' },
  { name: 'embed', path: '/embed/' },
  { name: 'embed-running', path: '/embed/', now: RUNNING },
  { name: 'embed-nothing-upcoming', path: '/embed/', events: [events[6]] },
  { name: 'embed-load-failed', path: '/embed/', events: 'fail' },
  { name: 'submit-signed-out', path: '/submit/' },
  { name: 'submit-form', path: '/submit/', signedIn: true },
  {
    name: 'submit-errors',
    path: '/submit/',
    signedIn: true,
    act: click('form[data-view="form"] button[type="submit"]'),
  },
  { name: 'account-signed-out', path: '/account/' },
  { name: 'account', path: '/account/', signedIn: true },
]

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
}

async function serve(dist) {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    let file = join(dist, decodeURIComponent(pathname))
    let status = 200
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
      await stat(file)
    } catch {
      file = join(dist, '404.html')
      status = 404
    }
    response.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    response.end(await readFile(file))
  })
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
  return server
}

const json = (body, headers = {}) => ({
  json: body,
  headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers },
})

async function answer(route, view, base) {
  const url = new URL(route.request().url())
  if (url.origin === base) return route.continue()
  if (url.pathname.endsWith('/functions/v1/events')) {
    return view.events === 'fail' ? route.abort() : route.fulfill(json(view.events ?? events))
  }
  if (url.pathname.startsWith('/rest/v1/')) {
    const rows = tables[url.pathname.split('/').pop()] ?? []
    const pending = url.searchParams.get('status') === 'eq.pending'
    const found = pending ? rows.filter((row) => row.status === 'pending') : rows
    return route.fulfill(json(found, { 'content-range': `0-0/${found.length}` }))
  }
  if (url.hostname === 'challenges.cloudflare.com') {
    return route.fulfill({
      contentType: 'text/javascript',
      body: "window.turnstile = { render: () => 'sample', reset() {}, remove() {} }",
    })
  }
  return route.abort()
}

/** The computed style of every element (and its ::before and ::after), shadow roots included. */
function styles(skip) {
  const out = {}
  const read = (element, pseudo, key) => {
    const style = getComputedStyle(element, pseudo)
    if (pseudo && ['none', 'normal'].includes(style.content)) return
    const values = {}
    // custom properties are how a value is named, not how it looks
    for (const name of style) if (!name.startsWith('--')) values[name] = style.getPropertyValue(name)
    out[key + (pseudo ?? '')] = values
  }
  const walk = (element, key) => {
    for (const pseudo of [null, '::before', '::after']) read(element, pseudo, key)
    const children = [...(element.shadowRoot?.children ?? []), ...element.children]
    children.forEach((child, index) => {
      if (['SCRIPT', 'STYLE', 'TEMPLATE'].includes(child.tagName) || child.matches(skip)) return
      const name = child.tagName.toLowerCase() + (child.classList[0] ? `.${child.classList[0]}` : '')
      walk(child, `${key} > ${name}:${index}`)
    })
  }
  walk(document.body, 'body')
  return out
}

async function load(page, address) {
  await page.goto(address, { waitUntil: 'networkidle' })
  // pictures marked "lazy" would be missing below the fold
  await page.evaluate(async () => {
    const images = [...document.images]
    for (const image of images) image.loading = 'eager'
    await Promise.all(images.map((image) => image.decode().catch(() => {})))
    await document.fonts.ready
  })
  await page.waitForTimeout(500)
}

/**
 * The sample rows hold one or two cards, which fit, so they should have no "Show all" card or arrows. CardRow.tsx
 * sometimes keeps them after the window changed size (a full-page picture does that for a moment), so they are
 * hidden here and left out of the styles, and two runs give the same result.
 */
const SHORT_ROW = '.card-row:has(.card-row__end:nth-child(-n + 3))'
const EXTRAS = `${SHORT_ROW} .card-row__end, ${SHORT_ROW} .card-row__arrows`

/** The picture and styles once the page has stopped changing: two readings in a row that are the same. */
async function settled(page) {
  let last
  for (let attempt = 0; attempt < 10; attempt++) {
    await page.waitForTimeout(400)
    const style = JSON.stringify(await page.evaluate(styles, EXTRAS))
    // a full-page picture resizes the window for a moment, which must not set off transitions
    const still = `*, *::before, *::after { transition: none !important } ${EXTRAS} { display: none !important }`
    const picture = await page.screenshot({ fullPage: true, animations: 'disabled', style: still })
    if (last && last.style === style && last.picture.equals(picture)) return last
    last = { picture, style }
  }
  throw new Error('The page kept changing')
}

async function photograph(browser, base, view, size, theme, outDir) {
  const context = await browser.newContext({
    // the pages as the server sends them, not a saved copy
    serviceWorkers: 'block',
    viewport: sizes[size],
    ...themes[theme],
    reducedMotion: 'reduce',
    locale: 'en-GB',
    timezoneId: 'Europe/Zurich',
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  await page.clock.setFixedTime(new Date(view.now ?? QUIET))
  if (view.signedIn) {
    await page.addInitScript(() => {
      const user = { id: 'sample-user', email: 'sam@example.com', aud: 'authenticated' }
      const session = { access_token: 'sample', refresh_token: 'sample', token_type: 'bearer', user }
      localStorage.setItem(
        'sb-placeholder-auth-token',
        JSON.stringify({ ...session, expires_in: 3600, expires_at: 4102444800 }),
      )
    })
  }
  await page.route('**/*', (route) => answer(route, view, base))
  await load(page, base + view.path)
  if (view.act) {
    await view.act(page)
    // away from where the skip link appears on hover
    await page.mouse.move(sizes[size].width - 1, 1)
    await page.waitForTimeout(500)
  }
  // where the page happens to be scrolled would move the pinned header around in a full-page picture
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const name = `${view.name}.${size}.${theme}`
  const { picture, style } = await settled(page)
  await writeFile(join(outDir, `${name}.png`), picture)
  await writeFile(join(outDir, `${name}.styles.gz`), gzipSync(style))
  await context.close()
}

async function take(outDir) {
  const work = await mkdtemp(join(tmpdir(), 'screenshots-'))
  const dist = join(work, 'dist')
  execFileSync('npx', ['astro', 'build', '--outDir', dist], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
      PUBLIC_SUPABASE_KEY: 'placeholder',
      SAMPLE_TODAY: BUILD_DAY,
      SAMPLE_EVENT_COUNT: '',
    },
  })
  await mkdir(outDir, { recursive: true })
  const server = await serve(dist)
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const words = process.env.ONLY?.split(',')
  const jobs = []
  for (const view of views.filter((v) => !words || words.some((word) => v.name.includes(word)))) {
    for (const size of view.only ? [view.only] : Object.keys(sizes)) {
      for (const theme of Object.keys(themes)) jobs.push([view, size, theme])
    }
  }
  const failed = []
  const total = jobs.length
  try {
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (jobs.length) {
          const [view, size, theme] = jobs.shift()
          try {
            await photograph(browser, base, view, size, theme, outDir)
          } catch (error) {
            failed.push(`${view.name}.${size}.${theme}: ${error.message.split('\n')[0]}`)
          }
        }
      }),
    )
  } finally {
    await browser.close()
    server.close()
    await rm(work, { recursive: true, force: true })
  }
  console.log(`${total - failed.length} of ${total} pictures in ${outDir}`)
  if (failed.length) {
    console.error(failed.join('\n'))
    process.exitCode = 1
  }
}

/** Edges of text and curves can be drawn a hair differently from run to run; a real change also shows in the styles. */
const NOISE = 0.0001

/** The share of pixels that differ between two PNGs, worked out on a canvas. 1 when the sizes differ. */
async function pixelDifference(page, before, after) {
  return page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image()
          image.src = `data:image/png;base64,${source}`
          await image.decode()
          const canvas = new OffscreenCanvas(image.width, image.height)
          const draw = canvas.getContext('2d')
          draw.drawImage(image, 0, 0)
          return draw.getImageData(0, 0, image.width, image.height)
        }),
      )
      if (a.width !== b.width || a.height !== b.height) return 1
      const [x, y] = [new Uint32Array(a.data.buffer), new Uint32Array(b.data.buffer)]
      let different = 0
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) different++
      return different / x.length
    },
    [before.toString('base64'), after.toString('base64')],
  )
}

/** Style values that differ between two saved sets, as "element | property: before → after". */
function styleDifferences(before, after) {
  const [a, b] = [before, after].map((data) => JSON.parse(gunzipSync(data)))
  const out = []
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!a[key] || !b[key]) out.push(`${key} | only ${a[key] ? 'before' : 'after'}`)
    else
      for (const name of new Set([...Object.keys(a[key]), ...Object.keys(b[key])])) {
        if (a[key][name] !== b[key][name]) out.push(`${key} | ${name}: ${a[key][name]} → ${b[key][name]}`)
      }
  }
  return out
}

async function compare(beforeDir, afterDir) {
  const names = async (dir) => (await readdir(dir)).filter((file) => file.endsWith('.png') || file.endsWith('.gz'))
  const [before, after] = await Promise.all([names(beforeDir), names(afterDir)])
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const page = await browser.newPage()
  let different = 0
  for (const file of [...new Set([...before, ...after])].sort()) {
    let note = ''
    if (!before.includes(file) || !after.includes(file)) note = `only ${before.includes(file) ? 'before' : 'after'}`
    else {
      const [a, b] = await Promise.all([beforeDir, afterDir].map((dir) => readFile(join(dir, file))))
      if (file.endsWith('.png')) {
        const share = a.equals(b) ? 0 : await pixelDifference(page, a, b)
        if (share > NOISE) note = `${(share * 100).toFixed(3)}% of pixels`
      } else {
        const lines = styleDifferences(a, b)
        if (lines.length) note = `${lines.length} style values\n    ${lines.slice(0, 5).join('\n    ')}`
      }
    }
    if (note) {
      different++
      console.log(`${file}: ${note}`)
    }
  }
  await browser.close()
  console.log(different ? `${different} files differ` : `No differences in ${before.length} files`)
  if (different) process.exitCode = 1
}

const [command, first, second] = process.argv.slice(2)
if (command === 'take' && first) await take(resolve(first))
else if (command === 'compare' && first && second) await compare(resolve(first), resolve(second))
else {
  console.error('Usage: node scripts/screenshots.mjs take <dir> | compare <before> <after>')
  process.exitCode = 1
}
