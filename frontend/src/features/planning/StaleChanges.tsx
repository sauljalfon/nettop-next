import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'
import { useQuery } from '@tanstack/react-query'
import { removeChange } from '../../shared/api'
import type { Plan, PlanConflict, Snapshot } from '../../shared/types'
import ChangeList from './ChangeList'
import { changesHead, conflictsTitle, stillFit } from './changes'
import { confirmEdit, needsWithdraw } from '../approval/withdrawConfirm'
import { status as approvalStatus } from '../approval/strings'
import { errorMessage } from './editing'
import { checkHolds, planCheckQuery } from './planCheck'
import { rebaseSession } from './rebaseSession'
import {
  lineForKey,
  planSummary,
  undoMessage,
  type ChangeLine,
  type GoTarget,
} from './summary'
import { useUpdateDraft } from './useUpdateDraft'
import './changes.css'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import type { TextPiece } from '../../shared/textPieces'

/**
 * The block a stale draft (or a draft whose check found conflicts) shows, the
 * same in the drawer and in Review (Plan-2, Plan-3): "Installed changed after
 * this draft was made." with both revisions and **Update draft**, then either
 * "All N changes still fit." or the demo's sentence and each conflict with
 * **Drop that change** beside it. Without a conflict nothing is red.
 * `conflicts` undefined means the check has not answered yet.
 */
