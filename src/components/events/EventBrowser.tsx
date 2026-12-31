import '../../styles/event-list.scss'
import '../../styles/event-browser.scss'
import '../../styles/featured.scss'
import '../../styles/card.scss'
import { useEffect, useRef, useState } from 'preact/hooks'
import { isoDate, localToday, toLocalDate, type CalendarDate } from '../../lib/countdown'
import { COUNTDOWN_TEXT } from '../../lib/countdown-text'
import {
  filtersFromUrl,
  filtersToUrl,
  hasFilters,
  NO_FILTERS,
  pastYearFromUrl,
  pastYearToUrl,
  type EventFilters,
} from '../../lib/filters'
import { autoRefresh } from '../../lib/auto-refresh'
import { fetchEvents } from '../../lib/supabase'
import { canFavourite, dropOldFavourites, useFavourites } from '../../lib/favourites'
import {
  closeNotice,
  loadFailed,
  NOTICE_TEXT,
  noticeLine,
  type RefreshNotice as Notice,
} from '../../lib/refresh-notice'
import { rememberList, restoredTab } from '../../lib/list-return'
import { isOffline, readList, saveList, setOffline } from '../../lib/offline'
import { initClickTracking } from '../../lib/analytics'
import { initShare } from '../../scripts/share'
import { Featured } from './Featured'
import { FavouriteList } from './FavouriteList'
import { FeaturedStripe } from './FeaturedStripe'
import { EventPages } from './pages'
import { ShareOrigin } from './ShareButton'
import { FilterBar } from './FilterBar'
import { PastList } from './PastList'
import { RefreshNotice } from './RefreshNotice'
import { Tabs } from './Tabs'
import { UpcomingList } from './UpcomingList'
import { YearChips } from './YearChips'
import {
  activeFilters,
  countryChips,
  deriveLists,
  pastPageSize,
  revealView,
  seriesNames,
  shownAbove,
  splitFeatured,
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

const LOADING_TEXT = 'Loading events…'
const headerDate = new Intl.DateTimeFormat(COUNTDOWN_TEXT.date.locale, COUNTDOWN_TEXT.date.options)
const weekday = new Intl.DateTimeFormat(COUNTDOWN_TEXT.weekday.locale, COUNTDOWN_TEXT.weekday.options)
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

const wide = () => matchMedia('(min-width: 768px)').matches

function Message({ children }: { children: preact.ComponentChildren | null }) {
  return (
    <div class="state-card event-message" hidden={children === null}>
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
  // the events the page was built with: only they have a page of their own
  const [pages] = useState(() => new Set(props.events.map((event) => event.id)))
  const [today, setToday] = useState(props.today)
  // False until the browser has taken over: until then every past event is listed, as in the built page
  const [ready, setReady] = useState(false)
  const [filters, setFilters] = useState<EventFilters>(NO_FILTERS)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [pastYear, setPastYear] = useState('')
  const [pastPages, setPastPages] = useState(1)
  const [expanded, setExpanded] = useState(false)
  const [loading, setLoading] = useState(true)
  // "10:00", once the latest events have loaded
  const [updatedAt, setUpdatedAt] = useState('')
  // the time of the first load, which is the one announced to screen readers
  const [firstUpdatedAt, setFirstUpdatedAt] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [retrying, setRetrying] = useState(false)
  // set by "Try again", so a failure that follows is known to be the visitor's own retry
  const askedAgain = useRef(false)
  const tried = useRef(false)
  const failedLast = useRef(false)
  const [origin, setOrigin] = useState('https://swim-events.com')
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

  const found = useRef(false)
  const loadedOnce = useRef(false)
  const loadingNow = useRef(false)

  /**
   * Loads the latest events and says whether that worked. Only the first load shows "Loading events…":
   * later ones (see `autoRefresh`) change the list quietly.
   */
  const load = async (): Promise<boolean> => {
    if (loadingNow.current) return false
    loadingNow.current = true
    if (!tried.current) setLoading(true)
    tried.current = true
    try {
      const loaded = (await fetchEvents()).map(toListEvent)
      const now = localToday()
      setEvents(loaded)
      setToday(now)
      const time = clock.format(new Date())
      setUpdatedAt(time)
      // the first load, or the first after a failure: the time screen readers are told
      if (!loadedOnce.current || failedLast.current) setFirstUpdatedAt(time)
      failedLast.current = false
      setNotice(null)
      saveList(loaded)
      dropOldFavourites(loaded, now)
      setOffline(false)
      // a shared link to an event that only the latest events have
      if (!loadedOnce.current && !found.current) reveal(loaded, latest.current.filters, now)
      loadedOnce.current = true
      return true
    } catch (error) {
      // The list that is on screen stays when the latest events can't be loaded
      console.error('Error fetching events:', error)
      failedLast.current = true
      const byVisitor = askedAgain.current
      const saved = readList()
      // the list saved on this device is newer than the one the page was built with
      if (!loadedOnce.current && saved) showSaved(saved.events)
      if (await isOffline()) {
        // the offline bar says so, in place of the "couldn't load" notice
        setNotice(null)
        setOffline(true, saved?.at ?? null)
      } else setNotice((current) => loadFailed(current, byVisitor))
      return false
    } finally {
      loadingNow.current = false
      askedAgain.current = false
      setLoading(false)
      setRetrying(false)
    }
  }

  const showSaved = (saved: ListEvent[]) => {
    const now = localToday()
    setEvents(saved)
    setToday(now)
    if (!found.current) found.current = reveal(saved, latest.current.filters, now)
  }

  // Focus must not be lost with a button that goes away: to the line by the heading, without scrolling there
  const focusStatus = () => document.getElementById('events-status')?.focus({ preventScroll: true })

  const retry = async () => {
    askedAgain.current = true
    setRetrying(true)
    const held = document.activeElement?.closest('.refresh-notice, #events-status')
    if ((await load()) && held) focusStatus()
  }

  const dismiss = (back: HTMLElement | null) => {
    const held = document.activeElement?.closest('.refresh-notice')
    setNotice(closeNotice)
    if (!held) return
    if (back?.isConnected) back.focus({ preventScroll: true })
    else focusStatus()
  }

  useEffect(() => {
    const now = localToday()
    const fromUrl = filtersFromUrl(here())
    setToday(now)
    setFilters(fromUrl)
    setPastYear(pastYearFromUrl(here()))
    const restored = restoredTab()
    if (restored) setTab(restored)
    // drops unknown countries and resolves aliases in a shared link (?country=mco becomes MON)
    history.replaceState(history.state, '', filtersToUrl(here(), fromUrl))
    setReady(true)
    setOrigin(location.origin)
    initShare()
    initClickTracking()
    const forgetList = rememberList()
    found.current = reveal(events, fromUrl, now)
    const stopRefreshing = autoRefresh(load)
    window.addEventListener('online', load)
    // a shared link opened while the page is already showing (pasted into the address bar, or a link on the page)
    const onHashChange = () => {
      const { events: list, filters: current, today: now } = latest.current
      reveal(list, current, now)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => {
      stopRefreshing()
      window.removeEventListener('online', load)
      forgetList()
      window.removeEventListener('hashchange', onHashChange)
    }
    // once, on mount
  }, [])

  // The open tab goes into this history entry, so Back from an event page returns to it
  useEffect(() => {
    if (ready) history.replaceState({ ...history.state, tab }, '')
  }, [ready, tab])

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

  const lists = deriveLists(events, filters, today)
  const { shown, past } = lists
  const { kind: featuredKind, featured, upcoming } = splitFeatured(lists)
  const filtered = hasFilters(filters)
  // favourites still recent enough to show; the tab is there while there is one, or while it is open
  const favouriteIds = useFavourites()
  const favourites = events.filter((event) => favouriteIds?.includes(event.id) && canFavourite(event, today))
  const favouriteLists = deriveLists(favourites, filters, today)
  const favouriteUpcoming = [...favouriteLists.live, ...favouriteLists.upcoming]
  const showFavourites = favourites.length > 0 || tab === 'favourites'
  // opened rows close again when the filters change
  const filterKey = JSON.stringify(filters)
  const above = shownAbove(filtered, upcoming.length, featuredKind, featured)
  const chips = yearChips(past, pastYear)
  // The built page lists every past event, whatever the year, so none is missing without JavaScript
  const years = { ...chips, selected: ready ? chips.selected : 'all' }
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

  // Takes the visitor up to the blue card their filters left the list empty for, and into reading order there
  const showFeatured = () => {
    const heading = document.getElementById('featured-heading')
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('featured')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
    heading?.focus({ preventScroll: true })
  }

  const date = toLocalDate(today)
  // The line next to the heading. It is not a live region: a quiet refresh must not be announced
  const updateLine = !loading && updatedAt ? `Updated at ${updatedAt}` : ''
  // A closed notice leaves its message there instead
  const problem = notice?.closed ? notice : null
  // What screen readers are told: loading, the first update and failures, not every refresh
  const announcement = loading
    ? LOADING_TEXT
    : notice
      ? NOTICE_TEXT[notice.stage]
      : firstUpdatedAt
        ? `Events updated at ${firstUpdatedAt}`
        : ''

  /** Empties every filter from a message card; focus moves to the heading, as the card goes away. */
  const clearFilters = () => {
    changeFilters(NO_FILTERS)
    document.getElementById('events-heading')?.focus({ preventScroll: true })
  }
  const clearButton = (
    <button type="button" class="button button--secondary" onClick={clearFilters}>
      Clear filters
    </button>
  )

  return (
    <ShareOrigin.Provider value={origin}>
      <EventPages.Provider value={pages}>
        <div class="intro-block">
          <p id="today" class="intro__date">
            Happy <span>{weekday.format(date)}</span> · <time dateTime={isoDate(today)}>{headerDate.format(date)}</time>
          </p>
          <h1 class="intro__title">Swim Events Calendar</h1>
          <p class="intro__tagline">Find and share your next swimming event.</p>
        </div>
        <Featured kind={featuredKind} events={featured} today={today} resetKey={filterKey} />
        {/* Named for screen readers, as the home page names it */}
        <section aria-labelledby="events-heading">
          <div class="events-toolbar">
            <h2 id="events-heading" class="events-toolbar__heading" tabindex={-1}>
              All events
            </h2>
            <p
              id="events-status"
              class={problem ? 'events-status events-status--problem' : 'events-status'}
              tabindex={-1}
            >
              {problem ? (
                <>
                  {noticeLine(updatedAt)}{' '}
                  {problem.stage === 'first' ? (
                    <button
                      type="button"
                      class="events-status__retry"
                      aria-disabled={retrying}
                      onClick={() => !retrying && retry()}
                    >
                      {retrying ? 'Trying…' : 'Try again'}
                    </button>
                  ) : (
                    'Try again in a few minutes.'
                  )}
                </>
              ) : (
                updateLine
              )}
            </p>
            <p class="sr-only" role="status">
              {announcement}
            </p>
            <RefreshNotice notice={notice} retrying={retrying} onRetry={retry} onClose={dismiss} />
          </div>
          <p class="submit-hint">
            Organising a competition that&apos;s missing? <a href="/submit">Submit it</a>
          </p>
          <FeaturedStripe kind={featuredKind} events={featured} />
          <FilterBar
            filters={filters}
            onChange={changeFilters}
            seriesNames={seriesNames(events, filters, today)}
            countries={countryChips(tab === 'favourites' ? favourites : events, filters, today, tab)}
            expanded={expanded}
            onExpand={() => setExpanded(true)}
            filtered={filtered}
            active={activeFilters(filters, today)}
            shownCount={shown.length}
            totalCount={events.length}
          />
          {/* Reads the notice out when a filter leaves the list empty; the same sentence is on show in the list */}
          <p class="sr-only" role="status">
            {tab === 'upcoming' && above ? above.text : ''}
          </p>
          <Tabs
            selected={tab}
            onSelect={setTab}
            tabs={[
              { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
              { id: 'past', label: 'Past', count: past.length },
              ...(showFavourites
                ? [
                    {
                      id: 'favourites' as const,
                      label: 'Favourites',
                      count: favouriteUpcoming.length + favouriteLists.past.length,
                    },
                  ]
                : []),
            ]}
            panels={{
              // built only while open: the events are already on the other tabs
              favourites: tab === 'favourites' && (
                <FavouriteList
                  upcoming={favouriteUpcoming}
                  finished={favouriteLists.past}
                  today={today}
                  resetKey={filterKey}
                  empty={
                    <Message>
                      {favourites.length > 0 ? (
                        <>
                          <p>
                            <strong>No favourites match your filters.</strong>
                          </p>
                          {clearButton}
                        </>
                      ) : (
                        <>
                          <p>
                            <strong>No favourites left.</strong>
                          </p>
                          <p>Tap the heart on an event to add one.</p>
                        </>
                      )}
                    </Message>
                  }
                />
              ),
              upcoming: (
                <>
                  <UpcomingList events={upcoming} today={today} resetKey={filterKey} />
                  <Message>
                    {upcoming.length > 0 ? null : above ? (
                      <>
                        <p>
                          <strong>Nothing else matches your filters.</strong>
                        </p>
                        <p>
                          {above.text}{' '}
                          <button type="button" class="event-message__link" onClick={showFeatured}>
                            {above.action}
                          </button>
                        </p>
                      </>
                    ) : filtered ? (
                      <>
                        <p>
                          <strong>No upcoming events match your filters.</strong>
                        </p>
                        <p>Try another search, time period or country.</p>
                        {clearButton}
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
                    {pastList.length > 0 ? null : (
                      <>
                        <p>
                          <strong>
                            {past.length > 0
                              ? `No past events in ${years.selected} match your filters.`
                              : filtered
                                ? 'No past events match your filters.'
                                : 'No past events yet.'}
                          </strong>
                        </p>
                        {filtered && clearButton}
                      </>
                    )}
                  </Message>
                </>
              ),
            }}
          />
        </section>
      </EventPages.Provider>
    </ShareOrigin.Provider>
  )
}
