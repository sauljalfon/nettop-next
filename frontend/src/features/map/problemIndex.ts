import type {
  HierarchyNodeCard,
  NetworkHierarchy,
  UplinkMark,
} from './hierarchy'
import { MARK_TEXT, markHeading, NO_BB_TEXT } from './hierarchyDetails'

/** The four kinds the tree marks: a card's switch marks, and an AGG with no BB. */
export type ProblemKind = UplinkMark | 'no-bb'
/** What the tree keeps: one kind, every problem ('all'), or everything (null). */
export type ProblemFilter = ProblemKind | 'all' | null

export const PROBLEM_KINDS: readonly ProblemKind[] = [
  'no-uplink',
  'chained',
  'other-network',
  'no-bb',
]

/** One problem on the tree: a node card's key, or for No BB the AGG's ID. */
export interface Problem {
  kind: ProblemKind
  key: string
}

/** The count's label: the tree's own words (`MARK_TEXT`), and "No BB" for an AGG. */
export const problemLabel = (kind: ProblemKind) =>
  markHeading(kind === 'no-bb' ? NO_BB_TEXT : MARK_TEXT[kind])

/** The card has a switch with this mark. */
export const cardHasKind = (
  h: NetworkHierarchy,
  card: HierarchyNodeCard,
  kind: UplinkMark,
) => card.switchIds.some((id) => h.switches.get(id)?.mark === kind)

/**
 * Every problem of the tree in its drawn order: frames top to bottom, a frame's
 * AGGs with no BB first, then its cards in order. A card with switches of two
 * kinds has one entry per kind (kinds in `PROBLEM_KINDS` order).
 */
export function problemIndex(h: NetworkHierarchy): Problem[] {
  const out: Problem[] = []
  const seen = new Set<string>()
  for (const g of h.groups) {
    for (const id of g.aggIds)
      if (h.noTop.has(id) && !seen.has(id)) {
        seen.add(id)
        out.push({ kind: 'no-bb', key: id })
      }
    for (const c of g.nodes) {
      if (!c.problem) continue
      for (const kind of PROBLEM_KINDS)
        if (kind !== 'no-bb' && cardHasKind(h, c, kind))
          out.push({ kind, key: c.key })
    }
  }
  return out
}

/** The count of each kind; every kind is present, 0 when the tree has none. */
export function problemCounts(
  index: readonly Problem[],
): Record<ProblemKind, number> {
  const counts = Object.fromEntries(PROBLEM_KINDS.map((k) => [k, 0])) as Record<
    ProblemKind,
    number
  >
  for (const p of index) counts[p.kind]++
  return counts
}

/** The keys ‹ › step through: the problems shown, each once, in the tree's order. */
export function problemTargets(
  index: readonly Problem[],
  filter: ProblemFilter,
): string[] {
  const keys = index
    .filter((p) => filter === null || filter === 'all' || p.kind === filter)
    .map((p) => p.key)
  return [...new Set(keys)]
}

/**
 * Where ‹ › stand: the position of the current key (undefined when it is not one
 * of them), and where each would go. From nothing, › goes to the first and ‹ to
 * the last; both wrap around.
 */
export function problemStep(
  keys: readonly string[],
  current: string | undefined,
): { at?: number; previous?: string; next?: string } {
  const n = keys.length
  if (n === 0) return { at: undefined, previous: undefined, next: undefined }
  const i = current === undefined ? -1 : keys.indexOf(current)
  if (i < 0) return { at: undefined, previous: keys[n - 1], next: keys[0] }
  return { at: i, previous: keys[(i - 1 + n) % n], next: keys[(i + 1) % n] }
}

/**
 * The key ‹ › count from: the selected key when it is a target, else the card the
 * selection sits in (`Lit.scrollTo`, for a marked switch inside a problem card).
 */
export function problemAt(
  targets: readonly string[],
  selected: string | undefined,
  scrollTo: string | undefined,
): string | undefined {
  if (selected !== undefined && targets.includes(selected)) return selected
  if (scrollTo !== undefined && targets.includes(scrollTo)) return scrollTo
  return selected
}

/** A stored filter: today's Only problems (true) reads as 'all'; anything unknown as none. */
export function readProblemKind(stored: unknown): ProblemFilter {
  if (stored === true || stored === 'all') return 'all'
  return PROBLEM_KINDS.includes(stored as ProblemKind)
    ? (stored as ProblemKind)
    : null
}
