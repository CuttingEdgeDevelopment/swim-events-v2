import { eventTiming, type CalendarDate } from '../../lib/countdown'
import { finishedText } from '../../lib/countdown-text'
import { groupBy } from '../../lib/filters'
import { parseLocation } from '../../lib/locations'
import { EventDates } from './EventDates'
import { EventName } from './EventName'
import { FavouriteButton } from './FavouriteButton'
import { Flag } from './Flag'
import { PlaceText } from './Place'
import { startYear } from './model'
import type { ListEvent } from './types'

function PastRow({ event, today, idPrefix }: { event: ListEvent; today: CalendarDate; idPrefix: string }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const code = parseLocation(event)?.code
  return (
    <li class="past-row" id={`${idPrefix}event-${event.id}`} data-event-id={event.id} data-event-name={event.name}>
      <div class="past-row__info">
        <h4 class="past-row__name">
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
          <span class="event-card__dates past-row__dates">
            <EventDates event={event} />
          </span>
        </p>
      </div>
      <p class="past-row__finished">{timing.kind === 'past' ? finishedText(timing.daysAgo) : ''}</p>
      {/* the heart only on the Favourites tab, to take an event off it */}
      {idPrefix && <FavouriteButton event={event} today={today} />}
    </li>
  )
}

/** Past events by year. With one year picked its chip already says which, so the heading is for screen readers. */
export function PastList({
  events,
  today,
  allYears,
  idPrefix = '',
}: {
  events: ListEvent[]
  today: CalendarDate
  allYears: boolean
  idPrefix?: string
}) {
  return (
    <ul id={`${idPrefix}past-events`} class="event-groups">
      {groupBy(events, startYear).map((group) => (
        <li class="event-group" key={group.label}>
          <h3 class={allYears ? 'event-group__heading' : 'event-group__heading sr-only'}>{group.label}</h3>
          <ul class="event-list past-list">
            {group.items.map((event) => (
              <PastRow key={event.id} event={event} today={today} idPrefix={idPrefix} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
