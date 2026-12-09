import {
  ArrowRightLeft,
  Cable,
  Pencil,
  Plus,
  Trash2,
  Unlink,
  type LucideIcon,
} from 'lucide-react'
import Chip from '../../shared/ui/Chip'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { colorOf } from '../map/networkColors'
import type { Column } from './columns'
import { StatusIcon, TypeIcon, type TypeIconKind } from './icons'
import type { EndpointPieces, InventoryRow } from './rows'

/** The Work list's actions, each with its icon. */
const ACTION_ICON: Record<string, LucideIcon> = {
  Add: Plus,
  Move: ArrowRightLeft,
  Rename: Pencil,
  Remove: Trash2,
  Connect: Cable,
  Disconnect: Unlink,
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
  icon: TypeIconKind
  colors: ReadonlyMap<string, string>
  onOpen: (row: InventoryRow) => void
}

/** One cell of the table, by the kind of its column. */
export default function Cell({ row, column, icon, colors, onOpen }: CellProps) {
  const text = row.values[column.key] ?? ''
  if (column.first)
    return (
      <span className="inv-first">
        <TypeIcon kind={icon} />
        <button
          className={`inv-link${column.kind === 'mono' ? ' mono' : ''}`}
          onClick={() => onOpen(row)}
        >
          <Name text={text} />
        </button>
        {row.proposed && <Chip kind="proposed">Proposed</Chip>}
      </span>
    )
  if (column.kind === 'endpoint') {
    const pieces = row.pieces[column.key]
    return pieces ? <Endpoint pieces={pieces} /> : <Empty />
  }
  if (text === '') return <Empty />
  switch (column.kind) {
    case 'chip': {
      const Icon = ACTION_ICON[text]
      return (
        <span className="chip inv-action">
          {Icon && <Icon size={12} aria-hidden="true" />}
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
