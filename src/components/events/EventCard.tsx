import { eventTiming, type CalendarDate } from '../../lib/countdown'
import { COUNTDOWN_TEXT, unitText } from '../../lib/countdown-text'
import { parseLocation } from '../../lib/locations'
import { AddToCalendar } from './Calendar'
import { Flag } from './Flag'
import { EventDates } from './EventDates'
import { EventDetails } from './EventDetails'
import { EventName } from './EventName'
import { PlaceText } from './Place'
import { ShareButton } from './ShareButton'
import type { ListEvent } from './types'

/** One card in the Upcoming list. */
export function EventCard({ event, today }: { event: ListEvent; today: CalendarDate }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const daysToGo = timing.kind === 'upcoming' ? timing.daysToGo : null
  const code = parseLocation(event)?.code

  return (
    <li class="event-card" id={`event-${event.id}`} data-event-id={event.id} data-event-name={event.name}>
      <div class="event-card__info">
        <h4 class="event-card__name">
          <EventName event={event} />
        </h4>
        <p class="event-card__meta">
          <span>
            {code && <Flag code={code} />}
            <PlaceText event={event} />
          </span>{' '}
          <span class="event-card__sep" aria-hidden="true">
            {'· '}
          </span>
          <span class="event-card__dates">
            <EventDates event={event} />
          </span>
        </p>
        <EventDetails event={event} />
      </div>
      {daysToGo === 1 && <span class="badge badge--info event-card__badge">{COUNTDOWN_TEXT.tomorrow}</span>}
      {daysToGo !== null && (
        <p class="event-card__countdown">
          <span class="event-card__number">{daysToGo}</span> <span class="event-card__unit">{unitText(daysToGo)}</span>
        </p>
      )}
      <div class="event-actions event-card__calendar">
        <AddToCalendar event={event} />
        <ShareButton event={event} today={today} />
      </div>
    </li>
  )
}
