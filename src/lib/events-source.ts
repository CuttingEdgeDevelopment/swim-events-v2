/**
 * Where the build gets the events from: the home page (src/pages/index.astro)
 * and the feeds (src/pages/events.json.ts, src/pages/events.ics.ts) all read them here, so they
 * can't disagree about how events are loaded.
 *
 * - A real Supabase URL: the `events` Edge Function, the same way the browser loads them. The build
 *   fails if that doesn't work or answers with no events, and Netlify keeps the last good version live.
 * - The CI placeholder URL (Dependabot runs get no repository variables): the sample events in
 *   tests/fixtures/events.json, with their dates moved so they stay current. SAMPLE_TODAY=2026-12-05
 *   fixes "today" for such a build, so two builds can be compared (scripts/screenshots.mjs).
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

/**
 * The sample events with their dates moved so that `FIXTURE_DAY` becomes `today`. With a `count` above
 * the number of samples they repeat, each round a fortnight further from today (alternating future and
 * past) and with its own ids, which is how the size check (scripts/check-size.mjs) builds a big list.
 */
export function fixtureEvents(today: CalendarDate, count = fixture.length): SwimEvent[] {
  const shift = daysBetween(parseCalendarDate(FIXTURE_DAY), today)
  const move = (date: string, extraDays: number) => {
    const { year, month, day } = parseCalendarDate(date)
    const moved = new Date(Date.UTC(year, month - 1, day + shift + extraDays))
    return isoDate({ year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() })
  }
  const samples = fixture as SwimEvent[]
  return Array.from({ length: Math.max(count, 1) }, (_, index) => {
    const event = samples[index % samples.length]
    const round = Math.floor(index / samples.length)
    const extraDays = Math.ceil(round / 2) * 14 * (round % 2 ? 1 : -1)
    return {
      ...event,
      id: event.id + round * samples.length * 100,
      dateStart: move(event.dateStart, extraDays),
      dateEnd: move(event.dateEnd, extraDays),
    }
  })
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
  if (new URL(supabaseUrl).hostname === PLACEHOLDER_HOST) {
    const sampleDay = process.env.SAMPLE_TODAY ? parseCalendarDate(process.env.SAMPLE_TODAY) : today
    return { events: fixtureEvents(sampleDay, sampleCount()), source: 'fixture', today: sampleDay }
  }
  return { events: await fetchBuildEvents(supabaseUrl), source: 'supabase', today }
}

/** SAMPLE_EVENT_COUNT from the environment: how many sample events a placeholder build makes (default: the 8 in the file). */
function sampleCount(): number | undefined {
  const count = Number(process.env.SAMPLE_EVENT_COUNT)
  return Number.isInteger(count) && count > 0 ? count : undefined
}

/** PUBLIC_SUPABASE_URL from the process environment or .env, empty when not set. */
export function readSupabaseUrl(): string {
  const { PUBLIC_SUPABASE_URL: url = '' } = { ...loadEnv('production', process.cwd(), 'PUBLIC_'), ...process.env }
  return url
}
