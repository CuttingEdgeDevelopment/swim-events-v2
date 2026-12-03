import {
  dateRangeSeparator,
  parseCalendarDate,
  eventProgress,
  eventTiming,
  formatDateRange,
  hasStarted,
  isoDate,
  localToday,
  toLocalDate,
  type CalendarDate,
} from '../lib/countdown'
import { COUNTDOWN_TEXT, finishedText, progressText, unitText } from '../lib/countdown-text'
import {
  eventCountries,
  eventSeries,
  eventYears,
  filtersFromUrl,
  filtersToUrl,
  groupBy,
  hasFilters,
  matchesFilters,
  NO_FILTERS,
  pastYearFromUrl,
  pastYearToUrl,
  periodRange,
  type EventFilters,
  type Period,
} from '../lib/filters'
import { COUNTRIES } from '../lib/countries'
import { listLocation, shortLocation } from '../lib/locations'
import type { SwimEvent } from '../lib/supabase'
import { initClickTracking, labelEvent } from '../lib/analytics'
import { field, fillDates, fillDetails, fillName, fillPlace, flagImage } from '../lib/event-card'
import { initShare, shareButton } from './share'

const headerDate = new Intl.DateTimeFormat(COUNTDOWN_TEXT.date.locale, COUNTDOWN_TEXT.date.options)
const weekday = new Intl.DateTimeFormat(COUNTDOWN_TEXT.weekday.locale, COUNTDOWN_TEXT.weekday.options)
const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

const BUTTON_LABEL = 'Update events'
const LOADING_TEXT = 'Loading events…'
const CALENDARS = "['apple','google','ical','ms365','outlookcom','yahoo']"

let events: SwimEvent[] = []
let loaded = false
let loading = false
let updatedAt = ''
let filters: EventFilters = NO_FILTERS
/** The year picked under Past; empty for the most recent one (see `pastYearFromUrl`). */
let pastYear = ''
/** How many pages of past events show; back to one when the year or a filter changes. */
let pastPages = 1
let pastListKey = ''
let hashBound = false
/**
 * True while `prerenderEvents` writes the lists into the page at build time. The built page
 * then shows only what stays true until the next build (names, places, dates); everything
 * that depends on today (countdowns, "Ongoing", "Finished 3 days ago") is left for the browser.
 */
let atBuild = false

/** At build: keeps the room of something the browser fills in, so the page doesn't move then. */
function reserve(element: HTMLElement | null): void {
  if (!element) return
  element.hidden = false
  element.dataset.pending = ''
}
type LoadEvents = (options: { fresh?: boolean }) => Promise<SwimEvent[]>
let fetchEvents: LoadEvents = async () => []
let highlightTimer: ReturnType<typeof setTimeout> | undefined
/** How long the event a shared link points to stays outlined; the fade in ShareMenu.astro matches. */
const HIGHLIGHT_FOR_MS = 3000

/**
 * Past events per page: fewer on small screens, where each takes more room. At build, all of
 * them, so every event is in the page; the Past tab is closed then, and the browser pages it on load.
 */
const pastPageSize = () => (atBuild ? Infinity : matchMedia('(min-width: 768px)').matches ? 20 : 10)

/** Announce `text` through the status line beside the button, without showing it. */
function announce(text: string): void {
  const status = document.getElementById('events-status')
  if (!status) return

  status.classList.add('sr-only')
  status.textContent = text
}

/** Show "Updated at 10:00" in the status line, read out as "Events updated at 10:00". */
function setUpdatedStatus(): void {
  const status = document.getElementById('events-status')
  if (!status) return

  const prefix = document.createElement('span')
  prefix.className = 'sr-only'
  prefix.textContent = 'Events '
  status.classList.remove('sr-only')
  status.replaceChildren(prefix, `Updated at ${updatedAt}`)
}

function setLoading(isLoading: boolean): void {
  const button = document.getElementById('refresh-events')
  loading = isLoading
  if (button) {
    button.setAttribute('aria-disabled', String(isLoading))
    field(button, 'label').textContent = isLoading ? LOADING_TEXT : BUTTON_LABEL
  }
}

/** The message in a panel when it has nothing to list; `null` hides it. */
function setMessage(name: 'upcoming' | 'past', content: Node[] | null): void {
  const message = document.querySelector<HTMLElement>(`[data-message="${name}"]`)
  if (!message) return

  message.replaceChildren(...(content ?? []))
  message.hidden = content === null
}

