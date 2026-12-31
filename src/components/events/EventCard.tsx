import type { CalendarDate } from '../../lib/countdown'
import { AddToCalendar } from './Calendar'
import { CardFrame, type CardMode } from './CardFrame'
import { FavouriteButton } from './FavouriteButton'
import { ShareButton } from './ShareButton'
import type { ListEvent } from './types'

export type { CardMode }

/**
 * One event card of the site, for the Upcoming list and the blue "Happening now" and "Next up" cards,
 * with Add to calendar, Share and the heart.
 */
export function EventCard({
  event,
  today,
  mode = 'list',
  idPrefix,
}: {
  event: ListEvent
  today: CalendarDate
  mode?: CardMode
  idPrefix?: string
}) {
  return (
    <CardFrame
      event={event}
      today={today}
      mode={mode}
      idPrefix={idPrefix}
      actions={
        <div class="event-actions ev-card__actions">
          <AddToCalendar event={event} />
          <ShareButton event={event} today={today} />
          <FavouriteButton event={event} today={today} />
        </div>
      }
    />
  )
}
