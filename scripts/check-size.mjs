// Fails when a page gets too heavy. Run after `npm run build` (reads dist/). The same two limits apply to every kind
// of page: the home page, an event page, the 404 page and the embed.
//   JavaScript a page loads: at most 150 KB gzip. Mostly the calendar button (about 100 KB, whatever the events)
//   plus the page's own code, so it only grows when code is added.
//   HTML: at most 100 KB gzip, measured on a build with 1000 sample events, the number the site hopes to reach in
//   2 to 3 years. The home page writes the events into its HTML twice (list and island data), so it grows with
//   every event: about 0.08 KB gzip each, 95 KB at 1000 events, so the limit is reached at about 1,060. The daily
//   Events check (.github/workflows/events-check.yml) opens an issue at 700 events, in good time. An event page is
//   the largest one in that build (its series list grows with the series). This script makes the build itself
//   (SAMPLE_EVENT_COUNT, placeholder Supabase URL) into a temporary folder, so the normal build in dist/ is left
//   alone.
// CSS has no limit for now; its size is printed.
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const KB = 1024
const LIMITS = { js: 150 * KB, html: 100 * KB }
const SAMPLE_EVENTS = 1000
const gzipSize = (data) => gzipSync(data, { level: 9 }).length
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`

/**
 * Files under dist/ that a page uses: its scripts, preloads and styles, followed through imports.
 * Imports loaded on demand count too: the calendar button is fetched right after the page shows.
 */
async function assetsOf(dist, html) {
  const found = new Set()
  const queue = [
    ...html.matchAll(/(?:src|href|component-url|renderer-url)=["']?(\/_astro\/[^"'\s>]+\.(?:js|css))/g),
  ].map((m) => m[1])
  while (queue.length) {
    const path = queue.pop()
    if (found.has(path)) continue
    found.add(path)
    if (!path.endsWith('.js')) continue
    const code = await readFile(join(dist, path), 'utf8')
    for (const m of code.matchAll(/(?:from|import)\s*\(?\s*["'`]\.\/([^"'`]+\.js)["'`]/g)) queue.push(`/_astro/${m[1]}`)
  }
  return [...found]
}

/** Size of one built page (a path under dist/, like `index.html`) and of the files it uses. */
async function measurePage(dist, page) {
  const html = await readFile(join(dist, page))
  const assets = await assetsOf(dist, html.toString('utf8'))
  const total = { js: 0, css: 0 }
  for (const path of assets) total[path.endsWith('.css') ? 'css' : 'js'] += gzipSize(await readFile(join(dist, path)))
  return { html: gzipSize(html), ...total }
}

/** The pages to check: the home page, the embed, the 404 and the largest event page (by its HTML). */
async function measure(dist) {
  const largest = { html: -1 }
  for (const entry of await readdir(join(dist, 'events'))) {
    const size = await measurePage(dist, join('events', entry, 'index.html'))
    if (size.html > largest.html) Object.assign(largest, size, { page: `events/${entry}/` })
  }
  return [
    ['Home page', await measurePage(dist, 'index.html')],
    [`Event page (largest, ${largest.page})`, largest],
    ['404 page', await measurePage(dist, '404.html')],
    ['Embed', await measurePage(dist, 'embed/index.html')],
  ]
}

const work = await mkdtemp(join(tmpdir(), 'size-check-'))
let pages
try {
  const out = join(work, 'dist')
  execFileSync('npx', ['astro', 'build', '--outDir', out], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
      PUBLIC_SUPABASE_KEY: 'placeholder',
      SAMPLE_EVENT_COUNT: String(SAMPLE_EVENTS),
    },
  })
  pages = await measure(out)
} finally {
  await rm(work, { recursive: true, force: true })
}

let failed = false
for (const [name, size] of pages) {
  for (const [what, value, limit] of [
    ['JavaScript', size.js, LIMITS.js],
    [`HTML with ${SAMPLE_EVENTS} sample events`, size.html, LIMITS.html],
  ]) {
    const ok = value <= limit
    failed ||= !ok
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${name}, ${what} (gzip): ${kb(value)} of ${kb(limit)} (${Math.round((value / limit) * 100)}%)`,
    )
  }
  console.log(`info ${name}, CSS (gzip, no limit): ${kb(size.css)}`)
}
if (failed) {
  console.error(
    '\nA page got heavier than agreed. Check what was added; to raise a limit on purpose, change LIMITS in scripts/check-size.mjs.',
  )
  process.exit(1)
}
