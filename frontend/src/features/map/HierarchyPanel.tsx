import { Panel } from '@xyflow/react'
import type { NetworkHierarchy } from './hierarchy'
import { MARK_TEXT } from './hierarchyDetails'
import NetworkBadge from './NetworkBadge'
import {
  PROBLEM_KINDS,
  problemCounts,
  problemLabel,
  type Problem,
  type ProblemFilter,
} from './problemIndex'

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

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

function Swatch({
  className,
  dash,
  width = 1.5,
}: {
  className: string
  dash?: string
  width?: number
}) {
  return (
    <svg {...LINE} aria-hidden="true">
      <path
        d={`M0 5H${LINE.width}`}
        className={className}
        strokeWidth={width}
        strokeDasharray={dash}
      />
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
}) {
  const byKind = problemCounts(problems)
  const total = new Set(problems.map((p) => p.key)).size
  const toggle = (kind: Exclude<ProblemFilter, null>) =>
    onProblemKind(problemKind === kind ? null : kind)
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
          disabled={total === 0 && problemKind !== 'all'}
          onClick={() => toggle('all')}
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
            disabled={byKind[kind] === 0 && problemKind !== kind}
            onClick={() => toggle(kind)}
          >
            {problemLabel(kind)} <span className="n">{byKind[kind]}</span>
          </button>
        ))}
      </div>
      {nothing && <p className="hierarchy-meta">No problems here</p>}
      <button
        type="button"
        className="btn quiet hierarchy-key"
        aria-expanded={keyShown}
        onClick={() => onKey(!keyShown)}
      >
        {keyShown ? 'Hide key' : 'Key'}
      </button>
      {keyShown && (
        <div className="hierarchy-legend">
          <div className="hierarchy-legend-row">
            <Swatch className="legend-uplink" />a top to the AGGs of a frame,
            and a frame to its nodes, from real cables through any panels
          </div>
          <div className="hierarchy-legend-row">
            <Swatch className="legend-peer" width={3} />
            the two AGGs of a frame are peers
          </div>
          <div className="hierarchy-legend-row">
            <Swatch className="legend-proposed" dash="6 4" width={2} />
            proposed in this plan
          </div>
          <div className="hierarchy-legend-row">
            <span className="hcard-warn">no BB</span>
            an AGG with no cable to a BB
          </div>
          <div className="hierarchy-legend-row">
            <span className="hcard-badge">2↑ 1</span>
            switches with two uplinks
          </div>
          <div className="hierarchy-legend-row">
            <span className="hcard-warn">2</span>
            switches on the card with a problem
          </div>
          <div className="hierarchy-legend-row" data-key-mark="no-uplink">
            <span className="hcard-warn">{MARK_TEXT['no-uplink']}</span>
            no cable reaches an AGG or BB
          </div>
          <div className="hierarchy-legend-row" data-key-mark="chained">
            <span className="hcard-warn">{MARK_TEXT.chained}</span>
            its way up is only through another switch
          </div>
          <div className="hierarchy-legend-row" data-key-mark="other-network">
            <span className="hcard-warn">{MARK_TEXT['other-network']}</span>
            it reaches only switches of another network
          </div>
          <div className="hierarchy-legend-row" data-key-mark="cut-off">
            <span className="hcard-warn">cut off</span>a selected device would
            leave it with no way up
          </div>
          <div className="hierarchy-legend-row" data-key-mark="way-up">
            <Swatch className="legend-route" width={3} />
            the selection&apos;s way up and what depends on it
          </div>
          <div className="hierarchy-legend-row" data-key-mark="dimmed">
            <span className="legend-dimmed">dimmed</span>
            not part of the selection
          </div>
        </div>
      )}
    </Panel>
  )
}
