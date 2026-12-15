import { useState, type KeyboardEvent, useRef } from 'react'
import Icon, { kindIcon } from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { colorOf } from '../map/networkColors'
import { rackListHead, type RackListRow } from './rackList'

/**
 * The rack's list beside the rack alone (R6, "In this rack"): every item, top
 * unit first. A row chooses its unit as a click on its block does; a
 * double-click opens its page: the list gives way on the first click, so
 * RackLevel counts the second one. The rows are
 * one tab stop: ↑ ↓, Home and End move, Enter or Space chooses.
 */
export default function RackListPanel({
  rows,
  hint,
  colors,
  networkNames,
  onChoose,
}: {
  rows: readonly RackListRow[]
  /** The line under the table. */
  hint: string
  colors: ReadonlyMap<string, string>
  networkNames: ReadonlyMap<string, string>
  /** Chooses the unit (RackLevel then puts the focus on its block). */
  onChoose: (equipmentId: string) => void
}) {
  const body = useRef<HTMLTableSectionElement>(null)
  const [focus, setFocus] = useState<string>()
  const stop = rows.some((r) => r.equipmentId === focus)
    ? focus
    : rows[0]?.equipmentId
  const onKeyDown = (event: KeyboardEvent, at: number) => {
    const to =
      event.key === 'ArrowDown'
        ? Math.min(rows.length - 1, at + 1)
        : event.key === 'ArrowUp'
          ? Math.max(0, at - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? rows.length - 1
              : undefined
    if (to === undefined) return
    event.preventDefault()
    const id = rows[to].equipmentId
    setFocus(id)
    body.current
      ?.querySelector<HTMLElement>(
        `tr[data-unit-id="${CSS.escape(id)}"] button`,
      )
      ?.focus()
  }
  const faint = <span className="ports-faint">—</span>
  return (
    <section
      className="panel rack-list"
      aria-label="In this rack"
      data-testid="rack-list"
    >
      <div className="panel-h">
        <h3>In this rack</h3>
        {rows.length > 0 && (
          <span className="rest" data-testid="rack-list-head">
            {rackListHead(rows)}
          </span>
        )}
      </div>
      {rows.length > 0 && (
        <div className="rack-list-box">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col" className="col-unit">
                  Unit
                </th>
                <th scope="col">Name</th>
                <th scope="col" className="col-type">
                  Type
                </th>
                <th scope="col" className="col-used">
                  Ports used
                </th>
                <th scope="col" className="col-network">
                  Network
                </th>
              </tr>
            </thead>
            <tbody ref={body}>
              {rows.map((r, i) => (
                <tr
                  key={r.equipmentId}
                  className="rack-list-row"
                  data-unit-id={r.equipmentId}
                  data-testid="rack-list-row"
                  onClick={() => onChoose(r.equipmentId)}
                >
                  <td className="mono">{r.unit}</td>
                  <td>
                    <button
                      type="button"
                      className="rack-list-name"
                      tabIndex={r.equipmentId === stop ? 0 : -1}
                      title={r.name}
                      onFocus={() => setFocus(r.equipmentId)}
                      onKeyDown={(event) => onKeyDown(event, i)}
                    >
                      <Name text={r.name} />
                    </button>
                  </td>
                  <td className="col-type">
                    <Icon name={kindIcon(r.kind)} className="rack-list-kind" />
                    <Pieces pieces={r.type} />
                  </td>
                  <td className="col-used">
                    {r.ports ? (
                      <>
                        <span className="meter" aria-hidden="true">
                          <i
                            style={{
                              width: `${r.ports.total ? Math.round((100 * r.ports.used) / r.ports.total) : 0}%`,
                            }}
                          />
                        </span>
                        {r.ports.used} of {r.ports.total}
                      </>
                    ) : (
                      faint
                    )}
                  </td>
                  <td className="col-network">
                    {r.networkIds.length > 0
                      ? r.networkIds.map((id, n) => (
                          <span key={id} className="rack-list-network">
                            {n > 0 && ', '}
                            <i
                              className="ports-dot"
                              aria-hidden="true"
                              style={{ background: colorOf(colors, id) }}
                            />{' '}
                            <Name text={networkNames.get(id) ?? id} />
                          </span>
                        ))
                      : faint}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="rack-list-hint" data-testid="rack-hint">
        {hint}
      </p>
    </section>
  )
}
