// Fails when the home page gets too heavy. Run after `npm run build` (reads dist/):
//   JavaScript the home page loads: at most 150 KB gzip. Mostly the calendar button (about 100 KB,
//   whatever the events) plus the event list code, so it only grows when code is added.
//   Home page HTML: at most 50 KB gzip, measured on a build with 150 sample events. The events are
//   written into the HTML twice (list and island data), so it grows with every event; 150 is about
//   five times today's list. This script makes that build itself (SAMPLE_EVENT_COUNT, placeholder
//   Supabase URL) into a temporary folder, so the normal build in dist/ is left alone.
// CSS has no limit for now; its size is printed.
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const KB = 1024
const LIMITS = { js: 150 * KB, html: 50 * KB }
const SAMPLE_EVENTS = 150
const gzipSize = (data) => gzipSync(data, { level: 9 }).length
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`

/**
 * Files under dist/ that the home page uses: its scripts, preloads and styles, followed through imports.
 * Imports loaded on demand count too: the calendar button is fetched right after the page shows.
 */
async function homePageAssets(dist, html) {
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

async function measure(dist, label) {
  const html = await readFile(join(dist, 'index.html'))
  const assets = await homePageAssets(dist, html.toString('utf8'))
  const total = { js: 0, css: 0 }
  for (const path of assets) total[path.endsWith('.css') ? 'css' : 'js'] += gzipSize(await readFile(join(dist, path)))
  return { label, html: gzipSize(html), htmlRaw: html.length, ...total }
}

const dist = resolve('dist')
const normal = await measure(dist, 'build as is')

const work = await mkdtemp(join(tmpdir(), 'size-check-'))
let big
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
  big = await measure(out, `${SAMPLE_EVENTS} sample events`)
} finally {
  await rm(work, { recursive: true, force: true })
}

const rows = [
  ['JavaScript (gzip)', normal.js, LIMITS.js],
  [`HTML with ${SAMPLE_EVENTS} sample events (gzip)`, big.html, LIMITS.html],
]
let failed = false
for (const [name, size, limit] of rows) {
  const ok = size <= limit
  failed ||= !ok
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${kb(size)} of ${kb(limit)} (${Math.round((size / limit) * 100)}%)`)
}
console.log(`info HTML of this build (gzip): ${kb(normal.html)}; CSS (gzip, no limit): ${kb(normal.css)}`)
if (failed) {
  console.error(
    '\nThe home page got heavier than agreed. Check what was added; to raise a limit on purpose, change LIMITS in scripts/check-size.mjs.',
  )
  process.exit(1)
}
