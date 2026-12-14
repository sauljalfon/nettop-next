import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError, recordPlan } from '../../shared/api'
import type { CheckResult, Plan } from '../../shared/types'
import ChangeList, { type CutsFrom } from './ChangeList'
import {
  MAX_NOTE,
  MAX_RECORDED_BY,
  isAlreadyRecorded,
  lastRecordedBy,
  rememberRecordedBy,
  reviewState,
  withoutKeys,
} from './changes'
import { errorMessage } from './editing'
import { checkHolds, planCheckQuery } from './planCheck'
import { rebaseSession } from './rebaseSession'
import { recordBlock } from './recordBlock'
import { ConflictBlock } from './StaleChanges'
import { type ChangeLine, type GoTarget } from './summary'
import { plural } from '../physical/text'
import Pieces from '../../shared/ui/Pieces'
import './changes.css'
import Name from '../../shared/ui/Name'
import Field from '../../shared/ui/Field'
import type { TextPiece } from '../../shared/textPieces'

/** How often an open Review checks again; a check applies the whole plan, so not often. */
const CHECK_EVERY_MS = 10_000

/** What Record tells the workspace: the plan, how many changes, and whether it was already recorded. */
export interface RecordedInfo {
  plan: Plan
  changes: number
  already?: boolean
}

/**
 * The review step before recording (answers 6, 12, 13, 14): a read-only check
 * runs when it opens and lists any problem first; then the full grouped list,
 * "Only record what is physically done.", a required note, a required
 * "Recorded by", and Record. Record is off while a problem stands or a request
 * runs, and says why under the button (`recordBlock`). A problem is shown with
 * the drawer's block (Plan-3): Update draft and Drop that change work here too.
 * If the server says the plan is already recorded, that is shown as done.
 */
