/**
 * What the home page says when the latest events can't be loaded. First a floating notice with "Try again";
 * if the visitor's own retry fails too, the notice asks them to wait. Once it is closed, a line next to the
 * heading says the same. An automatic retry never brings a closed notice back.
 */
export type RefreshNotice = {
  /** `second`: the visitor tried again and that failed too. */
  stage: 'first' | 'second'
  closed: boolean
} | null

export const NOTICE_TEXT = {
  first: 'Couldn’t load the latest events.',
  second: 'Still no luck. Try again in a few minutes.',
} as const

/** `byVisitor`: the load that failed was asked for with "Try again". */
export function loadFailed(notice: RefreshNotice, byVisitor: boolean): RefreshNotice {
  if (byVisitor) return { stage: 'second', closed: false }
  return notice ?? { stage: 'first', closed: false }
}

export function closeNotice(notice: RefreshNotice): RefreshNotice {
  return notice && { ...notice, closed: true }
}

/** The line next to the heading once the notice is closed. `updatedAt` is empty if nothing ever loaded. */
export function noticeLine(updatedAt: string): string {
  return updatedAt
    ? `Couldn’t refresh. Showing the list from ${updatedAt}.`
    : 'Couldn’t refresh. Showing the last saved list.'
}
