import type { ComponentChildren } from 'preact'
import { useRef } from 'preact/hooks'

type TabSpec<Id extends string> = { id: Id; label: string; count: number }

type Props<Id extends string> = {
  tabs: TabSpec<Id>[]
  selected: Id
  onSelect: (id: Id) => void
  /** The panel content for each tab; only the selected one is shown, but all stay in the page. */
  panels: Record<Id, ComponentChildren>
}

/**
 * Tabs as in the WAI-ARIA pattern: the arrow keys move between the tabs (and wrap) and open the one they
 * land on; only the selected tab is in the tab order. Look and class names as the Astro tabs they replace.
 */
export function Tabs<Id extends string>({ tabs, selected, onSelect, panels }: Props<Id>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const current = tabs.findIndex((tab) => tab.id === selected)
    const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    onSelect(tabs[next].id)
    buttons.current[next]?.focus()
  }

  return (
    <div class="tabs event-tabs">
      <div class="tabs-list event-tabs__list" role="tablist" aria-label="Events">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[index] = element
            }}
            id={`${tab.id}-tab`}
            type="button"
            role="tab"
            class="tab event-tabs__tab"
            aria-controls={`${tab.id}-panel`}
            aria-selected={tab.id === selected}
            tabIndex={tab.id === selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={onKeyDown}
          >
            {tab.label}
            {tab.count > 0 && (
              <>
                {' '}
                <span class="event-tabs__count">({tab.count})</span>
              </>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          class="tab-panel event-tabs__panel"
          role="tabpanel"
          id={`${tab.id}-panel`}
          aria-labelledby={`${tab.id}-tab`}
          aria-hidden={tab.id !== selected}
        >
          {panels[tab.id]}
        </div>
      ))}
    </div>
  )
}
