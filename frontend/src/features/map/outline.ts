import type { TextPiece } from '../../shared/textPieces'
import type { HierarchyGroup, NetworkHierarchy, UplinkMark } from './hierarchy'
import {
  directText,
  MARK_TEXT,
  NO_AGG_TEXT,
  NO_BB_TEXT,
  NOT_IN_NODE_TEXT,
} from './hierarchyDetails'
import type { Selection } from './hierarchySelection'
import { alsoOnPieces, otherNetworks } from './otherNetworks'
import { PROBLEM_KINDS } from './problemIndex'
import type { SnapshotIndex } from './snapshotIndex'

/** What a row selects, as a click on the canvas would: a node card or a device. */
export type OutlineTarget =
  { kind: 'card'; key: string } | { kind: 'equipment'; id: string }

/** One row of the tree as a list (Q2, Map-2). */
export interface OutlineRow {
  /**
   * Unique in the list: a top's, an AGG's or a switch's ID, a card's key, or
   * `frame:<group key>`; a frame listed again under a later top has every key
   * of its rows prefixed with `<top ID>/`.
   */
  key: string
  /** `agg`: one AGG of a pair, under the pair's row. */
  kind: 'top' | 'frame' | 'agg' | 'card' | 'switch'
  /** 1 for the outermost rows. */
  level: number
  name: TextPiece[]
  /** The tree's own words (`MARK_TEXT`, "no BB"). */
  marks: string[]
  /**
   * A node row whose node has switches on other networks: what its closed
   * card's dots say, one per network ("Also on Network B: 1 switch",
   * `alsoOnPieces`). Absent on every other row.
   */
  also?: TextPiece[][]
  /** It has rows under it. */
  expandable: boolean
  parentKey?: string
  /** Undefined for a row that is no device (a pair, "Direct to BB", "No AGG"): it only opens and closes. */
  target?: OutlineTarget
  /** The devices the row stands for. */
  ids: string[]
  /** A card row's card key (the canvas's open cards). */
  cardKey?: string
  proposed: boolean
}

/**
 * The tree as an indented outline: each top (BB or Top AGG), under it every
 * frame cabled to it, a pair's frame with a row per AGG, each frame's node
 * cards and each card's switches; the frames that reach no top come after the
 * tops, at the outer level. Within each parent the order is the canvas's. Read
 * from the same `buildHierarchies` result the canvas draws; never a second
 * walk. With `shown` (the canvas's layout) only the frames and cards it draws
 * are listed, so the problem filter holds here too.
 */
export function outline(
  h: NetworkHierarchy,
  index: SnapshotIndex,
  shown?: {
    frames: ReadonlyMap<string, unknown>
    boxes: ReadonlyMap<string, unknown>
  },
): OutlineRow[] {
  const nameOf = (id: string) => index.equipment.get(id)?.name ?? id
  const groups = h.groups.filter((g) => !shown || shown.frames.has(g.key))
  const marksOf = (ids: string[]) =>
    PROBLEM_KINDS.filter((k): k is UplinkMark => k !== 'no-bb')
      .filter((k) => ids.some((id) => h.switches.get(id)?.mark === k))
      .map((k) => MARK_TEXT[k])
  const noBB = (id: string) => (h.noTop.has(id) ? [NO_BB_TEXT] : [])

  // Is the frame cabled to this top (the canvas draws a line between them)?
  const cabled = (g: HierarchyGroup, top: string) =>
    g.kind === 'aggs'
      ? h.lines.some(
          (l) => l.kind === 'uplink' && l.a === top && g.aggIds.includes(l.b),
        )
      : g.kind === 'top' && g.topIds.includes(top)

  const rows: OutlineRow[] = []
  const frameRows = (
    g: HierarchyGroup,
    level: number,
    parentKey: string | undefined,
    prefix: string,
  ) => {
    const key = `${prefix}frame:${g.key}`
    const cards = g.nodes.filter((c) => !shown || shown.boxes.has(c.key))
    const pair = g.aggIds.length > 1
    const single = g.kind === 'aggs' && !pair ? g.aggIds[0] : undefined
    const name: TextPiece[] =
      g.kind === 'aggs'
        ? g.aggIds.flatMap((id, i) => [
            ...(i === 0
              ? []
              : [{ text: i === g.aggIds.length - 1 ? ' and ' : ', ' }]),
            { name: nameOf(id) },
          ])
        : [{ text: g.kind === 'none' ? NO_AGG_TEXT : directText(h.topKind) }]
    rows.push({
      key,
      kind: 'frame',
      level,
      name,
      marks: single ? noBB(single) : [],
      expandable: pair || cards.length > 0,
      parentKey,
      target: single ? { kind: 'equipment', id: single } : undefined,
      ids: single ? [single] : [],
      proposed: single ? h.proposed.has(single) : false,
    })
    if (pair)
      for (const id of g.aggIds)
        rows.push({
          key: `${prefix}${id}`,
          kind: 'agg',
          level: level + 1,
          name: [{ name: nameOf(id) }],
          marks: noBB(id),
          expandable: false,
          parentKey: key,
          target: { kind: 'equipment', id },
          ids: [id],
          proposed: h.proposed.has(id),
        })
    for (const c of cards) {
      const cardRow = `${prefix}${c.key}`
      const also = otherNetworks(index, c.nodeId, h.networkId).map((o) =>
        alsoOnPieces(
          index.networkNames.get(o.networkId) ?? o.networkId,
          o.switches,
        ),
      )
      rows.push({
        key: cardRow,
        kind: 'card',
        level: level + 1,
        name: c.nodeId
          ? [{ name: index.nodes.get(c.nodeId)?.name ?? c.nodeId }]
          : [{ text: NOT_IN_NODE_TEXT }],
        marks: marksOf(c.switchIds),
        expandable: c.switchIds.length > 0,
        parentKey: key,
        target: { kind: 'card', key: c.key },
        ids: [],
        cardKey: c.key,
        proposed: c.proposed,
        ...(also.length > 0 ? { also } : {}),
      })
      for (const id of c.switchIds)
        rows.push({
          key: `${prefix}${id}`,
          kind: 'switch',
          level: level + 2,
          name: [{ name: nameOf(id) }],
          marks: marksOf([id]),
          expandable: false,
          parentKey: cardRow,
          target: { kind: 'equipment', id },
          ids: [id],
          proposed: false,
        })
    }
  }

  // A frame cabled to several tops is listed under each; its first listing
  // keeps the plain keys.
  const listed = new Set<string>()
  for (const top of h.topIds) {
    const under = groups.filter((g) => cabled(g, top))
    rows.push({
      key: top,
      kind: 'top',
      level: 1,
      name: [{ name: nameOf(top) }],
      marks: [],
      expandable: under.length > 0,
      target: { kind: 'equipment', id: top },
      ids: [top],
      proposed: h.proposed.has(top),
    })
    for (const g of under) {
      frameRows(g, 2, top, listed.has(g.key) ? `${top}/` : '')
      listed.add(g.key)
    }
  }
  for (const g of groups)
    if (!h.topIds.some((top) => cabled(g, top))) frameRows(g, 1, undefined, '')
  return rows
}

