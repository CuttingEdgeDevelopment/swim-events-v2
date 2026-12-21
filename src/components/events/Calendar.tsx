import { h } from 'preact'
import { useContext, useEffect, useRef } from 'preact/hooks'
import { listLocation } from '../../lib/locations'
import { EventPages, pagePath } from './pages'
import { ShareOrigin } from './ShareButton'
import type { ListEvent } from './types'

const CALENDARS = "['apple','google','ical','ms365','outlookcom','yahoo']"

// The add-to-calendar-button script is only fetched once there is a button to show
let calendarScript: Promise<unknown> | null = null

/** The site's dark mode is a class on `<html>`, which the calendar button doesn't know about. */
const lightMode = () => (document.documentElement.classList.contains('darkmode') ? 'dark' : 'light')

/** What the button needs from an event, as the component's attributes. */
function buttonAttributes(event: ListEvent, pageUrl: string | null): Record<string, string> {
  const attributes: Record<string, string> = {
    name: event.name,
    'start-date': event.dateStart.slice(0, 10),
    'end-date': event.dateEnd.slice(0, 10),
    location: listLocation(event),
    // the same id every time, so adding an event again updates it instead of duplicating it
    uid: `swim-events-${event.id}`,
    options: CALENDARS,
    // sentence case, for the button and the heading of the calendar list
    'custom-labels': JSON.stringify({ 'label.addtocalendar': 'Add to calendar' }),
    'list-style': 'modal',
    'light-mode': lightMode(),
    'ics-file-name': event.name,
    'hide-branding': '',
    'hide-rich-data': '',
    'data-event-id': String(event.id),
    'data-event-name': event.name.replace(/\s+/g, ' ').trim(),
  }
  // the notes of the calendar entry: the event's page here first, then its own website
  const notes = [
    pageUrl && `Event page: [url]${pageUrl}[/url]`,
    event.link && `Event website: [url]${event.link}[/url]`,
  ]
  if (notes.some(Boolean)) attributes.description = notes.filter(Boolean).join('[br]')
  return attributes
}

/**
 * Holds the button. The add-to-calendar-button component empties itself when it is taken out of the page, and
 * does not fill itself again when it is put back, which is what happens when the list changes order (the first
 * card lost its button). So the button is made here, outside Preact's reach, and made anew each time the holder
 * is put back into the page.
 */
type CalendarHolder = HTMLElement & { make?: () => void; made?: boolean }

/** Defined in the browser only: the page is also built where there is no HTMLElement. */
function defineHolder() {
  if (customElements.get('calendar-holder')) return
  customElements.define(
    'calendar-holder',
    class extends HTMLElement {
      make?: () => void
      made = false

      connectedCallback() {
        if (this.made) this.make?.()
      }
    },
  )
}

/**
 * An "Add to calendar" button (add-to-calendar-button web component) for an all-day event. Screen readers
 * hear "Add to calendar: <event name>", so every button has its own name. The component's script is fetched in
 * the browser and fills the button. `labelled` keeps the text on phones too (the event's own page has room for it).
 */
export function AddToCalendar({
  event,
  labelled = false,
  path,
}: {
  event: ListEvent
  labelled?: boolean
  /** The event's page address, when the button is on that page; on the list it comes from the events that have a page. */
  path?: string
}) {
  const holder = useRef<CalendarHolder>(null)
  const origin = useContext(ShareOrigin)
  const pages = useContext(EventPages)
  const page = path ?? pagePath(event, pages)
  const pageUrl = page ? `${origin}${page}` : null

  useEffect(() => {
    const element = holder.current
    if (!element) return
    defineHolder()
    calendarScript ??= import('add-to-calendar-button')

    // Phones show only the calendar icon, tablets and up the icon and "Add to calendar"
    const phone = window.matchMedia('(max-width: 767.98px)')
    const sync = () => element.firstElementChild?.toggleAttribute('hide-text-label-button', !labelled && phone.matches)
    element.make = () => {
      const button = document.createElement('add-to-calendar-button')
      for (const [name, value] of Object.entries(buttonAttributes(event, pageUrl))) button.setAttribute(name, value)
      element.replaceChildren(button)
      sync()
    }
    element.make()
    element.made = true
    phone.addEventListener('change', sync)
    return () => {
      phone.removeEventListener('change', sync)
      element.made = false
      element.replaceChildren()
    }
  }, [event.id, event.name, event.dateStart, event.dateEnd, event.link, event.city, event.location, pageUrl])

  return h('calendar-holder', { ref: holder, 'data-field': 'calendar' })
}
