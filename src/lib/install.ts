/**
 * Installing the site as an app: when the bar on the home page shows. `appBarDue` is also written into the
 * page as an inline script (src/components/InstallState.astro), so it must not use anything from outside
 * its own body.
 */

/** When the visitor last closed the bar (milliseconds). */
export const BAR_CLOSED_KEY = 'swim-events:app-bar-closed'
/** Set once the browser says the app was installed. */
export const INSTALLED_KEY = 'swim-events:app-installed'

export type BarState = {
  /** Running as the installed app. */
  standalone: boolean
  installed: boolean
  /** The stored value of BAR_CLOSED_KEY. */
  closedAt: string | null
  /** iPhone and iPad can't say whether the app was added, so the bar stays away longer there. */
  ios: boolean
  now: number
}

export function appBarDue({ standalone, installed, closedAt, ios, now }: BarState): boolean {
  if (standalone || installed) return false
  const closed = Number(closedAt)
  if (!closed) return true
  const days = ios ? 14 : 7
  return now - closed >= days * 24 * 60 * 60 * 1000
}
