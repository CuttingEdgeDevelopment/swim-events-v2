/**
 * Writes /sw.js after the build, from src/sw/sw.js, with the files the home page and the offline page need.
 * The version changes only when the code changes, not with the nightly rebuild's new events, so visitors
 * keep what they saved. Set OFFLINE=off for a build to publish the off switch (src/sw/sw-off.js) instead.
 */
import type { AstroIntegration } from 'astro'
import { createHash } from 'node:crypto'
import { access, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Pages whose text changes only with a release, so a change to them saves them afresh. */
const LEGAL_PAGES = ['/privacy/', '/terms/', '/security/']
const PAGES = ['/', '/offline/', '/about/', ...LEGAL_PAGES]
const FILES = ['/site.webmanifest', '/favicon.svg', '/favicon.ico', '/icons/icon-192.png']
/** Fonts used on the pages; italics and the light weights are saved when first used. */
const FONTS = /\/fonts\/AtkinsonHyperlegibleNext-(Regular|Medium|SemiBold|Bold)\.woff2/g

/** The scripts and styles a page uses, followed through their imports. */
export async function pageAssets(html: string, read: (path: string) => Promise<string>): Promise<string[]> {
  const found = new Set<string>()
  const queue = [...html.matchAll(/\/_astro\/[^"'\s>)?]+\.(?:js|css)/g)].map((match) => match[0])
  while (queue.length) {
    const path = queue.pop()!
    if (found.has(path)) continue
    found.add(path)
    if (!path.endsWith('.js')) continue
    const code = await read(path)
    for (const match of code.matchAll(/["'`](?:\.\/|_astro\/)([^"'`/]+\.(?:js|css))["'`]/g)) {
      queue.push(`/_astro/${match[1]}`)
    }
  }
  return [...found].sort()
}

/** The width saved of a picture that comes in several: sharp enough, without the large ones. */
const PICTURE_WIDTH = 960

/** One size of each picture on the pages; the service worker answers for the other sizes with it. */
export function pagePictures(html: string): string[] {
  const found = [...html.matchAll(/srcset="([^"]+)"/g)].flatMap(([, srcset]) => {
    const sizes = srcset
      .split(',')
      .map((candidate) => candidate.trim().split(/\s+/))
      .filter(([path]) => path.startsWith('/_astro/'))
      .map(([path, width]) => ({ path, width: parseInt(width ?? '', 10) || 0 }))
      .sort((a, b) => a.width - b.width)
    const size = sizes.findLast((one) => one.width <= PICTURE_WIDTH) ?? sizes[0]
    return size ? [size.path] : []
  })
  return [...new Set(found)].sort()
}

export default function serviceWorker(): AstroIntegration {
  return {
    name: 'service-worker',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir)
        const source = (name: string) => readFile(new URL(`../sw/${name}`, import.meta.url), 'utf8')
        const read = (path: string) => readFile(join(dist, path), 'utf8')
        if (process.env.OFFLINE === 'off') {
          await writeFile(join(dist, 'sw.js'), await source('sw-off.js'))
          logger.warn('OFFLINE=off: published the service worker that removes itself')
          return
        }

        const html = (await Promise.all(PAGES.map((page) => read(`${page}index.html`)))).join('\n')
        // one event page too: they all use the same files, and a saved one must still work after a release
        const [eventId] = await readdir(join(dist, 'events')).catch(() => [])
        const eventHtml = eventId ? await read(`events/${eventId}/index.html`) : ''
        const assets = await pageAssets(`${html}\n${eventHtml}`, read)
        const styles = await Promise.all(assets.filter((path) => path.endsWith('.css')).map(read))
        const fonts = [...new Set([html, ...styles].join('\n').match(FONTS) ?? [])].sort()
        const pictures = pagePictures(html)
        const precache = [...PAGES, ...assets, ...pictures, ...fonts, ...FILES]
        // the flags on the home page, which change with the events and so are not part of the version
        const extras = [...new Set(html.match(/\/flags\/[A-Za-z0-9-]+\.svg/g) ?? [])].sort()
        for (const path of [...assets, ...pictures, ...fonts, ...FILES, ...extras]) await access(join(dist, path))

        const template = await source('sw.js')
        const hash = createHash('sha256').update(template + precache.join('\n'))
        // fonts and icons keep their names when they change
        for (const path of [...fonts, ...FILES]) hash.update(await readFile(join(dist, path)))
        // not About: it shows the time of the nightly build
        for (const page of LEGAL_PAGES) hash.update(await read(`${page}index.html`))
        const version = hash.digest('hex').slice(0, 10)
        const worker = template
          .replace("'__VERSION__'", JSON.stringify(version))
          .replace('[/* precache */]', JSON.stringify(precache))
          .replace('[/* extras */]', JSON.stringify(extras))
        await writeFile(join(dist, 'sw.js'), worker)
        logger.info(`Service worker ${version}: ${precache.length} files and ${extras.length} flags`)
      },
    },
  }
}
