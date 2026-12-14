import {
  isEndDevice,
  isOnTree,
  isPassiveEquipment,
  typeIsName,
  typeLabel,
} from '../../shared/equipment'
import { piecesText, type TextPiece } from '../../shared/textPieces'
import type { Equipment, Link, Snapshot } from '../../shared/types'
import { endDevices } from '../map/endDevices'
import {
  buildHierarchies,
  hierarchiesOf,
  type NetworkHierarchy,
} from '../map/hierarchy'
import { indexSnapshot, type SnapshotIndex } from '../map/snapshotIndex'
import { followPort } from '../paths/follow'
import { plural } from '../physical/text'

/** One complete circuit: the two active endpoints a cable lies on, access end first. */
export interface Circuit {
  /** Endpoint IDs of the two active ends; the access end is first when there is one. */
  ends: [string, string]
  /** "EDGE-17 Port 1 → AGG-03 Port 1", each name and port label its own piece. */
  pieces: TextPiece[]
  /** The same as one plain string (search, tests). */
  label: string
}

/** Each position's other side, from the bridges. Built once per snapshot. */
const bridgeCache = new WeakMap<readonly Link[], ReadonlyMap<string, string>>()
function bridges(s: Snapshot): ReadonlyMap<string, string> {
  let map = bridgeCache.get(s.links)
  if (!map) {
    map = new Map(
      s.links.flatMap((l) =>
        l.kind === 'internal'
          ? ([
              [l.a, l.b],
              [l.b, l.a],
            ] as const)
          : [],
      ),
    )
    bridgeCache.set(s.links, map)
  }
  return map
}

/**
 * From `start`, away from the cable it came by: the active endpoint reached
 * through passive continuity only (a panel or HDF position's other side, then
 * the cable on it, and so on). Sibling ports on a device are never crossed. A
 * dead end (a free side, or a position without a bridge) has no circuit.
 */
function walk(
  s: Snapshot,
  index: SnapshotIndex,
  start: string,
): string | undefined {
  const bridge = bridges(s)
  const seen = new Set<string>()
  let at: string | undefined = start
  while (at && !seen.has(at)) {
    seen.add(at)
    const owner = index.equipment.get(index.owner.get(at) ?? '')
    if (!owner) return undefined
    if (!isPassiveEquipment(owner)) return at
    const mirror = bridge.get(at)
    if (!mirror) return undefined
    at = index.cableByEndpoint.get(mirror)?.farEndpointId
  }
  return undefined
}

/** Endpoint labels by ID, built once per snapshot (a find per circuit would scan every endpoint). */
const labelCache = new WeakMap<
  readonly Snapshot['endpoints'][number][],
  ReadonlyMap<string, string>
>()
function labels(s: Snapshot) {
  let map = labelCache.get(s.endpoints)
  if (!map) {
    map = new Map(s.endpoints.map((p) => [p.id, p.label]))
    labelCache.set(s.endpoints, map)
  }
  return map
}

/** "EDGE-17 Port 1": the equipment name and the active endpoint's own label. */
function endLabel(s: Snapshot, index: SnapshotIndex, id: string): TextPiece[] {
  const equipment = index.equipment.get(index.owner.get(id) ?? '')
  const label = labels(s).get(id) ?? id
  return equipment
    ? [{ name: equipment.name }, { text: ' ' }, { name: label }]
    : [{ name: label }]
}

/**
 * The circuits cut by removing these cables: for each cable, both ways through
 * passive continuity to an active endpoint. A cable with a dead end on either
 * side cuts no circuit. The access end comes first and duplicates (two cables of
 * one circuit) are removed.
 */
export function circuitsCut(
  s: Snapshot,
  index: SnapshotIndex,
  cableIds: readonly string[],
): Circuit[] {
  const roleOf = (endpointId: string) =>
    index.equipment.get(index.owner.get(endpointId) ?? '')?.role
  const found = new Map<string, Circuit>()
  for (const id of cableIds) {
    const link = index.cableById.get(id)
    if (!link || link.kind !== 'cable') continue
    let x = walk(s, index, link.a)
    let y = walk(s, index, link.b)
    if (!x || !y) continue
    if (roleOf(y) === 'access' && roleOf(x) !== 'access') [x, y] = [y, x]
    const key = [x, y].sort().join('|')
    if (!found.has(key)) {
      const pieces: TextPiece[] = [
        ...endLabel(s, index, x),
        { text: ' → ' },
        ...endLabel(s, index, y),
      ]
      found.set(key, { ends: [x, y], pieces, label: piecesText(pieces) })
    }
  }
  return [...found.values()]
}

