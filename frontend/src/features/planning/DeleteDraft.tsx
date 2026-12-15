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
import Icon from '../../shared/ui/Icon'
import MoreMenu from '../physical/MoreMenu'
import { allowedOf } from '../approval/allowed'

/**
 * "Delete draft…" with its inline confirm in place of the button. Only a draft
 * is ever offered it; a recorded plan is history. `onDeleted` runs after the
 * server has removed the draft. 4c (R9): `as="icon"` is the 28 px button of the
 * Changes foot, `as="menu"` an item of a draft row's ⋯ menu.
 */
export default function DeleteDraft({
  plan,
  onDeleted,
  as = 'button',
}: {
  plan: Plan
  onDeleted: (plan: Plan) => Promise<void> | void
  as?: 'button' | 'icon' | 'menu'
}) {
  const [asking, setAsking] = useState(false)
  const action = useAsyncAction()
  const key = `delete-draft:${plan.id}`
  // M7: the server says whether this account may delete it, and why not.
  // Without the server's word, closed (final review M4).
  const allowed = allowedOf(plan)
  const refused = !allowed.delete
  const why = refused ? allowed.reasons.delete?.message : undefined
  const ask = () => {
    if (!refused) setAsking(true)
  }
  return (
    <div className={`delete-draft as-${as}`} data-testid="delete-draft">
      {!asking && as === 'menu' && (
        <MoreMenu
          openerKey={key}
          items={[
            {
              label: 'Delete draft…',
              danger: true,
              disabled: refused,
              hint: why,
              onSelect: ask,
            },
          ]}
        />
      )}
      {!asking && as === 'icon' && (
        <button
          type="button"
          className="btn icon danger-outline"
          data-opener={key}
          aria-label="Delete draft…"
          aria-disabled={refused || undefined}
          title={why ?? 'Delete draft…'}
          onClick={ask}
        >
          <Icon name="delete" />
        </button>
      )}
      {!asking && as === 'button' && (
        <button
          type="button"
          className="btn danger-outline"
          data-opener={key}
          disabled={refused}
          onClick={ask}
        >
          <Icon name="delete" />
          Delete draft…
        </button>
      )}
      {!asking && as === 'button' && why && <p className="hint">{why}</p>}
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
