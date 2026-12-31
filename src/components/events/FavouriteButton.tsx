import type { CalendarDate } from '../../lib/countdown'
import { canFavourite, toggleFavourite, useFavourites } from '../../lib/favourites'
import '../../styles/favourite.scss'
import { Icon } from './Icon'
import type { ListEvent } from './types'

/**
 * The heart: marks an event as a favourite. It shows only in the browser, and not on events that finished more
 * than 30 days ago. `labelled` puts the word beside it, as on the event's own page.
 */
export function FavouriteButton({
  event,
  today,
  labelled,
}: {
  event: ListEvent
  today: CalendarDate
  labelled?: boolean
}) {
  const favourites = useFavourites()
  if (!favourites || !canFavourite(event, today)) return null
  const on = favourites.includes(event.id)
  return (
    <button
      type="button"
      class={labelled ? 'favourite favourite--labelled' : 'favourite'}
      aria-pressed={on}
      onClick={(click) => {
        // on the Favourites tab the card goes with its heart: focus moves to the tab, not to nowhere
        const tab = click.currentTarget.closest('#favourites-panel') && document.getElementById('favourites-tab')
        toggleFavourite(event)
        tab?.focus({ preventScroll: true })
      }}
    >
      <Icon name="heart" />
      <span class={labelled ? undefined : 'sr-only'}>Favourite</span>
      <span class="sr-only"> {event.name}</span>
    </button>
  )
}
