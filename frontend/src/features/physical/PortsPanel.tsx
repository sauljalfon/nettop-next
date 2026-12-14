import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Chip from '../../shared/ui/Chip'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { colorOf } from '../map/networkColors'
import {
  portsHead,
  revealRow,
  tabStop,
  type PortRow,
  type RowFocus,
} from './portsTable'

/**
 * The equipment page's ports table (R7), under the face and its side column:
 * every port (or position of the side shown), cabled first. A row chooses its
 * jack and the chosen jack marks its row. The rows are one tab stop: ↑ ↓, Home
 * and End move, Enter or Space chooses.
 */
export default function PortsPanel({
  rows,
  passive,
  selected,
  onChoose,
  colors,
  networkNames,
}: {
  rows: readonly PortRow[]
  /** A panel or HDF: positions, not ports. */
  passive: boolean
  /** The chosen jack. */
  selected?: string
  onChoose: (endpointId: string) => void
  colors: ReadonlyMap<string, string>
  networkNames: ReadonlyMap<string, string>
}) {
  const body = useRef<HTMLTableSectionElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState<RowFocus>()
  const active = tabStop(rows, focus, selected)
  // A jack chosen on the face marks its row, and the row comes into view
  // inside the table's box only: never the page, and never on mount.
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    const box = scroller.current
    const row =
      selected &&
      body.current?.querySelector<HTMLElement>(
        `tr[data-endpoint-id="${CSS.escape(selected)}"]`,
      )
    if (!box || !row) return
    const b = box.getBoundingClientRect()
    const r = row.getBoundingClientRect()
    const to = revealRow(r, {
      top: b.top,
      bottom: b.top + box.clientHeight,
      scrollTop: box.scrollTop,
      head: box.querySelector('thead')?.getBoundingClientRect().height ?? 0,
    })
    if (to !== undefined) box.scrollTop = to
  }, [selected])
  const button = (id: string) =>
    body.current?.querySelector<HTMLElement>(
      `tr[data-endpoint-id="${CSS.escape(id)}"] button`,
    )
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
    const id = rows[to].endpointId
    setFocus({ id, under: selected })
    button(id)?.focus()
  }
  if (rows.length === 0) return null
  const faint = <span className="ports-faint">—</span>
  return (
    <section
      className="panel ports-table"
      aria-label={passive ? 'Positions' : 'Ports'}
      data-testid="ports-table"
    >
      <div className="panel-h">
        <h3>{passive ? 'Positions' : 'Ports'}</h3>
        <span className="rest" data-testid="ports-head">
          {portsHead(rows)}
        </span>
      </div>
      {/* The table scrolls inside its box, under its sticky head: the page never moves. */}
      <div className="ports-box" ref={scroller}>
        <table className="tbl">
          <colgroup>
            <col className="col-port" />
            <col className="col-state" />
            <col className="col-cable" />
            <col />
            <col className="col-network" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{passive ? 'Position' : 'Port'}</th>
              <th scope="col">State</th>
              <th scope="col">Cable</th>
              <th scope="col">Far end</th>
              <th scope="col">Network</th>
            </tr>
          </thead>
          <tbody ref={body}>
            {rows.map((r, i) => {
              const chosen = r.endpointId === selected
              return (
                <tr
                  key={r.endpointId}
                  className={chosen ? 'selected' : undefined}
                  data-endpoint-id={r.endpointId}
                  data-testid="ports-row"
                  data-state={r.state}
                  onClick={() => onChoose(r.endpointId)}
                >
                  <td>
                    <button
                      type="button"
                      className="ports-port"
                      tabIndex={r.endpointId === active ? 0 : -1}
                      aria-pressed={chosen}
                      onFocus={() =>
                        setFocus({ id: r.endpointId, under: selected })
                      }
                      onKeyDown={(event) => onKeyDown(event, i)}
                      onClick={(event) => {
                        event.stopPropagation()
                        onChoose(r.endpointId)
                      }}
                    >
                      <Pieces pieces={r.port} />
                    </button>
                    {r.up && (
                      <Chip
                        kind="route"
                        className="ports-up"
                        title="reaches an AGG or BB"
                      >
                        <span aria-hidden="true">↑</span>
                        <span className="sr-only">reaches an AGG or BB</span>
                      </Chip>
                    )}
                  </td>
                  <td>
                    <i
                      className={`port-shape${r.state === 'cabled' ? ' on' : ''}`}
                      aria-hidden="true"
                    />
                    {r.state === 'cabled' ? 'Cabled' : 'Free'}
                  </td>
                  <td className="mono">
                    {r.cable !== null ? <bdi>{r.cable}</bdi> : faint}
                  </td>
                  <td>
                    {r.far ? (
                      <>
                        <b>
                          <Pieces pieces={r.far.name} />
                        </b>
                        {r.far.port.length > 0 && (
                          <>
                            {' '}
                            <span className="ports-muted">
                              · <Pieces pieces={r.far.port} />
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      faint
                    )}
                  </td>
                  <td>
                    {r.networkId ? (
                      <>
                        <i
                          className="ports-dot"
                          aria-hidden="true"
                          style={{ background: colorOf(colors, r.networkId) }}
                        />{' '}
                        <Name
                          className="ports-network"
                          text={networkNames.get(r.networkId) ?? r.networkId}
                        />
                      </>
                    ) : (
                      faint
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
