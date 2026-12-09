import { Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Lazy } from '../../shared/lazy'
import Pieces from '../../shared/ui/Pieces'
import {
  findAll,
  type FindItems,
  type FindKind,
  type FindRow,
} from './findIndex'
import { findSession } from './findSession'
import './find.css'

const TITLES: Record<FindKind, string> = {
  equipment: 'Equipment',
  port: 'Ports',
  cable: 'Cables',
  place: 'Places',
}

const FOCUSABLE = 'input, button:not([disabled])'

/**
 * Find anything (D57): one box over every view that opens a result in its own
 * place. A combobox with a listbox of up to eight rows per group; ↑ ↓ move the
 * highlight, Enter opens it, Esc closes and focus returns to where it was. When the
 * highlighted row is a switch, Show on map is a button beside the list (the listbox
 * holds options only), and Alt+Enter does the same from the box.
 * With no `items` (nothing is shown yet, or the page has no topology) there is nothing to search.
 */
export default function FindDialog({
  items,
  loading,
  onOpen,
  onShowOnMap,
}: {
  items?: Lazy<FindItems>
  /** Topology is still loading: say "Getting ready…" rather than "nothing to search". */
  loading?: boolean
  onOpen: (row: FindRow) => void
  onShowOnMap: (equipmentId: string) => void
}) {
  const uid = useId()
  const [query, setQuery] = useState('')
  const [ready, setReady] = useState(items?.ready() ?? false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])
  // Say "Getting ready…" first, then build the list, and search as soon as it is there.
  useEffect(() => {
    if (!items) {
      setReady(false)
      return
    }
    if (ready) return
    const id = setTimeout(() => {
      items.get()
      setReady(true)
    }, 0)
    return () => clearTimeout(id)
  }, [items, ready])

  const groups = useMemo(
    () => (items && ready ? findAll(items.get(), query) : []),
    [items, query, ready],
  )
  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const at = Math.min(active, Math.max(0, flat.length - 1))
  const optionId = (row: FindRow) => `${uid}-${row.kind}-${row.id}`
  const current = flat[at]

  useEffect(() => {
    if (current)
      document
        .getElementById(optionId(current))
        ?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.kind, current?.id])

  const choose = (row: FindRow) => {
    findSession.done()
    onOpen(row)
  }
  const showOnMap = (row: FindRow) => {
    findSession.done()
    if (row.equipmentId) onShowOnMap(row.equipmentId)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      findSession.close()
    } else if (event.key === 'Tab') {
      // The dialog is modal: Tab stays inside it.
      const stops = [
        ...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
      ]
      if (stops.length === 0) return
      const first = stops[0]
      const last = stops[stops.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }
  const onInputKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' && flat.length) {
      event.preventDefault()
      setActive((at + 1) % flat.length)
    } else if (event.key === 'ArrowUp' && flat.length) {
      event.preventDefault()
      setActive((at - 1 + flat.length) % flat.length)
    } else if (event.key === 'Enter' && current) {
      event.preventDefault()
      if (event.altKey && current.isSwitch) showOnMap(current)
      else choose(current)
    }
  }

  const listId = `${uid}-list`
  return createPortal(
    <div
      className="find-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) findSession.close()
      }}
    >
      <div
        className="find-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Find anything"
        ref={box}
        onKeyDown={onKeyDown}
      >
        <div className="find-input">
          <Search size={16} aria-hidden="true" />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Find equipment, a port, a cable label"
            aria-expanded={flat.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={current ? optionId(current) : undefined}
            placeholder="Find equipment, a port, a cable label"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onInputKeyDown}
          />
        </div>
        <div className="find-body">
          {!items && !loading && (
            <p className="find-note" role="status">
              Nothing to search here.
            </p>
          )}
          {(items ? !ready : !!loading) && (
            <p className="find-note" role="status">
              Getting ready…
            </p>
          )}
          {ready && query.trim() && flat.length === 0 && (
            <p className="find-note" role="status">
              Nothing found.
            </p>
          )}
          <div
            id={listId}
            role="listbox"
            aria-label="Results"
            className="find-list"
            hidden={flat.length === 0}
          >
            {groups.map((g) => (
              <div
                key={g.kind}
                role="group"
                aria-labelledby={`${uid}-${g.kind}`}
                className="find-group"
              >
                <div className="find-group-title" id={`${uid}-${g.kind}`}>
                  {TITLES[g.kind]}
                </div>
                {g.rows.map((row) => (
                  <div role="presentation" className="find-row" key={row.id}>
                    <div
                      role="option"
                      id={optionId(row)}
                      aria-selected={row === current}
                      className="find-option"
                      data-find-kind={row.kind}
                      onMouseMove={() => setActive(flat.indexOf(row))}
                      onClick={() => choose(row)}
                    >
                      <span className="find-main">
                        {row.type && (
                          <>
                            <bdi dir="auto" className="find-type">
                              {row.type}
                            </bdi>{' '}
                          </>
                        )}
                        <Pieces pieces={row.pieces} />
                      </span>
                      {row.detail && (
                        <span className="find-detail">
                          <Pieces pieces={row.detail} />
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {g.more > 0 && (
                  <div className="find-more">
                    and {g.more} more: type more of the name
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        {current?.isSwitch && (
          <div className="find-actions">
            <button
              type="button"
              className="btn quiet find-map"
              onClick={() => showOnMap(current)}
            >
              Show on map
            </button>
            <span className="find-hint">Alt+Enter</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
