import { piecesText } from '../../shared/textPieces'
import { sideLabel, typeLabel, unitText } from '../../shared/equipment'
import { rackItemPieces } from '../../shared/rackItems'
import { facetLabel } from '../map/facets'
import type { Network } from '../../shared/types'
import type { ExportHeader } from '../map/exportRoute'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { readableEndpoint } from '../pathfinding/hops'
import type { Inventory } from './inventory'

export interface RackSheetRow {
  unit: string
  name: string
  /** The type, as typeLabel says it (a rack item: its own type). */
  type: string
  role: string
  /** Empty for passive equipment. */
  network: string
}

/** The rack sheet's table: each equipment from the top unit down. */
export function rackSheetRows(
  inv: Inventory,
  rackId: string,
  networks: readonly Network[],
): RackSheetRow[] {
  return (inv.equipmentByRack.get(rackId) ?? [])
    .map((id) => inv.equipment.get(id)!)
    .sort((a, b) => b.unit - a.unit)
    .map((e) => ({
      unit: unitText(e),
      name: e.name,
      // A rack item reads as its type ("UPS", "Other · KVM switch") and has no role.
      type:
        e.kind === 'rack_item' ? piecesText(rackItemPieces(e)) : typeLabel(e),
      role: e.kind === 'rack_item' ? '' : e.role,
      network:
        e.role === 'passive' || e.kind === 'rack_item'
          ? ''
          : (networks.find((n) => n.id === e.networkId)?.name ?? ''),
    }))
}

export interface EquipmentSheetRow {
  label: string
  /** "front", "rear", or "" for a port. */
  side: string
  cableId: string
  farEnd: string
  farLocation: string
}

/** The equipment sheet's table: only the cabled endpoints, an HDF's highest row first, then by position and side. */
export function equipmentSheetRows(
  index: SnapshotIndex,
  equipmentId: string,
): EquipmentSheetRow[] {
  const equipment = index.equipment.get(equipmentId)
  const keyed = (index.lookup.byEquipment.get(equipmentId) ?? []).flatMap(
    (p) => {
      const cable = index.cableByEndpoint.get(p.id)
      if (!cable) return []
      const far = index.lookup.endpoints.get(cable.farEndpointId)
      const row: EquipmentSheetRow = {
        label: facetLabel(index.lookup, p),
        side:
          p.side && equipment?.deviceType === 'lancast'
            ? sideLabel(equipment, p.side)
            : (p.side ?? ''),
        cableId: cable.linkId,
        farEnd: readableEndpoint(index, cable.farEndpointId),
        farLocation: index.locations.get(far?.equipmentId ?? '') ?? '',
      }
      // An HDF reads like its face: the highest row first (from the subpanel, never the label).
      const hdfRow = index.lookup.subpanels.get(p.subpanelId ?? '')?.row ?? 0
      return [{ row, hdfRow, side: p.side ?? '' }]
    },
  )
  const order = { front: 0, rear: 1, '': 2 } as const
  return keyed
    .sort(
      (a, b) =>
        b.hdfRow - a.hdfRow ||
        a.row.label.localeCompare(b.row.label, undefined, { numeric: true }) ||
        order[a.side as keyof typeof order] -
          order[b.side as keyof typeof order],
    )
    .map((k) => k.row)
}

/**
 * The band above a sheet: the name, "Site / Node / Rack", then Installed (or
 * Proposed: plan) with the installed revision and the date, and for a rack its
 * fill line (Phys-20).
 */
export function sheetHeader(input: {
  title: string
  location: string
  plan?: string
  date: string
  /** The installed revision the sheet was drawn from. */
  revision?: string
  /** A rack's fill line ("12U · 5U used · …"). */
  fill?: string
}): ExportHeader {
  const state = input.plan
    ? `Proposed: ${input.plan}${input.revision ? ` · on installed revision ${input.revision}` : ''}`
    : input.revision
      ? `Installed revision ${input.revision}`
      : 'Installed'
  return {
    title: input.title,
    lines: [
      input.location,
      `${state} · ${input.date}`,
      ...(input.fill ? [input.fill] : []),
    ],
  }
}

/**
 * The installed revision of a snapshot: its own, or a plan's base. A plan's
 * snapshot carries the server's overlay revision "base/plan@rev"
 * (`planning/overlay.go`), so "7/plan@3" → "7".
 */
export const installedRevisionOf = (revision: string): string | undefined =>
  revision.split('/')[0] || undefined

/** rack-Rack-SM01.pdf, equipment-HDF-01.pdf: safe characters only. */
export function sheetFileName(kind: 'rack' | 'equipment', name: string) {
  const safe = name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${kind}-${safe}.pdf`
}

/** ASCII for the PDF's text layer (the standard PDF fonts have no arrows or dashes). */
export const asciiLine = (line: string) =>
  line
    .replaceAll('↔', '<->')
    .replaceAll('→', '->')
    .replaceAll('·', '-')
    .replaceAll('–', '-')
    .replace(/[^\x20-\x7e]/g, '?')

/** The invisible text layer: the header, the column names, then one line per row. */
export function sheetTextLines(
  header: ExportHeader,
  columns: readonly string[],
  rows: readonly (readonly string[])[],
): string[] {
  return [
    header.title,
    ...header.lines,
    columns.join(' | '),
    ...rows.map((r) => r.join(' | ')),
  ].map(asciiLine)
}
