import {
  DEFAULT_START_TIME,
  dateRangeSeparator,
  eventTiming,
  formatDateRange,
  hasStarted,
  localToday,
  parseCalendarDate,
} from '../../lib/countdown'
import { countryCode } from '../../lib/countries'
import { parseLocation } from '../../lib/locations'
import type { SwimEvent } from '../../lib/supabase'

const DEFAULT_LIMIT = 5
const MAX_LIMIT = 20

export type EmbedOptions = { limit: number; countries: string[]; heading: boolean }

/** Reads `?limit=`, `?country=` and `?heading=` with safe defaults. */
export function embedOptions(params: URLSearchParams): EmbedOptions {
  const limit = Number.parseInt(params.get('limit') ?? '', 10)
  const countries = (params.get('country') ?? '')
    .split(',')
    .map((code) => countryCode(code.trim()))
    .filter((code): code is string => !!code)
  return {
    limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), MAX_LIMIT) : DEFAULT_LIMIT,
    countries,
    heading: params.get('heading') !== '0',
  }
}

/**
 * What the widget shows, in date order and optionally only in some countries:
 * - `live`: every event that is running, for "Happening now": started on an earlier day, or today and past its
 *   start time (09:00 when none is given);
 * - `next`: when nothing is running, the next event that has not started, for the "Next up" countdown;
 * - `upcoming`: the following `limit` events that have not started, for the list.
 * An event starting today stays in "Next up" or the list until its start time.
 */
export function widgetEvents(
  events: SwimEvent[],
  { limit, countries }: EmbedOptions,
  now = new Date(),
): { live: SwimEvent[]; next: SwimEvent | null; upcoming: SwimEvent[] } {
  const today = localToday(now)
  const shown = events
    .filter((event) => !countries.length || countries.includes(parseLocation(event)?.code ?? ''))
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart))
  const kind = (event: SwimEvent) => eventTiming(event.dateStart, event.dateEnd, today).kind
  const started = (event: SwimEvent) => kind(event) === 'ongoing' || (kind(event) === 'today' && hasStarted(event.startTime, now))
  const live = shown.filter(started)
  const later = shown.filter((event) => !started(event) && (kind(event) === 'upcoming' || kind(event) === 'today'))
  const next = live.length ? null : (later[0] ?? null)
  return { live, next, upcoming: later.slice(next ? 1 : 0, (next ? 1 : 0) + limit) }
}

/** The moment `event` starts: its first day at its start time (09:00 when none is given), on the visitor's clock. */
export function startMoment(event: Pick<SwimEvent, 'dateStart' | 'startTime'>): Date {
  const { year, month, day } = parseCalendarDate(event.dateStart)
  const [hours, minutes] = (/^\d{2}:\d{2}$/.test(event.startTime ?? '') ? event.startTime! : DEFAULT_START_TIME)
    .split(':')
    .map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

export type CountdownParts = { days: number; hours: number; minutes: number }

/** Whole days, hours and minutes left until `target`, never below zero. Rounds up to the next minute. */
export function countdownParts(target: Date, now: Date = new Date()): CountdownParts {
  const totalMinutes = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 60_000))
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  }
}

/** "Sat 24 – Sun 25 Oct 2026" as plain text. */
export function dateText(event: Pick<SwimEvent, 'dateStart' | 'dateEnd'>): string {
  const range = formatDateRange(event.dateStart, event.dateEnd, { weekdays: true })
  return range.start ? `${range.start}${dateRangeSeparator(range)}${range.end}` : range.end
}