/**
 * The servers and other devices that deleting these equipment leaves with no
 * way up: not deleted themselves, cabled to at least one active device, and
 * every one of their way-up links ends on a deleted device. A device also
 * cabled to a switch that stays is not named. IDs, in name order.
 */
export function cutOffEndDevices(
  index: SnapshotIndex,
  deleted: ReadonlySet<string>,
): string[] {
  const out: Equipment[] = []
  for (const [id, links] of endDevices(index).wayUp) {
    if (deleted.has(id) || links.length === 0) continue
    if (!links.every((l) => deleted.has(l.switchId))) continue
    const e = index.equipment.get(id)
    if (e) out.push(e)
  }
  return out
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((e) => e.id)
}

/** "Leaves 2 devices with no way up: Server SRV-01, Wireless controller WLC-01."; none when the list is empty. */
export function cutOffLine(
  index: SnapshotIndex,
  ids: readonly string[],
): TextPiece[] | undefined {
  if (ids.length === 0) return undefined
  const pieces: TextPiece[] = [
    {
      text: `Leaves ${ids.length} ${ids.length === 1 ? 'device' : 'devices'} with no way up: `,
    },
  ]
  ids.forEach((id, n) => {
    const e = index.equipment.get(id)
    if (!e) return
    if (n > 0) pieces.push({ text: ', ' })
    const type = typeLabel(e)
    pieces.push(
      typeIsName(e) ? { name: type } : { text: type },
      { text: ' ' },
      { name: e.name },
    )
  })
  pieces.push({ text: '.' })
  return pieces
}

/** What deleting one equipment removes and cuts. Computed once per request. */
export interface EquipmentDeletePreview {
  equipment: Equipment
  endpointCount: number
  /** Every cable on its endpoints, by ID. */
  cableIds: string[]
  circuits: Circuit[]
  /** The servers and other devices it leaves with no way up (`cutOffEndDevices`), IDs in name order. */
  cutOff: string[]
}

export function equipmentDeletePreview(
  s: Snapshot,
  index: SnapshotIndex,
  equipmentId: string,
  /** `cutOff: false` skips the end-device walk (Delete N… does it once over the whole batch); `cutOff` is then empty. */
  options: { cutOff?: boolean } = {},
): EquipmentDeletePreview | undefined {
  const equipment = index.equipment.get(equipmentId)
  if (!equipment) return undefined
  const cables = new Set<string>()
  let endpointCount = 0
  for (const p of s.endpoints) {
    if (p.equipmentId !== equipmentId) continue
    endpointCount++
    const cable = index.cableByEndpoint.get(p.id)
    if (cable) cables.add(cable.linkId)
  }
  const cableIds = [...cables].sort()
  return {
    equipment,
    endpointCount,
    cableIds,
    circuits: circuitsCut(s, index, cableIds),
    cutOff:
      options.cutOff === false
        ? []
        : cutOffEndDevices(index, new Set([equipmentId])),
  }
}

const SHOWN_CABLES = 8

/** The confirm's words for deleting equipment (the same in the inspector and on the equipment page). */
export function deleteLines(
  p: EquipmentDeletePreview,
  proposed: boolean,
  index: SnapshotIndex,
) {
  const name = p.equipment.name
  const says = (before: string, after: string): TextPiece[] => [
    { text: before },
    { name },
    { text: after },
  ]
  const itemOnly = p.equipment.kind === 'rack_item'
  const unit =
    p.equipment.kind === 'switch'
      ? p.endpointCount === 1
        ? 'port'
        : 'ports'
      : p.endpointCount === 1
        ? 'position'
        : 'positions'
  const bridges =
    p.equipment.kind === 'switch' ? '' : ' and their front/rear bridges'
  const shown = p.cableIds.slice(0, SHOWN_CABLES).join(', ')
  const more =
    p.cableIds.length > SHOWN_CABLES
      ? `, and ${p.cableIds.length - SHOWN_CABLES} more`
      : ''
  const cables = p.cableIds.length
    ? ` and ${plural(p.cableIds.length, 'cable')} (${shown}${more})`
    : ''
  const contents = `its ${p.endpointCount} ${unit}${bridges}${cables}`
  return {
    title: says('Delete ', '?'),
    headline: itemOnly
      ? proposed
        ? says(
            '',
            ' is only in this plan, so its addition is dropped. It has no ports or cables.',
          )
        : says('Removes ', '. It has no ports or cables.')
      : proposed
        ? says(
            '',
            ` is only in this plan, so its addition is dropped, with ${contents}.`,
          )
        : says('Removes ', `, ${contents}.`),
    cutsTitle: p.circuits.length
      ? `Cuts ${plural(p.circuits.length, 'circuit')}:`
      : 'No circuit runs through it.',
    circuits: p.circuits.map((c) => c.pieces),
    /** The devices left with no way up, under the cut circuits; none when it leaves none. */
    cutOff: cutOffLine(index, p.cutOff),
    footer: proposed
      ? ''
      : 'Installed is unchanged until the plan is recorded.',
  }
}

