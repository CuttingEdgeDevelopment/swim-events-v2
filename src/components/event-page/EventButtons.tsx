import { useEffect } from 'preact/hooks'
import type { CalendarDate } from '../../lib/countdown'
import { initClickTracking } from '../../lib/analytics'
import { initShare } from '../../scripts/share'
import { AddToCalendar } from '../events/Calendar'
import { FavouriteButton } from '../events/FavouriteButton'
import { ShareButton } from '../events/ShareButton'
import type { ListEvent } from '../events/types'

/**
 * The buttons under the countdown, the page's main features, as on the cards: Add to calendar, Share and the heart.
 * The event's own links are in the Quick links list below (QuickLinks).
 */
export function EventButtons({ event, today, path }: { event: ListEvent; today: CalendarDate; path: string }) {
  useEffect(() => {
    // counts the clicks on the Quick links (the page's other links) and on Add to calendar
    initClickTracking()
    initShare()
  }, [])
  return (
    <div class="event-btns">
      <div class="event-actions">
        <AddToCalendar event={event} labelled path={path} />
        <ShareButton event={event} today={today} path={path} />
        <FavouriteButton event={event} today={today} labelled />
      </div>
    </div>
  )
}
