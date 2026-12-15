import { useId, useMemo, useRef, useState } from 'react'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import Icon from '../../shared/ui/Icon'
import { piecesText } from '../../shared/textPieces'
import type { ReactNode } from 'react'
import type { Snapshot } from '../../shared/types'
import { errorMessage } from './editing'
import { activeFind, foldAllLabel, groupState, showFind } from './changeGroups'
import type { ChangeGroup as Group } from './summary'
import { lostWayUp, lostWayUpLine } from './deletePreview'
import type { ChangeGroup, ChangeLine, GoTarget } from './summary'
import './changes.css'

/** The snapshots a removed line is judged on (Q9): Installed, and the drawn plan when it can be drawn. */
export interface CutsFrom {
  installed: Snapshot
  drawn?: Snapshot
}

/** The equipment or cable a removed line names, from its remove_change key. */
const removedId = (key: string) =>
  /^(?:remove_equipment|remove_cable):(.+)$/.exec(key)?.[1]

/**
 * The grouped summary of a plan: each line says what changed in names, opens
 * its object when it has one, and (when `onUndo` is given) can be undone.
 * Each group folds (a group of more than 20 starts folded, unless a conflict
 * is in it), Fold all / Unfold all sits over them, a find box above 30 lines
 * keeps the lines whose names contain its text (Q8); a group's count then
 * says "2 of 5". Key it by plan, so its find and folds never carry over. A line with a conflict
 * (4c, R9) is one dense row: the name, then the rest (cut, whole in its tooltip), and a 24 px
 * Undo; group heads stick while their group scrolls (in `.chg-groups`). `head` (the count) sits
 * at the left of the tools, above the list.
 * is marked "conflict" and always shows. A removed equipment or cable says
 * under it who loses its only way up (Q9, `cuts`).
 */
