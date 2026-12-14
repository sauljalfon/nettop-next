import { isEndDevice, isOnTree } from '../../shared/equipment'
import { networksOf } from '../../shared/networks'
import { accessCounts } from './otherNetworks'
import { equipmentWalks, type EquipmentWalk, type WalkStep } from './walks'
import type { SnapshotIndex } from './snapshotIndex'

/** Why an access switch is marked; one mark per switch, the first that holds. */
export type UplinkMark = 'chained' | 'no-uplink' | 'other-network'

/** One walk between two switches, over stored cables and bridges only. */
export interface Circuit {
  /** The endpoint it starts from, on the first switch. */
  start: string
  /** The far switch port. */
  end: string
  /** The switch the walk reaches. */
  farId: string
  via: WalkStep[]
  /** Every cable and bridge of the walk, in order. */
  linkIds: string[]
}

export interface SwitchUplinks {
  switchId: string
  /** To an AGG or BB of its network. */
  uplinks: Circuit[]
  /** To a switch of another network. */
  otherNetwork: Circuit[]
  /** Chained: the switches it hangs under. */
  parents: string[]
  /**
   * The access switches of its network it is cabled to while both have an own
   * way up (neither is chained), by name.
   */
  peers: string[]
  /** Two or more ways up: its uplinks plus its peers (two cables to one AGG count twice). */
  twoUplinks: boolean
  /** Mid AGGs reached, directly or through its parents. */
  aggIds: string[]
  mark?: UplinkMark
}

export interface HierarchyNodeCard {
  /** `<groupKey>|<nodeId>`; a switch with no node is on `<groupKey>|`. */
  key: string
  groupKey: string
  nodeId?: string
  siteId?: string
  switchIds: string[]
  /**
   * The node's access switches that are not on this card: first its own
   * network (those on another card), then the other networks by name. Empty
   * for a card with no node.
   */
  elsewhere: { networkId: string; count: number }[]
  /** Its switches with two or more ways up. */
  twoUplinks: number
  chained: number
  /** Any of its switches has a mark. */
  problem: boolean
  proposed: boolean
}

export interface HierarchyGroup {
  /** The sorted AGG IDs joined by "+", or "top", or "none". */
  key: string
  kind: 'aggs' | 'top' | 'none'
  aggIds: string[]
  /** Kind 'top' only: the tops its switches reach. */
  topIds: string[]
  nodes: HierarchyNodeCard[]
  switches: number
  problemNodes: number
  /**
   * The AGGs (or tops) whose line to this frame is proposed: every uplink of the
   * group's switches to it uses a cable the plan adds.
   */
  proposedFrom: string[]
}

/** One line between two equipment cards, one per pair, with each circuit's links. */
export interface TierLine {
  key: string
  kind: 'uplink' | 'peer'
  /** The top of an uplink; the first by name of a peer link. */
  a: string
  b: string
  circuits: Circuit[]
  proposed: boolean
}

export interface NetworkHierarchy {
  networkId: string
  topKind: 'backbone' | 'aggregation' | 'none'
  topIds: string[]
  /** The mid AGGs. */
  aggIds: string[]
  /** Mid AGG -> how many distinct tops it reaches. */
  topsReached: ReadonlyMap<string, number>
  /** The mid AGGs that reach no top while the network has one. */
  noTop: ReadonlySet<string>
  /**
   * Every active device's circuits toward the top: an access switch with an own
   * way up its uplinks and its peers, a chained one its parents, a mid AGG its
   * tops. A top has none. Built once per snapshot.
   */
  ups: ReadonlyMap<string, Circuit[]>
  lines: TierLine[]
  groups: HierarchyGroup[]
  switches: ReadonlyMap<string, SwitchUplinks>
  /** Tier equipment the plan adds. */
  proposed: ReadonlySet<string>
  counts: {
    bb: number
    agg: number
    nodes: number
    switches: number
  }
}