export default function ReviewStep({
  plan,
  lines,
  onBack,
  onRecorded,
  onGo,
  installedRevision,
  stale = false,
  onSaved,
  notify,
  cuts,
}: {
  plan: Plan
  lines: readonly ChangeLine[]
  onBack: () => void
  onRecorded: (info: RecordedInfo) => Promise<void>
  onGo: (target: GoTarget) => void
  /** The installed revision the page knows; a new one re-runs the check. */
  installedRevision: string
  /**
   * The page knows Installed moved past the draft's base: Record is off at
   * once, before the re-check answers (the server refuses it anyway).
   */
  stale?: boolean
  onSaved: (plan: Plan) => Promise<void>
  notify: (message: readonly TextPiece[]) => void
  /** What a removed line is judged on (Q9). */
  cuts?: CutsFrom
}) {
  const [note, setNote] = useState('')
  const [by, setBy] = useState(() => lastRecordedBy())
  const [check, setCheck] = useState<CheckResult>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const sending = useRef(false) // a second click in the same moment never sends again
  // The shared check of this draft (the status line's and the drawer's query,
  // so one check runs, not two). Installed can move while Review is open
  // (another draft is recorded): it runs again every ten seconds while the page
  // is shown and no check is under way (TanStack pauses the interval on a
  // hidden page and never starts a second fetch over one in flight), and at
  // once on a new revision (its key).
  const query = useQuery({
    ...planCheckQuery(plan, installedRevision),
    refetchOnMount: 'always',
    refetchInterval: CHECK_EVERY_MS,
  })
  const checkError = query.error ? errorMessage(query.error) : ''
  useEffect(() => {
    // An answer to a check started before a Drop may list the dropped change.
    if (query.data && checkHolds(plan.id, query.data))
      setCheck(query.data.result)
  }, [plan.id, query.data, query.dataUpdatedAt])

  const isStale = stale || (check?.stale ?? false)
  // Kept between renders, so the list's groups are not rebuilt per keystroke in the note.
  const conflictKeys = useMemo(
    () => check?.conflicts.map((c) => c.change),
    [check],
  )
  const conflicts = check?.conflicts.length ?? 0
  const problems = check ? conflicts + (isStale ? 1 : 0) : 0
  const state = reviewState({
    note,
    recordedBy: by,
    problems: conflicts + (isStale ? 1 : 0) + (checkError ? 1 : 0),
    checking: !check && !checkError,
    pending,
    changes: lines.length,
  })
  const why = recordBlock({
    note,
    recordedBy: by,
    conflicts,
    stale: isStale,
    checking: !check && !checkError,
    checkFailed: !!checkError,
    pending,
    changes: lines.length,
  })
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setTouched(true)
    if (!state.canRecord || sending.current) return
    sending.current = true
    setPending(true)
    setError('')
    try {
      const result = await recordPlan(
        plan.id,
        plan.revision,
        note.trim(),
        by.trim(),
      )
      rememberRecordedBy(by)
      await onRecorded({ plan: result.plan, changes: lines.length })
    } catch (e) {
      if (e instanceof APIError && isAlreadyRecorded(e.status, e.message)) {
        // A repeated request: the plan is recorded, so show it as recorded.
        await onRecorded({ plan, changes: lines.length, already: true })
        return
      }
      setError(errorMessage(e))
      sending.current = false
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="changes" data-testid="review-step">
      <div>
        <span className="eyebrow">Review</span>
        <div className="title">
          Record “<Name text={plan.name} />” as installed
        </div>
      </div>
      <div data-testid="review-check" aria-live="polite">
        {!check && !checkError && (
          <span className="hint">Checking the draft…</span>
        )}
        {checkError && !(check && problems > 0) && (
          <div className="notice problem" role="alert">
            <strong>The check could not run.</strong>
            <span>{checkError}</span>
          </div>
        )}
        {check && problems === 0 && !checkError && (
          <div className="notice info">
            <span>
              <strong>No problems found.</strong> Every change fits the current
              Installed.
            </span>
          </div>
        )}
        {check && problems > 0 && (
          <ConflictBlock
            plan={plan}
            lines={lines}
            stale={isStale}
            conflicts={check.conflicts}
            checkError={checkError}
            installedRevision={installedRevision}
            onSaved={onSaved}
            notify={notify}
            onGo={onGo}
            onDropped={(removed) => {
              // Trim the session too, so Back to changes never shows it again.
              rebaseSession.drop(plan.id, removed)
              setCheck({
                ...check,
                conflicts: withoutKeys(check.conflicts, removed),
              })
            }}
            testId="review-problems"
          />
        )}
      </div>
      <div className="review-list" data-testid="review-list">
        <ChangeList
          key={plan.id}
          lines={lines}
          onGo={onGo}
          conflicts={conflictKeys}
          cuts={cuts}
        />
      </div>
      <div className="notice">
        <strong>Only record what is physically done.</strong>
        <span>
          Recording updates Installed for everyone in one step and makes this
          plan read-only. Other drafts will show “Installed changed” and need
          Update draft.
        </span>
      </div>
      <form className="inline-form" onSubmit={submit} noValidate>
        <Field
          label="Note (required)"
          hint={
            <>
              {note.trim().length}/{MAX_NOTE}
            </>
          }
          error={
            (touched || note.trim().length > MAX_NOTE) && state.noteError
              ? state.noteError
              : undefined
          }
        >
          {(id) => (
            <textarea
              id={id}
              value={note}
              placeholder="e.g. Installed EDGE-18 in A03 U5, patched port 1 to PANEL-A 4"
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Recorded by (required)"
          error={
            (touched || by.trim().length > MAX_RECORDED_BY) && state.byError
              ? state.byError
              : undefined
          }
        >
          {(id) => (
            <input
              id={id}
              type="text"
              value={by}
              maxLength={MAX_RECORDED_BY + 20}
              onChange={(e) => setBy(e.target.value)}
            />
          )}
        </Field>
        {error && (
          <span className="error" role="alert" data-testid="record-error">
            {error}
          </span>
        )}
        <div className="form-actions">
          <button className="btn primary lg" disabled={!state.canRecord}>
            {pending
              ? 'Recording…'
              : `Record ${plural(lines.length, 'change')}`}
          </button>
          <button type="button" className="btn lg" onClick={onBack}>
            Back to changes
          </button>
        </div>
        {why && (
          <p className="hint" data-testid="record-block">
            <Pieces pieces={why} />
          </p>
        )}
      </form>
    </div>
  )
}
