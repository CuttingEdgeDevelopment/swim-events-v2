import { dateRangeSeparator, formatDateRange } from '../../lib/countdown'

/** "20–26 Oct 2026" as plain text. */
export function rangeText(from: string, to: string): string {
  const range = formatDateRange(from, to)
  return range.start ? `${range.start}${dateRangeSeparator(range)}${range.end}` : range.end
}
