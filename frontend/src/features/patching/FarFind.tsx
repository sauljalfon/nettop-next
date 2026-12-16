import {
  useEffect,
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { piecesText } from '../../shared/textPieces'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { findFar, flatFound, revealOption, stepFound } from './findEquipment'
import type { SiteBranch } from './patching'

/**
 * The far-end picker's find box (Find equipment…) on top of the Site › Node ›
 * Rack › Equipment selects (`children`). While it holds text the selects give
 * way to the matches, grouped by their place; the arrow keys move through them
 * and Enter chooses. Escape clears the box first; with it empty, Escape goes on
 * to close the picker as before.
 */
export default function FarFind({
  tree,
  exclude,
  freeOf,
  onChoose,
  inputRef,
  children,
}: {
  tree: readonly SiteBranch[]
  /** The near end, never offered. */
  exclude: string
  freeOf: (equipmentId: string) => number
  onChoose: (equipmentId: string) => void
  inputRef?: Ref<HTMLInputElement>
  children: ReactNode
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const found = useMemo(
    () => findFar(tree, query, { level: 'equipment', exclude }),
    [tree, query, exclude],
  )
  const flat = flatFound(found.groups)
  const shown = flat.length
  const at = Math.min(active, shown - 1)
  const optionId = (n: number) => `${id}-o${n}`
  const open = query.trim() !== ''

  // The list scrolls past about eight matches: keep the active one in sight.
  useEffect(() => {
    if (open && at >= 0) revealOption(`${id}-o${at}`)
  }, [open, at, id])

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && query) {
      // Escape clears the box first; the picker stays open.
      event.preventDefault()
      event.stopPropagation()
      setQuery('')
      return
    }
    if (!open || shown === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(stepFound(at, event.key, shown))
    } else if (event.key === 'Enter' && at >= 0) {
      event.preventDefault()
      onChoose(flat[at].id)
    }
  }

  let n = -1
  return (
    <div className="far-find">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Find equipment"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && at >= 0 ? optionId(at) : undefined}
        placeholder="Find equipment…"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {open ? (
        <div className="far-find-results">
          <div id={`${id}-list`} role="listbox" aria-label="Equipment found">
            {found.groups.map((g) => (
              <div
                key={g.rackId}
                role="group"
                aria-label={piecesText(g.place)}
                className="far-find-group"
              >
                <div className="far-find-place" aria-hidden="true">
                  <Pieces pieces={g.place} />
                </div>
                {g.items.map((e) => {
                  n++
                  const mine = n
                  return (
                    <div
                      key={e.id}
                      id={optionId(mine)}
                      role="option"
                      aria-selected={mine === at}
                      className="far-find-option"
                      onMouseDown={(ev) => ev.preventDefault()}
                      onMouseEnter={() => setActive(mine)}
                      onClick={() => onChoose(e.id)}
                    >
                      <Name text={e.name} className="name-cut" />
                      <span className="free"> · {freeOf(e.id)} free</span>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          {found.total === 0 && (
            <p className="quiet far-find-none">No equipment matches.</p>
          )}
          {found.total > shown && (
            <p className="quiet far-find-more">
              Showing {shown} of {found.total}. Type more to narrow.
            </p>
          )}
        </div>
      ) : (
        children
      )}
    </div>
  )
}