/** What the installed topology has, so a plan's additions can be told apart. */
export interface InstalledSets {
  equipment: ReadonlySet<string>
  links: ReadonlySet<string>
  containers: ReadonlySet<string>
}

const byKey = (a: { key: string }, b: { key: string }) =>
  a.key < b.key ? -1 : a.key > b.key ? 1 : 0

/** Every equipment's walks, made once per snapshot index (each hierarchy of it reads them). */
const walksCache = new WeakMap<SnapshotIndex, Map<string, EquipmentWalk[]>>()
function walksOf(index: SnapshotIndex, id: string) {
  let byId = walksCache.get(index)
  if (!byId) walksCache.set(index, (byId = new Map()))
  let walks = byId.get(id)
  if (!walks) byId.set(id, (walks = equipmentWalks(index, id)))
  return walks
}

/** The hierarchy of every network with no plan to tell apart, built once per snapshot index. */
const hierarchyCache = new WeakMap<
  SnapshotIndex,
  ReadonlyMap<string, NetworkHierarchy>
>()

/**
 * `buildHierarchies(index)`, remembered per snapshot index: the inspector, the
 * Inventory's problems, the Changes list and the map without a plan share one.
 */
export function hierarchiesOf(
  index: SnapshotIndex,
): ReadonlyMap<string, NetworkHierarchy> {
  let h = hierarchyCache.get(index)
  if (!h) hierarchyCache.set(index, (h = buildHierarchies(index)))
  return h
}

/**
 * The hierarchy of every network, built once per snapshot (the map and the
 * Inventory both read it). Roles only, never names; every line and mark comes
 * from the walks of `followPort` over stored cables and bridges. A pure
 * reading: it never feeds a trace, and a port's state changes nothing.
 * `without`: cable IDs taken as gone, so a removal is judged on the same
 * index (a walk that crossed one of them reaches no switch); the walks are
 * not made again.
 */
export function buildHierarchies(
  index: SnapshotIndex,
  installed?: InstalledSets,
  without?: ReadonlySet<string>,
): ReadonlyMap<string, NetworkHierarchy> {
  const nameOf = (id: string) => index.equipment.get(id)?.name ?? id
  const byName = (a: string, b: string) =>
    nameOf(a).localeCompare(nameOf(b)) || a.localeCompare(b)

  // A switch, router or firewall is a member of each of its networks; a server
  // or other device is never a member.
  const networks = new Map<string, string[]>()
  for (const e of index.equipment.values()) {
    if (!isOnTree(e)) continue
    for (const n of networksOf(index, e)) {
      const list = networks.get(n)
      if (list) list.push(e.id)
      else networks.set(n, [e.id])
    }
  }

  // The access switches of each node, by network: what a card's quiet line counts.
  const accessAt = accessCounts(index)
  const walks = (id: string) => {
    const all = walksOf(index, id)
    return without
      ? all.filter((w) => !w.linkIds.some((l) => without.has(l)))
      : all
  }

  const result = new Map<string, NetworkHierarchy>()
  for (const id of [...networks.keys()].sort())
    result.set(
      id,
      buildNetwork(
        index,
        id,
        networks.get(id)!,
        byName,
        accessAt,
        walks,
        installed,
      ),
    )
  return result
}

