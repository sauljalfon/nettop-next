import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Pieces from '../../shared/ui/Pieces'
import {
  outlineAncestors,
  outlineKey,
  visibleRows,
  type OutlineRow,
} from './outline'

/**
 * The tree as an indented list (Q2, Map-2): an APG tree with one tab stop. ↑ ↓
 * Home End move, → opens (then moves in), ← closes (then moves to the parent),
 * Enter or a click selects as a click on the canvas does (a row that is no
 * device, such as a pair, opens and closes instead). A new selection opens the
 * rows above it and comes into view.
 */
export default function TreeList({
  label,
  rows,
  isOpen,
  onOpen,
  selectedKeys,
  onSelect,
}: {
  label: string
  rows: readonly OutlineRow[]
  isOpen: (row: OutlineRow) => boolean
  onOpen: (row: OutlineRow, open: boolean) => void
  /** The rows the tree's selection stands on, in list order. */
  selectedKeys: readonly string[]
  onSelect: (row: OutlineRow) => void
}) {
  const visible = visibleRows(rows, isOpen)
  const [focused, setFocused] = useState<string>()
  const items = useRef(new Map<string, HTMLDivElement>())
  const shown = (key: string | undefined) =>
    key !== undefined && visible.some((r) => r.key === key)
  const selected = new Set(selectedKeys)
  const selectedKey = selectedKeys[0]
  const tabStop = shown(focused)
    ? focused
    : (selectedKeys.find(shown) ?? visible[0]?.key)

  // A new selection (a click on the list, ‹ ›, Show on map): open what is above
  // it, make it the tab stop and bring it into view.
  useEffect(() => {
    if (selectedKey === undefined) return
    const byKey = new Map(rows.map((r) => [r.key, r]))
    for (const key of outlineAncestors(rows, selectedKey)) {
      const r = byKey.get(key)
      if (r && !isOpen(r)) onOpen(r, true)
    }
    setFocused(selectedKey)
    const frame = requestAnimationFrame(() =>
      items.current.get(selectedKey)?.scrollIntoView?.({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [selectedKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (tabStop === undefined || event.altKey || event.ctrlKey || event.metaKey)
      return
    const move = outlineKey(visible, tabStop, event.key, isOpen)
    if (!move) return
    event.preventDefault()
    const row = visible.find((r) => r.key === tabStop)
    if (move.focus !== undefined) {
      setFocused(move.focus)
      items.current.get(move.focus)?.focus()
    }
    if (row && move.open !== undefined) onOpen(row, move.open)
    if (row && move.select) onSelect(row)
  }

  return (
    <div
      role="tree"
      aria-label={label}
      className="tree-list"
      onKeyDown={onKeyDown}
    >
      {visible.map((r) => {
        const open = r.expandable ? isOpen(r) : undefined
        return (
          <div
            key={r.key}
            ref={(el) => {
              if (el) items.current.set(r.key, el)
              else items.current.delete(r.key)
            }}
            role="treeitem"
            aria-level={r.level}
            aria-expanded={open}
            aria-selected={selected.has(r.key)}
            tabIndex={r.key === tabStop ? 0 : -1}
            className="tree-list-row"
            data-row-key={r.key}
            data-row-kind={r.kind}
            data-proposed={r.proposed || undefined}
            onFocus={() => setFocused(r.key)}
            onClick={() =>
              r.target ? onSelect(r) : open !== undefined && onOpen(r, !open)
            }
          >
            <span
              className="tree-list-twisty"
              aria-hidden="true"
              onClick={(e) => {
                if (open === undefined) return
                e.stopPropagation()
                onOpen(r, !open)
              }}
            >
              {open === undefined ? '' : open ? '▾' : '▸'}
            </span>
            <span className="tree-list-name">
              <Pieces pieces={r.name} />
            </span>
            {r.proposed && <span className="tree-list-meta">proposed</span>}
            {r.marks.map((m) => (
              <span key={m} className="hcard-warn">
                {m}
              </span>
            ))}
            {r.also?.map((pieces, i) => (
              <span key={i} className="tree-list-meta tree-list-also">
                <Pieces pieces={pieces} />
              </span>
            ))}
          </div>
        )
      })}
    </div>
  )
}
