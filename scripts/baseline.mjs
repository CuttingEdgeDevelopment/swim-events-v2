// Records the size of the built home page and its assets, and screenshots of the main views,
// so the Preact rewrite can be compared with today's site. Reads dist/ (run `npm run build` first).
// Usage: node scripts/baseline.mjs [outDir]   (writes baseline.json and PNGs into outDir)
import { createServer } from 'node:http'
import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'

const dist = resolve('dist')
const outDir = resolve(process.argv[2] ?? 'baseline')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ics': 'text/calendar' }

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(path)))
    else out.push(path)
  }
  return out
}

const sizes = { html: { raw: 0, gzip: 0 }, js: { raw: 0, gzip: 0, files: 0 }, css: { raw: 0, gzip: 0, files: 0 } }
const home = await readFile(join(dist, 'index.html'))
sizes.html = { raw: home.length, gzip: gzipSync(home).length }
for (const file of await walk(join(dist, '_astro'))) {
  const kind = extname(file).slice(1)
  if (kind !== 'js' && kind !== 'css') continue
  const data = await readFile(file)
  sizes[kind].raw += data.length
  sizes[kind].gzip += gzipSync(data).length
  sizes[kind].files++
}

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path)
  try {
    await stat(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(await readFile(file))
  } catch {
    res.writeHead(404).end()
  }
}).listen(0)
const base = `http://localhost:${server.address().port}`

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const views = [
  ['desktop-light', { width: 1280, height: 900 }, 'light', ''],
  ['desktop-dark', { width: 1280, height: 900 }, 'dark', ''],
  ['mobile-light', { width: 390, height: 844 }, 'light', ''],
  ['mobile-dark', { width: 390, height: 844 }, 'dark', ''],
  ['filtered-30d', { width: 1280, height: 900 }, 'light', '?when=30d&country=SUI'],
]
const requests = {}
for (const [name, viewport, colorScheme, query] of views) {
  const context = await browser.newContext({ viewport, colorScheme, deviceScaleFactor: 1 })
  const page = await context.newPage()
  let count = 0
  page.on('request', (r) => { if (r.url().startsWith(base)) count++ })
  await page.goto(`${base}/${query}`, { waitUntil: 'networkidle' })
  await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: true })
  requests[name] = count
  await context.close()
}
await browser.close()
server.close()

await writeFile(join(outDir, 'baseline.json'), JSON.stringify({ sizes, localRequests: requests }, null, 2) + '\n')
console.log(JSON.stringify({ sizes, localRequests: requests }, null, 2))
