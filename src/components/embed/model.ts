import { dateRangeSeparator, eventTiming, formatDateRange, localToday } from '../../lib/countdown'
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
 * - `live`: every event running today (ongoing or starting today), for "Happening now";
 * - `next`: when nothing is running, the next upcoming event, for the "Next up" countdown;
 * - `upcoming`: the following `limit` upcoming events, for the list.
 */
export function widgetEvents(
  events: SwimEvent[],
  { limit, countries }: EmbedOptions,
  today = localToday(),
): { live: SwimEvent[]; next: SwimEvent | null; upcoming: SwimEvent[] } {
  const shown = events
    .filter((event) => !countries.length || countries.includes(parseLocation(event)?.code ?? ''))
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart))
  const kind = (event: SwimEvent) => eventTiming(event.dateStart, event.dateEnd, today).kind
  const live = shown.filter((event) => kind(event) === 'ongoing' || kind(event) === 'today')
  const later = shown.filter((event) => kind(event) === 'upcoming')
  const next = live.length ? null : (later[0] ?? null)
  return { live, next, upcoming: later.slice(next ? 1 : 0, (next ? 1 : 0) + limit) }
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

/** "2–7 Dec 2026" as plain text. */
export function dateText(event: Pick<SwimEvent, 'dateStart' | 'dateEnd'>): string {
  const range = formatDateRange(event.dateStart, event.dateEnd)
  return range.start ? `${range.start}${dateRangeSeparator(range)}${range.end}` : range.end
}
