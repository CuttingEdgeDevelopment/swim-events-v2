import '../../styles/event-list.scss'
import { useEffect, useState } from 'preact/hooks'
import { eventProgress, eventTiming, localToday } from '../../lib/countdown'
import { COUNTDOWN_TEXT, unitText } from '../../lib/countdown-text'
import { initClickTracking } from '../../lib/analytics'
import { parseLocation } from '../../lib/locations'
import { autoRefresh } from '../../lib/auto-refresh'
import { fetchEvents, type SwimEvent } from '../../lib/supabase'
import { EventDates } from '../events/EventDates'
import { EventDetails } from '../events/EventDetails'
import { EventName } from '../events/EventName'
import { Flag } from '../events/Flag'
import { PlaceText } from '../events/Place'
import { countdownParts, embedOptions, startMoment, widgetEvents } from './model'

const LABELS = { days: ['day', 'days'], hours: ['hour', 'hours'], minutes: ['min', 'min'] } as const

/** How often the "Next up" countdown is refreshed: often enough for exact minutes, without a timer per second. */
const TICK_MS = 5_000

/** The event name as a plain link to its website (no `event-link` class), for the stripes. */
function PlainName({ event }: { event: SwimEvent }) {
  if (!event.link) return <>{event.name}</>
  return (
    <a
      href={event.link}
      target="_blank"
      rel="noopener noreferrer"
      data-track="official_link"
      data-event-id={event.id}
      data-event-name={event.name.replace(/\s+/g, ' ').trim()}
    >
      {event.name}
      <span class="sr-only"> (opens in new tab)</span>
    </a>
  )
}

/** One line of the "Happening now" stripe: name, place and which day it is. */
function LiveItem({ event }: { event: SwimEvent }) {
  const { day, total } = eventProgress(event.dateStart, event.dateEnd, localToday())
  const when = total > 1 ? `Day ${day} of ${total}` : ''
  return (
    <li class="live-strip__item">
      <span class="live-strip__name">
        <PlainName event={event} />
      </span>{' '}
      <span class="live-strip__details">
        <PlaceText event={event} />
        {when && ` · ${when}`}
      </span>
    </li>
  )
}

/** The "Next up" box: a big countdown to the start (first day, start time), then name, place and dates. */
function NextUp({ event, now }: { event: SwimEvent; now: Date }) {
  const code = parseLocation(event)?.code
  const parts = countdownParts(startMoment(event), now)
  return (
    <div class="next-up live-strip">
      <p class="next-up__countdown">
        {(['days', 'hours', 'minutes'] as const).map((key) => (
          <span class="next-up__part" key={key}>
            <span class="next-up__number">
              {key === 'days' ? String(parts[key]) : String(parts[key]).padStart(2, '0')}
            </span>
            <span class="next-up__unit">{LABELS[key][parts[key] === 1 ? 0 : 1]}</span>
          </span>
        ))}
      </p>
      <h3 class="next-up__name">
        <PlainName event={event} />
      </h3>
      {/* Place and dates as on the cards: two lines on a phone, one line from tablet up */}
      <p class="next-up__details">
        <span>
          {code && <Flag code={code} />}
          <PlaceText event={event} />
        </span>{' '}
        <span class="event-card__sep" aria-hidden="true">
          {'· '}
        </span>
        <span class="event-card__dates">
          <EventDates event={event} />
        </span>
      </p>
    </div>
  )
}

/** One card in the widget's Upcoming list: the home page's card without the calendar and share buttons. */
function Card({ event, today }: { event: SwimEvent; today: ReturnType<typeof localToday> }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const daysToGo = timing.kind === 'upcoming' ? timing.daysToGo : null
  const code = parseLocation(event)?.code
  return (
    <li class="event-card">
      <div class="event-card__info">
        {/* The widget's list sits under an h2, so the names are h3 */}
        <h3 class="event-card__name">
          <EventName event={event} />
        </h3>
        <p class="event-card__meta">
          <span>
            {code && <Flag code={code} />}
            <PlaceText event={event} />
          </span>{' '}
          <span class="event-card__sep" aria-hidden="true">
            {'· '}
          </span>
          <span class="event-card__dates">
            <EventDates event={event} />
          </span>
        </p>
        <EventDetails event={event} />
      </div>
      {timing.kind === 'today' && <span class="badge badge--info event-card__badge">Starts today</span>}
      {daysToGo === 1 && <span class="badge badge--info event-card__badge">{COUNTDOWN_TEXT.tomorrow}</span>}
      {daysToGo !== null && (
        <p class="event-card__countdown">
          <span class="event-card__number">{daysToGo}</span> <span class="event-card__unit">{unitText(daysToGo)}</span>
        </p>
      )}
    </li>
  )
}

