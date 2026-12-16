import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError, recordPlan } from '../../shared/api'
import type { CheckResult, Plan, Snapshot } from '../../shared/types'
import ChangeList, { type CutsFrom } from './ChangeList'
import {
  MAX_NOTE,
  isAlreadyRecorded,
  reviewState,
  withoutKeys,
} from './changes'
import { errorMessage } from './editing'
import { checkHolds, planCheckQuery } from './planCheck'
import { rebaseSession } from './rebaseSession'
import { recordBlock, recordOnLine, reviewFacts } from './recordBlock'
import { returnFocusFromReview } from './reviewFocus'
import { ConflictBlock } from './StaleChanges'
import { planSummary, type ChangeLine, type GoTarget } from './summary'
import { plural } from '../physical/text'
import Pieces from '../../shared/ui/Pieces'
import './changes.css'
import Name from '../../shared/ui/Name'
import Field from '../../shared/ui/Field'
import Facts from '../../shared/ui/Facts'
import PageHead from '../../shared/ui/PageHead'
import type { TextPiece } from '../../shared/textPieces'
import { useSession } from '../account/session'
import { allowedOf } from '../approval/allowed'
import { Why } from '../approval/ApprovalFoot'
import { draftNotes } from '../approval/draftNotes'
import { reviewStart } from '../approval/reviewStart'
import SendBackForm, { SEND_BACK_OPENER } from '../approval/SendBackForm'
import { bothKept, en as approvalWords } from '../approval/strings'
import { shortWhen } from '../audit/when'
import '../approval/approval.css'

/** How often an open Review checks again; a check applies the whole plan, so not often. */
const CHECK_EVERY_MS = 10_000

/** What Record tells the workspace: the plan, how many changes, and whether it was already recorded. */
export interface RecordedInfo {
  plan: Plan
  changes: number
  already?: boolean
  /** Installed's revision after the record (absent when it was already recorded). */
  revision?: string
}

/**
 * Review, the page before recording (answers 6, 12, 13, 14; 4c R9: a page, the
 * `review` view, like Trace): a read-only check runs when it opens and lists
 * any problem first, then the grouped list, in a left panel that scrolls
 * inside itself. The right column is pinned and always on screen: "Only record
 * what is physically done.", a required note, Recorded by (the signed-in
 * account, M7; for a requested draft its requester is named and kept too), and
 * Record, with Send back… for a requested draft (it swaps the column for
 * Send back's form). The notes typed are kept for the session by draft
 * (`draftNotes`: Review is a browser step, 4c review M5). Record is off while a problem stands or a request runs, and says why
 * under the button (`recordBlock`); when on, it names the two revisions. A
 * problem is shown with the drawer's block (Plan-3): Update draft and Undo
 * that change work here too. If the server says the plan is already recorded,
 * that is shown as done.
 */
