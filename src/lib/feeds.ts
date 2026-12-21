/**
 * The events feeds, `/events.json` and `/events.ics`: every event that hasn't ended, for clubs,
 * apps, calendar subscriptions and AI tools. Built by the pages src/pages/events.json.ts and events.ics.ts
 * from the same events as the home page (src/lib/events-source.ts).
 */
import { eventUrl, SITE } from './structured-data'
import { parseLocation } from './locations'
import type { SwimEvent } from './supabase'

/** Events that haven't ended by `today` ("2026-11-21"), in date order. */
export function upcomingEvents(events: SwimEvent[], today: string): SwimEvent[] {
  return events
    .filter((event) => event.dateEnd.slice(0, 10) >= today)
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart) || a.id - b.id)
}

/** The event's own page, e.g. https://swim-events.com/events/17/swiss-swim-open. The feeds hold only built events, which all have one. */
const eventPage = eventUrl

/** The JSON feed: where it comes from, when it was built, and the events. */
export function eventsJson(events: SwimEvent[], today: string, updated: string): string {
  return JSON.stringify(
    {
      source: SITE,
      description:
        'Upcoming swimming events on Swim Events Calendar. Dates are whole days, local to the venue; startTime, when given, is the local time at the venue. Fields without a value are null.',
      updated,
      events: upcomingEvents(events, today).map((event) => {
        const place = parseLocation(event)
        return {
          id: event.id,
          name: event.name,
          dateStart: event.dateStart.slice(0, 10),
          dateEnd: event.dateEnd.slice(0, 10),
          city: place?.city ?? null,
          country: place?.country ?? null,
          countryCode: place?.code ?? null,
          website: event.link || null,
          url: eventPage(event),
          type: event.type ?? 'competition',
          course: event.course ?? null,
          venue: event.venue ?? null,
          host: event.host ?? null,
          startTime: event.startTime ?? null,
          resultsLink: event.resultsLink ?? null,
          ticketsLink: event.ticketsLink ?? null,
          price: event.price ?? null,
          athletes: event.athletes ?? [],
          governingBody: event.federation ?? null,
          series: event.series ?? null,
        }
      }),
    },
    null,
    2,
  )
}

/** Text in an iCalendar value: backslash, semicolon, comma and line breaks are escaped. */
const escapeText = (text: string) => text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, '\\n')

/** Lines are folded after 75 bytes, the rest continuing on a line that starts with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const lines: string[] = []
  let current = ''
  let bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    // Continuation lines start with a space, so they hold one byte less
    if (bytes + size > (lines.length ? 74 : 75)) {
      lines.push(current)
      current = ''
      bytes = 0
    }
    current += char
    bytes += size
  }
  lines.push(current)
  return lines.join('\r\n ')
}

const compact = (isoDate: string) => isoDate.slice(0, 10).replaceAll('-', '')

/** The day after `isoDate`: all-day events end on the day after their last day in iCalendar. */
function nextDay(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return next.toISOString().slice(0, 10).replaceAll('-', '')
}

const COURSES = {
  SCM: 'Short course (25 m)',
  LCM: 'Long course (50 m)',
  SCY: 'Short course (25 yards)',
  OW: 'Open water',
}

/** The details a calendar entry carries in its notes, one per line; empty when there are none. */
function calendarDescription(event: SwimEvent): string {
  return [
    event.link && `Website: ${event.link}`,
    event.series && `Series: ${event.series.name}`,
    event.federation && `${event.federation.name} (${event.federation.abbreviation})`,
    event.course && COURSES[event.course],
    event.host && `Hosted by ${event.host}`,
    event.startTime && `Starts ${event.startTime} (local time)`,
    event.athletes?.length && `Featured: ${event.athletes.join(', ')}`,
    event.price && `Price: ${event.price}`,
    event.ticketsLink && `Tickets: ${event.ticketsLink}`,
    event.resultsLink && `Results: ${event.resultsLink}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** The calendar feed: one all-day entry per event, to subscribe to in any calendar app. */
export function eventsIcs(events: SwimEvent[], today: string, updated: Date): string {
  // "20261123T173000Z"
  const stamp = updated.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Swim Events//Swim Events Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Swim Events',
    'X-WR-CALDESC:Upcoming swimming events from swim-events.com',
    'REFRESH-INTERVAL;VALUE=DURATION:P1D',
    'X-PUBLISHED-TTL:P1D',
  ]
  for (const event of upcomingEvents(events, today)) {
    const place = parseLocation(event)
    const city = place ? `${place.city}, ${place.country}` : (event.city ?? event.location ?? '').trim()
    const where = [event.venue, city].filter(Boolean).join(', ')
    const description = calendarDescription(event)
    lines.push(
      'BEGIN:VEVENT',
      `UID:event-${event.id}@swim-events.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(event.dateStart)}`,
      `DTEND;VALUE=DATE:${nextDay(event.dateEnd)}`,
      `SUMMARY:${escapeText(event.name)}`,
      ...(where ? [`LOCATION:${escapeText(where)}`] : []),
      ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
      `URL:${eventPage(event)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