function buildNetwork(
  index: SnapshotIndex,
  networkId: string,
  members: string[],
  byName: (a: string, b: string) => number,
  accessAt: ReadonlyMap<string, ReadonlyMap<string, number>>,
  walks: (id: string) => EquipmentWalk[],
  installed?: InstalledSets,
): NetworkHierarchy {
  const role = (id: string) => index.equipment.get(id)?.role
  const access = members.filter((id) => role(id) === 'access').sort(byName)
  const bbs = members.filter((id) => role(id) === 'backbone').sort(byName)
  const aggs = members.filter((id) => role(id) === 'aggregation').sort(byName)
  const isTier = (id: string) =>
    role(id) === 'aggregation' || role(id) === 'backbone'
  // A member of this network's tree: a router or firewall by any of its networks.
  const memberSet = new Set(members)
  const own = (id: string) => memberSet.has(id)

  // The walks of every switch of the network, once.
  const walksBy = new Map(members.map((id) => [id, walks(id)] as const))
  const circuitOf = (w: EquipmentWalk): Circuit => ({
    start: w.start,
    end: w.end.endpointId,
    farId: w.farId!,
    via: w.via,
    linkIds: w.linkIds,
  })

  // Uplinks, other-network walks and chain walks of each access switch.
  const info = new Map<string, SwitchUplinks>()
  const chain = new Map<string, Set<string>>(
    access.map((id) => [id, new Set()]),
  )
  // The walks to other access switches, kept for the peers and the parents.
  const chainCircuits = new Map<string, Map<string, Circuit[]>>(
    access.map((id) => [id, new Map()]),
  )
  const reachedByAccess = new Set<string>()
  for (const id of access) {
    const uplinks: Circuit[] = []
    const otherNetwork: Circuit[] = []
    for (const w of walksBy.get(id)!) {
      if (w.farId === undefined || w.farId === id) continue
      const far = index.equipment.get(w.farId)
      // A server or other device is no peer and no other network.
      if (!far || isEndDevice(far)) continue
      if (isTier(far.id) && own(far.id)) {
        uplinks.push(circuitOf(w))
        reachedByAccess.add(far.id)
      } else if (
        far.networkId !== undefined &&
        !networksOf(index, far).includes(networkId)
      )
        otherNetwork.push(circuitOf(w))
      else if (far.role === 'access' && own(far.id)) {
        chain.get(id)!.add(far.id)
        chain.get(far.id)?.add(id)
        const toFar = chainCircuits.get(id)!
        const list = toFar.get(far.id)
        if (list) list.push(circuitOf(w))
        else toFar.set(far.id, [circuitOf(w)])
      }
    }
    info.set(id, {
      switchId: id,
      uplinks,
      otherNetwork,
      parents: [],
      peers: [],
      twoUplinks: false,
      aggIds: [],
    })
  }

  // The tops: the BBs; else the AGGs joined to another AGG that no access switch reaches.
  const tierWalks = new Map<string, Circuit[]>()
  const joinedAggs = new Set<string>()
  for (const id of [...bbs, ...aggs]) {
    const list: Circuit[] = []
    for (const w of walksBy.get(id)!) {
      if (w.farId === undefined || w.farId === id) continue
      if (!isTier(w.farId) || !own(w.farId)) continue
      list.push(circuitOf(w))
      if (role(id) === 'aggregation' && role(w.farId) === 'aggregation')
        joinedAggs.add(id)
    }
    tierWalks.set(id, list)
  }
  let topKind: NetworkHierarchy['topKind'] = 'none'
  let topIds: string[] = []
  if (bbs.length > 0) {
    topKind = 'backbone'
    topIds = bbs
  } else {
    topIds = aggs.filter((id) => joinedAggs.has(id) && !reachedByAccess.has(id))
    if (topIds.length > 0) topKind = 'aggregation'
  }
  const tops = new Set(topIds)
  const midIds = aggs.filter((id) => !tops.has(id))
  const mids = new Set(midIds)

  // Chains: depth 0 where there is an uplink, else one more than the nearest neighbour.
  const depth = new Map<string, number>()
  let frontier = access.filter((id) => info.get(id)!.uplinks.length > 0)
  for (const id of frontier) depth.set(id, 0)
  while (frontier.length > 0) {
    const next: string[] = []
    for (const id of frontier)
      for (const n of [...chain.get(id)!].sort(byName))
        if (!depth.has(n)) {
          depth.set(n, depth.get(id)! + 1)
          next.push(n)
        }
    frontier = next
  }
  // AGG sets and tops reached, shallowest first, so a parent is ready before its child.
  const topsOf = new Map<string, Set<string>>()
  const ordered = [...depth].sort((a, b) => a[1] - b[1] || byName(a[0], b[0]))
  for (const [id, d] of ordered) {
    const s = info.get(id)!
    const aggSet = new Set<string>()
    const topSet = new Set<string>()
    if (d === 0)
      for (const u of s.uplinks)
        (mids.has(u.farId) ? aggSet : topSet).add(u.farId)
    else {
      s.parents = [...chain.get(id)!]
        .filter((n) => depth.get(n) === d - 1)
        .sort(byName)
      for (const p of s.parents) {
        for (const a of info.get(p)!.aggIds) aggSet.add(a)
        for (const t of topsOf.get(p) ?? []) topSet.add(t)
      }
    }
    if (d === 0) {
      s.peers = [...chain.get(id)!]
        .filter((n) => depth.get(n) === 0)
        .sort(byName)
      s.twoUplinks = s.uplinks.length + s.peers.length >= 2
    }
    s.aggIds = [...aggSet].sort(byName)
    topsOf.set(id, topSet)
    if (d === 0)
      for (const u of s.uplinks) if (tops.has(u.farId)) topSet.add(u.farId)
  }

  // Marks, in order: no uplink, other network, chained.
  const joined = groupsOf(midIds, tierWalks, info, depth, tops, byName)
  for (const id of access) {
    const s = info.get(id)!
    const d = depth.get(id)
    let mark: UplinkMark | undefined
    if (d === undefined)
      mark = s.otherNetwork.length > 0 ? 'other-network' : 'no-uplink'
    else if (d >= 1) mark = 'chained'
    if (mark) s.mark = mark
  }

  // Lines between equipment cards: one per pair, each circuit once.
  const lines = new Map<string, TierLine>()
  for (const id of [...bbs, ...aggs]) {
    for (const c of tierWalks.get(id)!) {
      const far = c.farId
      const kind = tops.has(id) !== tops.has(far) ? 'uplink' : 'peer'
      const [a, b] =
        kind === 'uplink'
          ? tops.has(id)
            ? [id, far]
            : [far, id]
          : byName(id, far) <= 0
            ? [id, far]
            : [far, id]
      const key = `${kind}:${a}|${b}`
      let line = lines.get(key)
      if (!line)
        lines.set(
          key,
          (line = {
            key,
            kind,
            a,
            b,
            circuits: [],
            proposed: false,
          }),
        )
      // The same circuit is seen from both ends: keep one, started on `a`.
      const same = [...c.linkIds].sort().join('|')
      const at = line.circuits.findIndex(
        (x) => [...x.linkIds].sort().join('|') === same,
      )
      if (at < 0) line.circuits.push(c)
      else if (id === a) line.circuits[at] = c
    }
  }
  const topsReached = new Map<string, number>()
  for (const id of midIds) topsReached.set(id, 0)
  for (const l of lines.values())
    if (l.kind === 'uplink')
      topsReached.set(l.b, (topsReached.get(l.b) ?? 0) + 1)
  for (const l of lines.values()) {
    if (installed)
      l.proposed = l.circuits.every((c) =>
        c.linkIds.some((link) => !installed.links.has(link)),
      )
  }

  const noTop = new Set(
    topKind === 'none' ? [] : midIds.filter((id) => !topsReached.get(id)),
  )

  // The way up of every active device, from the walks already made.
  const ups = new Map<string, Circuit[]>()
  for (const id of access) {
    const s = info.get(id)!
    const toFar = chainCircuits.get(id)!
    const via = (ids: string[]) => ids.flatMap((far) => toFar.get(far) ?? [])
    const d = depth.get(id)
    ups.set(
      id,
      d === undefined
        ? []
        : d === 0
          ? [...s.uplinks, ...via(s.peers)]
          : via(s.parents),
    )
  }
  for (const id of midIds)
    ups.set(
      id,
      tierWalks.get(id)!.filter((c) => tops.has(c.farId)),
    )
  for (const id of topIds) ups.set(id, [])

  const groups = buildGroups(
    index,
    networkId,
    tops,
    joined,
    info,
    byName,
    accessAt,
    installed,
  )
  const cards = groups.flatMap((g) => g.nodes)
  return {
    networkId,
    topKind,
    topIds,
    aggIds: midIds,
    topsReached,
    noTop,
    ups,
    lines: [...lines.values()].sort(byKey),
    groups,
    switches: info,
    proposed: new Set(
      installed
        ? [...topIds, ...midIds].filter((id) => !installed.equipment.has(id))
        : [],
    ),
    counts: {
      bb: bbs.length,
      agg: aggs.length,
      nodes: cards.length,
      switches: access.length,
    },
  }
}