/** Tells the page around the iframe how tall the widget is, so it can drop the scrollbar. */
function reportHeight(): () => void {
  if (window.parent === window) return () => {}
  const send = () =>
    window.parent.postMessage(
      { type: 'swim-events:height', height: Math.ceil(document.body.getBoundingClientRect().height) },
      '*',
    )
  const observer = new ResizeObserver(send)
  observer.observe(document.body)
  send()
  return () => observer.disconnect()
}

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'done'; events: SwimEvent[] }

/**
 * The upcoming-events widget (src/pages/embed.astro), shown in an iframe on other sites. The page is static and
 * its options are in the query string, so the island runs in the browser only (`client:only`); the page's own
 * markup stands in until it starts. It loads the events, shows the running ones under "Happening now", counts
 * down to the next one when none is running, and lists the following `limit` events.
 */
export function EmbedWidget() {
  const [options] = useState(() => embedOptions(new URLSearchParams(location.search)))
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    initClickTracking()
    const stopReporting = reportHeight()
    // Loads now and again every two hours (see auto-refresh.ts). When a later load fails, the list on screen stays.
    const stopRefreshing = autoRefresh(async () => {
      try {
        const events = await fetchEvents()
        setNow(new Date())
        setLoad({ state: 'done', events })
        return true
      } catch (error) {
        console.error('Loading events failed:', error)
        setLoad((current) => (current.state === 'done' ? current : { state: 'failed' }))
        return false
      }
    })
    return () => {
      stopRefreshing()
      stopReporting()
    }
  }, [])

  const today = localToday(now)
  const { live, next, upcoming } =
    load.state === 'done' ? widgetEvents(load.events, options, now) : { live: [], next: null, upcoming: [] }

  // While a "Next up" countdown shows, look again every few seconds. At zero the event has started
  // and moves up to "Happening now" on its own, since all of this is worked out from the clock.
  const counting = next !== null
  useEffect(() => {
    if (!counting) return
    const timer = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [counting])

  const heading = options.heading ? 'embed__heading' : 'embed__heading sr-only'
  const status =
    load.state === 'loading'
      ? 'Loading events…'
      : load.state === 'failed'
        ? 'The events couldn’t be loaded. Please try again later.'
        : upcoming.length
          ? ''
          : 'No upcoming events right now.'

  return (
    <main class="embed__main">
      <section id="live" class="embed__section" aria-labelledby="live-heading" hidden={!live.length}>
        <h2 id="live-heading" class={heading}>
          Happening now
        </h2>
        <ul class="live-strip">
          {live.map((event) => (
            <LiveItem key={event.id} event={event} />
          ))}
        </ul>
      </section>
      <section id="next" class="embed__section" aria-labelledby="next-heading" hidden={!next}>
        <h2 id="next-heading" class={heading}>
          Next up
        </h2>
        {next ? <NextUp event={next} now={now} /> : <div class="next-up live-strip" />}
      </section>
      <h2 id="embed-heading" class={heading}>
        Upcoming
      </h2>
      <p id="embed-status" class="embed__status" role="status">
        {status}
      </p>
      <ul id="embed-events" class="event-list" aria-labelledby="embed-heading">
        {upcoming.map((event) => (
          <Card key={event.id} event={event} today={today} />
        ))}
      </ul>
      <p class="embed__more">
        <a href="https://swim-events.com/" target="_blank" rel="noopener">
          All events on the calendar<span class="sr-only"> (opens in new tab)</span>
        </a>
      </p>
    </main>
  )
}
