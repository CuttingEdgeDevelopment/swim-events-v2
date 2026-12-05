import type { ListEvent } from './types'

/** The event name, as a link to the event website when there is one. */
export function EventName({ event }: { event: ListEvent }) {
  if (!event.link) return <span>{event.name}</span>
  return (
    <a
      class="event-link"
      href={event.link}
      target="_blank"
      rel="noopener noreferrer"
      data-track="official_link"
      data-event-id={event.id}
      data-event-name={event.name}
    >
      {event.name}
      <span class="sr-only"> (opens in new tab)</span>
    </a>
  )
}