interface Joined {
  key: string
  kind: 'aggs' | 'top' | 'none'
  aggIds: string[]
}

interface JoinedGroups {
  /** The groups of joined mid AGGs, in order. */
  sets: Joined[]
  /** Each access switch's group. */
  placed: ReadonlyMap<string, Joined>
}

/**
 * Which group each access switch belongs to. Mid AGGs are joined (union-find) by
 * a peer link or by being in one switch's AGG set; a switch with an AGG set sits
 * in that group, else under the top when its chain reaches a top, else under No AGG.
 */
function groupsOf(
  midIds: string[],
  tierWalks: ReadonlyMap<string, Circuit[]>,
  info: ReadonlyMap<string, SwitchUplinks>,
  depth: ReadonlyMap<string, number>,
  tops: ReadonlySet<string>,
  byName: (a: string, b: string) => number,
): JoinedGroups {
  const parent = new Map(midIds.map((id) => [id, id]))
  const find = (id: string): string => {
    let root = id
    while (parent.get(root) !== root) root = parent.get(root)!
    parent.set(id, root)
    return root
  }
  const join = (a: string, b: string) => {
    if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b))
  }
  for (const id of midIds)
    for (const c of tierWalks.get(id)!)
      if (!tops.has(c.farId)) join(id, c.farId)
  for (const s of info.values())
    for (const a of s.aggIds.slice(1)) join(s.aggIds[0], a)

  const members = new Map<string, string[]>()
  for (const id of midIds) {
    const root = find(id)
    const list = members.get(root)
    if (list) list.push(id)
    else members.set(root, [id])
  }
  const sets: Joined[] = [...members.values()]
    .map((ids) => ({
      key: [...ids].sort().join('+'),
      kind: 'aggs' as const,
      aggIds: [...ids].sort(byName),
    }))
    .sort((a, b) => byName(a.aggIds[0], b.aggIds[0]))
  const ofAgg = new Map(
    sets.flatMap((g) => g.aggIds.map((a) => [a, g] as const)),
  )
  const top: Joined = { key: 'top', kind: 'top', aggIds: [] }
  const none: Joined = { key: 'none', kind: 'none', aggIds: [] }
  const placed = new Map<string, Joined>()
  for (const s of info.values()) {
    if (s.aggIds.length > 0) placed.set(s.switchId, ofAgg.get(s.aggIds[0])!)
    else placed.set(s.switchId, depth.has(s.switchId) ? top : none)
  }
  return { sets, placed }
}

