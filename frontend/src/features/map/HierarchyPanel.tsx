import { useLayoutEffect, useRef, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import type { NetworkHierarchy } from './hierarchy'
import { MARK_TEXT, NO_BB_TEXT } from './hierarchyDetails'
import type { TreeAs } from './mapSession'
import NetworkBadge from './NetworkBadge'
import {
  problemCounts,
  problemLabel,
  type Problem,
  type ProblemFilter,
} from './problemIndex'
import { plural } from '../physical/text'
import { stripWords } from './stripWords'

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
 * The tree's strip (D66 R11; D64's content): across the top of the canvas, one
 * line: the network, its totals, "N problems" (keeps every problem), a chip per
 * kind (keeps only that kind; a second click shows everything again), ‹ › through
 * the problems shown, and at the right the Key and Tree | List. Under 1150 px of
 * canvas the words shorten (`stripWords`).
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
  canvasWidth,
}: {
  network: { name: string; color: string }
  counts: NetworkHierarchy['counts']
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
  /** The canvas's width in pixels: a change measures again whether the whole words fit. */
  canvasWidth: number
}) {
  const byKind = problemCounts(problems)
  const total = new Set(problems.map((p) => p.key)).size
  // Folded by fit (D66 R11, call 4): the whole words are drawn on one line and
  // measured before paint; when they overflow, the short form is used instead.
  const strip = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<'measure' | 'whole' | 'short'>('measure')
  const content = [
    network.name,
    counts.bb,
    counts.agg,
    counts.nodes,
    counts.switches,
    total,
    ...Object.values(byKind),
    problemKind,
    stepping.at,
    stepping.total,
    nothing,
    keyShown,
    treeAs,
    canvasWidth,
  ].join('|')
  useLayoutEffect(() => setFit('measure'), [content])
  useLayoutEffect(() => {
    const el = strip.current
    if (fit !== 'measure' || !el) return
    setFit(el.scrollWidth > el.clientWidth + 1 ? 'short' : 'whole')
  }, [fit])
  const words = stripWords(fit === 'short', counts, byKind, problemKind)
  // A count with nothing to show is off but stays focusable (aria-disabled, as
  // the Inventory's commands), so "Another network 0" is read and says why.
  const off = (n: number, kind: Exclude<ProblemFilter, null>) =>
    n === 0 && problemKind !== kind
  const toggle = (kind: Exclude<ProblemFilter, null>, n: number) => {
    if (off(n, kind)) return
    onProblemKind(problemKind === kind ? null : kind)
  }
  const previous = stepping.previous
    ? `Previous problem: ${stepping.previous.name}`
    : 'Previous problem'
  const next = stepping.next
    ? `Next problem: ${stepping.next.name}`
    : 'Next problem'
  return (
    <div
      className="hierarchy-panel hierarchy-strip"
      ref={strip}
      data-measuring={fit === 'measure' || undefined}
      data-short={fit === 'short' || undefined}
    >
      <h2>
        <NetworkBadge name={network.name} color={network.color} />
      </h2>
      <span className="hierarchy-meta" title={summaryText(counts)}>
        {words.counts.map((c) => (
          <span key={c.full} className="hierarchy-total">
            {c.label === c.full ? (
              c.label
            ) : (
              <abbr title={c.full} aria-label={c.full}>
                {c.label}
              </abbr>
            )}{' '}
            <b>{c.n}</b>
          </span>
        ))}
      </span>
      <span className="hierarchy-divider" aria-hidden="true" />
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
      <span
        className="hierarchy-kinds"
        role="group"
        aria-label="Problems by kind"
      >
        {words.kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`chip ${byKind[kind] > 0 ? 'warn' : 'zero'} hierarchy-count`}
            data-problem-kind={kind}
            aria-pressed={problemKind === kind}
            aria-disabled={off(byKind[kind], kind) || undefined}
            title={off(byKind[kind], kind) ? NONE_OF_KIND_TITLE : undefined}
            onClick={() => toggle(kind, byKind[kind])}
          >
            {problemLabel(kind)} <span className="n">{byKind[kind]}</span>
          </button>
        ))}
        {words.folded && (
          <span
            className="chip zero hierarchy-folded"
            title={words.folded.title}
          >
            {words.folded.text}
            <span className="sr-only">: {words.folded.said}</span>
          </span>
        )}
      </span>
      <span className="hierarchy-step">
        <button
          type="button"
          className="btn quiet hierarchy-step-btn"
          aria-label={previous}
          title={previous}
          disabled={!stepping.previous}
          onClick={() => stepping.previous && onStep(stepping.previous.key)}
        >
          <Icon name="previous" />
        </button>
        <span className="hierarchy-step-at" aria-live="polite">
          {stepping.at === undefined ? '–' : stepping.at + 1} of{' '}
          {stepping.total}
        </span>
        <button
          type="button"
          className="btn quiet hierarchy-step-btn"
          aria-label={next}
          title={next}
          disabled={!stepping.next}
          onClick={() => stepping.next && onStep(stepping.next.key)}
        >
          <Icon name="next" />
        </button>
      </span>
      {nothing && <span className="hierarchy-nothing">No problems here</span>}
      <span className="hierarchy-tools">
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
      </span>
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
    </div>
  )
}
