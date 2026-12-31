import { useState } from 'preact/hooks'
import { parseCalendarDate, toLocalDate, type CalendarDate } from '../../lib/countdown'
import { groupBy } from '../../lib/filters'
import { CardRow } from './CardRow'
import { EventCard } from './EventCard'
import type { ListEvent } from './types'

const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const startMonth = (event: ListEvent) => monthYear.format(toLocalDate(parseCalendarDate(event.dateStart)))

/**
 * Events by month, each month a row of cards under a heading ("November 2026 (4)"), in the order given. A month
 * opened with "Show all" stays open until the filters change (`resetKey`) or the page is loaded again.
 */
export function UpcomingList({
  events,
  today,
  resetKey,
  idPrefix = '',
}: {
  events: ListEvent[]
  today: CalendarDate
  resetKey: string
  idPrefix?: string
}) {
  const [opened, setOpened] = useState<{ key: string; months: string[] }>({ key: resetKey, months: [] })
  const months = opened.key === resetKey ? opened.months : []
  const setOpen = (month: string, open: boolean) =>
    setOpened({ key: resetKey, months: open ? [...months, month] : months.filter((item) => item !== month) })

  return (
    <ul id={`${idPrefix}upcoming-events`} class="event-groups">
      {groupBy(events, startMonth).map((group) => (
        <li class="event-group" key={group.label}>
          <CardRow
            heading={
              <h3 class="event-group__heading">
                {group.label} <span class="event-group__count">({group.items.length})</span>
              </h3>
            }
            label={group.label}
            endText={`Show all ${group.items.length} in ${group.label}`}
            open={months.includes(group.label)}
            onOpen={() => setOpen(group.label, true)}
            onClose={() => setOpen(group.label, false)}
            listClass="event-list"
          >
            {group.items.map((event) => (
              <EventCard key={event.id} event={event} today={today} idPrefix={idPrefix} />
            ))}
          </CardRow>
        </li>
      ))}
    </ul>
  )
}
