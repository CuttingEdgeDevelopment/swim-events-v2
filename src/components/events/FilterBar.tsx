import { useEffect, useRef, useState } from 'preact/hooks'
import { addSearchTerm, type EventFilters, type Period } from '../../lib/filters'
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
  /** The filters that are on, as chips under the search. */
  active: ActiveFilter[]
  /** Events the filters leave, and all events, for the count. */
  shownCount: number
  totalCount: number
}

/**
 * Search and a "Filters" button above the tabs, the same on every screen size. Time period, series and country sit
 * in a panel behind the button (a bottom sheet on a phone, a centred card from tablet up), and the filters that are
 * on show as chips that take them off again (see event-browser.scss).
 */
export function FilterBar({
  filters,
  onChange,
  seriesNames,
  countries,
  expanded,
  onExpand,
  filtered,
  active,
  shownCount,
  totalCount,
}: Props) {
  const sheet = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const chips = useRef<HTMLUListElement>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const set = (changes: Partial<EventFilters>) => onChange({ ...filters, ...changes })
  const custom = filters.period === 'custom'
  const hiddenSelected = countries.slice(VISIBLE_CHIPS).some(({ code }) => filters.countries.includes(code))
  const showAll = expanded || hiddenSelected
  // The search is not in the panel, so it is not counted on the button
  const inSheet = active.filter((item) => !item.key.startsWith('term-')).length

  useEffect(() => {
    const dialog = sheet.current
    if (!dialog) return
    if (sheetOpen && !dialog.open) dialog.showModal()
    else if (!sheetOpen && dialog.open) dialog.close()
  }, [sheetOpen])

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

  const toggleCountry = (code: string, checked: boolean) =>
    set({ countries: checked ? [...filters.countries, code] : filters.countries.filter((item) => item !== code) })

  return (
    <>
      <form
        id="event-filters"
        class="event-filters"
        role="search"
        aria-label="Filter events"
        onSubmit={(e) => {
          e.preventDefault()
          // Enter turns the typed text into a chip (a country ticks its chip)
          onChange(addSearchTerm(filters, filters.query))
        }}
      >
        <div class="event-filters__field event-filters__field--search">
          <label htmlFor="filter-query">Search</label>
          <input
            id="filter-query"
            name="q"
            type="search"
            placeholder="Search events…"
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
        {/* a click on the dimmed backdrop closes it; Escape and the button do the same for the keyboard */}
        {/* eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions */}
        <dialog
          ref={sheet}
          class="filters-sheet"
          aria-labelledby="filters-sheet-title"
          onClose={() => setSheetOpen(false)}
          onClick={(e: MouseEvent) => {
            // a click on the dimmed page behind the panel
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
                onChange({ query: '', terms: [], period: '', from: '', to: '', countries: [], series: '' })
                // focus stays in the panel; the search field is behind it
                done.current?.focus()
              }}
            >
              Clear filters
            </button>
            <button ref={done} type="button" class="filters-sheet__done" onClick={() => setSheetOpen(false)}>
              {shownCount === 0 ? 'No events match' : `Show ${shownCount} ${shownCount === 1 ? 'event' : 'events'}`}
            </button>
            {/* The list changes behind the panel as filters are picked; this says by how much */}
            <p role="status" class="filters-sheet__status sr-only">
              {filtered ? `${shownCount} of ${totalCount} events` : ''}
            </p>
          </div>
        </dialog>
      </form>
      {/* The filters that are on as chips, and what they leave */}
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
