import type { SnapshotIndex } from '../map/snapshotIndex'
import type { Snapshot } from '../../shared/types'
import { typeLabel } from '../../shared/equipment'
import type { TextPiece } from '../../shared/textPieces'
import { buildSearchItems } from '../explore/portSearch'
import { matchPicker, type PickerItem } from '../pathfinding/picker'

export type FindKind = 'equipment' | 'port' | 'cable' | 'place'

export interface FindRow {
  kind: FindKind
  /** Equipment, endpoint, cable, site, node or rack ID. */
  id: string
  pieces: TextPiece[]
  detail?: TextPiece[]
  /** The equipment a result opens (a cable: the one at its first end). */
  equipmentId?: string
  /** The jack a result opens (a cable: its first end). */
  endpointId?: string
  /** An equipment's type as typeLabel says it (Server, Router, …). */
  type?: string
  isSwitch?: boolean
  /** Which level a place is. */
  place?: 'site' | 'node' | 'rack'
}

export interface FindItems {
  groups: { kind: FindKind; items: PickerItem[] }[]
  rows: ReadonlyMap<string, FindRow>
}

export interface FindGroup {
  kind: FindKind
  rows: FindRow[]
  more: number
}

/** Lower case, accents dropped, so "cafe" finds "Café". */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const key = (kind: FindKind, id: string) => `${kind}:${id}`

/** "Port 4" is also "p4": the way a port is typed in a hurry. */
const short = (label: string) =>
  label.replace(/(\p{L})\p{L}*\s+(\d+)/gu, '$1$2')

const joined = (parts: readonly string[]): TextPiece[] =>
  parts.flatMap((text, i) =>
    i === 0 ? [{ name: text }] : [{ text: ' / ' }, { name: text }],
  )

/**
 * Everything Find can open, built once per snapshot: equipment by name, IP
 * address, serial number and model; ports and cables (Explore's list, with
 * each cable's label added); sites, nodes and racks by name.
 */
export function buildFindIndex(
  index: SnapshotIndex,
  snapshot: Snapshot,
): FindItems {
  const rows = new Map<string, FindRow>()
  const equipment: PickerItem[] = []
  for (const e of snapshot.equipment) {
    equipment.push({
      value: e.id,
      label: e.name,
      search: fold(
        [
          // "Rack item" is no name: it would make "rack a03" find a UPS before Rack A03.
          e.kind === 'rack_item' ? '' : typeLabel(e),
          e.name,
          e.ipAddress,
          e.serialNumber,
          e.model,
          e.manufacturer,
        ]
          .filter(Boolean)
          .join(' '),
      ),
    })
    const parts = index.locationParts.get(e.id)
    rows.set(key('equipment', e.id), {
      kind: 'equipment',
      id: e.id,
      pieces: [{ name: e.name }],
      detail: parts ? joined(parts) : undefined,
      equipmentId: e.id,
      type: typeLabel(e),
      isSwitch: e.kind === 'switch',
    })
  }

  const found = buildSearchItems(index)
  const ports: PickerItem[] = found.ports.map((p) => {
    const owner = index.owner.get(p.value)
    rows.set(key('port', p.value), {
      kind: 'port',
      id: p.value,
      pieces: found.pieces.get(p.value) ?? [{ text: p.label }],
      equipmentId: owner,
      endpointId: p.value,
    })
    return { ...p, search: fold(`${p.search} ${short(p.search)}`) }
  })

  const cables: PickerItem[] = found.cables.map((c) => {
    const link = index.cableById.get(c.value)
    const first = found.firstEnd.get(c.value)
    rows.set(key('cable', c.value), {
      kind: 'cable',
      id: c.value,
      pieces: found.pieces.get(c.value) ?? [{ text: c.label }],
      detail: link?.label ? [{ name: link.label }] : undefined,
      equipmentId: first ? index.owner.get(first) : undefined,
      endpointId: first,
    })
    return { ...c, search: fold(`${c.search} ${link?.label ?? ''}`) }
  })

  const places: PickerItem[] = []
  const place = (
    id: string,
    name: string,
    level: 'site' | 'node' | 'rack',
    above: readonly string[],
  ) => {
    places.push({ value: id, label: name, search: fold(name) })
    rows.set(key('place', id), {
      kind: 'place',
      id,
      pieces: [{ name }],
      detail: above.length ? joined(above) : [{ text: 'Site' }],
      place: level,
    })
  }
  for (const s of snapshot.sites) place(s.id, s.name, 'site', [])
  for (const n of snapshot.nodes)
    place(n.id, n.name, 'node', [index.sites.get(n.siteId)?.name ?? ''])
  for (const r of snapshot.racks) {
    const node = index.nodes.get(r.nodeId)
    place(
      r.id,
      r.name,
      'rack',
      [index.sites.get(node?.siteId ?? '')?.name, node?.name].filter(
        (x): x is string => !!x,
      ),
    )
  }

  return {
    groups: [
      { kind: 'equipment', items: equipment },
      { kind: 'port', items: ports },
      { kind: 'cable', items: cables },
      { kind: 'place', items: places },
    ],
    rows,
  }
}

/** Matches per group (Equipment, Ports, Cables, Places), every word in any order; empty groups are left out. */
export function findAll(
  items: FindItems,
  query: string,
  perGroup = 8,
): FindGroup[] {
  const q = fold(query).trim()
  if (!q) return []
  const out: FindGroup[] = []
  for (const g of items.groups) {
    let matches: PickerItem[]
    let more: number
    if (g.kind === 'equipment') {
      const all = matchPicker(g.items, q, Infinity).matches
      // Names that start with the query come first; the rest keep their order.
      const starts = all.filter((m) => fold(m.label).startsWith(q))
      const rest = all.filter((m) => !fold(m.label).startsWith(q))
      const ordered = [...starts, ...rest]
      matches = ordered.slice(0, perGroup)
      more = Math.max(0, ordered.length - perGroup)
    } else {
      const r = matchPicker(g.items, q, perGroup)
      matches = r.matches
      more = r.more
    }
    const rows = matches
      .map((m) => items.rows.get(key(g.kind, m.value)))
      .filter((r): r is FindRow => !!r)
    if (rows.length) out.push({ kind: g.kind, rows, more })
  }
  return out
}
