import { Fragment } from 'react'
import Chip from '../../shared/ui/Chip'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { PlaceSep } from '../../shared/ui/PlacePath'
import { colorOf } from '../map/networkColors'
import type { Column } from './columns'
import Icon, { StatusIcon, type IconName } from '../../shared/ui/Icon'
import { placeParts, type EndpointPieces, type InventoryRow } from './rows'

/** The Work list's actions, each with its icon. */
const ACTION_ICON: Record<string, IconName> = {
  Add: 'add',
  Move: 'move',
  Rename: 'edit',
  Remove: 'delete',
  Connect: 'cable',
  Disconnect: 'disconnect',
}

const Empty = () => <span className="inv-dim">—</span>

/** An endpoint cell: the equipment name and the label apart (a position's label names its side). */
function Endpoint({ pieces }: { pieces: EndpointPieces }) {
  return (
    <span className="inv-endpoint">
      <Name text={pieces.equipmentName} />{' '}
      <span className="mono">{pieces.label}</span>
    </span>
  )
}

export interface CellProps {
  row: InventoryRow
  column: Column
  /** The type icon of the first column. */
  icon: IconName
  colors: ReadonlyMap<string, string>
  /** The Name column has room for the Proposed chip; without, "Proposed" is said to screen readers only. */
  chipFits?: boolean
  onOpen: (row: InventoryRow) => void
}

/** One cell of the table, by the kind of its column. */
export default function Cell({
  row,
  column,
  icon,
  colors,
  chipFits = true,
  onOpen,
}: CellProps) {
  const text = row.values[column.key] ?? ''
  if (column.first)
    return (
      <span className="inv-first">
        <Icon name={icon} />
        <button
          className={`inv-link${column.kind === 'mono' ? ' mono' : ''}`}
          onClick={() => onOpen(row)}
        >
          <Name text={text} />
        </button>
        {row.proposed &&
          (chipFits ? (
            <Chip kind="proposed">Proposed</Chip>
          ) : (
            <span className="sr-only">Proposed</span>
          ))}
      </span>
    )
  if (column.kind === 'endpoint') {
    const pieces = row.pieces[column.key]
    return pieces ? <Endpoint pieces={pieces} /> : <Empty />
  }
  if (column.kind === 'place') {
    // Cut from its start so the rack always shows (D66 R8): the cell clips
    // right to left, the pieces inside stay left to right, each name apart.
    const parts = placeParts(row)
    if (parts.length === 0) return <Empty />
    return (
      <span className="inv-place" title={text}>
        {/* A span, not a bdi: the only bdi holding a name is the name's own. */}
        <span dir="ltr">
          {parts.map((part, i) => (
            // Each name isolated, without its own tooltip: the cell's is the whole place.
            <Fragment key={i}>
              {i > 0 && <PlaceSep />}
              <bdi dir="auto" className="name-plain">
                {part}
              </bdi>
            </Fragment>
          ))}
        </span>
      </span>
    )
  }
  if (text === '') return <Empty />
  switch (column.kind) {
    case 'chip': {
      const action = ACTION_ICON[text]
      return (
        <span className="chip inv-action">
          {action && <Icon name={action} />}
          {text}
        </span>
      )
    }
    case 'pieces':
      return <Pieces pieces={row.parts?.[column.key] ?? [{ text }]} />
    case 'network': {
      // A device of several networks: a dot and a name for each, never one joined text.
      const ids = row.lists?.[column.key]
      if (ids && ids.length > 1)
        return (
          <span className="inv-net">
            {ids.map((id, i) => (
              <span className="inv-net" key={id}>
                <i
                  className="dot"
                  style={{ background: colorOf(colors, id) }}
                  aria-hidden="true"
                />
                <Name text={row.listTexts?.[column.key]?.[i] ?? id} />
              </span>
            ))}
          </span>
        )
      return (
        <span className="inv-net">
          <i
            className="dot"
            style={{ background: colorOf(colors, row.raw[column.key] ?? '') }}
            aria-hidden="true"
          />
          <Name text={text} />
        </span>
      )
    }
    case 'status': {
      const word = row.raw[column.key] ?? ''
      return (
        <span className={`inv-status${word === 'faulty' ? ' bad' : ''}`}>
          <StatusIcon status={word} />
          {text}
        </span>
      )
    }
    case 'equipmentLink':
      return (
        <button className="inv-link" onClick={() => onOpen(row)}>
          <Name text={text} />
        </button>
      )
    case 'name':
      return <Name text={text} />
    case 'mono':
      return (
        <span className="mono">
          {text}
          {column.suffix ?? ''}
        </span>
      )
    default:
      return <>{text}</>
  }
}
