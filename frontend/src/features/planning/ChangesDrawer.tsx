import { useMemo } from 'react'
import { removeChange } from '../../shared/api'
import type { Context, Plan, Snapshot } from '../../shared/types'
import ChangeList from './ChangeList'
import DeleteDraft from './DeleteDraft'
import DraftPicker from './DraftPicker'
import { isStale } from './changes'
import { plural } from '../physical/text'
import InstalledChanges from './InstalledChanges'
import { REVIEW_OPENER } from './reviewFocus'
import StaleChanges from './StaleChanges'
import { planSummary, undoMessage, type GoTarget } from './summary'
import './changes.css'
import type { TextPiece } from '../../shared/textPieces'

/**
 * The body of the Changes drawer. On Installed: drafts, New draft and the
 * recorded plans. In Plan view: the editor (plan selector and forms) with the
 * grouped summary and Record as installed… for a current draft, the banner and
 * conflicts for a stale one. 4c (R9): the picker and the count stay above the
 * list, only the list scrolls, and Record as installed… (it opens the Review
 * page, `onReview`) and Delete draft… sit in a pinned foot.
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
  /** Record as installed…: the Review page of the selected draft. */
  onReview: () => void
  onDeleted: (plan: Plan) => Promise<void>
  onGo: (target: GoTarget, from: 'planned' | 'installed') => void
  notify: (message: readonly TextPiece[]) => void
}) {
  const lines = useMemo(
    () => (selected ? planSummary(selected, installed) : []),
    [selected, installed],
  )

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
  // Update draft and Drop, and Record stays off until the check is clean.
  const foot = (
    <div className="dock-foot changes-foot" data-testid="changes-foot">
      <button
        type="button"
        className="btn primary record-open"
        data-opener={REVIEW_OPENER}
        disabled={lines.length === 0}
        onClick={onReview}
      >
        Record as installed…
      </button>
      <DeleteDraft plan={selected} onDeleted={onDeleted} as="icon" />
    </div>
  )
  if (stale)
    return (
      <div className="dock-pane">
        {picker}
        <div className="pane-scroll">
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
          onUndo={async (line) => {
            const result = await removeChange(
              selected.id,
              selected.revision,
              line.key,
            )
            await onSaved(result.plan)
            notify(undoMessage(lines, result.removed))
          }}
        />
      </div>
      {foot}
    </div>
  )
}