function buildGroups(
  index: SnapshotIndex,
  networkId: string,
  tops: ReadonlySet<string>,
  joined: JoinedGroups,
  info: ReadonlyMap<string, SwitchUplinks>,
  byName: (a: string, b: string) => number,
  accessAt: ReadonlyMap<string, ReadonlyMap<string, number>>,
  installed?: InstalledSets,
): HierarchyGroup[] {
  const switchesOf = new Map<string, string[]>()
  for (const [id, g] of joined.placed) {
    const list = switchesOf.get(g.key)
    if (list) list.push(id)
    else switchesOf.set(g.key, [id])
  }
  const topOf = (ids: string[]) => {
    const found = new Set<string>()
    for (const id of ids) {
      const stack = [id]
      const seen = new Set<string>()
      while (stack.length > 0) {
        const s = info.get(stack.pop()!)!
        if (seen.has(s.switchId)) continue
        seen.add(s.switchId)
        for (const u of s.uplinks) if (tops.has(u.farId)) found.add(u.farId)
        stack.push(...s.parents)
      }
    }
    return [...found].sort(byName)
  }
  const siteName = (id?: string) =>
    id ? (index.sites.get(id)?.name ?? '') : ''
  const nodeName = (id?: string) =>
    id ? (index.nodes.get(id)?.name ?? '') : ''

  const networkName = (id: string) => index.networkNames.get(id) ?? id
  const elsewhereOf = (nodeId: string, here: number) => {
    const counts = accessAt.get(nodeId)
    if (!counts) return []
    const out: { networkId: string; count: number }[] = []
    const own = (counts.get(networkId) ?? 0) - here
    if (own > 0) out.push({ networkId, count: own })
    return [
      ...out,
      ...[...counts]
        .filter(([id]) => id !== networkId)
        .sort(
          (a, b) =>
            networkName(a[0]).localeCompare(networkName(b[0])) ||
            a[0].localeCompare(b[0]),
        )
        .map(([id, count]) => ({ networkId: id, count })),
    ]
  }

  const make = (g: Joined): HierarchyGroup => {
    const ids = (switchesOf.get(g.key) ?? []).sort(byName)
    const byNode = new Map<string, string[]>()
    for (const id of ids) {
      const nodeId = index.places.get(id)?.nodeId ?? ''
      const list = byNode.get(nodeId)
      if (list) list.push(id)
      else byNode.set(nodeId, [id])
    }
    const nodes = [...byNode].map(([nodeId, switchIds]): HierarchyNodeCard => {
      const siteId = nodeId ? index.places.get(switchIds[0])?.siteId : undefined
      const marks = switchIds.map((s) => info.get(s)!.mark)
      return {
        key: `${g.key}|${nodeId}`,
        groupKey: g.key,
        ...(nodeId ? { nodeId } : {}),
        ...(siteId ? { siteId } : {}),
        switchIds,
        elsewhere: elsewhereOf(nodeId, switchIds.length),
        twoUplinks: switchIds.filter((s) => info.get(s)!.twoUplinks).length,
        chained: marks.filter((m) => m === 'chained').length,
        problem: marks.some((m) => m !== undefined),
        proposed:
          !!installed &&
          ((nodeId !== '' && !installed.containers.has(nodeId)) ||
            switchIds.every((s) => !installed.equipment.has(s))),
      }
    })
    // A card with no node comes after every node.
    nodes.sort(
      (a, b) =>
        Number(!a.nodeId) - Number(!b.nodeId) ||
        siteName(a.siteId).localeCompare(siteName(b.siteId)) ||
        nodeName(a.nodeId).localeCompare(nodeName(b.nodeId)) ||
        (a.nodeId ?? '').localeCompare(b.nodeId ?? ''),
    )
    const topIds = g.kind === 'top' ? topOf(ids) : []
    const proposedFrom = installed
      ? [...g.aggIds, ...topIds].filter((tier) => {
          const circuits = ids.flatMap((s) =>
            info.get(s)!.uplinks.filter((u) => u.farId === tier),
          )
          return (
            circuits.length > 0 &&
            circuits.every((c) =>
              c.linkIds.some((link) => !installed.links.has(link)),
            )
          )
        })
      : []
    return {
      key: g.key,
      kind: g.kind,
      aggIds: g.aggIds,
      topIds,
      nodes,
      switches: ids.length,
      problemNodes: nodes.filter((n) => n.problem).length,
      proposedFrom,
    }
  }

  const groups = joined.sets.map(make)
  const top = [...joined.placed.values()].find((g) => g.kind === 'top')
  const none = [...joined.placed.values()].find((g) => g.kind === 'none')
  // Under the top and No AGG exist only when they have switches.
  if (top) groups.push(make(top))
  if (none) groups.push(make(none))
  return groups
}
