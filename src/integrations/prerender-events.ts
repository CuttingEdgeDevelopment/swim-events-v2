/**
 * Writes the event lists into the built home page (dist/index.html), so search engines, AI tools
 * and the first paint see every event without running JavaScript. The browser still loads the
 * latest events on every visit and renders the same lists again (src/scripts/events.ts).
 *
 * After `astro build`, this loads the events once through the `events` Edge Function, the same way
 * the browser does, then runs the page's own rendering code on a document made from the built
 * page (happy-dom, with scripts off). The built page shows names, places and dates only: the
 * countdowns depend on the day and the visitor's time zone, so the browser fills them in. It also
 * adds the events that haven't ended as structured data (src/lib/structured-data.ts). The feeds
 * /events.json and /events.ics are built from the same events by their own pages
 * (src/pages/events.json.ts and events.ics.ts, using src/lib/feeds.ts).
 *
 * If the events can't be loaded, the build fails and Netlify keeps the last good version live.
 * Where the events come from, including the sample events for CI builds, is in src/lib/events-source.ts.
 *
 * A scheduled GitHub Actions workflow (.github/workflows/rebuild.yml) rebuilds the site every
 * night, so new events and events that ended move to the right list.
 */
import { readFile, writeFile } from 'node:fs/promises'
import type { AstroIntegration } from 'astro'
import { Window } from 'happy-dom'
import { prerenderEvents } from '../scripts/events'
import { isoDate } from '../lib/countdown'
import { eventsData, jsonLd, SITE } from '../lib/structured-data'
import { loadBuildEvents } from '../lib/events-source'

/** Runs `render` with the browser globals the rendering code uses pointing at `window`. */
function withBrowserGlobals(window: Window, render: () => void): void {
  const names = ['window', 'document', 'location', 'matchMedia', 'requestAnimationFrame'] as const
  const saved = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
  const values = {
    window,
    document: window.document,
    location: window.location,
    matchMedia: window.matchMedia.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
  }
  for (const name of names) {
    Object.defineProperty(globalThis, name, { value: values[name], configurable: true, writable: true })
  }
  try {
    render()
  } finally {
    names.forEach((name, index) => {
      const descriptor = saved[index]
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete (globalThis as Record<string, unknown>)[name]
    })
  }
}

export default function prerenderEventsIntegration(): AstroIntegration {
  return {
    name: 'prerender-events',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { events, source, today } = await loadBuildEvents()
        if (source === 'none') {
          logger.warn('No Supabase URL: the home page is built without events (fine for CI, never for a deploy)')
          return
        }
        if (source === 'fixture') {
          logger.warn('Placeholder Supabase URL: using the sample events (fine for CI, never for a deploy)')
        }

        const file = new URL('index.html', dir)
        const html = await readFile(file, 'utf8')

        const window = new Window({
          url: `${SITE}/`,
          settings: {
            disableJavaScriptEvaluation: true,
            disableJavaScriptFileLoading: true,
            disableCSSFileLoading: true,
            disableIframePageLoading: true,
            navigation: { disableMainFrameNavigation: true, disableChildFrameNavigation: true },
          },
        })
        try {
          window.document.write(html)
          withBrowserGlobals(window, () => prerenderEvents(events, today))

          const script = window.document.createElement('script')
          script.setAttribute('type', 'application/ld+json')
          const isoToday = isoDate(today)
          const data = eventsData(events, isoToday)
          script.textContent = jsonLd(data)
          window.document.head.append(script)
          const doctype = html.match(/^<!doctype[^>]*>/i)?.[0] ?? '<!DOCTYPE html>'
          await writeFile(file, doctype + window.document.documentElement.outerHTML)
          logger.info(
            `Wrote ${events.length} events into index.html, ${(data['@graph'] as unknown[]).length} of them as structured data`,
          )
        } finally {
          await window.happyDOM.close()
        }
      },
    },
  }
}