function paragraph(...content: (string | Node)[]): HTMLParagraphElement {
  const p = document.createElement('p')
  p.append(...content)
  return p
}

function strong(text: string): HTMLElement {
  const element = document.createElement('strong')
  element.textContent = text
  return element
}

function renderToday(today: CalendarDate): void {
  const container = document.getElementById('today')
  if (!container) return

  const date = toLocalDate(today)
  const dateField = field<HTMLTimeElement>(container, 'date')
  field(container, 'weekday').textContent = weekday.format(date)
  dateField.textContent = headerDate.format(date)
  dateField.dateTime = isoDate(today)
  container.hidden = false
  delete container.dataset.pending
}

/** The site's dark mode is a class on `<html>`, which the calendar button doesn't know about. */
const calendarLightMode = () => (document.documentElement.classList.contains('darkmode') ? 'dark' : 'light')

// The add-to-calendar-button script is only fetched once there is a button to show
let calendarScript: Promise<unknown> | null = null

/**
 * An "Add to calendar" button (add-to-calendar-button web component) for an all-day event.
 * Screen readers hear "Add to calendar: <event name>", so every button has its own name.
 */
function fillCalendar(container: HTMLElement, event: SwimEvent): void {
  if (!atBuild) calendarScript ??= import('add-to-calendar-button')

  const button = document.createElement('add-to-calendar-button')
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
    'light-mode': calendarLightMode(),
    'ics-file-name': event.name,
    'hide-branding': '',
    'hide-rich-data': '',
  }
  if (event.link) attributes.description = `Event website: [url]${event.link}[/url]`

  for (const [name, value] of Object.entries(attributes)) button.setAttribute(name, value)
  labelEvent(button, event)
  container.replaceChildren(button)
}

/** The link to `event` on the home page, e.g. https://swim-events.com/#event-123 */
const eventUrl = (event: SwimEvent) => `${location.origin}/#event-${event.id}`

/** "Starts in 30 days", "Starts tomorrow", "Starts today" or "Happening now"; nothing once it's over. */
function countdownText(event: SwimEvent): string {
  if (atBuild) return ''
  const timing = eventTiming(event.dateStart, event.dateEnd, localToday())
  switch (timing.kind) {
    case 'ongoing':
      return 'Happening now'
    case 'today':
      return hasStarted(event.startTime) ? 'Happening now' : 'Starts today'
    case 'upcoming':
      return timing.daysToGo === 1 ? 'Starts tomorrow' : `Starts in ${timing.daysToGo} days`
    default:
      return ''
  }
}

/**
 * A Share button after "Add to calendar". The message is four lines, with a blank one before the last,
 * followed by the link, which opens the event with its "Add to calendar" button:
 *
 *   Geneva Swim Meet
 *   📍 Geneva, Switzerland
 *   ⏳ Starts in 5 days (12–14 Nov 2026)
 *
 *   📅 Add it to your calendar:
 *
 * Past events have no countdown and no calendar line.
 */
function fillShare(container: HTMLElement, event: SwimEvent): void {
  const dates = rangeText(event.dateStart, event.dateEnd)
  const when = countdownText(event)
  const place = listLocation(event)
  const message = [
    event.name,
    place && `📍 ${place}`,
    when ? `⏳ ${when} (${dates})` : dates,
    // an empty line first, so the call to action stands apart from the details
    when && '\n📅 Add it to your calendar:',
  ]
    .filter(Boolean)
    .join('\n')
  const button = shareButton({ title: event.name, text: message, url: eventUrl(event) }, event.name)
  if (!button) return
  labelEvent(button.querySelector<HTMLElement>('.share-button')!, event)
  container.append(button)
}

/** Every card and row gets the event's id, which a shared link (#event-123) points to. */
function setEventId(root: DocumentFragment, event: SwimEvent): void {
  const item = root.firstElementChild as HTMLElement | null
  if (item) item.id = `event-${event.id}`
}

