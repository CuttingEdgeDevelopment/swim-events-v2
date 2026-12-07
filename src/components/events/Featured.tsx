import { eventProgress, eventTiming, hasStarted, type CalendarDate } from '../../lib/countdown'
import { progressText, unitText } from '../../lib/countdown-text'
import { parseLocation } from '../../lib/locations'
import { AddToCalendar } from './Calendar'
import { EventDates } from './EventDates'
import { EventDetails } from './EventDetails'
import { EventName } from './EventName'
import { Flag } from './Flag'
import { PlaceText } from './Place'
import { Icon } from './Icon'
import { ShareButton } from './ShareButton'
import type { ListEvent } from './types'

function Place({ event }: { event: ListEvent }) {
  const code = parseLocation(event)?.code
  return (
    <p class="featured-card__meta">
      {code && <Flag code={code} />}
      <PlaceText event={event} />
    </p>
  )
}

function Actions({ event, today }: { event: ListEvent; today: CalendarDate }) {
  return (
    <div class="event-actions featured-card__calendar">
      <AddToCalendar event={event} />
      <ShareButton event={event} today={today} />
    </div>
  )
}

/** A running event: "Ongoing" or "Starts today", and "2 / 5 days" for meets of more than one day. */
function LiveCard({ event, today }: { event: ListEvent; today: CalendarDate }) {
  // An event that starts today counts as ongoing once its start time (9:00 when unknown) has passed
  const startsToday =
    eventTiming(event.dateStart, event.dateEnd, today).kind === 'today' && !hasStarted(event.startTime)
  const { day, total } = eventProgress(event.dateStart, event.dateEnd, today)
  return (
    <li class="featured-card" id={`event-${event.id}`} data-event-id={event.id} data-event-name={event.name}>
      <div class="featured-card__top">
        {startsToday ? (
          <span class="badge badge--info">
            <Icon name="rocket" /> Starts today
          </span>
        ) : (
          <span class="badge badge--live">
            <Icon name="flame" /> Ongoing
          </span>
        )}
        {/* One-day meets only show the badge, "1 / 1 days" says nothing */}
        {total > 1 && (
          <p class="featured-card__progress">
            <span aria-hidden="true">
              <span class="featured-card__number">{day}</span> / <span>{total}</span> days
            </span>
            <span class="sr-only">{progressText(day, total)}</span>
          </p>
        )}
      </div>
      <div>
        <h3 class="featured-card__name">
          <EventName event={event} />
        </h3>
        <Place event={event} />
        <p class="featured-card__meta">
          <EventDates event={event} />
        </p>
        <EventDetails event={event} featured />
      </div>
      <Actions event={event} today={today} />
    </li>
  )
}

/** The nearest upcoming event, with its countdown. */
function NextCard({ event, today }: { event: ListEvent; today: CalendarDate }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const daysToGo = timing.kind === 'upcoming' ? timing.daysToGo : 0
  return (
    <li
      class="featured-card featured-card--next"
      id={`event-${event.id}`}
      data-event-id={event.id}
      data-event-name={event.name}
    >
      <div>
        <h3 class="featured-card__name">
          <EventName event={event} />
        </h3>
        <Place event={event} />
        <p class="featured-card__meta">
          <EventDates event={event} />
        </p>
        <EventDetails event={event} featured />
      </div>
      <p class="featured-card__countdown">
        <span class="featured-card__number">{daysToGo}</span>{' '}
        <span class="featured-card__unit">{unitText(daysToGo)}</span>
      </p>
      <Actions event={event} today={today} />
    </li>
  )
}

/** The blue cards above the lists: "Happening now" for every running event, else "Next up" for the nearest one. */
export function Featured({
  kind,
  events,
  today,
}: {
  kind: 'live' | 'next' | null
  events: ListEvent[]
  today: CalendarDate
}) {
  return (
    <section id="featured" class="featured" aria-labelledby="featured-heading" hidden={kind === null}>
      <h2 id="featured-heading" class="featured__heading" tabIndex={-1}>
        {kind === 'next' ? 'Next up' : 'Happening now'}
      </h2>
      <ul id="featured-events" class={kind === 'next' ? 'featured__list is-next' : 'featured__list'}>
        {events.map((event) =>
          kind === 'next' ? (
            <NextCard key={event.id} event={event} today={today} />
          ) : (
            <LiveCard key={event.id} event={event} today={today} />
          ),
        )}
      </ul>
    </section>
  )
}