/** The rows shown: none under a row that is closed. */
export function visibleRows(
  rows: readonly OutlineRow[],
  isOpen: (row: OutlineRow) => boolean,
): OutlineRow[] {
  const out: OutlineRow[] = []
  let closedAt: number | undefined
  for (const r of rows) {
    if (closedAt !== undefined && r.level > closedAt) continue
    closedAt = undefined
    out.push(r)
    if (r.expandable && !isOpen(r)) closedAt = r.level
  }
  return out
}

/** A row's ancestors' keys, nearest first. */
export function outlineAncestors(
  rows: readonly OutlineRow[],
  key: string,
): string[] {
  const byKey = new Map(rows.map((r) => [r.key, r]))
  const out: string[] = []
  let at = byKey.get(key)?.parentKey
  while (at !== undefined) {
    out.push(at)
    at = byKey.get(at)?.parentKey
  }
  return out
}

/** The rows the tree's selection stands on (a frame under two BBs: both copies). */
export function selectedRowKeys(
  rows: readonly OutlineRow[],
  selection: Selection | undefined,
  networkId: string | undefined,
): string[] {
  if (!selection) return []
  if (selection.kind === 'card')
    return selection.networkId === networkId
      ? rows.filter((r) => r.cardKey === selection.key).map((r) => r.key)
      : []
  return rows.filter((r) => r.ids.includes(selection.id)).map((r) => r.key)
}

/** What a key does on the focused row: move the focus, open or close it, or select it. */
export type OutlineMove = { focus?: string; open?: boolean; select?: true }

/**
 * The APG tree's keys over the rows shown: ↑ ↓ Home End move; → opens a closed
 * row, or moves into an open one; ← closes an open row, or moves to its parent;
 * Enter selects (a row that is no device: opens or closes). Undefined for a key the tree does not handle.
 */
export function outlineKey(
  visible: readonly OutlineRow[],
  focus: string,
  key: string,
  isOpen: (row: OutlineRow) => boolean,
): OutlineMove | undefined {
  const i = visible.findIndex((r) => r.key === focus)
  const row = visible[i]
  const to = (r: OutlineRow | undefined) => (r ? { focus: r.key } : {})
  switch (key) {
    case 'ArrowDown':
      return to(visible[i + 1])
    case 'ArrowUp':
      return i > 0 ? to(visible[i - 1]) : {}
    case 'Home':
      return to(visible[0])
    case 'End':
      return to(visible[visible.length - 1])
    case 'ArrowRight':
      if (!row?.expandable) return {}
      return isOpen(row) ? to(visible[i + 1]) : { open: true }
    case 'ArrowLeft':
      if (!row) return {}
      if (row.expandable && isOpen(row)) return { open: false }
      return row.parentKey === undefined ? {} : { focus: row.parentKey }
    case 'Enter':
      // A row that is no device (a pair, No AGG) opens and closes instead.
      if (!row) return {}
      if (row.target) return { select: true }
      return row.expandable ? { open: !isOpen(row) } : {}
    default:
      return undefined
  }
}
