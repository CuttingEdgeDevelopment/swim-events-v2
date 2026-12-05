import { eventTiming, hasStarted, type CalendarDate } from '../../lib/countdown'
import { listLocation } from '../../lib/locations'
import { rangeText } from './format'
import type { ListEvent } from './types'

/** "Starts in 30 days", "Starts tomorrow", "Starts today" or "Happening now"; nothing once it's over. */
export function shareCountdown(event: ListEvent, today: CalendarDate, now = new Date()): string {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  switch (timing.kind) {
    case 'ongoing':
      return 'Happening now'
    case 'today':
      return hasStarted(event.startTime, now) ? 'Happening now' : 'Starts today'
    case 'upcoming':
      return timing.daysToGo === 1 ? 'Starts tomorrow' : `Starts in ${timing.daysToGo} days`
    default:
      return ''
  }
}

/**
 * The message that goes with a shared link: three lines and, for an event that has not finished,
 * a blank one and a call to action. Past events have no countdown and no calendar line.
 *
 *   Geneva Swim Meet
 *   📍 Geneva, Switzerland
 *   ⏳ Starts in 5 days (12–14 Nov 2026)
 *
 *   📅 Add it to your calendar:
 */
export function shareMessage(event: ListEvent, today: CalendarDate, now = new Date()): string {
  const dates = rangeText(event.dateStart, event.dateEnd)
  const when = shareCountdown(event, today, now)
  const place = listLocation(event)
  return [
    event.name,
    place && `📍 ${place}`,
    when ? `⏳ ${when} (${dates})` : dates,
    when && '\n📅 Add it to your calendar:',
  ]
    .filter(Boolean)
    .join('\n')
}
