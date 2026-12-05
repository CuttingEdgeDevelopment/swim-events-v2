/**
 * Where the build gets the events from: the home page (src/integrations/prerender-events.ts)
 * and the feeds (src/pages/events.json.ts, src/pages/events.ics.ts) all read them here, so they
 * can't disagree about how events are loaded.
 *
 * - A real Supabase URL: the `events` Edge Function, the same way the browser loads them. The build
 *   fails if that doesn't work or answers with no events, and Netlify keeps the last good version live.
 * - The CI placeholder URL (Dependabot runs get no repository variables): the sample events in
 *   tests/fixtures/events.json, with their dates moved so they stay current.
 * - No URL at all: no events, with a warning. Fine for a local build, never for a deploy.
 */
import { loadEnv } from 'vite'
import fixture from '../../tests/fixtures/events.json'
import { daysBetween, isoDate, parseCalendarDate, type CalendarDate } from './countdown'
import { safeLinks } from './safe-links'
import { SITE } from './structured-data'
import type { SwimEvent } from './supabase'

export const PLACEHOLDER_HOST = 'placeholder.supabase.co'
const TIME_ZONE = 'Europe/Zurich'
/** The day the sample events were written for; their dates move by the days since. */
const FIXTURE_DAY = '2026-12-05'

/** Today in Zurich, where the site is run; the browser re-sorts the lists for each visitor's own date. */
export function todayInZurich(now = new Date()): CalendarDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(now)
    .reduce<Record<string, number>>((all, part) => ({ ...all, [part.type]: Number(part.value) }), {})
  return { year: parts.year, month: parts.month, day: parts.day }
}

/** The sample events with their dates moved so that `FIXTURE_DAY` becomes `today`. */
export function fixtureEvents(today: CalendarDate): SwimEvent[] {
  const shift = daysBetween(parseCalendarDate(FIXTURE_DAY), today)
  const move = (date: string) => {
    const { year, month, day } = parseCalendarDate(date)
    const moved = new Date(Date.UTC(year, month - 1, day + shift))
    return isoDate({ year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() })
  }
  return (fixture as SwimEvent[]).map((event) => ({
    ...event,
    dateStart: move(event.dateStart),
    dateEnd: move(event.dateEnd),
  }))
}

/** Loads the events through the `events` Edge Function. Throws when that fails or no events come back. */
export async function fetchBuildEvents(supabaseUrl: string): Promise<SwimEvent[]> {
  const url = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/events`
  // The function only answers the site's own origins
  const response = await fetch(url, { headers: { Origin: SITE }, signal: AbortSignal.timeout(30_000) }).catch(
    (error: Error) => {
      throw new Error(`Loading events failed: ${error.message} (${url})`, { cause: error })
    },
  )
  if (!response.ok) throw new Error(`Loading events failed: HTTP ${response.status} from ${url}`)

  const events = (await response.json()) as SwimEvent[]
  // The site never has zero events, so an empty answer means something broke on the database side
  if (!Array.isArray(events) || events.length === 0) throw new Error(`Loading events failed: no events from ${url}`)
  return safeLinks(events)
}

export type BuildEvents = {
  events: SwimEvent[]
  source: 'supabase' | 'fixture' | 'none'
  /** Today in Zurich, as the build sees it. */
  today: CalendarDate
}

/** The events for this build, from the Supabase URL in the environment or the given `supabaseUrl`. */
export async function loadBuildEvents(
  supabaseUrl: string = readSupabaseUrl(),
  today: CalendarDate = todayInZurich(),
): Promise<BuildEvents> {
  if (!supabaseUrl) return { events: [], source: 'none', today }
  if (new URL(supabaseUrl).hostname === PLACEHOLDER_HOST) return { events: fixtureEvents(today), source: 'fixture', today }
  return { events: await fetchBuildEvents(supabaseUrl), source: 'supabase', today }
}

/** PUBLIC_SUPABASE_URL from the process environment or .env, empty when not set. */
export function readSupabaseUrl(): string {
  const { PUBLIC_SUPABASE_URL: url = '' } = { ...loadEnv('production', process.cwd(), 'PUBLIC_'), ...process.env }
  return url
}
