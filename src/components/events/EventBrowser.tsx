import '../../styles/event-list.scss'
import '../../styles/event-browser.scss'
import { useEffect, useRef, useState } from 'preact/hooks'
import { localToday, type CalendarDate } from '../../lib/countdown'
import {
  filtersFromUrl,
  filtersToUrl,
  hasFilters,
  NO_FILTERS,
  pastYearFromUrl,
  pastYearToUrl,
  type EventFilters,
} from '../../lib/filters'
import { fetchEvents } from '../../lib/supabase'
import { FilterBar } from './FilterBar'
import { PastList } from './PastList'
import { Tabs } from './Tabs'
import { UpcomingList } from './UpcomingList'
import { YearChips } from './YearChips'
import {
  countryChips,
  deriveLists,
  filterSummary,
  pastPageSize,
  revealView,
  seriesNames,
  yearChips,
  type Tab,
} from './model'
import { toListEvent, type ListEvent } from './types'

type Props = {
  /** The events as of the build. */
  events: ListEvent[]
  /** The build's date (in Zurich), so the browser first renders what the server did. */
  today: CalendarDate
}

/** How long the event a shared link points to stays outlined; the fade in event-browser.scss matches. */
const HIGHLIGHT_FOR_MS = 3000

const wide = () => matchMedia('(min-width: 768px)').matches

function Message({ children }: { children: preact.ComponentChildren | null }) {
  return (
    <div class="event-message" hidden={children === null}>
      {children}
    </div>
  )
}

/**
 * The event list with its filters and tabs. Rendered to HTML at build time from the build's events and date
 * (every upcoming and past event, with no filter), then, once in the browser, it reads the filters and year
 * from the address, switches to the visitor's own date and to the latest events, and opens a shared event.
 */