function renderCard(template: HTMLTemplateElement, event: SwimEvent, today: CalendarDate): DocumentFragment {
  const card = template.content.cloneNode(true) as DocumentFragment
  const timing = eventTiming(event.dateStart, event.dateEnd, today)

  fillName(card, event)
  fillPlace(field(card, 'place'), event, listLocation(event))
  fillDates(field(card, 'dates'), event)
  fillDetails(card, event)
  fillCalendar(field(card, 'calendar'), event)
  fillShare(field(card, 'actions'), event)
  setEventId(card, event)

  const badge = field(card, 'badge')
  const number = field(card, 'number')
  const unit = field(card, 'unit')

  if (atBuild) {
    const countdown = field(card, 'countdown')
    reserve(countdown)
    // For the inline script in src/pages/index.astro, which fills the countdown before first paint
    countdown.dataset.start = event.dateStart.slice(0, 10)
    return card
  }
  // An event that starts today counts as ongoing once its start time (9:00 when unknown) has passed
  const status = timing.kind === 'today' && hasStarted(event.startTime) ? ({ kind: 'ongoing' } as const) : timing
  switch (status.kind) {
    case 'ongoing':
      badge.textContent = 'Ongoing'
      badge.className = 'badge badge--live event-card__badge'
      badge.hidden = false
      field(card, 'countdown').remove()
      break
    case 'today':
      badge.textContent = 'Starts today'
      badge.hidden = false
      field(card, 'countdown').remove()
      break
    case 'upcoming':
      number.textContent = String(status.daysToGo)
      unit.textContent = unitText(status.daysToGo)
      if (status.daysToGo === 1) {
        badge.textContent = COUNTDOWN_TEXT.tomorrow
        badge.hidden = false
      }
      break
  }

  return card
}

function renderPastRow(template: HTMLTemplateElement, event: SwimEvent, today: CalendarDate): DocumentFragment {
  const row = template.content.cloneNode(true) as DocumentFragment
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const daysAgo = timing.kind === 'past' ? timing.daysAgo : 0

  fillName(row, event)
  fillPlace(field(row, 'place'), event, listLocation(event))
  fillDates(field(row, 'dates'), event)
  if (atBuild) {
    reserve(field(row, 'finished'))
    field(row, 'finished').dataset.end = event.dateEnd.slice(0, 10)
  } else {
    field(row, 'finished').textContent = finishedText(daysAgo)
  }
  fillShare(field(row, 'actions'), event)
  setEventId(row, event)
  return row
}

type Renderer = (template: HTMLTemplateElement, event: SwimEvent, today: CalendarDate) => DocumentFragment

/** One list per month or year, each under a heading ("November 2026", "2025"). */
function renderGroups(
  listId: string,
  templateId: string,
  renderer: Renderer,
  listEvents: SwimEvent[],
  label: (event: SwimEvent) => string,
  today: CalendarDate,
): void {
  const container = document.getElementById(listId)
  const template = document.getElementById(templateId) as HTMLTemplateElement | null
  if (!container || !template) return

  const isPast = listId === 'past-events'
  container.replaceChildren(
    ...groupBy(listEvents, label).map((group) => {
      const item = document.createElement('li')
      const heading = document.createElement('h3')
      const list = document.createElement('ul')
      item.className = 'event-group'
      heading.className = 'event-group__heading'
      heading.textContent = group.label
      list.className = isPast ? 'event-list past-list' : 'event-list'
      list.append(...group.items.map((event) => renderer(template, event, today)))
      item.append(heading, list)
      return item
    }),
  )
}

const startMonth = (event: SwimEvent) => monthYear.format(toLocalDate(parseCalendarDate(event.dateStart)))
const startYear = (event: SwimEvent) => event.dateStart.slice(0, 4)

function renderLiveCard(template: HTMLTemplateElement, event: SwimEvent, today: CalendarDate): DocumentFragment {
  const card = template.content.cloneNode(true) as DocumentFragment
  const isToday = eventTiming(event.dateStart, event.dateEnd, today).kind === 'today' && !hasStarted(event.startTime)
  const { day, total } = eventProgress(event.dateStart, event.dateEnd, today)

  if (!atBuild) field(card, isToday ? 'badge-today' : 'badge-ongoing').hidden = false
  // One-day meets only show the badge, "1 / 1 days" says nothing
  if (atBuild) {
    reserve(field(card, 'badge-ongoing'))
    reserve(field(card, 'progress'))
    // For the inline script in src/pages/index.astro, which fills the badge and progress before first paint
    const item = card.firstElementChild as HTMLElement
    item.dataset.liveStart = event.dateStart.slice(0, 10)
    item.dataset.liveEnd = event.dateEnd.slice(0, 10)
    if (event.startTime) item.dataset.liveTime = event.startTime
  } else if (total > 1) {
    field(card, 'day').textContent = String(day)
    field(card, 'total').textContent = String(total)
    field(card, 'progress-text').textContent = progressText(day, total)
  } else {
    field(card, 'progress').hidden = true
  }

  fillName(card, event)
  fillPlace(field(card, 'place'), event, shortLocation(event))
  fillDates(field(card, 'dates'), event)
  fillDetails(card, event)
  fillCalendar(field(card, 'calendar'), event)
  fillShare(field(card, 'actions'), event)
  setEventId(card, event)
  return card
}

