import { useState } from 'preact/hooks'
import type { CalendarDate } from '../../lib/countdown'
import { CardRow } from './CardRow'
import { EventCard } from './EventCard'
import type { ListEvent } from './types'

/**
 * The blue cards above the lists: "Happening now" for every running event, else "Next up" for the events that
 * start on the nearest day. Several of them are one row of cards, as in the month lists.
 */
export function Featured({
  kind,
  events,
  today,
  resetKey,
}: {
  kind: 'live' | 'next' | null
  events: ListEvent[]
  today: CalendarDate
  resetKey: string
}) {
  const [opened, setOpened] = useState<string | null>(null)
  const open = opened === resetKey
  const title = kind === 'next' ? 'Next up' : 'Happening now'
  return (
    <section id="featured" class="featured" aria-labelledby="featured-heading" hidden={kind === null}>
      <CardRow
        heading={
          <h2 id="featured-heading" class="featured__heading" tabIndex={-1}>
            {title}
            {events.length > 1 && <span class="featured__count"> ({events.length})</span>}
          </h2>
        }
        label={title}
        endText={`Show all ${events.length} ${kind === 'next' ? 'next up' : 'happening now'}`}
        open={open}
        onOpen={() => setOpened(resetKey)}
        onClose={() => setOpened(null)}
        listId="featured-events"
        listClass={kind === 'next' ? 'featured__list is-next' : 'featured__list'}
      >
        {events.map((event) => (
          <EventCard key={event.id} event={event} today={today} mode={kind === 'next' ? 'next' : 'live'} />
        ))}
      </CardRow>
    </section>
  )
}
