import type { NetworkHierarchy } from './hierarchy'
import {
  PROBLEM_KINDS,
  problemLabel,
  type ProblemFilter,
  type ProblemKind,
} from './problemIndex'

export interface StripWords {
  /** "Backbone 1", "Aggregation 3", "Nodes 4", "Switches 9" (BB and AGG when short; `full` is the whole word); the Backbone only when there is one. */
  counts: { label: string; full: string; n: number }[]
  /** The kinds drawn as chips, in `PROBLEM_KINDS` order. */
  kinds: ProblemKind[]
  /** Short: the zero kinds as one quiet chip, "2 kinds at 0"; `title` for the mouse, `said` for a screen reader. */
  folded?: { text: string; title: string; said: string }
}

/**
 * The words of the tree's strip. `short` when the whole words do not fit on
 * one line (the canvas measures; D66 R11, call 4, folded by fit at any width):
 * then the first two counts read "BB" and "AGG", and the kinds at 0 fold into
 * one chip; a kind that is pressed stays a chip of its own, so it can be
 * turned off.
 */
export function stripWords(
  short: boolean,
  counts: NetworkHierarchy['counts'],
  byKind: Record<ProblemKind, number>,
  pressed: ProblemFilter,
): StripWords {
  const all = [
    { label: short ? 'BB' : 'Backbone', full: 'Backbone', n: counts.bb },
    {
      label: short ? 'AGG' : 'Aggregation',
      full: 'Aggregation',
      n: counts.agg,
    },
    { label: 'Nodes', full: 'Nodes', n: counts.nodes },
    { label: 'Switches', full: 'Switches', n: counts.switches },
  ]
  const shown = counts.bb > 0 ? all : all.slice(1)
  const zero = short
    ? PROBLEM_KINDS.filter((k) => byKind[k] === 0 && k !== pressed)
    : []
  const kinds = PROBLEM_KINDS.filter((k) => !zero.includes(k))
  const named = zero.map((k) => `${problemLabel(k)} 0`)
  return {
    counts: shown,
    kinds,
    folded:
      zero.length > 0
        ? {
            text: `${zero.length} ${zero.length === 1 ? 'kind' : 'kinds'} at 0`,
            title: named.join(' · '),
            said: named.join(', '),
          }
        : undefined,
  }
}
