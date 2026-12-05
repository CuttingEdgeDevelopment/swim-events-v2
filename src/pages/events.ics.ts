import type { APIRoute } from 'astro'
import { loadBuildEvents } from '../lib/events-source'
import { eventsIcs } from '../lib/feeds'
import { isoDate } from '../lib/countdown'

// The calendar feed (see src/lib/feeds.ts), written at build time from the same events as the home page
export const GET: APIRoute = async () => {
  const { events, today } = await loadBuildEvents()
  return new Response(eventsIcs(events, isoDate(today), new Date()), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  })
}
