import { isOnTree } from '../../shared/equipment'
import { piecesText, type TextPiece } from '../../shared/textPieces'
import type { SnapshotIndex } from './snapshotIndex'
import { plural } from '../physical/text'

/** One other network of a node: how many of the node's access switches are on it. */
export interface OtherNetwork {
  networkId: string
  switches: number
}

/** Each node's access switches of the tree, counted by network; once per index. */
const byIndex = new WeakMap<
  SnapshotIndex,
  ReadonlyMap<string, ReadonlyMap<string, number>>
>()

export function accessCounts(index: SnapshotIndex) {
  const known = byIndex.get(index)
  if (known) return known
  const out = new Map<string, Map<string, number>>()
  for (const e of index.equipment.values()) {
    const nodeId = index.places.get(e.id)?.nodeId
    if (!isOnTree(e) || e.role !== 'access' || !e.networkId || !nodeId) continue
    const counts = out.get(nodeId) ?? new Map<string, number>()
    counts.set(e.networkId, (counts.get(e.networkId) ?? 0) + 1)
    out.set(nodeId, counts)
  }
  byIndex.set(index, out)
  return out
}

/**
 * The other networks a node's access switches are on, seen from `networkId`'s
 * tree (Q3: a dot each on the closed card), in the snapshot's network order. A
 * network the snapshot does not list comes last, by ID. None without a node.
 */
export function otherNetworks(
  index: SnapshotIndex,
  nodeId: string | undefined,
  networkId: string,
): OtherNetwork[] {
  const counts = nodeId ? accessCounts(index).get(nodeId) : undefined
  if (!counts) return []
  const order = [...index.networkNames.keys()]
  const rank = (id: string) => {
    const i = order.indexOf(id)
    return i < 0 ? order.length : i
  }
  return [...counts]
    .filter(([id]) => id !== networkId)
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([id, switches]) => ({ networkId: id, switches }))
}

/** "1 switch", "2 switches". */
export const switchCount = (n: number) => plural(n, 'switch', 'switches')

/** "Also on Network B: 1 switch", the network's name its own piece: the List's node row (Q3). */
export const alsoOnPieces = (
  networkName: string,
  switches: number,
): TextPiece[] => [
  { text: 'Also on ' },
  { name: networkName },
  { text: `: ${switchCount(switches)}` },
]

/** The dot's tooltip: the same words as plain text (on screen the name is a `Name`). */
export const alsoOnTitle = (networkName: string, switches: number) =>
  piecesText(alsoOnPieces(networkName, switches))
