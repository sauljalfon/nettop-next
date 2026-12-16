import { useMemo } from 'react'
import { removeChange } from '../../shared/api'
import type { Context, Plan, Snapshot } from '../../shared/types'
import ChangeList from './ChangeList'
import DeleteDraft from './DeleteDraft'
import DraftPicker from './DraftPicker'
import { isStale } from './changes'
import { plural } from '../physical/text'
import InstalledChanges from './InstalledChanges'
import StaleChanges from './StaleChanges'
import { planSummary, undoMessage, type GoTarget } from './summary'
import './changes.css'
import type { TextPiece } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'
import { useSession } from '../account/session'
import ApprovalBanner from '../approval/ApprovalBanner'
import ApprovalFoot, { Why } from '../approval/ApprovalFoot'
import { changesView } from '../approval/model'
import { status } from '../approval/strings'
import { confirmEdit, needsWithdraw } from '../approval/withdrawConfirm'
import { statusLog } from '../frame/statusLog'

/**
 * The body of the Changes drawer. On Installed: drafts, New draft and the
 * recorded plans. In Plan view: the editor (plan selector and forms) with the
 * grouped summary and Record as installed… for a current draft, the banner and
 * conflicts for a stale one. 4c (R9): the picker and the count stay above the
 * list, only the list scrolls, and the foot is pinned. M7: the draft's owner
 * over the list, the approval banner, and the foot for this user and draft
 * (`changesView`, from the server's `allowed`): Request approval, Record as
 * installed… or Review and Send back… (each opens the Review page,
 * `onReview`), with Delete draft…. Undo of one's own requested draft asks
 * "Edit {draft}?" first.
 */
export default function ChangesDrawer({
  context,
  plans,
  installed,
  drawn,
  selected,
  onSelectPlan,
  onOpenPlan,
  onCreated,
  onSaved,
  onReview,
  onDeleted,
  onGo,
  notify,
}: {
  context: Context
  plans: readonly Plan[]
  installed: Snapshot
  /** The open draft's proposed topology, when it can be drawn (never for a stale draft). */
  drawn?: Snapshot
  selected?: Plan
  onSelectPlan: (id: string) => void
  onOpenPlan: (id: string) => void
  onCreated: (plan: Plan) => Promise<void>
  onSaved: (plan: Plan) => Promise<void>
  /** Record as installed… or Review: the Review page of the selected draft (on Send back… with `sendBack`). */
  onReview: (sendBack?: boolean) => void
  onDeleted: (plan: Plan) => Promise<void>
  onGo: (target: GoTarget, from: 'planned' | 'installed') => void
  notify: (message: readonly TextPiece[]) => void
}) {
  const lines = useMemo(
    () => (selected ? planSummary(selected, installed) : []),
    [selected, installed],
  )
  const signedIn = useSession()
  const me = signedIn.state === 'signed-in' ? signedIn.session.user : undefined

  const picker = (
    <DraftPicker
      plans={plans}
      installedRevision={installed.revision}
      selected={selected}
      onSelect={onSelectPlan}
      onCreated={onCreated}
    />
  )

  if (context === 'installed')
    return (
      <InstalledChanges
        plans={plans}
        installed={installed}
        onOpenPlan={onOpenPlan}
        onCreated={onCreated}
        onDeleted={onDeleted}
      />
    )
  if (!selected) return picker
  const stale = isStale(selected, installed.revision)
  // Review of a stale draft is allowed (the demo's Review): its block offers
  // Update draft and Undo, and Record stays off until the check is clean.
  const view = changesView(selected, me)
  const foot = (
    <ApprovalFoot
      key={selected.id}
      plan={selected}
      foot={view.foot}
      changes={lines.length}
      onReview={onReview}
      onSaved={onSaved}
      takeOver={view.takeOver}
      extra={<DeleteDraft plan={selected} onDeleted={onDeleted} as="icon" />}
    />
  )
  const approval = (
    <>
      {view.head.length > 0 && (
        <span className="approval-owner" data-testid="changes-owner">
          <Pieces pieces={view.head} />
        </span>
      )}
      {view.banner && (
        <ApprovalBanner
          key={selected.id}
          plan={selected}
          banner={view.banner}
          onSaved={onSaved}
        />
      )}
      {!view.editable && view.why && view.foot.kind !== 'locked' && (
        <Why>{view.why}</Why>
      )}
    </>
  )
  if (stale)
    return (
      <div className="dock-pane">
        {picker}
        <div className="pane-scroll">
          {approval}
          <StaleChanges
            plan={selected}
            installed={installed}
            onSaved={onSaved}
            notify={notify}
            onGo={(t) => onGo(t, 'installed')}
          />
        </div>
        {foot}
      </div>
    )
  return (
    <div className="dock-pane">
      {picker}
      <div className="changes draft-approval">{approval}</div>
      <div className="changes draft-list" data-testid="draft-summary">
        <ChangeList
          head={
            <b className="changes-count" data-testid="changes-head">
              {plural(lines.length, 'change')}
            </b>
          }
          key={selected.id}
          lines={lines}
          onGo={(t) => onGo(t, 'planned')}
          cuts={{ installed, drawn }}
          empty="No changes yet. Add equipment from the library, or use Add site, Add node and Add rack in Physical."
          onUndo={
            view.editable
              ? async (line) => {
                  const asked = needsWithdraw(selected)
                  await confirmEdit(selected)
                  const result = await removeChange(
                    selected.id,
                    selected.revision,
                    line.key,
                  )
                  await onSaved(result.plan)
                  notify(undoMessage(lines, result.removed))
                  if (asked)
                    statusLog.push(status.withdrawn(selected.name, true), 'ok')
                }
              : undefined
          }
        />
      </div>
      {foot}
    </div>
  )
}
