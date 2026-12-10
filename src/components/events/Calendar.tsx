import { h } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { listLocation } from '../../lib/locations'
import type { ListEvent } from './types'

const CALENDARS = "['apple','google','ical','ms365','outlookcom','yahoo']"

// The add-to-calendar-button script is only fetched once there is a button to show
let calendarScript: Promise<unknown> | null = null

/** The site's dark mode is a class on `<html>`, which the calendar button doesn't know about. */
const lightMode = () => (document.documentElement.classList.contains('darkmode') ? 'dark' : 'light')

/**
 * An "Add to calendar" button (add-to-calendar-button web component) for an all-day event. Screen readers
 * hear "Add to calendar: <event name>", so every button has its own name. The built page holds the element
 * unstyled; the component's script is fetched in the browser and fills it.
 */
export function AddToCalendar({ event }: { event: ListEvent }) {
  const element = useRef<HTMLElement>(null)

  useEffect(() => {
    const button = element.current
    button?.setAttribute('light-mode', lightMode())
    calendarScript ??= import('add-to-calendar-button')

    // Phones show only the calendar icon, tablets and up the icon and "Add to calendar"
    const phone = window.matchMedia('(max-width: 767.98px)')
    const sync = () => button?.toggleAttribute('hide-text-label-button', phone.matches)
    sync()
    phone.addEventListener('change', sync)
    return () => phone.removeEventListener('change', sync)
  }, [])

  return (
    <div data-field="calendar">
      {h('add-to-calendar-button', {
        ref: element,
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
        'light-mode': 'light',
        'ics-file-name': event.name,
        'hide-branding': '',
        'hide-rich-data': '',
        description: event.link ? `Event website: [url]${event.link}[/url]` : undefined,
        'data-event-id': event.id,
        'data-event-name': event.name.replace(/\s+/g, ' ').trim(),
      })}
    </div>
  )
}
