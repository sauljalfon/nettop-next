import type { TextPiece } from '../../shared/textPieces'
import { eligibleIn, type PickRules, type SiteBranch } from './patching'

/** One rack's matches, under its Site › Node › Rack (D28: never one long list). */
export interface FoundGroup {
  siteId: string
  nodeId: string
  rackId: string
  /** "Main Campus › Building A › Rack A03", each name its own piece. */
  place: TextPiece[]
  items: { id: string; name: string }[]
}

/** How many matches the find box lists at most; the rest are counted. */
export const FIND_LIMIT = 50

/** Case and spacing ignored. */
const key = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/**
 * The far-end picker's find box (Find equipment…): the equipment it offers
 * whose name, rack or node holds what was typed, case and spacing ignored; or
 * else each typed word is in one of the three. Grouped by rack in the tree's
 * order; at most `limit` listed, `total` counts all. An empty box finds nothing.
 */
export function findFar(
  tree: readonly SiteBranch[],
  query: string,
  rules: PickRules,
  limit = FIND_LIMIT,
): { groups: FoundGroup[]; total: number } {
  const whole = key(query)
  if (!whole) return { groups: [], total: 0 }
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const groups: FoundGroup[] = []
  let total = 0
  for (const site of tree)
    for (const node of site.nodes)
      for (const rack of node.racks) {
        const items: FoundGroup['items'] = []
        for (const e of eligibleIn(rack, rules)) {
          const fields = [e.name, rack.name, node.name].map(key)
          const hit =
            fields.some((f) => f.includes(whole)) ||
            words.every((w) => fields.some((f) => f.includes(w)))
          if (!hit) continue
          total++
          if (total <= limit) items.push({ id: e.id, name: e.name })
        }
        if (items.length > 0)
          groups.push({
            siteId: site.id,
            nodeId: node.id,
            rackId: rack.id,
            place: [
              { name: site.name },
              { text: ' › ' },
              { name: node.name },
              { text: ' › ' },
              { name: rack.name },
            ],
            items,
          })
      }
  return { groups, total }
}

/** The listed matches in order, as the arrow keys walk them. */
export const flatFound = (groups: readonly FoundGroup[]) =>
  groups.flatMap((g) => g.items)

/** The next active match for an arrow key, wrapping at both ends. */
export const stepFound = (
  at: number,
  key: 'ArrowDown' | 'ArrowUp',
  shown: number,
) => (Math.max(at, 0) + (key === 'ArrowDown' ? 1 : -1) + shown) % shown

/**
 * Brings the active match into the list's view (the list scrolls past about
 * eight), moving it only as far as the nearest edge. Without the element or
 * scrollIntoView (a test DOM) it does nothing.
 */
export function revealOption(
  id: string,
  doc: Pick<Document, 'getElementById'> = document,
) {
  doc.getElementById(id)?.scrollIntoView?.({ block: 'nearest' })
}
