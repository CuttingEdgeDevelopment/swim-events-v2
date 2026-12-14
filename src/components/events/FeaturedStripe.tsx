import { useEffect, useRef, useState } from 'preact/hooks'
import type { ListEvent } from './types'

type Props = {
  kind: 'live' | 'next' | null
  events: ListEvent[]
}

/**
 * A slim stripe under the pinned header with the names of the events from "Happening now" or "Next up", for
 * when their blue cards have scrolled out of view. It is shown only while the search row is pinned below the
 * header, that is, once the blue cards are above it. Swipe the names sideways; tapping one goes back up to its
 * card. Nothing moves by itself.
 *
 * The stripe takes no room in the page (its box is 0 high, with the bar hanging from it), so showing and hiding it
 * never moves the content; the search row sits under it through --pinned-stripe-height.
 */
export function FeaturedStripe({ kind, events }: Props) {
  const anchor = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  const active = kind !== null && events.length > 0

  useEffect(() => {
    const root = document.documentElement
    const header = document.querySelector<HTMLElement>('body > header')
    let frame = 0
    const update = () => {
      frame = 0
      const element = anchor.current
      if (!element) return
      const pinned = element.getBoundingClientRect().top <= (header?.offsetHeight ?? 0) + 1
      // the header's shadow gives way to the search row's while the row is pinned under it
      root.toggleAttribute('data-search-pinned', pinned)
      setShown(pinned && active)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    addEventListener('scroll', schedule, { passive: true })
    addEventListener('resize', schedule)
    return () => {
      removeEventListener('scroll', schedule)
      removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
      root.style.removeProperty('--pinned-stripe-height')
      root.removeAttribute('data-search-pinned')
    }
  }, [active])

  // tells the search row how far down to pin
  useEffect(() => {
    const root = document.documentElement
    if (!shown || !bar.current) {
      root.style.removeProperty('--pinned-stripe-height')
      return
    }
    const element = bar.current
    const measure = () => root.style.setProperty('--pinned-stripe-height', `${element.offsetHeight}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--pinned-stripe-height')
    }
  }, [shown])

  const goTo = (id: number) => {
    const target = document.getElementById(`event-${id}`)
    if (!target) return
    const smooth =
      matchMedia('(prefers-reduced-motion: no-preference)').matches &&
      !document.documentElement.classList.contains('reduce-motion')
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center', inline: 'center', behavior: smooth ? 'smooth' : 'auto' })
  }

  const title = kind === 'next' ? 'Next up' : 'Happening now'
  return (
    <div ref={anchor} class="featured-stripe">
      {active && shown && (
        <div ref={bar} class="featured-stripe__bar" role="region" aria-label={title}>
          <p class={kind === 'next' ? 'featured-stripe__label is-next' : 'featured-stripe__label'}>
            <span class="featured-stripe__dot" aria-hidden="true" />
            {title}
          </p>
          <ul class="featured-stripe__list">
            {events.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  class="featured-stripe__name"
                  aria-label={`${event.name}, go to its card`}
                  onClick={() => goTo(event.id)}
                >
                  {event.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
