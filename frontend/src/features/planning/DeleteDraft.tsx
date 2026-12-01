import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { deletePlan } from '../../shared/api'
import type { Plan } from '../../shared/types'
import Name from '../../shared/ui/Name'
import { changeCount } from './changeCount'
import { ConfirmShell, EditError } from './ConfirmShell'
import { planMissing } from './draftGone'
import { lostLine } from './draftLost'
import { useAsyncAction } from './useAsyncAction'
import './editing.css'

/**
 * "Delete draft…" with its inline confirm in place of the button. Only a draft
 * is ever offered it; a recorded plan is history. `onDeleted` runs after the
 * server has removed the draft.
 */
export default function DeleteDraft({
  plan,
  onDeleted,
}: {
  plan: Plan
  onDeleted: (plan: Plan) => Promise<void> | void
}) {
  const [asking, setAsking] = useState(false)
  const action = useAsyncAction()
  const key = `delete-draft:${plan.id}`
  return (
    <div className="delete-draft" data-testid="delete-draft">
      {!asking && (
        <button
          type="button"
          className="btn danger-outline"
          data-opener={key}
          onClick={() => setAsking(true)}
        >
          <Trash2 size={14} aria-hidden />
          Delete draft…
        </button>
      )}
      {asking && (
        <ConfirmShell
          label="Delete draft"
          openerKey={key}
          onClose={() => setAsking(false)}
          className="destructive"
        >
          <span>
            Delete the draft <Name text={plan.name} />?{' '}
            {lostLine(changeCount(plan))}
          </span>
          <EditError message={action.error} />
          <div className="form-actions">
            <button
              className="btn danger"
              disabled={action.pending}
              onClick={() =>
                void action.run(async () => {
                  try {
                    await deletePlan(plan.id)
                  } catch (error) {
                    // Someone else already deleted it: the same outcome.
                    if (!planMissing(error)) throw error
                  }
                  await onDeleted(plan)
                })
              }
            >
              Delete draft
            </button>
            <button
              className="btn"
              disabled={action.pending}
              onClick={() => setAsking(false)}
            >
              Cancel
            </button>
          </div>
        </ConfirmShell>
      )}
    </div>
  )
}
