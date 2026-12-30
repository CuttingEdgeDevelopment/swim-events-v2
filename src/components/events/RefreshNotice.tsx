import { useRef } from 'preact/hooks'
import { NOTICE_TEXT, type RefreshNotice as Notice } from '../../lib/refresh-notice'

/**
 * The floating notice in the middle of the screen. It takes no focus and dims nothing. It is not a live
 * region: EventBrowser's announces the same sentence. When a focused button in it goes away, `onLeave` moves
 * focus back to where it was before.
 */
export function RefreshNotice({
  notice,
  retrying,
  onRetry,
  onClose,
}: {
  notice: Notice
  retrying: boolean
  onRetry: () => void
  onClose: (back: HTMLElement | null) => void
}) {
  // where focus was before it moved into the notice
  const cameFrom = useRef<HTMLElement | null>(null)
  if (!notice || notice.closed) return null
  const close = () => onClose(cameFrom.current)

  return (
    <div
      class="refresh-notice"
      role="region"
      aria-label="Loading problem"
      onFocusIn={(event) => {
        const from = event.relatedTarget as HTMLElement | null
        if (from && !event.currentTarget.contains(from)) cameFrom.current = from
      }}
    >
      <p>{NOTICE_TEXT[notice.stage]}</p>
      {notice.stage === 'first' ? (
        <>
          <button
            type="button"
            class="refresh-notice__button"
            aria-disabled={retrying}
            onClick={() => !retrying && onRetry()}
          >
            {retrying ? 'Trying…' : 'Try again'}
          </button>
          <button type="button" class="refresh-notice__close" aria-label="Close" onClick={close}>
            ×
          </button>
        </>
      ) : (
        // the same element as long as the notice is open, so focus stays on a button
        <button type="button" class="refresh-notice__button" onClick={close}>
          Close
        </button>
      )}
    </div>
  )
}