export function ConflictBlock({
  plan,
  lines,
  stale,
  conflicts,
  installedRevision,
  onSaved,
  notify,
  onGo,
  onDropped,
  checkError,
  testId,
}: {
  plan: Plan
  lines: readonly ChangeLine[]
  stale: boolean
  conflicts: readonly PlanConflict[] | undefined
  installedRevision: string
  onSaved: (plan: Plan) => Promise<void>
  notify: (message: readonly TextPiece[]) => void
  onGo: (target: GoTarget) => void
  /** The keys a Drop removed (the change and what depended on it). */
  onDropped: (removed: readonly string[]) => void
  /**
   * The last check could not run: said in place of any answer, even an older
   * one, so a list that may be out of date is never shown as current.
   */
  checkError?: string
  testId: string
}) {
  const update = useUpdateDraft({ plan, onSaved, notify })
  // M7 T6: Update draft follows `allowed.rebase`, Drop that change `allowed.edit`
  // (both the role first), off in place with the server's sentence.
  const rebaseWhy = useWhyNot('rebase', plan)
  const dropWhy = useWhyNot('plan', plan)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string>()
  const drop = async (key: string) => {
    setBusy(key)
    setError('')
    try {
      const asked = needsWithdraw(plan)
      await confirmEdit(plan)
      const result = await removeChange(plan.id, plan.revision, key)
      onDropped(result.removed)
      await onSaved(result.plan)
      notify(undoMessage(lines, result.removed))
      if (asked) notify(approvalStatus.withdrawn(plan.name, true))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(undefined)
    }
  }
  const shown = checkError ? undefined : conflicts
  const n = shown?.length ?? 0
  return (
    <div
      className={`notice${n > 0 || checkError ? ' problem' : stale ? '' : ' info'}`}
      data-testid={testId}
    >
      {stale && (
        <>
          <strong>Installed changed after this draft was made.</strong>
          {/* Review can learn of a new Installed before the page does: then
              only the check knows, and the revisions are not shown. */}
          {installedRevision !== plan.baseRevision && (
            <span className="hint" data-testid="stale-revisions">
              Based on revision {plan.baseRevision} · Installed now revision{' '}
              {installedRevision}
            </span>
          )}
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={update.pending || busy !== undefined}
              aria-disabled={rebaseWhy ? true : undefined}
              title={rebaseWhy}
              onClick={() => {
                if (!rebaseWhy) void update.run()
              }}
            >
              {update.pending ? 'Updating…' : 'Update draft'}
            </button>
          </div>
          <WhyLine why={rebaseWhy} />
          {update.error && (
            <span className="error" role="alert">
              {update.error}
            </span>
          )}
        </>
      )}
      {shown === undefined &&
        (checkError ? (
          <span className="error" role="alert">
            The check could not run: {checkError}
          </span>
        ) : (
          <span className="hint">Checking the draft…</span>
        ))}
      {shown && n === 0 && (
        <span data-testid="conflicts-none">
          {stillFit(lines.length)}
          {stale && ' Update draft moves the draft onto the current Installed.'}
        </span>
      )}
      {shown && n > 0 && (
        <div data-testid="conflicts" role="alert">
          <span>{conflictsTitle(n)}</span>
          {shown.map((c) => {
            const line = lineForKey(lines, c.change)
            // Names stay pieces on screen; the joined text is for the label only.
            const what = line?.text ?? 'A change in this draft'
            return (
              <div
                key={c.change}
                className="chg-row"
                data-testid="conflict"
                data-key={c.change}
              >
                <span className="what">
                  {line?.go ? (
                    <button
                      type="button"
                      className="link"
                      onClick={() => onGo(line.go!)}
                    >
                      <Pieces pieces={line.pieces} />
                    </button>
                  ) : line ? (
                    <Pieces pieces={line.pieces} />
                  ) : (
                    what
                  )}
                  <span className="why">{c.reason}</span>
                </span>
                <button
                  type="button"
                  className="btn"
                  aria-label={`Drop that change: ${what}`}
                  disabled={busy !== undefined || update.pending}
                  aria-disabled={dropWhy ? true : undefined}
                  title={dropWhy}
                  onClick={() => {
                    if (!dropWhy) void drop(c.change)
                  }}
                >
                  Drop that change
                </button>
              </div>
            )
          })}
        </div>
      )}
      {n > 0 && (!stale || dropWhy !== rebaseWhy) && <WhyLine why={dropWhy} />}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/**
 * A stale draft in the drawer (answer 5, 9; Plan-2): the read-only check runs
 * as soon as it opens and again whenever Installed or the draft changes, into
 * the rebase session, so the conflicts are listed without a click. The draft
 * cannot be edited until Update draft succeeds, so Drop (remove_change, the one
 * command a stale draft accepts) is how a conflicting change goes. Record as
 * installed… (in the drawer's foot) opens Review, where Record stays off until
 * the block is clean.
 */
export default function StaleChanges({
  plan,
  installed,
  onSaved,
  notify,
  onGo,
}: {
  plan: Plan
  installed: Snapshot
  onSaved: (plan: Plan) => Promise<void>
  notify: (message: readonly TextPiece[]) => void
  onGo: (target: GoTarget) => void
}) {
  const own = () => rebaseSession.conflicts(plan.id)
  const conflicts = useSyncExternalStore(rebaseSession.subscribe, own, own)
  const lines = useMemo(() => planSummary(plan, installed), [plan, installed])
  // The status line's query (one check per stale draft): it runs on open
  // (refetchOnMount), and again when the draft or Installed changes (its key).
  const check = useQuery({
    ...planCheckQuery(plan, installed.revision),
    refetchOnMount: 'always',
  })
  const checkError = check.error ? errorMessage(check.error) : ''
  useEffect(() => {
    // An answer to a check started before a Drop may list the dropped change.
    if (check.data && checkHolds(plan.id, check.data))
      rebaseSession.set(plan.id, check.data.result.conflicts)
  }, [plan.id, check.data, check.dataUpdatedAt])
  const conflictKeys = useMemo(
    () => (checkError ? undefined : conflicts?.map((c) => c.change)),
    [checkError, conflicts],
  )
  return (
    <div className="changes" data-testid="stale-changes">
      <div className="head">
        <div>
          <span className="eyebrow">Draft</span>
          <div className="title">
            <Name text={plan.name} />
          </div>
          <span className="hint" data-testid="changes-head">
            {changesHead(
              lines.length,
              checkError ? 0 : (conflicts?.length ?? 0),
            )}
          </span>
        </div>
      </div>
      <ConflictBlock
        plan={plan}
        lines={lines}
        stale
        conflicts={conflicts}
        checkError={checkError}
        installedRevision={installed.revision}
        onSaved={onSaved}
        notify={notify}
        onGo={onGo}
        onDropped={(removed) => rebaseSession.drop(plan.id, removed)}
        testId="stale-banner"
      />
      <span className="section-label">Changes in this draft</span>
      <ChangeList
        key={plan.id}
        lines={lines}
        onGo={onGo}
        empty="No changes."
        conflicts={conflictKeys}
        cuts={{ installed }}
      />
    </div>
  )
}
