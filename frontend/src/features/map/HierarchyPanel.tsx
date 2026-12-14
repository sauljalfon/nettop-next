import { Panel } from '@xyflow/react'
import type { NetworkHierarchy } from './hierarchy'
import { MARK_TEXT, NO_BB_TEXT } from './hierarchyDetails'
import type { TreeAs } from './mapSession'
import NetworkBadge from './NetworkBadge'
import {
  PROBLEM_KINDS,
  problemCounts,
  problemLabel,
  type Problem,
  type ProblemFilter,
} from './problemIndex'
import { plural } from '../physical/text'

/** Why a count of 0 is off, on its title. */
export const NO_PROBLEMS_TITLE = 'No problems in this network'
export const NONE_OF_KIND_TITLE = 'None of this kind in this network'

/** "Backbone 1 · Aggregation 3 · Nodes 4 · Switches 9"; the Backbone only when there is one. */
export function summaryText(counts: NetworkHierarchy['counts']): string {
  return [
    counts.bb > 0 ? `Backbone ${counts.bb}` : undefined,
    `Aggregation ${counts.agg}`,
    `Nodes ${counts.nodes}`,
    `Switches ${counts.switches}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Where ‹ › stand and where each goes, with the name of the problem it selects. */
export interface ProblemStepping {
  /** The shown problems. */
  total: number
  /** The position of the selection among them; undefined when it is none of them. */
  at?: number
  previous?: { key: string; name: string }
  next?: { key: string; name: string }
}

const LINE = { width: 34, height: 10 }

/** A line of the key, drawn with the tree's own line classes (`lineClass`). */
function Swatch({ className }: { className: string }) {
  return (
    <svg {...LINE} aria-hidden="true">
      <path d={`M0 5H${LINE.width}`} className={className} />
    </svg>
  )
}

/**
 * The top-left panel of the hierarchy: the network and its totals, the
 * problems ("3 problems" keeps every problem, a kind's count keeps only that
 * kind, a second click shows everything again), ‹ › through the problems shown,
 * and what the lines mean. It moves right of an open left drawer (CSS).
 */
export default function HierarchyPanel({
  network,
  counts,
  problems,
  problemKind,
  onProblemKind,
  stepping,
  onStep,
  nothing,
  keyShown,
  onKey,
  treeAs,
  onTreeAs,
}: {
  network: { name: string; color: string }
  counts?: NetworkHierarchy['counts']
  /** The tree's problems in its order (`problemIndex`). */
  problems: readonly Problem[]
  problemKind: ProblemFilter
  onProblemKind: (kind: ProblemFilter) => void
  stepping: ProblemStepping
  /** Selects this problem, as a click on it would. */
  onStep: (key: string) => void
  /** A problem filter is on and nothing is left to draw. */
  nothing?: boolean
  /** The legend is shown (closed by default; session-only). */
  keyShown: boolean
  onKey: (on: boolean) => void
  /** Tree | List (Q2): the canvas, or the same tree as an indented list. */
  treeAs: TreeAs
  onTreeAs: (as: TreeAs) => void
}) {
  const byKind = problemCounts(problems)
  const total = new Set(problems.map((p) => p.key)).size
  // A count with nothing to show is off but stays focusable (aria-disabled, as
  // the Inventory's commands), so "Another network 0" is read and says why.
  const off = (n: number, kind: Exclude<ProblemFilter, null>) =>
    n === 0 && problemKind !== kind
  const toggle = (kind: Exclude<ProblemFilter, null>, n: number) => {
    if (off(n, kind)) return
    onProblemKind(problemKind === kind ? null : kind)
  }
  return (
    <Panel position="top-left" className="hierarchy-panel">
      <h2>
        <NetworkBadge name={network.name} color={network.color} />
      </h2>
      {counts && <p className="hierarchy-meta">{summaryText(counts)}</p>}
      <div className="hierarchy-problems">
        <button
          type="button"
          className="btn quiet hierarchy-count all"
          aria-pressed={problemKind === 'all'}
          aria-disabled={off(total, 'all') || undefined}
          title={off(total, 'all') ? NO_PROBLEMS_TITLE : undefined}
          onClick={() => toggle('all', total)}
        >
          {plural(total, 'problem')}
        </button>
        <span className="hierarchy-step">
          <button
            type="button"
            className="btn quiet hierarchy-step-btn"
            aria-label={
              stepping.previous
                ? `Previous problem: ${stepping.previous.name}`
                : 'Previous problem'
            }
            disabled={!stepping.previous}
            onClick={() => stepping.previous && onStep(stepping.previous.key)}
          >
            ‹
          </button>
          <span className="hierarchy-step-at" aria-live="polite">
            {stepping.at === undefined ? '–' : stepping.at + 1} of{' '}
            {stepping.total}
          </span>
          <button
            type="button"
            className="btn quiet hierarchy-step-btn"
            aria-label={
              stepping.next
                ? `Next problem: ${stepping.next.name}`
                : 'Next problem'
            }
            disabled={!stepping.next}
            onClick={() => stepping.next && onStep(stepping.next.key)}
          >
            ›
          </button>
        </span>
      </div>
      <div
        className="hierarchy-kinds"
        role="group"
        aria-label="Problems by kind"
      >
        {PROBLEM_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className="btn quiet hierarchy-count"
            data-problem-kind={kind}
            aria-pressed={problemKind === kind}
            aria-disabled={off(byKind[kind], kind) || undefined}
            title={off(byKind[kind], kind) ? NONE_OF_KIND_TITLE : undefined}
            onClick={() => toggle(kind, byKind[kind])}
          >
            {problemLabel(kind)} <span className="n">{byKind[kind]}</span>
          </button>
        ))}
      </div>
      {nothing && <p className="hierarchy-meta">No problems here</p>}
      <div className="hierarchy-tools">
        <button
          type="button"
          className="btn quiet hierarchy-key"
          aria-expanded={keyShown}
          onClick={() => onKey(!keyShown)}
        >
          {keyShown ? 'Hide key' : 'Key'}
        </button>
        <div className="seg hierarchy-as" role="group" aria-label="Show as">
          {(['tree', 'list'] as const).map((as) => (
            <button
              key={as}
              type="button"
              aria-pressed={treeAs === as}
              onClick={() => onTreeAs(as)}
            >
              {as === 'tree' ? 'Tree' : 'List'}
            </button>
          ))}
        </div>
      </div>
      {keyShown && (
        <div className="hierarchy-legend">
          <div className="hierarchy-legend-row" data-key-mark="way-up">
            <Swatch className="hline lit" />
            The selected node&apos;s way up
          </div>
          <div className="hierarchy-legend-row" data-key-mark="cable">
            <Swatch className="hline" />A cable path
          </div>
          <div className="hierarchy-legend-row" data-key-mark="proposed">
            <Swatch className="hline proposed" />
            Proposed in this plan
          </div>
          <div className="hierarchy-legend-row" data-key-mark="cut-off">
            <span className="hcard-warn" data-cut-off>
              cut off
            </span>
            Cut off: no way up
          </div>
          <div className="hierarchy-legend-row" data-key-mark="no-bb">
            <span className="hcard-warn">{NO_BB_TEXT}</span>
            An AGG that reaches no backbone
          </div>
          <div className="hierarchy-legend-row" data-key-mark="peer">
            <span className="hframe-peer" aria-hidden="true" />
            The two AGGs of a frame are peers
          </div>
          <div className="hierarchy-legend-row" data-key-mark="dimmed">
            <span className="hcard legend-card" data-dim>
              dimmed
            </span>
            Not part of the selection
          </div>
          <div className="hierarchy-legend-row" data-key-mark="other-networks">
            <span className="hcard-nets" aria-hidden="true">
              <span className="hcard-net legend-net">1</span>
            </span>
            Also on another network: its switches there
          </div>
          <div className="hierarchy-legend-row" data-key-mark="faults">
            <span className="hcard-warn">2</span>
            Switches on the card with a problem
          </div>
          <div className="hierarchy-legend-row" data-key-mark="two-uplinks">
            <span className="hcard-badge">2↑ 1</span>
            Switches with two uplinks
          </div>
          <div className="hierarchy-legend-row" data-key-mark="no-uplink">
            <span className="hcard-warn">{MARK_TEXT['no-uplink']}</span>
            No cable reaches an AGG or BB
          </div>
          <div className="hierarchy-legend-row" data-key-mark="chained">
            <span className="hcard-warn">{MARK_TEXT.chained}</span>
            Its way up is only through another switch
          </div>
          <div className="hierarchy-legend-row" data-key-mark="other-network">
            <span className="hcard-warn">{MARK_TEXT['other-network']}</span>
            It reaches only switches of another network
          </div>
        </div>
      )}
    </Panel>
  )
}
