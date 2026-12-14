import { useEffect, useMemo, useState } from 'react'
import { removeChange } from '../../shared/api'
import type { Context, Plan, Snapshot } from '../../shared/types'
import ChangeList from './ChangeList'
import DeleteDraft from './DeleteDraft'
import DraftPicker from './DraftPicker'
import { changesHead, isStale } from './changes'
import InstalledChanges from './InstalledChanges'
import ReviewStep, { type RecordedInfo } from './ReviewStep'
import StaleChanges from './StaleChanges'
import { planSummary, undoMessage, type GoTarget } from './summary'
import './changes.css'
import type { TextPiece } from '../../shared/textPieces'

/**
 * The body of the Changes drawer. On Installed: drafts, New draft and the
 * recorded plans. In Plan view: the editor (plan selector and forms) with the
 * grouped summary and Record as installed… for a current draft, the banner and
 * conflicts for a stale one, and the review step while recording.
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
  onRecorded,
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
  onRecorded: (info: RecordedInfo) => Promise<void>
  onDeleted: (plan: Plan) => Promise<void>
  onGo: (target: GoTarget, from: 'planned' | 'installed') => void
  notify: (message: readonly TextPiece[]) => void
}) {
  const [reviewing, setReviewing] = useState(false)
  const lines = useMemo(
    () => (selected ? planSummary(selected, installed) : []),
    [selected, installed],
  )
  // Another draft, or no draft: the review step is over.
  const selectedId = selected?.id
  useEffect(() => setReviewing(false), [selectedId, context])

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
  if (reviewing)
    return (
      <ReviewStep
        plan={selected}
        lines={lines}
        onBack={() => setReviewing(false)}
        onRecorded={onRecorded}
        onGo={(t) => onGo(t, stale ? 'installed' : 'planned')}
        installedRevision={installed.revision}
        stale={stale}
        onSaved={onSaved}
        notify={notify}
        cuts={{ installed, drawn: stale ? undefined : drawn }}
      />
    )
  if (stale)
    return (
      <>
        {picker}
        <StaleChanges
          plan={selected}
          installed={installed}
          onSaved={onSaved}
          notify={notify}
          onGo={(t) => onGo(t, 'installed')}
          onReview={() => setReviewing(true)}
        />
        <div className="changes">
          <DeleteDraft plan={selected} onDeleted={onDeleted} />
        </div>
      </>
    )
  return (
    <>
      {picker}
      <div className="changes" data-testid="draft-summary">
        <div className="head">
          <span className="hint" data-testid="changes-head">
            {changesHead(lines.length, 0)}
          </span>
        </div>
        <ChangeList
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
        <div className="record">
          <button
            className="btn primary lg"
            disabled={lines.length === 0}
            onClick={() => setReviewing(true)}
          >
            Record as installed…
          </button>
          <p>
            Recording is a separate, explicit step with a note. Saving a change
            never records it.
          </p>
        </div>
        <DeleteDraft plan={selected} onDeleted={onDeleted} />
      </div>
    </>
  )
}
