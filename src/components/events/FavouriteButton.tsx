import type { CalendarDate } from '../../lib/countdown'
import { canFavourite, toggleFavourite, useFavourites } from '../../lib/favourites'
import '../../styles/favourite.scss'
import { Icon } from './Icon'
import type { ListEvent } from './types'

/**
 * The heart: marks an event as a favourite. It shows only in the browser, and not on events that finished more
 * than 30 days ago.
 */
export function FavouriteButton({ event, today }: { event: ListEvent; today: CalendarDate }) {
  const favourites = useFavourites()
  if (!favourites || !canFavourite(event, today)) return null
  const on = favourites.includes(event.id)
  return (
    <button
      type="button"
      class="favourite"
      title="Favourite"
      aria-pressed={on}
      onClick={(click) => {
        // on the Favourites tab the card goes with its heart: focus moves to the tab, not to nowhere
        const tab = click.currentTarget.closest('#favourites-panel') && document.getElementById('favourites-tab')
        toggleFavourite(event)
        tab?.focus({ preventScroll: true })
      }}
    >
      <Icon name="heart" />
      <span class="sr-only">Favourite {event.name}</span>
    </button>
  )
}
