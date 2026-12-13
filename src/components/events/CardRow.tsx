import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'

type Props = {
  /** The heading, with its own level and id; the row puts the arrows beside it. */
  heading: ComponentChildren
  /** Names the row for screen readers, e.g. "December 2026". */
  label: string
  /** The words on the last card of the row, e.g. "Show all 6 in December 2026". */
  endText: string
  open: boolean
  onOpen: () => void
  onClose: () => void
  /** Extra class and id of the list of cards. */
  listClass?: string
  listId?: string
  /** The cards, as list items. */
  children: ComponentChildren
}

const smooth = () =>
  matchMedia('(prefers-reduced-motion: no-preference)').matches &&
  !document.documentElement.classList.contains('reduce-motion')

/**
 * One row of event cards that scrolls sideways, as Airbnb's listings do: a peek of the next card on a phone,
 * arrows from tablet up, and a last card that opens the whole row as a grid. A row whose cards all fit has no
 * arrows and no last card. Nothing moves by itself.
 */
export function CardRow({ heading, label, endText, open, onOpen, onClose, listClass, listId, children }: Props) {
  const list = useRef<HTMLUListElement>(null)
  const [overflow, setOverflow] = useState(false)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(true)

  useEffect(() => {
    const element = list.current
    if (!element || open) return
    const measure = () => {
      // the height of the row while all cards are closed; a card that opens grows alone and the others keep it
      if (!element.querySelector('.ev-card--open')) {
        const heights = Array.from(element.children, (child) => child.getBoundingClientRect().height)
        element.style.setProperty('--row-height', `${Math.max(0, ...heights)}px`)
      }
      setOverflow(element.scrollWidth > element.clientWidth + 1)
      setAtStart(element.scrollLeft <= 1)
      setAtEnd(element.scrollLeft + element.clientWidth >= element.scrollWidth - 1)
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const child of Array.from(element.children)) observer.observe(child)
    return () => {
      element.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }, [open, children])

  const scrollBy = (direction: 1 | -1) => {
    const element = list.current
    if (element)
      element.scrollBy({ left: direction * element.clientWidth * 0.9, behavior: smooth() ? 'smooth' : 'auto' })
  }

  const classes = open ? 'card-row is-open' : 'card-row'

  return (
    <div class={classes}>
      <div class="card-row__head">
        {heading}
        {open ? (
          <button type="button" class="card-row__less" onClick={onClose}>
            Show fewer<span class="sr-only"> in {label}</span>
          </button>
        ) : (
          overflow && (
            <div class="card-row__arrows">
              <button type="button" aria-label={`Earlier in ${label}`} disabled={atStart} onClick={() => scrollBy(-1)}>
                <span aria-hidden="true">‹</span>
              </button>
              <button type="button" aria-label={`Later in ${label}`} disabled={atEnd} onClick={() => scrollBy(1)}>
                <span aria-hidden="true">›</span>
              </button>
            </div>
          )
        )}
      </div>
      <ul
        ref={list}
        id={listId}
        class={listClass ? `card-row__list ${listClass}` : 'card-row__list'}
        aria-label={label}
      >
        {children}
        {overflow && !open && (
          <li class="card-row__end">
            <button type="button" onClick={onOpen}>
              {endText}
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