function renderNextCard(template: HTMLTemplateElement, event: SwimEvent, daysToGo: number): DocumentFragment {
  const card = template.content.cloneNode(true) as DocumentFragment

  fillName(card, event)
  fillPlace(field(card, 'place'), event, shortLocation(event))
  fillDates(field(card, 'dates'), event)
  fillDetails(card, event)
  fillCalendar(field(card, 'calendar'), event)
  fillShare(field(card, 'actions'), event)
  setEventId(card, event)
  if (atBuild) {
    reserve(field(card, 'number'))
    reserve(field(card, 'unit'))
    field(card, 'countdown').dataset.start = event.dateStart.slice(0, 10)
    return card
  }
  field(card, 'number').textContent = String(daysToGo)
  field(card, 'unit').textContent = unitText(daysToGo)
  return card
}

/**
 * The blue cards above the lists: every running event under "Happening now", else the
 * nearest upcoming event under "Next up", else nothing. Returns the upcoming events
 * that still belong in the Upcoming list, so no event is shown twice.
 */
function renderFeatured(live: SwimEvent[], upcoming: SwimEvent[], today: CalendarDate): SwimEvent[] {
  const section = document.getElementById('featured')
  const list = document.getElementById('featured-events')
  const heading = document.getElementById('featured-heading')
  const liveTemplate = document.getElementById('featured-live-template') as HTMLTemplateElement | null
  const nextTemplate = document.getElementById('featured-next-template') as HTMLTemplateElement | null
  if (!section || !list || !heading || !liveTemplate || !nextTemplate) return upcoming

  if (live.length > 0) {
    heading.textContent = 'Happening now'
    list.classList.remove('is-next')
    list.replaceChildren(...live.map((event) => renderLiveCard(liveTemplate, event, today)))
    section.hidden = false
    return upcoming
  }

  const [next, ...rest] = upcoming
  if (!next) {
    list.replaceChildren()
    section.hidden = true
    return upcoming
  }

  const timing = eventTiming(next.dateStart, next.dateEnd, today)
  heading.textContent = 'Next up'
  list.classList.add('is-next')
  list.replaceChildren(renderNextCard(nextTemplate, next, timing.kind === 'upcoming' ? timing.daysToGo : 0))
  section.hidden = false
  return rest
}

function setCount(name: string, count: number): void {
  const element = document.querySelector(`[data-count="${name}"]`)
  if (element) element.textContent = `(${count})`
}