/** The confirm's words for disconnecting one cable. */
export function disconnectLines(
  s: Snapshot,
  index: SnapshotIndex,
  linkId: string,
  proposed: boolean,
) {
  const circuits = circuitsCut(s, index, [linkId]).map((c) => c.pieces)
  return {
    title: `Disconnect ${linkId}?`,
    headline: proposed
      ? 'It is only in this plan, so the proposed cable is dropped.'
      : 'The cable is removed in this plan.',
    circuits,
    cuts: (circuits.length
      ? [
          { text: 'Cuts ' },
          ...circuits.flatMap((c, i): TextPiece[] =>
            i === 0 ? c : [{ text: '; ' }, ...c],
          ),
          { text: '.' },
        ]
      : [{ text: 'No complete circuit runs through it.' }]) as TextPiece[],
  }
}

/** The index of a snapshot, built once per snapshot object (the Changes list asks per removal). */
const indexCache = new WeakMap<Snapshot, SnapshotIndex>()
function indexOf(s: Snapshot): SnapshotIndex {
  let index = indexCache.get(s)
  if (!index) {
    index = indexSnapshot(s)
    indexCache.set(s, index)
  }
  return index
}

/**
 * A server or other device keeps a way up when one of its cabled ports still
 * walks to a switch on the tree without crossing a removed cable: `endDevices`
 * judged on Installed without those cables, from Installed's own index.
 */
function keepsWayUp(
  index: SnapshotIndex,
  deviceId: string,
  removed: ReadonlySet<string>,
) {
  return (index.lookup.byEquipment.get(deviceId) ?? []).some((p) => {
    if (!index.cableByEndpoint.has(p.id)) return false
    const walk = followPort(index, p.id)
    if (walk.hops.some((h) => removed.has(h.linkId))) return false
    if (walk.end.kind !== 'switch' && walk.end.kind !== 'destination')
      return false
    const far = index.equipment.get(index.owner.get(walk.end.endpointId) ?? '')
    return !!far && isOnTree(far)
  })
}

/** A switch's ways up in any of its networks (`ups`): empty for a top and a switch with none. */
function upsOf(h: ReadonlyMap<string, NetworkHierarchy>, id: string) {
  return [...h.values()].flatMap((n) => n.ups.get(id) ?? [])
}

/** Names in a "lost" list at first; the rest are "and N more" behind Show all. */
const SHOWN_LOST = 8

/** Who one removal in a plan leaves with no way up (Q9), from the delete preview's model. */
export interface LostWayUp {
  /** The circuits the removal cuts, on Installed (`circuitsCut`). */
  circuits: number
  /** The first 8 names: a switch by name, a server or other device by type and name. */
  names: TextPiece[][]
  /** How many more there are than `names` shows. */
  more: number
  /** Every name, for Show all. */
  all: TextPiece[][]
  /** A named switch still has switches cabled below it, which go with it. */
  below: boolean
}

/**
 * Who removing one equipment or one cable leaves with no way up, for its line
 * in Changes and Review (Q9). The same model as the delete preview: the
 * circuits `circuitsCut` finds on Installed through the removed cables, and
 * the servers and other devices `cutOffEndDevices` names. A switch is named
 * from the map's hierarchy (`buildHierarchies`, the tree's "Cut off: no way
 * up"): one of its ways up in Installed ran through the removal and it has
 * none in the drawn plan; a top never has one. A server or other device is
 * named when `endDevices` finds it no way up there. A
 * device the plan removes too is not named. Without a drawn plan (a stale
 * draft cannot be drawn) the removal is judged on Installed without its
 * cables, from Installed's index and walks (`buildHierarchies`' `without`):
 * nothing is indexed or walked again per line. Undefined for an ID Installed
 * does not have.
 */
