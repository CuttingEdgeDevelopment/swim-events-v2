import { parseCalendarDate, toLocalDate, type CalendarDate } from '../../lib/countdown'
import { groupBy } from '../../lib/filters'
import { EventCard } from './EventCard'
import type { ListEvent } from './types'

const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const startMonth = (event: ListEvent) => monthYear.format(toLocalDate(parseCalendarDate(event.dateStart)))

/** Events by month, each month under a heading ("November 2026"), in the order given. */
export function UpcomingList({ events, today }: { events: ListEvent[]; today: CalendarDate }) {
  return (
    <ul id="upcoming-events" class="event-groups">
      {groupBy(events, startMonth).map((group) => (
        <li class="event-group" key={group.label}>
          <h3 class="event-group__heading">{group.label}</h3>
          <ul class="event-list">
            {group.items.map((event) => (
              <EventCard key={event.id} event={event} today={today} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