function render(today: CalendarDate = localToday()): void {
  const kindOf = (event: SwimEvent) => eventTiming(event.dateStart, event.dateEnd, today).kind
  const shown = events.filter((event) => matchesFilters(event, filters, today))
  const filtered = hasFilters(filters)
  // The chips count events that match the other filters, so picking a country never hides another
  const unlessCountry = events.filter((event) => matchesFilters(event, { ...filters, countries: [] }, today))
  const pastTab = document.getElementById('past-tab')?.getAttribute('aria-selected') === 'true'
  renderCountryChips(unlessCountry.filter((event) => (kindOf(event) === 'past') === pastTab))
  const live = shown.filter((event) => ['ongoing', 'today'].includes(kindOf(event)))
  const upcoming = shown.filter((event) => kindOf(event) === 'upcoming')
  // Most recently finished first
  const past = shown.filter((event) => kindOf(event) === 'past').reverse()
  const year = renderYearChips(past)
  const pastList = year === 'all' ? past : past.filter((event) => startYear(event) === year)
  const listKey = JSON.stringify([year, filters])
  if (listKey !== pastListKey) {
    pastListKey = listKey
    pastPages = 1
  }
  const pastShown = pastList.slice(0, pastPages * pastPageSize())

  // like the country chips, the series list ignores the series filter itself
  const unlessSeries = events.filter((event) => matchesFilters(event, { ...filters, series: '' }, today))
  renderSeriesOptions(unlessSeries.filter((event) => ['ongoing', 'today', 'upcoming'].includes(kindOf(event))))
  const upcomingList = renderFeatured(live, upcoming, today)

  if (atBuild) reserve(document.getElementById('today'))
  else renderToday(today)
  renderGroups('upcoming-events', 'event-card-template', renderCard, upcomingList, startMonth, today)
  renderGroups('past-events', 'past-row-template', renderPastRow, pastShown, startYear, today)
  renderShowMore(pastList.length - pastShown.length)
  // With one year picked, its chip already says which year; the heading stays for screen readers
  document
    .querySelectorAll('#past-events .event-group__heading')
    .forEach((heading) => heading.classList.toggle('sr-only', year !== 'all'))
  renderFilterSummary(shown.length, today)
  setCount('upcoming', upcomingList.length)
  setCount('past', past.length)
  setMessage(
    'upcoming',
    upcomingList.length > 0
      ? null
      : filtered
        ? [
            paragraph(strong('No upcoming events match your filters.')),
            paragraph('Try another search, time period or country.'),
          ]
        : [
            paragraph(strong('No upcoming events right now.')),
            paragraph('New meets show up here as soon as they’re added. Recent results are under Past.'),
          ],
  )
  setMessage(
    'past',
    pastList.length > 0
      ? null
      : past.length > 0
        ? [paragraph(`No past events in ${year} match your filters.`)]
        : [paragraph(filtered ? 'No past events match your filters.' : 'No past events yet.')],
  )
}

/**
 * The Series dropdown lists the series that have upcoming events (running ones count), and stays
 * hidden while there are none. A series picked in a shared link stays in the list, so it can be changed.
 */
function renderSeriesOptions(upcoming: SwimEvent[]): void {
  const select = document.getElementById('filter-series') as HTMLSelectElement | null
  const wrapper = select?.closest<HTMLElement>('[data-field="series-filter"]')
  if (!select || !wrapper) return

  const names = eventSeries(upcoming)
  if (filters.series && !names.includes(filters.series)) names.push(filters.series)
  wrapper.hidden = names.length === 0

  const options = ['', ...names]
  const current = [...select.options].map((option) => option.value)
  if (options.join('\n') !== current.join('\n')) {
    select.replaceChildren(
      ...options.map((name) => {
        const option = document.createElement('option')
        option.value = name
        option.textContent = name || 'All series'
        return option
      }),
    )
  }
  select.value = filters.series
}

/** "Showing 6 of 95 events · 20 Oct – 19 Jan 2027 · Switzerland" while a filter is set, empty otherwise. */
function renderFilterSummary(shownCount: number, today: CalendarDate): void {
  const summary = document.getElementById('filter-summary')
  const clear = document.querySelector<HTMLButtonElement>('#event-filters button[type="reset"]')
  const filtered = hasFilters(filters)
  if (clear) clear.hidden = !filtered
  if (!summary) return

  const { from, to } = periodRange(filters, today)
  const period =
    from && to
      ? ` · ${rangeText(from, to)}`
      : from
        ? ` · from ${rangeText(from, from)}`
        : to
          ? ` · until ${rangeText(to, to)}`
          : ''
  const countries = filters.countries.map((code) => COUNTRIES[code]?.name ?? code).join(', ')
  const text = filtered
    ? `Showing ${shownCount} of ${events.length} events${period}${countries ? ` · ${countries}` : ''}${filters.series ? ` · ${filters.series}` : ''}`
    : ''
  if (summary.textContent !== text) summary.textContent = text
}

/** "20–26 Oct 2026" as plain text. */
function rangeText(from: string, to: string): string {
  const range = formatDateRange(from, to)
  return range.start ? `${range.start}${dateRangeSeparator(range)}${range.end}` : range.end
}

/** Chips beyond this many hide behind "More countries" on small screens. */
const VISIBLE_CHIPS = 8

/**
 * One checkbox chip per country with events in the open tab: the flag and the IOC code,
 * with the name and count for screen readers and on hover. Selected countries stay even
 * when the tab has no events for them, so they can be unticked.
 */