export default function ReviewPage({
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
  onSentBack,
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
  /** Sent back (M7): the page goes to Requested drafts. */
  onSentBack?: (plan: Plan) => void
}) {
  const [note, setNoteState] = useState(() => draftNotes.get(plan.id, 'record'))
  const setNote = (text: string) => {
    setNoteState(text)
    draftNotes.set(plan.id, 'record', text)
  }
  const signedIn = useSession()
  const me = signedIn.state === 'signed-in' ? signedIn.session.user : undefined
  const allowed = allowedOf(plan)
  // The server says whether this account may record or send back (M7).
  // The flag decides; the sentence is only what is shown (review minor 4).
  // Without the server's word, closed (final review M4).
  const mayRecord = allowed.record
  const refused = mayRecord ? undefined : allowed.reasons.record?.message
  const requested = plan.approval?.state === 'requested'
  const requester = requested ? (plan.requestedBy ?? plan.createdBy) : undefined
  const othersRequest = !!requester && requester.id !== me?.id
  const canSendBack = allowed.sendBack
  const [sendingBack, setSendingBack] = useState(false)
  // Opened from Changes' Send back…: start on its form (asked once, taken once).
  useEffect(() => {
    if (canSendBack && reviewStart.take(plan.id)) setSendingBack(true)
  }, [canSendBack, plan.id])
  const [check, setCheck] = useState<CheckResult>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const sending = useRef(false) // a second click in the same moment never sends again
  const root = useRef<HTMLDivElement>(null)
  // Entering, focus is on the page's heading (its opener is in the hidden dock);
  // leaving, it goes back to Record as installed… (or the panel's heading).
  useEffect(() => {
    const title = root.current?.querySelector<HTMLElement>('h1')
    if (title) {
      title.tabIndex = -1
      title.focus()
    }
    return () => {
      requestAnimationFrame(() => returnFocusFromReview())
    }
  }, [])
  // The shared check of this draft (the status line's and the drawer's query,
  // so one check runs, not two). Installed can move while Review is open
  // (another draft is recorded): it runs again every ten seconds while the page
  // is shown and no check is under way (TanStack pauses the interval on a
  // hidden page and never starts a second fetch over one in flight), and at
  // once on a new revision (its key).
  const query = useQuery({
    ...planCheckQuery(plan, installedRevision, undefined, true),
    refetchOnMount: 'always',
    refetchInterval: CHECK_EVERY_MS,
  })
  const checkError = query.error ? errorMessage(query.error) : ''
  useEffect(() => {
    // An answer to a check started before an Undo may list the dropped change.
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
    problems: conflicts + (isStale ? 1 : 0) + (checkError ? 1 : 0),
    checking: !check && !checkError,
    pending,
    changes: lines.length,
  })
  const why = recordBlock({
    note,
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
    if (!state.canRecord || !mayRecord || sending.current) return
    sending.current = true
    setPending(true)
    setError('')
    try {
      const result = await recordPlan(plan.id, plan.revision, note.trim())
      draftNotes.clear(plan.id)
      await onRecorded({
        plan: result.plan,
        changes: lines.length,
        revision: result.installedRevision,
      })
    } catch (e) {
      if (e instanceof APIError && isAlreadyRecorded(e.status, e.message)) {
        // A repeated request: the plan is recorded, so show it as recorded.
        draftNotes.clear(plan.id)
        await onRecorded({ plan, changes: lines.length, already: true })
        return
      }
      setError(errorMessage(e))
      sending.current = false
    } finally {
      setPending(false)
    }
  }
  const facts = reviewFacts(
    lines.length,
    conflicts,
    plan.baseRevision,
    installedRevision,
  )
  return (
    <div className="review-page" data-testid="review-step" ref={root}>
      <PageHead
        testId="review-head"
        back={{ label: 'Back', onClick: onBack }}
        crumbs={[
          { pieces: [{ text: 'Changes' }], onClick: onBack },
          { pieces: [{ text: 'Review' }] },
        ]}
        title={
          <>
            Record “<Name text={plan.name} />” as installed
          </>
        }
        facts={
          <Facts
            items={facts.map((f) => ({
              label: f.label,
              value: f.mono ? <span className="mono">{f.value}</span> : f.value,
            }))}
          />
        }
      />
      <div className="review">
        <section
          className="panel review-left"
          data-testid="review-left"
          aria-label="The changes"
        >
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
              <div className="okbox">
                <strong>No problems found.</strong> Every change fits the
                current Installed.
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
          <div className="in" data-testid="review-list">
            <ChangeList
              key={plan.id}
              lines={lines}
              onGo={onGo}
              conflicts={conflictKeys}
              cuts={cuts}
            />
          </div>
        </section>
        <section
          className="panel review-side"
          data-testid="review-side"
          aria-label="Record"
        >
          {requester && (
            <dl className="review-requester" data-testid="review-requester">
              <dt>{approvalWords.review.requestedBy}</dt>
              <dd>
                <strong>
                  <Name text={requester.displayName} />
                </strong>
              </dd>
              {plan.approval?.requestedAt && (
                <>
                  <dt>{approvalWords.review.when}</dt>
                  <dd>{shortWhen(plan.approval.requestedAt)}</dd>
                </>
              )}
              {plan.approval?.requestNote && (
                <>
                  <dt>{approvalWords.review.note}</dt>
                  <dd className="approval-quote" dir="auto">
                    {plan.approval.requestNote}
                  </dd>
                </>
              )}
            </dl>
          )}
          {sendingBack ? (
            <SendBackForm
              plan={plan}
              onBack={() => setSendingBack(false)}
              onSaved={onSaved}
              onSent={(sent) => onSentBack?.(sent)}
            />
          ) : (
            <>
              <div className="note">
                <strong>Only record what is physically done.</strong>
                <span>
                  Recording updates Installed for everyone in one step and makes
                  this plan read-only. Other drafts will show “Installed
                  changed” and need Update draft.
                </span>
              </div>
              <form className="review-form" onSubmit={submit} noValidate>
                <Field
                  label="Note (required)"
                  hint={
                    <>
                      {note.trim().length}/{MAX_NOTE}
                    </>
                  }
                  error={
                    (touched || note.trim().length > MAX_NOTE) &&
                    state.noteError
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
                <div
                  className="review-account"
                  data-testid="review-recorded-by"
                >
                  <span className="label">
                    {approvalWords.review.recordedBy}
                  </span>
                  <strong>
                    <Name text={me?.displayName ?? ''} />
                  </strong>
                  <span className="hint">
                    {approvalWords.review.yourAccount}
                    {othersRequest && (
                      <>
                        {' '}
                        <Pieces pieces={bothKept(requester.displayName)} />
                      </>
                    )}
                  </span>
                </div>
                {error && (
                  <span
                    className="error"
                    role="alert"
                    data-testid="record-error"
                  >
                    {error}
                  </span>
                )}
                <button
                  className="btn primary record-go"
                  disabled={!state.canRecord || !mayRecord}
                >
                  {pending
                    ? 'Recording…'
                    : `Record ${plural(lines.length, 'change')} as installed`}
                </button>
                {!mayRecord ? (
                  refused && <Why>{refused}</Why>
                ) : why ? (
                  <p className="hint" data-testid="record-block">
                    <Pieces pieces={why} />
                  </p>
                ) : (
                  <p className="hint" data-testid="record-on">
                    <Pieces
                      pieces={recordOnLine(
                        plan.baseRevision,
                        installedRevision,
                      )}
                    />
                  </p>
                )}
              </form>
              {canSendBack && (
                <button
                  type="button"
                  className="btn"
                  data-opener={SEND_BACK_OPENER}
                  onClick={() => setSendingBack(true)}
                >
                  {approvalWords.review.sendBack}
                </button>
              )}
              <button type="button" className="btn quiet" onClick={onBack}>
                Back to the draft
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

/**
 * Review for the open draft, as App shows it (4c, R9): the lines from the plan
 * and Installed, what a removal is judged on, and where a line opens.
 */
export function ReviewHost({
  plan,
  installed,
  drawn,
  stale,
  onGo,
  ...rest
}: {
  plan: Plan
  installed: Snapshot
  /** The draft's proposed topology, when it can be drawn (never for a stale draft). */
  drawn?: Snapshot
  stale: boolean
  onGo: (target: GoTarget, from: 'planned' | 'installed') => void
  onBack: () => void
  onRecorded: (info: RecordedInfo) => Promise<void>
  onSaved: (plan: Plan) => Promise<void>
  notify: (message: readonly TextPiece[]) => void
  onSentBack?: (plan: Plan) => void
}) {
  const lines = useMemo(() => planSummary(plan, installed), [plan, installed])
  return (
    <ReviewPage
      {...rest}
      plan={plan}
      lines={lines}
      installedRevision={installed.revision}
      stale={stale}
      onGo={(t) => onGo(t, stale ? 'installed' : 'planned')}
      cuts={{ installed, drawn: stale ? undefined : drawn }}
    />
  )
}
