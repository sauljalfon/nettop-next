import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Info, Layers, Plus, Search, Settings } from 'lucide-react'
import { RAIL, RAIL_FOOT, railCaption, type DockTab } from './dock'

const ICONS = {
  add: Plus,
  explore: Search,
  details: Info,
  changes: Layers,
  settings: Settings,
} as const

type RailTab = keyof typeof ICONS

/**
 * The rail (D43, D57): the only switcher between the dock's panels. A vertical toolbar, one
 * stop in the Tab order (roving), ↑ ↓ Home End move inside it. Each button is an icon with its
 * caption; `aria-expanded` while its panel is open. Add outside a plan is `aria-disabled`
 * (still focusable) and its click only says why.
 */
export default function Rail({
  open,
  planned,
  changes,
  onChoose,
  inert,
}: {
  /** The panel that is open and shown (none on a full page or with the dock closed). */
  open?: DockTab
  planned: boolean
  /** The open plan's change count (shown on Changes in a plan). */
  changes: number
  onChoose: (tab: RailTab, button: HTMLElement, wasOpen: boolean) => void
  /** While a node's racks are arranged (C2): dimmed and out of reach. */
  inert?: boolean
}) {
  const bar = useRef<HTMLDivElement>(null)
  const tabs = [...RAIL, ...RAIL_FOOT] as RailTab[]
  // The Tab stop is the button last focused (roving), else the open panel's.
  const [last, setLast] = useState<number>()
  const start = last ?? Math.max(0, open ? tabs.indexOf(open as RailTab) : 0)
  const focusAt = (index: number) => {
    const buttons = bar.current?.querySelectorAll<HTMLButtonElement>('button')
    buttons?.[(index + tabs.length) % tabs.length]?.focus()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [
      ...(bar.current?.querySelectorAll<HTMLButtonElement>('button') ?? []),
    ]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return
    const to =
      event.key === 'ArrowDown'
        ? at + 1
        : event.key === 'ArrowUp'
          ? at - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : undefined
    if (to === undefined) return
    event.preventDefault()
    focusAt(to)
  }
  const button = (tab: RailTab) => {
    const Icon = ICONS[tab]
    const off = tab === 'add' && !planned
    const on = open === tab
    const counted = tab === 'changes' && planned
    return (
      <button
        key={tab}
        type="button"
        aria-label={counted ? `Changes, ${changes}` : railCaption(tab)}
        aria-expanded={on}
        aria-disabled={off || undefined}
        title={off ? 'Open a plan to add equipment' : undefined}
        tabIndex={tabs.indexOf(tab) === start ? 0 : -1}
        className={on ? 'active' : ''}
        onFocus={() => setLast(tabs.indexOf(tab))}
        onClick={(event: MouseEvent<HTMLButtonElement>) =>
          onChoose(tab, event.currentTarget, on)
        }
      >
        <Icon aria-hidden="true" />
        <span className="rail-caption" aria-hidden="true">
          {railCaption(tab)}
        </span>
        {counted && (
          <span className="rail-badge" aria-hidden="true">
            {changes}
          </span>
        )}
      </button>
    )
  }
  return (
    <nav
      className="tool-rail"
      aria-label="Workspace tools"
      inert={inert || undefined}
    >
      <div
        ref={bar}
        role="toolbar"
        aria-label="Panels"
        aria-orientation="vertical"
        className="rail-bar"
        onKeyDown={onKeyDown}
      >
        <div className="rail-group">
          {RAIL.map((t) => button(t as RailTab))}
        </div>
        <div className="rail-group rail-foot">
          {RAIL_FOOT.map((t) => button(t as RailTab))}
        </div>
      </div>
    </nav>
  )
}