function renderCountryChips(tabEvents: SwimEvent[]): void {
  const fieldset = document.getElementById('country-filter')
  const list = document.getElementById('country-chips')
  const more = document.getElementById('more-countries') as HTMLButtonElement | null
  if (!fieldset || !list || !more) return

  const countries = eventCountries(tabEvents)
  for (const code of filters.countries) {
    if (!countries.some((country) => country.code === code)) {
      countries.push({ code, country: COUNTRIES[code]?.name ?? code, count: 0 })
    }
  }

  // Re-rendering replaces the checkboxes, so keep keyboard focus on the same country
  const focused = list.contains(document.activeElement) ? (document.activeElement as HTMLInputElement).value : null
  list.replaceChildren(...countries.map(renderCountryChip))
  if (focused) list.querySelector<HTMLInputElement>(`input[value="${focused}"]`)?.focus()

  fieldset.hidden = countries.length === 0
  const hiddenSelected = countries.slice(VISIBLE_CHIPS).some(({ code }) => filters.countries.includes(code))
  if (hiddenSelected) fieldset.classList.add('is-expanded')
  const expanded = fieldset.classList.contains('is-expanded')
  more.hidden = countries.length <= VISIBLE_CHIPS || expanded
  field(more, 'count').textContent = String(countries.length - VISIBLE_CHIPS)
}

function renderCountryChip({ code, country, count }: { code: string; country: string; count: number }): HTMLElement {
  const item = document.createElement('li')
  const label = document.createElement('label')
  label.className = 'country-chip'
  label.title = `${country} (${count})`

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.name = 'country'
  input.value = code
  input.checked = filters.countries.includes(code)

  const check = document.createElement('span')
  check.className = 'country-chip__check'
  check.setAttribute('aria-hidden', 'true')
  const codeText = document.createElement('span')
  codeText.textContent = code
  const nameText = document.createElement('span')
  nameText.className = 'sr-only'
  nameText.textContent = ` ${country}, ${count} ${count === 1 ? 'event' : 'events'}`

  const flag = flagImage(code)
  label.append(input, check, ...(flag ? [flag] : []), codeText, nameText)
  item.append(label)
  return item
}

/**
 * One radio chip per year with past events, newest first, then "All years". Returns the
 * year to list: the picked one, else the most recent. A picked year stays even when the
 * other filters leave it empty, so it can still be seen and changed.
 */
function renderYearChips(pastEvents: SwimEvent[]): string {
  const fieldset = document.getElementById('year-filter')
  const list = document.getElementById('year-chips')
  const years = eventYears(pastEvents)
  if (pastYear && pastYear !== 'all' && !years.some((entry) => entry.year === pastYear)) {
    years.push({ year: pastYear, count: 0 })
    years.sort((a, b) => b.year.localeCompare(a.year))
  }
  const selected = pastYear || years[0]?.year || 'all'
  if (!fieldset || !list) return selected

  const focused = list.contains(document.activeElement)
  const chips = [...years, { year: 'all', count: pastEvents.length }].map(({ year, count }) =>
    renderYearChip(year, count, year === selected),
  )
  list.replaceChildren(...chips)
  if (focused) list.querySelector<HTMLInputElement>('input:checked')?.focus()
  // One year needs no choice
  fieldset.hidden = years.length < 2
  return selected
}

function renderYearChip(year: string, count: number, checked: boolean): HTMLElement {
  const item = document.createElement('li')
  const label = document.createElement('label')
  label.className = 'year-chip'

  const input = document.createElement('input')
  input.type = 'radio'
  input.name = 'year'
  input.value = year
  input.checked = checked

  const check = document.createElement('span')
  check.className = 'country-chip__check'
  check.setAttribute('aria-hidden', 'true')
  const countText = document.createElement('span')
  countText.className = 'year-chip__count'
  countText.textContent = `(${count})`

  label.append(input, check, year === 'all' ? 'All years' : year, countText)
  item.append(label)
  return item
}

function renderShowMore(hiddenCount: number): void {
  const button = document.getElementById('past-more')
  if (!button) return
  button.hidden = hiddenCount <= 0
  field(button, 'count').textContent = `(${hiddenCount} more ${hiddenCount === 1 ? 'event' : 'events'})`
}

