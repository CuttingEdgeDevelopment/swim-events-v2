import type { CalendarDate } from '../../lib/countdown'
import { EventCard } from './EventCard'
import type { ListEvent } from './types'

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
        {events.map((event) => (
          <EventCard key={event.id} event={event} today={today} mode={kind === 'next' ? 'next' : 'live'} />
        ))}
      </ul>
    </section>
  )
}
