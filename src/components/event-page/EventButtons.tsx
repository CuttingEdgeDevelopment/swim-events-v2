import { useEffect } from 'preact/hooks'
import type { CalendarDate } from '../../lib/countdown'
import { eventTiming } from '../../lib/countdown'
import { initShare } from '../../scripts/share'
import { AddToCalendar } from '../events/Calendar'
import { Icon } from '../events/Icon'
import { ShareButton } from '../events/ShareButton'
import type { ListEvent } from '../events/types'

function ExternalButton({
  href,
  icon,
  main,
  event,
  children,
}: {
  href: string
  icon: 'globe' | 'trophy' | 'ticket'
  main: boolean
  event: ListEvent
  children: string
}) {
  return (
    <a
      class={main ? 'event-btn event-btn--main' : 'event-btn'}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-track="official_link"
      data-event-id={event.id}
      data-event-name={event.name.replace(/\s+/g, ' ').trim()}
    >
      <Icon name={icon} />
      {children}
      <span class="sr-only"> (opens in new tab)</span>
    </a>
  )
}

/**
 * The row of buttons under the countdown: the official website and the results whenever they are listed (results
 * can be live during an event), the tickets, then Add to calendar and Share. The filled one is the results of an
 * event that has ended, otherwise the website.
 */
export function EventButtons({ event, today, path }: { event: ListEvent; today: CalendarDate; path: string }) {
  useEffect(() => initShare(), [])
  const ended = eventTiming(event.dateStart, event.dateEnd, today).kind === 'past'
  const resultsMain = ended && Boolean(event.resultsLink)
  return (
    <div class="event-btns">
      {event.link && (
        <ExternalButton href={event.link} icon="globe" main={!resultsMain} event={event}>
          Official website
        </ExternalButton>
      )}
      {event.resultsLink && (
        <ExternalButton href={event.resultsLink} icon="trophy" main={resultsMain} event={event}>
          Results
        </ExternalButton>
      )}
      {event.ticketsLink && (
        <ExternalButton href={event.ticketsLink} icon="ticket" main={false} event={event}>
          Tickets
        </ExternalButton>
      )}
      <div class="event-actions">
        <AddToCalendar event={event} labelled path={path} />
        <ShareButton event={event} today={today} path={path} />
      </div>
    </div>
  )
}
