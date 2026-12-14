import { useState } from 'react'
import { piecesText } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'
import { colorOf } from '../map/networkColors'
import { useInlineDialog } from '../planning/useInlineDialog'
import type { Facet } from './facets'
import { chosenValues } from './model'

/**
 * The popover of one pill: each value with its tick, its count of rows under
 * the other filters and the header's network, and Only (that value alone, at
 * once); Apply and Cancel. A value with no row is greyed and last.
 */
export default function ValuePicker({
  label,
  options,
  current,
  colors,
  isNetwork,
  openerKey,
  onApply,
  onCancel,
}: {
  label: string
  options: readonly Facet[]
  /** The pill's values now; none means all. */
  current: readonly string[]
  colors: ReadonlyMap<string, string>
  isNetwork: boolean
  openerKey: string
  /** An empty array clears the pill. */
  onApply: (values: string[]) => void
  onCancel: () => void
}) {
  const [picked, setPicked] = useState<string[]>(() =>
    current.length ? [...current] : options.map((o) => o.value),
  )
  const [find, setFind] = useState('')
  const dialog = useInlineDialog<HTMLDivElement>(onCancel, openerKey)
  const needle = find.trim().toLowerCase()
  const shown = options.filter(
    (o) => !needle || piecesText(o.label).toLowerCase().includes(needle),
  )
  const allShown =
    shown.length > 0 && shown.every((o) => picked.includes(o.value))
  const toggle = (value: string) =>
    setPicked((p) =>
      p.includes(value) ? p.filter((v) => v !== value) : [...p, value],
    )
  const toggleShown = () => {
    const values = new Set(shown.map((o) => o.value))
    setPicked((p) =>
      allShown
        ? p.filter((v) => !values.has(v))
        : [...p, ...shown.map((o) => o.value).filter((v) => !p.includes(v))],
    )
  }
  return (
    <div
      className="inv-pop"
      role="dialog"
      aria-label={`Filter ${label}`}
      {...dialog}
    >
      <b>{label}</b>
      {options.length > 10 && (
        <input
          type="search"
          className="inv-find"
          placeholder="Find a value"
          aria-label="Find a value"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      )}
      <div className="inv-checks">
        <label>
          <input
            type="checkbox"
            checked={allShown}
            disabled={shown.length === 0}
            onChange={toggleShown}
          />
          Select the {shown.length.toLocaleString('en')} shown
        </label>
        {shown.map((o) => {
          const text = piecesText(o.label)
          return (
            <div
              key={o.value}
              className={`inv-value${o.count === 0 ? ' zero' : ''}`}
            >
              <label>
                <input
                  type="checkbox"
                  checked={picked.includes(o.value)}
                  onChange={() => toggle(o.value)}
                />
                {isNetwork && o.value && (
                  <i
                    className="dot"
                    style={{ background: colorOf(colors, o.value) }}
                    aria-hidden="true"
                  />
                )}
                <span className="inv-value-text">
                  <Pieces pieces={o.label} />
                </span>
              </label>
              <span className="inv-num">{o.count.toLocaleString('en')}</span>
              <button
                type="button"
                className="inv-only"
                aria-label={`Only ${text}`}
                onClick={() => onApply([o.value])}
              >
                Only
              </button>
            </div>
          )
        })}
      </div>
      <div className="inv-pop-actions">
        <button
          className="btn primary"
          onClick={() => onApply(chosenValues(picked, options.length))}
        >
          Apply
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