/** Shows the next page and moves focus to its first event, so keyboard users carry on there. */
function showMorePast(): void {
  const shownBefore = document.querySelectorAll('#past-events .past-row').length
  pastPages++
  render()
  const first = document.querySelectorAll<HTMLElement>('#past-events .past-row')[shownBefore]
  if (first) {
    first.tabIndex = -1
    first.focus()
  }
}

function initYearFilter(): void {
  document.getElementById('past-more')?.addEventListener('click', showMorePast)
  pastYear = pastYearFromUrl(new URL(location.href))
  document.getElementById('year-filter')?.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement
    // The newest year is where the tab opens, so it needs nothing in the URL
    const newest = document.querySelector<HTMLInputElement>('#year-chips input')?.value
    pastYear = input.value === newest ? '' : input.value
    history.replaceState(history.state, '', pastYearToUrl(new URL(location.href), pastYear))
    if (loaded) render()
  })
}

function readFilterForm(form: HTMLFormElement): EventFilters {
  const data = new FormData(form)
  return {
    query: String(data.get('q') ?? ''),
    period: String(data.get('when') ?? '') as Period,
    from: String(data.get('from') ?? ''),
    to: String(data.get('to') ?? ''),
    countries: data.getAll('country').map(String),
    series: String(data.get('series') ?? ''),
  }
}

/** The From and To dates only show for "Choose dates…"; each limits the other. */
function syncDateFields(form: HTMLFormElement): void {
  const custom = filters.period === 'custom'
  form.querySelectorAll<HTMLElement>('[data-field="custom-dates"]').forEach((field) => (field.hidden = !custom))
  ;(form.elements.namedItem('from') as HTMLInputElement).max = filters.to
  ;(form.elements.namedItem('to') as HTMLInputElement).min = filters.from
}

/** Puts `filters` into the search, When and date fields. The country chips follow on render. */
function fillFilterForm(form: HTMLFormElement): void {
  ;(form.elements.namedItem('q') as HTMLInputElement).value = filters.query
  ;(form.elements.namedItem('when') as HTMLSelectElement).value = filters.period
  ;(form.elements.namedItem('from') as HTMLInputElement).value = filters.from
  ;(form.elements.namedItem('to') as HTMLInputElement).value = filters.to
  ;(form.elements.namedItem('series') as HTMLSelectElement).value = filters.series
  syncDateFields(form)
}

function applyFilters(form: HTMLFormElement, next: EventFilters): void {
  filters = next
  syncDateFields(form)
  history.replaceState(history.state, '', filtersToUrl(new URL(location.href), filters))
  if (loaded) render()
}

function initFilters(): void {
  const form = document.getElementById('event-filters') as HTMLFormElement | null
  if (!form) return

  filters = filtersFromUrl(new URL(location.href))
  // drops unknown countries and resolves aliases in a shared link (?country=mco becomes MON)
  history.replaceState(history.state, '', filtersToUrl(new URL(location.href), filters))
  const query = form.elements.namedItem('q') as HTMLInputElement
  fillFilterForm(form)

  // The country chips follow the open tab
  const pastTab = document.getElementById('past-tab')
  if (pastTab) {
    new MutationObserver(() => loaded && render()).observe(pastTab, { attributeFilter: ['aria-selected'] })
  }
  document.getElementById('more-countries')?.addEventListener('click', (event) => {
    document.getElementById('country-filter')?.classList.add('is-expanded')
    ;(event.currentTarget as HTMLElement).hidden = true
    // the first chip that was hidden, so keyboard users carry on where the list grew
    document.querySelector<HTMLInputElement>(`#country-chips li:nth-child(${VISIBLE_CHIPS + 1}) input`)?.focus()
  })

  form.addEventListener('submit', (event) => event.preventDefault())
  form.addEventListener('input', () => applyFilters(form, readFilterForm(form)))
  // reset clears the fields after this event, so read them on the next tick
  form.addEventListener('reset', () => {
    setTimeout(() => {
      applyFilters(form, NO_FILTERS)
      query.focus()
    })
  })
}

/** The event id in a shared link (#event-123), or null. */
function sharedEventId(): number | null {
  const match = /^#event-(\d+)$/.exec(location.hash)
  return match ? Number(match[1]) : null
}

/**
 * Shows the event a shared link points to: clears filters that hide it, opens its tab,
 * year and page of past events, then scrolls to it, outlines it for a moment and moves
 * focus there so screen readers start reading at the event.
 */
