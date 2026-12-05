import type { APIRoute } from 'astro'
import { loadBuildEvents } from '../lib/events-source'
import { eventsJson } from '../lib/feeds'
import { isoDate } from '../lib/countdown'

// The JSON feed (see src/lib/feeds.ts), written at build time from the same events as the home page
export const GET: APIRoute = async () => {
  const { events, today } = await loadBuildEvents()
  return new Response(eventsJson(events, isoDate(today), new Date().toISOString()), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
