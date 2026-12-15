import type { TextPiece } from '../../shared/textPieces'
import type { Equipment, Placement, Plan, Snapshot } from '../../shared/types'
import { typeIsName, typeLabel, unitText } from '../../shared/equipment'
import { plural } from '../physical/text'
import { FIELD_LABELS } from '../details/model'
import { rackItemPieces } from '../../shared/rackItems'

export const GROUPS = [
  'Containers added',
  'Equipment added',
  'Moved',
  'Details changed',
  'Removed',
  'Cables connected',
  'Cables disconnected',
] as const
export type ChangeGroup = (typeof GROUPS)[number]

/** Where a line takes you: the object it is about, when it still has a place. */
export type GoTarget =
  | { kind: 'equipment'; equipmentId: string }
  | { kind: 'endpoint'; endpointId: string }
  | { kind: 'container'; siteId?: string; nodeId?: string; rackId?: string }

export interface ChangeLine {
  /** The remove_change key, "<kind>:<id>": the same one Check reports. */
  key: string
  group: ChangeGroup
  /** Names only, never IDs. */
  text: string
  /** The same line with each name its own piece, so the UI can isolate it. */
  pieces: TextPiece[]
  /** The line as a row (4c, R9): what it is about, said first and bold … */
  name: TextPiece[]
  /** … and the rest, quieter; empty when the name says it all. */
  rest: TextPiece[]
  go?: GoTarget
}

/** A line part: a plain string is text, a `{ name }` is a user-given name. */
type Part = string | TextPiece
const nm = (name: string): Part => ({ name })

/** A router, firewall, server, other device or Lancast says its type in place of "access switch". */
const typedAs = (e: Pick<Equipment, 'kind' | 'deviceType'>) =>
  (e.kind === 'switch' || e.kind === 'panel') &&
  !!e.deviceType &&
  e.deviceType !== 'switch' &&
  e.deviceType !== 'panel'

/** The line's text and pieces from its parts; the text is the pieces joined. */
function parts(...list: Part[]): { text: string; pieces: TextPiece[] } {
  const pieces: TextPiece[] = []
  for (const p of list) {
    const piece = typeof p === 'string' ? { text: p } : p
    const last = pieces.at(-1)
    if ('text' in piece && last && 'text' in last) last.text += piece.text
    else pieces.push({ ...piece })
  }
  return {
    text: pieces.map((p) => ('name' in p ? p.name : p.text)).join(''),
    pieces,
  }
}

const pieceList = (list: Part[]) => parts(...list).pieces

/**
 * A line's row and its sentence: the name, then the rest; the sentence (the
 * toast's and the find's text) is "name · rest" unless it is given.
 */
function line(name: Part[], rest: Part[], sentence?: Part[]) {
  return {
    ...parts(...(sentence ?? (rest.length ? [...name, ' · ', ...rest] : name))),
    name: pieceList(name),
    rest: pieceList(rest),
  }
}

const unitRange = (unit: number, height: number, half?: 'left' | 'right') =>
  unitText({ unit, height, half })

/**
 * The grouped summary of a plan, in the order Check applies its changes. Names
 * come from the plan's own additions first, then from Installed; nothing here
 * needs the proposed snapshot, so a stale draft (whose proposed topology cannot
 * be built) is described too. Something Installed no longer has is described
 * without its ID.
 */
