import { useContext } from 'preact/hooks'
import { EventPages, LinksInNewTab, pagePath } from './pages'
import type { ListEvent } from './types'

/**
 * The event name. On the home page it links to the event's own page (same tab); until the next build has made
 * that page, the name is plain text. In the embed it links to the event's page in a new tab, and to the event
 * website while there is no page yet.
 */
export function EventName({ event }: { event: ListEvent }) {
  const pages = useContext(EventPages)
  const newTab = useContext(LinksInNewTab)
  const page = pagePath(event, pages)
  if (page) {
    return (
      <a
        class="event-link"
        href={page}
        target={newTab ? '_blank' : undefined}
        rel={newTab ? 'noopener' : undefined}
        data-track="event_page"
        data-event-id={event.id}
        data-event-name={event.name}
      >
        {event.name}
        {newTab && <span class="sr-only"> (opens in new tab)</span>}
      </a>
    )
  }
  if ((pages && !newTab) || !event.link) return <span>{event.name}</span>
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