export default function ChangeList({
  lines,
  onGo,
  onUndo,
  empty,
  conflicts,
  cuts,
  head,
}: {
  lines: readonly ChangeLine[]
  onGo?: (target: GoTarget) => void
  /** Undo one change by its key; rejects with the server's error. */
  onUndo?: (line: ChangeLine) => Promise<void>
  empty?: string
  /** The keys of the lines a check found a conflict in. */
  conflicts?: readonly string[]
  cuts?: CutsFrom
  /** Said at the left of Fold all, above the list ("10 changes"). */
  head?: ReactNode
}) {
  const [busy, setBusy] = useState<string>()
  // Each Undo is described by its line's text (its name is the same on every row).
  const uid = useId()
  const lineId = useMemo(() => {
    const ids = new Map(lines.map((l, i) => [l.key, `${uid}-line-${i}`]))
    return (key: string) => ids.get(key)
  }, [lines, uid])
  const [error, setError] = useState('')
  const [find, setFind] = useState('')
  const [toggled, setToggled] = useState<ReadonlyMap<ChangeGroup, boolean>>(
    new Map(),
  )
  // Whether each group was over 20 lines when first seen: its start state.
  const sizes = useRef(new Map<Group, boolean>())
  const marked = useMemo(() => new Set(conflicts ?? []), [conflicts])
  // The find applies only while its box shows.
  const applied = activeFind(lines.length, find)
  const groups = useMemo(
    () => groupState(lines, applied, marked, toggled, sizes.current),
    [lines, applied, marked, toggled],
  )
  if (lines.length === 0)
    return (
      <>
        {head && <div className="change-tools">{head}</div>}
        {empty ? <span className="hint">{empty}</span> : null}
      </>
    )
  const finding = showFind(lines.length)
  const label = foldAllLabel(groups)
  return (
    <div className="change-summary" data-testid="change-summary">
      <div className="change-tools">
        {head}
        {finding && (
          <input
            type="search"
            className="change-find"
            aria-label="Find in the changes"
            placeholder="Find in the changes"
            value={find}
            onChange={(e) => {
              setFind(e.target.value)
              // A new find opens the groups it finds in: earlier folds go.
              setToggled(new Map())
            }}
          />
        )}
        <span className="grow" />
        <button
          type="button"
          className="btn quiet"
          data-testid="fold-all"
          onClick={() =>
            setToggled(
              new Map(groups.map((g) => [g.group, label === 'Unfold all'])),
            )
          }
        >
          {label}
        </button>
      </div>
      {finding && find.trim() && groups.length === 0 && (
        <span className="hint" data-testid="find-none">
          No change names “<Name text={find.trim()} />
          ”.
        </span>
      )}
      <div className="chg-groups">
        {groups.map(({ group, open, count, found, lines: items }) => (
          <div
            key={group}
            className="change-group"
            data-testid="change-group"
            data-group={group}
            data-open={open}
          >
            <h3>
              <button
                type="button"
                className="fold"
                aria-expanded={open}
                onClick={() =>
                  setToggled((was) => new Map(was).set(group, !open))
                }
              >
                <b>{group}</b>
                <span className="count">
                  {' · '}
                  {found < count ? `${found} of ${count}` : count}
                </span>
              </button>
            </h3>
            {items.map((line) => {
              const removed = cuts && removedId(line.key)
              return (
                <div key={line.key} className="chg-item">
                  <div
                    className="chg-row"
                    data-testid="change-line"
                    data-key={line.key}
                    data-conflict={marked.has(line.key) || undefined}
                  >
                    <span className="what" id={lineId(line.key)}>
                      {line.go && onGo ? (
                        <button className="link" onClick={() => onGo(line.go!)}>
                          <LineText line={line} />
                        </button>
                      ) : (
                        <LineText line={line} />
                      )}
                    </span>
                    {marked.has(line.key) && (
                      <span className="mark bad" data-testid="conflict-mark">
                        conflict
                      </span>
                    )}
                    {onUndo && (
                      <button
                        type="button"
                        className="btn quiet icon xs"
                        aria-label="Undo this change"
                        aria-describedby={lineId(line.key)}
                        title="Undo this change"
                        disabled={busy !== undefined}
                        onClick={() => {
                          setBusy(line.key)
                          setError('')
                          onUndo(line)
                            .catch((e) => setError(errorMessage(e)))
                            .finally(() => setBusy(undefined))
                        }}
                      >
                        <Icon name="undo" />
                      </button>
                    )}
                  </div>
                  {removed && cuts && <LostWayUp id={removed} cuts={cuts} />}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/**
 * A line's name (bold, two lines at most) and the rest (muted, cut, whole in its
 * tooltip). A hidden " · " between them keeps the line one sentence for a
 * screen reader and for its text.
 */
function LineText({ line }: { line: ChangeLine }) {
  return (
    <>
      <b className="nm clamp2">
        <Pieces pieces={line.name} />
      </b>
      {line.rest.length > 0 && (
        <>
          <span className="sr-only"> · </span>
          <span className="rest" title={piecesText(line.rest)}>
            <Pieces pieces={line.rest} />
          </span>
        </>
      )}
    </>
  )
}

/** "This cuts 1 circuit. EDGE-22 loses its only way up, …" under a removed line, with Show all past 8 names. */
function LostWayUp({ id, cuts }: { id: string; cuts: CutsFrom }) {
  const [all, setAll] = useState(false)
  const result = useMemo(
    () => lostWayUp(cuts.drawn, cuts.installed, id),
    [cuts.drawn, cuts.installed, id],
  )
  const line = result && lostWayUpLine(result, all)
  if (!result || !line) return null
  return (
    <div className="cutbox" data-testid="lost-way-up">
      {line.head && <strong>{line.head}</strong>}
      {line.head && line.pieces.length > 0 && ' '}
      <Pieces pieces={line.pieces} />
      {result.more > 0 && (
        <>
          {' '}
          <button
            type="button"
            className="text-button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
          >
            {all ? 'Show fewer' : 'Show all'}
          </button>
        </>
      )}
    </div>
  )
}