export function lostWayUp(
  drawn: Snapshot | undefined,
  installed: Snapshot,
  removedId: string,
): LostWayUp | undefined {
  const index = indexOf(installed)
  let cableIds: string[]
  let circuits: Circuit[]
  let cutOff: string[] = []
  if (index.equipment.has(removedId)) {
    const p = equipmentDeletePreview(installed, index, removedId)!
    ;({ cableIds, circuits, cutOff } = p)
  } else if (index.cableById.has(removedId)) {
    cableIds = [removedId]
    circuits = circuitsCut(installed, index, cableIds)
  } else return undefined

  const removed = new Set([removedId, ...cableIds])
  // A stale draft cannot be drawn: judge it on Installed's own index, with the
  // removed cables taken as gone (no snapshot, index or walk is made again).
  const afterIndex = drawn ? indexOf(drawn) : index
  const ownerOf = (endpointId: string) =>
    index.equipment.get(index.owner.get(endpointId) ?? '')
  // The servers and other devices at either end of a cut circuit.
  const devices = new Set(cutOff)
  for (const c of circuits)
    for (const end of c.ends) {
      const e = ownerOf(end)
      if (e && e.id !== removedId && isEndDevice(e)) devices.add(e.id)
    }
  // A switch whose way up in Installed's hierarchy ran through the removal,
  // and which has none in the drawn plan's (the tree's "Cut off: no way up").
  const before = hierarchiesOf(index)
  const afterH = drawn
    ? hierarchiesOf(afterIndex)
    : buildHierarchies(index, undefined, removed)
  const lost: Equipment[] = []
  for (const h of before.values())
    for (const [id, ups] of h.ups) {
      if (id === removedId || lost.some((e) => e.id === id)) continue
      const through = ups.some(
        (c) => removed.has(c.farId) || c.linkIds.some((l) => removed.has(l)),
      )
      if (!through) continue
      const e = afterIndex.equipment.get(id)
      if (e && upsOf(afterH, id).length === 0) lost.push(e)
    }
  // A named switch with switches chained below it in Installed.
  const lostIds = new Set(lost.map((e) => e.id))
  const below = [...before.values()].some((h) =>
    [...h.switches.values()].some((s) => s.parents.some((p) => lostIds.has(p))),
  )
  const keeps = drawn
    ? (id: string) => (endDevices(afterIndex).wayUp.get(id) ?? []).length > 0
    : (id: string) => keepsWayUp(index, id, removed)
  const lostDevices = [...devices]
    .map((id) => afterIndex.equipment.get(id))
    .filter((e): e is Equipment => !!e && !keeps(e.id))
  const byName = (a: Equipment, b: Equipment) =>
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  const all: TextPiece[][] = [
    ...lost.sort(byName).map((e): TextPiece[] => [{ name: e.name }]),
    ...lostDevices.sort(byName).map((e): TextPiece[] => {
      const type = typeLabel(e)
      return [
        typeIsName(e) ? { name: type } : { text: `${type} ` },
        ...(typeIsName(e) ? [{ text: ' ' }] : []),
        { name: e.name },
      ]
    }),
  ]
  return {
    circuits: circuits.length,
    names: all.slice(0, SHOWN_LOST),
    more: Math.max(0, all.length - SHOWN_LOST),
    all,
    below,
  }
}

/**
 * The sentence under a removed line, as the demo writes it: "This cuts 1
 * circuit." (`head`, set apart) then "EDGE-22 loses its only way up, and with
 * it the switches below it." At most 8 names then "and 4 more"; `showAll`
 * names every one. Undefined when the removal cuts nothing and strands no one.
 */
export function lostWayUpLine(
  r: LostWayUp,
  showAll = false,
): { head?: string; pieces: TextPiece[] } | undefined {
  const head = r.circuits
    ? `This cuts ${plural(r.circuits, 'circuit')}.`
    : undefined
  const names = showAll ? r.all : r.names
  if (names.length === 0) return head ? { head, pieces: [] } : undefined
  const more = showAll ? 0 : r.more
  const pieces: TextPiece[] = []
  names.forEach((n, i) => {
    if (i > 0)
      pieces.push({
        text: i === names.length - 1 && !more ? ' and ' : ', ',
      })
    pieces.push(...n)
  })
  if (more) pieces.push({ text: ` and ${more} more` })
  const one = names.length + more === 1
  const them = one ? 'it' : 'them'
  pieces.push({
    text:
      (one ? ' loses its only way up' : ' lose their only way up') +
      (r.below ? `, and with ${them} the switches below ${them}.` : '.'),
  })
  // Neighbouring text pieces read as one.
  return {
    head,
    pieces: pieces.reduce<TextPiece[]>((out, p) => {
      const last = out.at(-1)
      if ('text' in p && last && 'text' in last)
        out[out.length - 1] = { text: last.text + p.text }
      else out.push(p)
      return out
    }, []),
  }
}
