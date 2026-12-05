import { useRef } from 'preact/hooks'
import type { EventFilters, Period } from '../../lib/filters'
import { Flag } from './Flag'
import { VISIBLE_CHIPS } from './model'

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
}

/** Search, time period, series and country chips above the tabs; they stack on small screens. */
export function FilterBar({ filters, onChange, seriesNames, countries, expanded, onExpand, filtered, summary }: Props) {
  const query = useRef<HTMLInputElement>(null)
  const set = (changes: Partial<EventFilters>) => onChange({ ...filters, ...changes })
  const custom = filters.period === 'custom'
  const hiddenSelected = countries.slice(VISIBLE_CHIPS).some(({ code }) => filters.countries.includes(code))
  const showAll = expanded || hiddenSelected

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
            placeholder="Event, city or country"
            autoComplete="off"
            value={filters.query}
            onInput={(e) => set({ query: e.currentTarget.value })}
          />
        </div>
        <div class="event-filters__field">
          <label htmlFor="filter-period">When</label>
          <select
            id="filter-period"
            name="when"
            value={filters.period}
            onChange={(e) => set({ period: e.currentTarget.value as Period })}
          >
            <option value="">Any time</option>
            <option value="7d">Next 7 days</option>
            <option value="30d">Next 30 days</option>
            <option value="3m">Next 3 months</option>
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
            query.current?.focus()
          }}
        >
          Clear filters
        </button>
      </form>
      <p id="filter-summary" role="status" class="event-filters__summary">
        {summary}
      </p>
    </>
  )
}