export function EventBrowser(props: Props) {
  const [events, setEvents] = useState(props.events)
  const [today, setToday] = useState(props.today)
  // False until the browser has taken over: until then every past event is listed, as in the built page
  const [ready, setReady] = useState(false)
  const [filters, setFilters] = useState<EventFilters>(NO_FILTERS)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [pastYear, setPastYear] = useState('')
  const [pastPages, setPastPages] = useState(1)
  const [expanded, setExpanded] = useState(false)
  const [revealId, setRevealId] = useState<number | null>(null)
  // Counts reveals, so opening the same shared link again restarts the outline
  const [revealCount, setRevealCount] = useState(0)
  const latest = useRef({ events, filters, today })
  latest.current = { events, filters, today }
  const focusPastRow = useRef<number | null>(null)
  const highlight = useRef<ReturnType<typeof setTimeout>>(undefined)

  const here = () => new URL(location.href)

  /** Opens the event a shared link points to, if it is among `list`. Returns whether it was found. */
  const reveal = (list: ListEvent[], current: EventFilters, now: CalendarDate): boolean => {
    const id = /^#event-(\d+)$/.exec(location.hash)
    if (!id) return true
    const view = revealView(list, Number(id[1]), current, now, pastPageSize(true, wide()))
    if (!view) return false

    if (view.clearFilters) {
      setFilters(NO_FILTERS)
      history.replaceState(history.state, '', filtersToUrl(here(), NO_FILTERS))
    }
    setTab(view.tab)
    if (view.tab === 'past') {
      setPastYear(view.pastYear)
      setPastPages(view.pastPages)
      history.replaceState(history.state, '', pastYearToUrl(here(), view.pastYear))
    }
    setRevealId(view.event.id)
    setRevealCount((count) => count + 1)
    return true
  }

  useEffect(() => {
    const now = localToday()
    const fromUrl = filtersFromUrl(here())
    setToday(now)
    setFilters(fromUrl)
    setPastYear(pastYearFromUrl(here()))
    // drops unknown countries and resolves aliases in a shared link (?country=mco becomes MON)
    history.replaceState(history.state, '', filtersToUrl(here(), fromUrl))
    setReady(true)
    const found = reveal(events, fromUrl, now)

    fetchEvents()
      .then((latest) => {
        const list = latest.map(toListEvent)
        setEvents(list)
        if (!found) reveal(list, fromUrl, now)
      })
      // The list from the build stays when the latest events can't be loaded
      .catch(() => undefined)
    // a shared link opened while the page is already showing (pasted into the address bar, or a link on the page)
    const onHashChange = () => {
      const { events: list, filters: current, today: now } = latest.current
      reveal(list, current, now)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
    // once, on mount
  }, [])

  // After a shared link opened its tab: scroll to the event, outline it and move focus there
  useEffect(() => {
    if (revealId === null) return
    const target = document.getElementById(`event-${revealId}`)
    if (!target) return
    const smooth = matchMedia('(prefers-reduced-motion: no-preference)').matches
    const reduce = document.documentElement.classList.contains('reduce-motion')
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center', behavior: smooth && !reduce ? 'smooth' : 'auto' })
    target.classList.remove('is-shared-target')
    // restart the outline when the same link is opened again
    void target.offsetWidth
    target.classList.add('is-shared-target')
    clearTimeout(highlight.current)
    highlight.current = setTimeout(() => target.classList.remove('is-shared-target'), HIGHLIGHT_FOR_MS)
  }, [revealCount])

  // After "Show more": focus the first new row, so keyboard users carry on there
  useEffect(() => {
    if (focusPastRow.current === null) return
    const row = document.querySelectorAll<HTMLElement>('#past-events .past-row')[focusPastRow.current]
    focusPastRow.current = null
    if (row) {
      row.tabIndex = -1
      row.focus()
    }
  }, [pastPages])

  const changeFilters = (next: EventFilters) => {
    setFilters(next)
    setPastPages(1)
    history.replaceState(history.state, '', filtersToUrl(here(), next))
  }

  const { shown, upcoming, past } = deriveLists(events, filters, today)
  const filtered = hasFilters(filters)
  const years = yearChips(past, pastYear)
  const pastList = years.selected === 'all' ? past : past.filter((event) => event.dateStart.startsWith(years.selected))
  const pageSize = pastPageSize(ready, ready && wide())
  const pastShown = pastList.slice(0, pastPages * pageSize)
  const hiddenPast = pastList.length - pastShown.length

  const pickYear = (year: string) => {
    // The newest year is where the tab opens, so it needs nothing in the URL
    const next = year === years.years[0]?.year ? '' : year
    setPastYear(next)
    setPastPages(1)
    history.replaceState(history.state, '', pastYearToUrl(here(), next))
  }

  return (
    <>
      <FilterBar
        filters={filters}
        onChange={changeFilters}
        seriesNames={seriesNames(events, filters, today)}
        countries={countryChips(events, filters, today, tab)}
        expanded={expanded}
        onExpand={() => setExpanded(true)}
        filtered={filtered}
        summary={filterSummary(shown.length, events.length, filters, today)}
      />
      <Tabs
        selected={tab}
        onSelect={setTab}
        tabs={[
          { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
          { id: 'past', label: 'Past', count: past.length },
        ]}
        panels={{
          upcoming: (
            <>
              <UpcomingList events={upcoming} today={today} />
              <Message>
                {upcoming.length > 0 ? null : filtered ? (
                  <>
                    <p>
                      <strong>No upcoming events match your filters.</strong>
                    </p>
                    <p>Try another search, time period or country.</p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong>No upcoming events right now.</strong>
                    </p>
                    <p>New meets show up here as soon as they’re added. Recent results are under Past.</p>
                  </>
                )}
              </Message>
            </>
          ),
          past: (
            <>
              <YearChips years={years.years} selected={years.selected} total={past.length} onSelect={pickYear} />
              <PastList events={pastShown} today={today} allYears={years.selected === 'all'} />
              <button
                id="past-more"
                type="button"
                class="show-more"
                hidden={hiddenPast <= 0}
                onClick={() => {
                  focusPastRow.current = pastShown.length
                  setPastPages(pastPages + 1)
                }}
              >
                Show more{' '}
                <span class="show-more__count">
                  ({hiddenPast} more {hiddenPast === 1 ? 'event' : 'events'})
                </span>
              </button>
              <Message>
                {pastList.length > 0 ? null : past.length > 0 ? (
                  <p>No past events in {years.selected} match your filters.</p>
                ) : (
                  <p>{filtered ? 'No past events match your filters.' : 'No past events yet.'}</p>
                )}
              </Message>
            </>
          ),
        }}
      />
    </>
  )
}
