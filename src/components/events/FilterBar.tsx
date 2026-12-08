import { useEffect, useRef, useState } from 'preact/hooks'
import type { EventFilters, Period } from '../../lib/filters'
import { Flag } from './Flag'
import { Icon } from './Icon'
import { PERIOD_LABELS, VISIBLE_CHIPS, type ActiveFilter } from './model'

type Chip = { code: string; country: string; count: number }

type Props = {
  filters: EventFilters
  onChange: (next: EventFilters) => void
  seriesNames: string[]
  countries: Chip[]
  expanded: boolean
  onExpand: () => void
  filtered: boolean
  summary: string
  /** The filters that are on, for the chips on small screens. */
  active: ActiveFilter[]
  /** Events the filters leave, and all events, for the count on small screens. */
  shownCount: number
  totalCount: number
}

/**
 * Search, time period, series and country chips above the tabs. From tablet up they sit in a row. On a phone only
 * the search stays on the page: the rest moves into a bottom sheet behind the "Filters" button, and the filters
 * that are on show as chips that take them off again (see event-browser.scss).
 */
export function FilterBar({
  filters,
  onChange,
  seriesNames,
  countries,
  expanded,
  onExpand,
  filtered,
  summary,
  active,
  shownCount,
  totalCount,
}: Props) {
  const query = useRef<HTMLInputElement>(null)
  const sheet = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const chips = useRef<HTMLUListElement>(null)
  // The sheet is a modal dialog on a phone. From tablet up the same fields are plain markup in the row
  const [wide, setWide] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const set = (changes: Partial<EventFilters>) => onChange({ ...filters, ...changes })
  const custom = filters.period === 'custom'
  const hiddenSelected = countries.slice(VISIBLE_CHIPS).some(({ code }) => filters.countries.includes(code))
  const showAll = expanded || hiddenSelected
  // The search is not in the sheet, so it is not counted on the button
  const inSheet = active.filter((item) => item.key !== 'query').length

  useEffect(() => {
    const media = matchMedia('(min-width: 768px)')
    const update = () => {
      setWide(media.matches)
      if (media.matches) setSheetOpen(false)
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const dialog = sheet.current
    if (!dialog || wide) return
    if (sheetOpen && !dialog.open) dialog.showModal()
    else if (!sheetOpen && dialog.open) dialog.close()
  }, [sheetOpen, wide])

  const removeFilter = (index: number) => {
    const item = active[index]
    if (!item) return
    onChange(item.remove(filters))
    // keyboard focus moves to the chip that takes its place, else the one before, else the Filters button
    requestAnimationFrame(() => {
      const buttons = chips.current?.querySelectorAll<HTMLButtonElement>('button') ?? []
      ;(buttons[index] ?? buttons[index - 1] ?? opener.current)?.focus()
    })
  }

  const Sheet = (wide ? 'div' : 'dialog') as 'dialog'

  const toggleCountry = (code: string, checked: boolean) =>
    set({ countries: checked ? [...filters.countries, code] : filters.countries.filter((item) => item !== code) })

  return (
    <>
      <form
        id="event-filters"
        class="event-filters"
        role="search"
        aria-label="Filter events"
        onSubmit={(e) => e.preventDefault()}
      >
        <div class="event-filters__field event-filters__field--search">
          <label htmlFor="filter-query">Search</label>
          <input
            ref={query}
            id="filter-query"
            name="q"
            type="search"
            placeholder="Event or city"
            autoComplete="off"
            value={filters.query}
            onInput={(e) => set({ query: e.currentTarget.value })}
          />
        </div>
        <button
          ref={opener}
          type="button"
          class="filters-open"
          aria-haspopup="dialog"
          onClick={() => setSheetOpen(true)}
        >
          <Icon name="sliders" size="1.1rem" />
          Filters
          {inSheet > 0 && (
            <>
              <span class="filters-open__count" aria-hidden="true">
                {inSheet}
              </span>
              <span class="sr-only">, {inSheet} on</span>
            </>
          )}
        </button>
        <Sheet
          ref={sheet}
          class="filters-sheet"
          aria-labelledby={wide ? undefined : 'filters-sheet-title'}
          onClose={() => setSheetOpen(false)}
          onClick={(e: MouseEvent) => {
            // a tap on the dimmed page behind the sheet
            if (e.target === e.currentTarget) setSheetOpen(false)
          }}
        >
          <div class="filters-sheet__body">
            <h2 id="filters-sheet-title" class="filters-sheet__title">
              Filters
            </h2>
            <div class="event-filters__field">
              <label htmlFor="filter-period">When</label>
              <select
                id="filter-period"
                name="when"
                value={filters.period}
                onChange={(e) => set({ period: e.currentTarget.value as Period })}
              >
                <option value="">Any time</option>
                <option value="7d">{PERIOD_LABELS['7d']}</option>
                <option value="30d">{PERIOD_LABELS['30d']}</option>
                <option value="3m">{PERIOD_LABELS['3m']}</option>
                <option value="custom">Choose dates…</option>
              </select>
            </div>
            <div class="event-filters__field event-filters__field--date" hidden={!custom}>
              <label htmlFor="filter-from">From</label>
              <input
                id="filter-from"
                name="from"
                type="date"
                max={filters.to || undefined}
                value={filters.from}
                onInput={(e) => set({ from: e.currentTarget.value })}
              />
            </div>
            <div class="event-filters__field event-filters__field--date" hidden={!custom}>
              <label htmlFor="filter-to">To</label>
              <input
                id="filter-to"
                name="to"
                type="date"
                min={filters.from || undefined}
                value={filters.to}
                onInput={(e) => set({ to: e.currentTarget.value })}
              />
            </div>
            <div class="event-filters__field" data-field="series-filter" hidden={seriesNames.length === 0}>
              <label htmlFor="filter-series">Series</label>
              <select
                id="filter-series"
                name="series"
                value={filters.series}
                onChange={(e) => set({ series: e.currentTarget.value })}
              >
                <option value="">All series</option>
                {seriesNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <fieldset
              id="country-filter"
              class={showAll ? 'country-filter is-expanded' : 'country-filter'}
              hidden={countries.length === 0}
            >
              <legend>Country</legend>
              <ul id="country-chips" class="country-filter__chips">
                {countries.map(({ code, country, count }) => (
                  <li key={code}>
                    <label class="country-chip" title={`${country} (${count})`}>
                      <input
                        type="checkbox"
                        name="country"
                        value={code}
                        checked={filters.countries.includes(code)}
                        onChange={(e) => toggleCountry(code, e.currentTarget.checked)}
                      />
                      <span class="country-chip__check" aria-hidden="true" />
                      <Flag code={code} />
                      <span>{code}</span>
                      <span class="sr-only">
                        {' '}
                        {country}, {count} {count === 1 ? 'event' : 'events'}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                id="more-countries"
                type="button"
                class="country-filter__more"
                hidden={countries.length <= VISIBLE_CHIPS || showAll}
                onClick={() => {
                  onExpand()
                  // the first chip that was hidden, so keyboard users carry on where the list grew
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLInputElement>(`#country-chips li:nth-child(${VISIBLE_CHIPS + 1}) input`)
                      ?.focus(),
                  )
                }}
              >
                More countries (<span>{countries.length - VISIBLE_CHIPS}</span>)
              </button>
            </fieldset>
            <button
              type="button"
              class="event-filters__clear"
              hidden={!filtered}
              onClick={() => {
                onChange({ query: '', period: '', from: '', to: '', countries: [], series: '' })
                // in the sheet, focus stays there; the search field is behind it
                ;(wide ? query.current : done.current)?.focus()
              }}
            >
              Clear filters
            </button>
            <button ref={done} type="button" class="filters-sheet__done" onClick={() => setSheetOpen(false)}>
              {shownCount === 0 ? 'No events match' : `Show ${shownCount} ${shownCount === 1 ? 'event' : 'events'}`}
            </button>
            {/* The list changes behind the sheet as filters are picked; this says by how much */}
            <p role="status" class="filters-sheet__status sr-only">
              {filtered ? `${shownCount} of ${totalCount} events` : ''}
            </p>
          </div>
        </Sheet>
      </form>
      <p id="filter-summary" role="status" class="event-filters__summary">
        {summary}
      </p>
      {/* Small screens: the filters that are on as chips, and what they leave */}
      <div class="filters-active" hidden={active.length === 0}>
        <ul ref={chips} class="filters-active__chips" aria-label="Filters that are on">
          {active.map((item, index) => (
            <li key={item.key}>
              <button
                type="button"
                class="filters-active__chip"
                aria-label={`Remove filter: ${item.label}`}
                onClick={() => removeFilter(index)}
              >
                {item.countryCode && <Flag code={item.countryCode} />}
                <span>{item.label}</span>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
        <p role="status" class="filters-active__count">
          {filtered ? `${shownCount} of ${totalCount} events` : ''}
        </p>
      </div>
    </>
  )
}
