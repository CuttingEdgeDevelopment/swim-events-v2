type Props = {
  years: { year: string; count: number }[]
  selected: string
  total: number
  onSelect: (year: string) => void
}

/** One radio chip per year with past events, newest first, then "All years". One year needs no choice. */
export function YearChips({ years, selected, total, onSelect }: Props) {
  const chips = [...years, { year: 'all', count: total }]
  return (
    <fieldset id="year-filter" class="year-filter" hidden={years.length < 2}>
      <legend>Year</legend>
      <ul id="year-chips" class="year-filter__chips">
        {chips.map(({ year, count }) => (
          <li key={year}>
            <label class="year-chip">
              <input
                type="radio"
                name="year"
                value={year}
                checked={year === selected}
                onChange={() => onSelect(year)}
              />
              <span class="country-chip__check" aria-hidden="true" />
              {year === 'all' ? 'All years' : year}
              <span class="year-chip__count">({count})</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
