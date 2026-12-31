import type { ComponentChildren } from 'preact'
import type { CalendarDate } from '../../lib/countdown'
import { KEEP_FINISHED_DAYS } from '../../lib/favourites'
import { PastList } from './PastList'
import { UpcomingList } from './UpcomingList'
import type { ListEvent } from './types'

/** The Favourites tab: running and upcoming events by month, then those finished in the last 30 days. */
export function FavouriteList({
  upcoming,
  finished,
  today,
  resetKey,
  empty,
}: {
  upcoming: ListEvent[]
  finished: ListEvent[]
  today: CalendarDate
  resetKey: string
  /** Shown when there is nothing to list. */
  empty: ComponentChildren
}) {
  return (
    <>
      <p class="favourite-note">Finished events leave this list after {KEEP_FINISHED_DAYS} days.</p>
      <UpcomingList events={upcoming} today={today} resetKey={resetKey} idPrefix="favourite-" />
      {finished.length > 0 && (
        <div class="favourite-finished">
          <h3 class="event-group__heading">
            Finished <span class="event-group__count">({finished.length})</span>
          </h3>
          <PastList events={finished} today={today} allYears={false} idPrefix="favourite-" />
        </div>
      )}
      {upcoming.length + finished.length === 0 && empty}
    </>
  )
}
