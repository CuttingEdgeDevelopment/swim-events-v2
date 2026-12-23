/**
 * The three steps shown for a submission on the Account page: Submitted, In review and the
 * decision. The database has no separate "in review" status, so a waiting submission is in review.
 */
import { parseCalendarDate, type CalendarDate } from './countdown'

export type ProgressStep = {
  label: string
  /** When it happened, as stored (an ISO timestamp), or null when there is no date to show */
  date: string | null
  state: 'done' | 'current' | 'declined' | 'upcoming'
}

export type ProgressInput = {
  kind: 'new' | 'claim' | 'correction' | 'cancellation'
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  reviewed_at: string | null
}

export function progressSteps({ kind, status, created_at, reviewed_at }: ProgressInput): ProgressStep[] {
  const published = kind === 'claim' ? 'Linked to you' : 'Published'
  const last: ProgressStep =
    status === 'pending'
      ? { label: published, date: null, state: 'upcoming' }
      : status === 'approved'
        ? { label: published, date: reviewed_at, state: 'current' }
        : { label: 'Not accepted', date: reviewed_at, state: 'declined' }
  return [
    { label: 'Submitted', date: created_at, state: 'done' },
    { label: 'In review', date: null, state: status === 'pending' ? 'current' : 'done' },
    last,
  ]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "22 Dec", with the year only when it isn't the current one. */
export function stepDate(value: string, today: CalendarDate): string {
  const { year, month, day } = parseCalendarDate(value)
  return `${day} ${MONTHS[month - 1]}${year === today.year ? '' : ` ${year}`}`
}

/** Whether an event approved at `reviewedAt` may still be waiting for the nightly build of its page. */
export function pageMayBeMissing(reviewedAt: string | null, now: Date): boolean {
  return !!reviewedAt && now.getTime() - Date.parse(reviewedAt) < 24 * 60 * 60 * 1000
}