function revealSharedEvent(): void {
  const id = sharedEventId()
  const event = events.find((item) => item.id === id)
  if (!event) return

  const today = localToday()
  const form = document.getElementById('event-filters') as HTMLFormElement | null
  if (form && !matchesFilters(event, filters, today)) {
    filters = NO_FILTERS
    fillFilterForm(form)
    history.replaceState(history.state, '', filtersToUrl(new URL(location.href), filters))
  }

  const isPast = eventTiming(event.dateStart, event.dateEnd, today).kind === 'past'
  const tab = document.getElementById(isPast ? 'past-tab' : 'upcoming-tab')
  if (tab?.getAttribute('aria-selected') !== 'true') tab?.click()

  if (isPast) {
    // Most recently finished first, as in the list
    const past = events
      .filter((item) => eventTiming(item.dateStart, item.dateEnd, today).kind === 'past')
      .filter((item) => matchesFilters(item, filters, today))
      .reverse()
    const year = startYear(event)
    pastYear = year === eventYears(past)[0]?.year ? '' : year
    history.replaceState(history.state, '', pastYearToUrl(new URL(location.href), pastYear))
    render()
    const index = past.filter((item) => startYear(item) === year).indexOf(event)
    pastPages = Math.floor(index / pastPageSize()) + 1
  }
  render()

  // after the tab switch has re-rendered the lists
  requestAnimationFrame(() => {
    const target = document.getElementById(`event-${event.id}`)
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
    clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => target.classList.remove('is-shared-target'), HIGHLIGHT_FOR_MS)
  })
}

/** First load failed: no warning, just a way to try again. */
function renderLoadFailed(): void {
  const message = () => [paragraph('No events to show yet. Use ', strong(BUTTON_LABEL), ' to try loading them again.')]
  document.getElementById('upcoming-events')?.replaceChildren()
  setMessage('upcoming', message())
  setMessage('past', message())
  announce('No events to show yet. Use Update events to try loading them again.')
}

async function loadEvents(fresh = false): Promise<void> {
  if (loading) return
  setLoading(true)
  announce(LOADING_TEXT)

  try {
    events = await fetchEvents({ fresh })
    const firstLoad = !loaded
    loaded = true
    updatedAt = time.format(new Date())
    render()
    setUpdatedStatus()
    if (firstLoad) revealSharedEvent()
  } catch (error) {
    console.error('Error fetching events:', error)
    // Keep what is already on screen; only an empty page gets a message
    if (loaded) setUpdatedStatus()
    else renderLoadFailed()
  } finally {
    setLoading(false)
  }
}

/**
 * Writes the lists into the page at build time, for search engines and the first paint, from
 * `list` as of `today`. Runs once, without a browser, on a document made from the built page
 * (src/integrations/prerender-events.ts); the browser renders the same lists again on load.
 */
export function prerenderEvents(list: SwimEvent[], today: CalendarDate): void {
  atBuild = true
  try {
    events = list
    filters = NO_FILTERS
    // Every past year and every page, so the built page names every event
    pastYear = 'all'
    pastPages = 1
    render(today)
  } finally {
    atBuild = false
    events = []
    pastYear = ''
    pastListKey = ''
  }
}

/** Starts the home page's event list; `load` fetches the events (fetchEvents in src/lib/supabase.ts). */
export function initEvents(load: LoadEvents): void {
  fetchEvents = load
  const refreshButton = document.getElementById('refresh-events')
  if (!refreshButton || refreshButton.dataset.bound) return

  refreshButton.dataset.bound = 'true'
  refreshButton.addEventListener('click', () => loadEvents(true))
  document.addEventListener('darkmode:change', () => {
    const mode = calendarLightMode()
    document.querySelectorAll('add-to-calendar-button').forEach((button) => button.setAttribute('light-mode', mode))
  })
  if (!hashBound) {
    hashBound = true
    window.addEventListener('hashchange', () => {
      if (loaded && document.getElementById('upcoming-events')) revealSharedEvent()
    })
  }
  initShare()
  initClickTracking()
  initFilters()
  initYearFilter()
  renderToday(localToday())
  // The built page already has its "Add to calendar" buttons: load their script now, so they show
  // without waiting for the latest events
  if (document.querySelector('add-to-calendar-button')) calendarScript ??= import('add-to-calendar-button')
  loadEvents()
}
