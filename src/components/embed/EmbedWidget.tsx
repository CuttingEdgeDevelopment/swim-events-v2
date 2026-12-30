import '../../styles/card.scss'
import '../../styles/event-list.scss'
import { useEffect, useRef, useState } from 'preact/hooks'
import { localToday } from '../../lib/countdown'
import { initClickTracking } from '../../lib/analytics'
import { autoRefresh } from '../../lib/auto-refresh'
import { fetchEvents, type SwimEvent } from '../../lib/supabase'
import { CardFrame, type CardMode } from '../events/CardFrame'
import { Icon } from '../events/Icon'
import { EventPages, LinksInNewTab } from '../events/pages'
import { countdownParts, embedOptions, startMoment, widgetEvents } from './model'
import { Swimmer } from './Swimmer'

const LABELS = { days: ['day', 'days'], hours: ['hour', 'hours'], minutes: ['min', 'min'] } as const

/** How often the "Next up" countdown is refreshed: often enough for exact minutes, without a timer per second. */
const TICK_MS = 5_000

/** The "Next up" countdown to the start (first day, start time): days, hours and minutes. */
function Countdown({ event, now }: { event: SwimEvent; now: Date }) {
  const parts = countdownParts(startMoment(event), now)
  return (
    <p class="embed-countdown">
      {(['days', 'hours', 'minutes'] as const).map((key) => (
        <span class="embed-countdown__part" key={key}>
          <span class="embed-countdown__number">
            {key === 'days' ? String(parts[key]) : String(parts[key]).padStart(2, '0')}
          </span>
          <span>{LABELS[key][parts[key] === 1 ? 0 : 1]}</span>
        </span>
      ))}
    </p>
  )
}

/** The site's card, with a globe to the event website in place of Add to calendar and Share. */
function Card({ event, today, mode, now }: { event: SwimEvent; today: Today; mode?: CardMode; now?: Date }) {
  return (
    <CardFrame
      event={event}
      today={today}
      mode={mode}
      // the widget's sections are h2, so every name is h3
      level="h3"
      countdown={now && <Countdown event={event} now={now} />}
      actions={
        event.link && (
          <a
            class="embed-website"
            href={event.link}
            target="_blank"
            rel="noopener noreferrer"
            data-track="official_link"
            data-event-id={event.id}
            data-event-name={event.name.replace(/\s+/g, ' ').trim()}
          >
            <Icon name="globe" />
            <span class="sr-only">Event website for {event.name} (opens in new tab)</span>
          </a>
        )
      }
    />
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

type Today = ReturnType<typeof localToday>

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'done'; events: SwimEvent[] }

/**
 * The upcoming-events widget (src/pages/embed.astro), shown in an iframe on other sites. The page is static and
 * its options are in the query string, so the island runs in the browser only (`client:only`); the page's own
 * markup stands in until it starts. It loads the events, shows the running ones under "Happening now", counts
 * down to the events of the nearest day when none is running, and lists the following `limit` events.
 *
 * `pageIds` are the events that had a page of their own when the site was built (see EventPages).
 */
export function EmbedWidget({ pageIds }: { pageIds: number[] }) {
  const [options] = useState(() => embedOptions(new URLSearchParams(location.search)))
  const [pages] = useState(() => new Set(pageIds))
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [now, setNow] = useState(() => new Date())
  const refresh = useRef<() => Promise<boolean>>(null)
  const stateCard = useRef<HTMLDivElement>(null)

  useEffect(() => {
    initClickTracking()
    const stopReporting = reportHeight()
    refresh.current = async () => {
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
    }
    // Loads now and again every two hours (see auto-refresh.ts). When a later load fails, the list on screen stays.
    const stopRefreshing = autoRefresh(refresh.current)
    return () => {
      stopRefreshing()
      stopReporting()
    }
  }, [])

  const retry = () => {
    // the button goes away while loading, so keep the focus on its card
    stateCard.current?.focus()
    setLoad({ state: 'loading' })
    void refresh.current?.()
  }

  const today = localToday(now)
  const { live, next, upcoming } =
    load.state === 'done' ? widgetEvents(load.events, options, now) : { live: [], next: [], upcoming: [] }
  const empty = load.state === 'done' && !live.length && !next.length && !upcoming.length

  // While a "Next up" countdown shows, look again every few seconds. At zero the event has started
  // and moves up to "Happening now" on its own, since all of this is worked out from the clock.
  const counting = next.length > 0
  useEffect(() => {
    if (!counting) return
    const timer = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [counting])

  const heading = options.heading ? 'embed__heading' : 'sr-only'

  return (
    <EventPages.Provider value={pages}>
      <LinksInNewTab.Provider value={true}>
        <main class="embed__main">
          {live.length > 0 && (
            <section class="embed__section" aria-labelledby="live-heading">
              <h2 id="live-heading" class={heading}>
                Happening now
              </h2>
              <ul class="embed-grid">
                {live.map((event) => (
                  <Card key={event.id} event={event} today={today} mode="live" />
                ))}
              </ul>
            </section>
          )}
          {next.length > 0 && (
            <section class="embed__section" aria-labelledby="next-heading">
              <h2 id="next-heading" class={heading}>
                Next up
              </h2>
              <ul class="embed-grid">
                {next.map((event) => (
                  <Card key={event.id} event={event} today={today} mode="next" now={now} />
                ))}
              </ul>
            </section>
          )}
          {upcoming.length > 0 && (
            <section class="embed__section" aria-labelledby="embed-heading">
              <h2 id="embed-heading" class={heading}>
                Upcoming
              </h2>
              <ul class="embed-grid">
                {upcoming.map((event) => (
                  <Card key={event.id} event={event} today={today} />
                ))}
              </ul>
            </section>
          )}
          <div ref={stateCard} class="state-card" tabIndex={-1} hidden={load.state === 'done' && !empty}>
            {load.state === 'loading' && <Swimmer />}
            <div class="embed__message" role="status">
              {load.state === 'loading' && <p>Loading events…</p>}
              {load.state === 'failed' && (
                <>
                  <p>
                    <strong>Couldn’t load the events.</strong>
                  </p>
                  <p>Check your connection and try again.</p>
                </>
              )}
              {empty && (
                <>
                  <p>
                    <strong>No upcoming events right now.</strong>
                  </p>
                  <p>New meets show up here as soon as they’re added.</p>
                </>
              )}
            </div>
            {load.state === 'failed' && (
              <button type="button" class="button button--secondary" onClick={retry}>
                Try again
              </button>
            )}
          </div>
          <p class="embed__more">
            <a href="https://swim-events.com/" target="_blank" rel="noopener">
              All events on the calendar<span class="sr-only"> (opens in new tab)</span>
            </a>
          </p>
        </main>
      </LinksInNewTab.Provider>
    </EventPages.Provider>
  )
}
