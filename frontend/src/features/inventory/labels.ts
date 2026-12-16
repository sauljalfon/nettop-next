import type { Endpoint, Link } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import type { ExportHeader } from '../map/exportRoute'
import { plural } from '../physical/text'
import { asciiLine } from '../physical/sheets'
import { csvCell, fileDay, fileSlug } from './csv'
import type { EndpointPieces, InventoryRow } from './rows'

export type LabelSource = 'selected' | 'listed' | 'new'

/** 2 × 8 labels on an A4 page. */
export const LABELS_PER_PAGE = 16

export interface CableLabel {
  cableId: string
  /** Which end of the cable this label is stuck on. */
  side: 'a' | 'b'
  /** The cable's label, or "No label". */
  label: string
  /** This label's own end first, then the far end; names kept apart. */
  a: EndpointPieces
  b: EndpointPieces
}

/** The cables a plan adds (its links that are cables, not bridges). */
export const newCableIds = (plan: {
  links: readonly Pick<Link, 'id' | 'kind'>[]
}) => plan.links.filter((l) => l.kind === 'cable').map((l) => l.id)

/** The distinct cables of the rows that have one, in the order they come. */
const cablesOf = (rows: readonly InventoryRow[]) => [
  ...new Set(rows.flatMap((r) => (r.cableId ? [r.cableId] : []))),
]

export function labelIds(
  source: LabelSource,
  from: {
    selected: readonly InventoryRow[]
    listed: readonly InventoryRow[]
    planCableIds: readonly string[]
  },
): string[] {
  if (source === 'selected') return cablesOf(from.selected)
  if (source === 'listed') return cablesOf(from.listed)
  return [...new Set(from.planCableIds)]
}

export function buildLabels(
  ids: readonly string[],
  index: SnapshotIndex,
  endpointOf: (id: string) => Endpoint | undefined,
): CableLabel[] {
  const end = (id: string): EndpointPieces => {
    const p = endpointOf(id)
    return {
      equipmentName: index.equipment.get(p?.equipmentId ?? '')?.name ?? '',
      label: p?.label ?? '',
    }
  }
  return ids.flatMap((id) => {
    const link = index.cableById.get(id)
    if (!link) return []
    const label = link.label || 'No label'
    const a = end(link.a)
    const b = end(link.b)
    // One label for each end: the end it goes on is first (INV-19).
    return [
      { cableId: id, side: 'a' as const, label, a, b },
      { cableId: id, side: 'b' as const, label, a: b, b: a },
    ]
  })
}

/** The labels in sheets of 16. */
export function pages(labels: readonly CableLabel[]): CableLabel[][] {
  const out: CableLabel[][] = []
  for (let i = 0; i < labels.length; i += LABELS_PER_PAGE)
    out.push(labels.slice(i, i + LABELS_PER_PAGE))
  return out
}

/** "N labels for M cables, one for each end". */
export const labelsCount = (labels: number) =>
  `${plural(labels, 'label')} for ${plural(labels / 2, 'cable')}, one for each end`

const labelsFileStem = (planName: string | undefined, date: Date) =>
  `cable-labels${planName === undefined ? '' : `-plan-${fileSlug(planName)}`}-${fileDay(date)}`

export const labelsFileName = (planName: string | undefined, date: Date) =>
  `${labelsFileStem(planName, date)}.pdf`

export const labelsCsvFileName = (planName: string | undefined, date: Date) =>
  `${labelsFileStem(planName, date)}.csv`

/**
 * The label-printer CSV (INV-20): one row per label, in the order of
 * `buildLabels`; the cable's own label (empty when it has none), the end (A or
 * B), this end and the far end, each name in its own cell, every cell through
 * `csvCell` (the formula guard). The byte order mark keeps Hebrew for Excel.
 */
export function labelsCsv(
  labels: readonly CableLabel[],
  index: SnapshotIndex,
): string {
  const lines = [
    'label,end,equipment,port,far_equipment,far_port',
    ...labels.map((l) =>
      [
        index.cableById.get(l.cableId)?.label || '',
        l.side.toUpperCase(),
        l.a.equipmentName,
        l.a.label,
        l.b.equipmentName,
        l.b.label,
      ]
        .map(csvCell)
        .join(','),
    ),
  ]
  return '\uFEFF' + lines.join('\r\n')
}

/** The header of the PDF's text layer (plain ASCII: the standard fonts have no Hebrew or arrows). */
export const labelsHeader = (
  count: number,
  pageCount: number,
  planName: string | undefined,
  date: string,
): ExportHeader => ({
  title: 'Cable labels',
  lines: [
    `${plural(count, 'label')} - ${plural(pageCount, 'page')}`,
    `${planName === undefined ? 'Installed' : `Proposed: ${planName}`} - ${date}`,
  ],
})

/** One searchable ASCII line per label: cable, label, this end, far end. */
export const labelTextLines = (labels: readonly CableLabel[]): string[] =>
  labels.map((l) =>
    asciiLine(
      [
        l.cableId,
        l.label,
        `${l.a.equipmentName} ${l.a.label}`,
        `${l.b.equipmentName} ${l.b.label}`,
      ].join(' | '),
    ),
  )
