import { useContext } from 'preact/hooks'
import { createContext } from 'preact'
import type { CalendarDate } from '../../lib/countdown'
import { Icon } from './Icon'
import { EventPages, pagePath } from './pages'
import { shareMessage } from './share-text'
import type { ListEvent } from './types'

/** The address a shared link starts with. The built page can't know it, so the browser's own comes after hydration. */
export const ShareOrigin = createContext('https://swim-events.com')

/**
 * The Share button after "Add to calendar". It only holds the message and link; opening the share sheet or the
 * menu, copying and counting are done for every button at once by src/scripts/share.ts (initShare), which
 * needs the menu template and status line of ShareMenu.astro on the page.
 */
export function ShareButton({
  event,
  today,
  path,
}: {
  event: ListEvent
  today: CalendarDate
  /** The page address to share, when the button isn't on the list (the event's own page). On the list: the event's page, or its link on the list until the page exists. */
  path?: string
}) {
  const origin = useContext(ShareOrigin)
  const pages = useContext(EventPages)
  return (
    <div class="share">
      <button
        type="button"
        class="share-button"
        data-event-id={event.id}
        data-event-name={event.name.replace(/\s+/g, ' ').trim()}
        data-share-title={event.name}
        data-share-text={shareMessage(event, today)}
        data-share-url={`${origin}${path ?? pagePath(event, pages) ?? `/#event-${event.id}`}`}
        aria-expanded="false"
      >
        <span class="share-button__icon" data-field="share-icon">
          <Icon name="share" />
        </span>
        <span class="share-button__icon" data-field="copied-icon" hidden>
          <Icon name="check" />
        </span>
        <span data-field="share-label">Share</span>
        <span class="sr-only" data-field="share-name">
          {' '}
          {event.name}
        </span>
      </button>
    </div>
  )
}