export function planSummary(plan: Plan, installed: Snapshot): ChangeLine[] {
  const by = <T extends { id: string }>(own: T[] | undefined, base: T[]) => {
    const map = new Map(base.map((x) => [x.id, x]))
    for (const x of own ?? []) map.set(x.id, x)
    return map
  }
  const labels = plan.labels ?? {}
  const sites = by(plan.sites, installed.sites)
  const nodes = by(plan.nodes, installed.nodes)
  const racks = by(plan.racks, installed.racks)
  const equipment = by(plan.equipment, installed.equipment)
  const wasEquipment = new Map(installed.equipment.map((e) => [e.id, e]))
  // Endpoints are only looked up for the few IDs the plan mentions.
  const wanted = new Set<string>()
  for (const l of plan.links)
    if (l.kind !== 'internal') wanted.add(l.a).add(l.b)
  for (const id of plan.removals?.links ?? []) {
    const link = installed.links.find((l) => l.id === id)
    if (link) wanted.add(link.a).add(link.b)
  }
  const endpoints = new Map<string, { equipmentId: string; label: string }>()
  for (const p of installed.endpoints)
    if (wanted.has(p.id)) endpoints.set(p.id, p)
  for (const p of plan.endpoints) endpoints.set(p.id, p)
  const endpointParts = (id: string): Part[] => {
    const p = endpoints.get(id)
    return p
      ? [
          nm(
            equipment.get(p.equipmentId)?.name ??
              labels[p.equipmentId] ??
              'Equipment',
          ),
          ' · ',
          nm(p.label),
        ]
      : [labels[id] ? nm(labels[id]) : 'An endpoint']
  }
  // A cable: the first end's equipment, then its port and the far end.
  const cableLine = (a: string, b: string) => {
    const [owner, ...port] = endpointParts(a)
    const far = endpointParts(b)
    const sentence = [owner, ...port, ' ↔ ', ...far]
    return port.length
      ? line([owner], [...port.slice(1), ' ↔ ', ...far], sentence)
      : line([owner], ['↔ ', ...far], sentence)
  }
  const siteOf = (nodeId: string) => nodes.get(nodeId)?.siteId
  // A name: the live object's, else the one the plan kept, else a plain word.
  const named = (found: string | undefined, id: string, word: string): Part => {
    const name = found ?? labels[id]
    return name ? nm(name) : word
  }
  const siteName = (id: string) => named(sites.get(id)?.name, id, 'a site')
  const nodeName = (id: string) => named(nodes.get(id)?.name, id, 'a node')
  const rackName = (id: string) => named(racks.get(id)?.name, id, 'a rack')

  const lines: ChangeLine[] = []
  const add = (line: ChangeLine) => lines.push(line)

  for (const s of plan.sites ?? [])
    add({
      key: `add_site:${s.id}`,
      group: 'Containers added',
      ...line([nm(s.name)], ['Site'], ['Site · ', nm(s.name)]),
      go: { kind: 'container', siteId: s.id },
    })
  for (const node of plan.nodes ?? [])
    add({
      key: `add_node:${node.id}`,
      group: 'Containers added',
      ...line(
        [nm(node.name)],
        ['Node in ', siteName(node.siteId)],
        ['Node · ', nm(node.name), ' in ', siteName(node.siteId)],
      ),
      go: { kind: 'container', siteId: node.siteId, nodeId: node.id },
    })
  for (const r of plan.racks ?? [])
    add({
      key: `add_rack:${r.id}`,
      group: 'Containers added',
      ...line(
        [nm(r.name)],
        [`Rack (${r.units}U) in `, nodeName(r.nodeId)],
        ['Rack · ', nm(r.name), ` (${r.units}U) in `, nodeName(r.nodeId)],
      ),
      go: {
        kind: 'container',
        siteId: siteOf(r.nodeId),
        nodeId: r.nodeId,
        rackId: r.id,
      },
    })
  for (const e of plan.equipment) {
    const rows = Math.max(
      0,
      ...plan.subpanels.filter((s) => s.equipmentId === e.id).map((s) => s.row),
    )
    const place = [
      rackName(e.rackId),
      ` ${unitRange(e.unit, e.height, e.half)}`,
    ]
    // A rack item reads its type first, then its name (decision 6), never its role and kind.
    const added =
      e.kind === 'rack_item'
        ? line(
            [nm(e.name)],
            [...rackItemPieces(e), ' · ', ...place],
            [
              'Added ',
              ...rackItemPieces(e),
              ' · ',
              nm(e.name),
              ' · ',
              ...place,
            ],
          )
        : typedAs(e)
          ? line(
              [nm(e.name)],
              [
                typeIsName(e) ? nm(typeLabel(e)) : typeLabel(e),
                ' · ',
                ...place,
              ],
            )
          : line(
              [nm(e.name)],
              [
                `${e.kind === 'hdf' ? `HDF, ${plural(rows, 'row')}` : `${e.role} ${e.kind}`} · `,
                ...place,
              ],
            )
    add({
      key: `add_equipment:${e.id}`,
      group: 'Equipment added',
      ...added,
      go: { kind: 'equipment', equipmentId: e.id },
    })
  }
  for (const r of plan.renames ?? []) {
    const added = plan.equipment.find((e) => e.id === r.id)
    const was = added?.name ?? labels[r.id]
    add({
      key: `rename_equipment:${r.id}`,
      group: 'Equipment added',
      ...line([nm(r.name)], was ? ['Renamed from ', nm(was)] : ['Renamed'], [
        'Rename ',
        was ? nm(was) : 'equipment',
        ' → ',
        nm(r.name),
      ]),
      go: added ? { kind: 'equipment', equipmentId: r.id } : undefined,
    })
  }
  const placements: Placement[] = [
    ...(plan.placements ?? []),
    ...(plan.updates ?? []).map((u) => ({
      equipmentId: u.id,
      rackId: u.rackId,
      unit: u.unit,
    })),
  ]
  for (const pl of placements) {
    const was = wasEquipment.get(pl.equipmentId)
    const name = equipment.get(pl.equipmentId)?.name ?? labels[pl.equipmentId]
    // From and to read alike, in the added line's form; a move keeps the device's height.
    const height = (was ?? equipment.get(pl.equipmentId))?.height ?? 1
    const to: Part[] = [
      rackName(pl.rackId),
      ` ${unitRange(pl.unit, height, pl.half)}`,
    ]
    // A recorded plan has already moved it, so there is no "from" to show.
    const text =
      plan.status === 'recorded' && name
        ? line([nm(name)], ['moved to ', ...to])
        : was
          ? line(
              [nm(was.name)],
              [
                rackName(was.rackId),
                ` ${unitRange(was.unit, was.height, was.half)} → `,
                ...to,
              ],
            )
          : name
            ? line([nm(name)], ['now ', ...to])
            : line(['Equipment no longer in Installed'], ['now ', ...to])
    add({
      key: `place_equipment:${pl.equipmentId}`,
      group: 'Moved',
      ...text,
      go: was ? { kind: 'equipment', equipmentId: pl.equipmentId } : undefined,
    })
  }
  const fieldOrder = Object.keys(FIELD_LABELS)
  for (const u of plan.details ?? []) {
    const fields = Object.entries(u.details)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => fieldOrder.indexOf(a) - fieldOrder.indexOf(b))
      .flatMap(([k, v], i): Part[] => {
        const label = `${i ? ', ' : ''}${(FIELD_LABELS[k] ?? k).toLowerCase()}`
        return v === '' ? [`${label} cleared`] : [`${label} set to `, nm(v)]
      })
    const owner = equipment.get(u.id)
    const subject: Part[] = owner
      ? [nm(owner.name)]
      : endpoints.has(u.id)
        ? endpointParts(u.id)
        : [
            named(
              racks.get(u.id)?.name ??
                nodes.get(u.id)?.name ??
                sites.get(u.id)?.name,
              u.id,
              'An object',
            ),
          ]
    add({
      key: `update_details:${u.id}`,
      group: 'Details changed',
      ...line(subject, fields, [...subject, ' ', ...fields]),
      go: owner
        ? { kind: 'equipment', equipmentId: u.id }
        : endpoints.has(u.id)
          ? { kind: 'endpoint', endpointId: u.id }
          : undefined,
    })
  }
  // Networks… of an installed router or firewall (one added by the plan carries
  // its networks in its addition, so it has no line here).
  const networkName = (id: string) =>
    named(installed.networks.find((n) => n.id === id)?.name, id, 'a network')
  for (const nc of plan.networkChanges ?? []) {
    const e = equipment.get(nc.equipmentId)
    add({
      key: `set_networks:${nc.equipmentId}`,
      group: 'Details changed',
      ...(() => {
        const owner = named(
          e?.name,
          nc.equipmentId,
          'equipment no longer in Installed',
        )
        const nets = nc.networkIds.flatMap((id, i) => [
          i ? ', ' : '',
          networkName(id),
        ])
        return line(
          [owner],
          nets.length ? ['Networks: ', ...nets] : ['No networks'],
          [
            'Changed networks: ',
            owner,
            ...nc.networkIds.flatMap((id) => [', ', networkName(id)]),
          ],
        )
      })(),
      go: e ? { kind: 'equipment', equipmentId: nc.equipmentId } : undefined,
    })
  }
  const cablesOf = (equipmentId: string) => {
    const own = new Set(
      installed.endpoints
        .filter((p) => p.equipmentId === equipmentId)
        .map((p) => p.id),
    )
    return installed.links.filter(
      (l) => l.kind === 'cable' && (own.has(l.a) || own.has(l.b)),
    ).length
  }
  const removals = plan.removals
  for (const id of removals?.equipment ?? []) {
    const e = wasEquipment.get(id)
    add({
      key: `remove_equipment:${id}`,
      group: 'Removed',
      // Where it was (Plan-15): "PANEL-DR · Rack D01 · U11", then its cables.
      ...(e
        ? line(
            [nm(e.name)],
            [
              rackName(e.rackId),
              ` · ${unitText(e)}, with ${plural(cablesOf(id), 'cable')}`,
            ],
          )
        : line(
            [labels[id] ? nm(labels[id]) : 'Equipment no longer in Installed'],
            [],
          )),
    })
  }
  for (const [kind, ids, label, source] of [
    ['remove_rack', removals?.racks, 'Rack', racks],
    ['remove_node', removals?.nodes, 'Node', nodes],
    ['remove_site', removals?.sites, 'Site', sites],
  ] as const)
    for (const id of ids ?? [])
      add({
        key: `${kind}:${id}`,
        group: 'Removed',
        ...(source.has(id) || labels[id]
          ? (() => {
              const name = nm(
                (source.get(id) as { name: string } | undefined)?.name ??
                  labels[id],
              )
              return line([name], [label], [`${label} · `, name])
            })()
          : line([`${label} no longer in Installed`], [])),
      })
  for (const l of plan.links)
    if (l.kind !== 'internal')
      add({
        key: `add_cable:${l.id}`,
        group: 'Cables connected',
        ...cableLine(l.a, l.b),
        go: { kind: 'endpoint', endpointId: l.a },
      })
  for (const id of removals?.links ?? []) {
    const link = installed.links.find((l) => l.id === id)
    add({
      key: `remove_cable:${id}`,
      group: 'Cables disconnected',
      ...(link
        ? cableLine(link.a, link.b)
        : line(
            [labels[id] ? nm(labels[id]) : 'A cable no longer in Installed'],
            [],
          )),
    })
  }
  return lines
}

/** The non-empty groups, in the documented order. */
export function groupLines(lines: readonly ChangeLine[]) {
  return GROUPS.map((group) => ({
    group,
    lines: lines.filter((l) => l.group === group),
  })).filter((g) => g.lines.length > 0)
}

/** The line a Check conflict key (or an Undo key) names. */
export const lineForKey = (lines: readonly ChangeLine[], key: string) =>
  lines.find((l) => l.key === key)

/**
 * The toast after Undo or Drop: the change by name, and how many dependent
 * changes went with it (`removed` is the keys the server removed, the named
 * one first).
 */
export function undoMessage(
  lines: readonly ChangeLine[],
  removed: readonly string[],
): TextPiece[] {
  const first = removed[0] ? lineForKey(lines, removed[0])?.pieces : undefined
  const more = removed.length - 1
  return [
    { text: 'Undid: ' },
    ...(first ?? [{ text: 'a change' }]),
    ...(more > 0
      ? [{ text: ` (also undid ${plural(more, 'dependent change')})` }]
      : []),
  ]
}
