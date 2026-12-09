import { useEffect, useState } from 'preact/hooks'

type Props = {
  years: { year: string; count: number }[]
  selected: string
  total: number
  onSelect: (year: string) => void
}

/** How many year chips fit in a row: 2 on a phone, 3 on a tablet, 5 on a desktop. */
function chipsThatFit(): number {
  if (typeof matchMedia !== 'function') return 2
  return matchMedia('(min-width: 1024px)').matches ? 5 : matchMedia('(min-width: 768px)').matches ? 3 : 2
}

function useChipCount(): number {
  const [count, setCount] = useState(2)
  useEffect(() => {
    const queries = [matchMedia('(min-width: 768px)'), matchMedia('(min-width: 1024px)')]
    const update = () => setCount(chipsThatFit())
    update()
    for (const query of queries) query.addEventListener('change', update)
    return () => {
      for (const query of queries) query.removeEventListener('change', update)
    }
  }, [])
  return count
}

/**
 * The newest years as radio chips (as many as fit the row), the older years and "All years" in a dropdown next
 * to them. When everything fits, all years and "All years" are chips. One year needs no choice.
 */
export function YearChips({ years, selected, total, onSelect }: Props) {
  const fit = useChipCount()
  const options = [...years, { year: 'all', count: total }]
  const chips = options.length <= fit ? options : options.slice(0, fit)
  const more = options.slice(chips.length)
  const label = ({ year, count }: { year: string; count: number }) =>
    `${year === 'all' ? 'All years' : year} (${count})`
  return (
    <fieldset id="year-filter" class="year-filter" hidden={years.length < 2}>
      <legend>Year</legend>
      <div class="year-filter__row">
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
        {more.length > 0 && (
          <select
            id="year-more"
            class={more.some((item) => item.year === selected) ? 'year-filter__more is-selected' : 'year-filter__more'}
            aria-label="More years"
            value={more.some((item) => item.year === selected) ? selected : ''}
            onChange={(e) => e.currentTarget.value && onSelect(e.currentTarget.value)}
          >
            <option value="" disabled>
              More years
            </option>
            {more.map((item) => (
              <option key={item.year} value={item.year}>
                {label(item)}
              </option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  )
}
