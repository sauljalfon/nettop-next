import {
  requestApproval,
  sendBack as sendBackCall,
  takeOver as takeOverCall,
  withdrawRequest,
} from '../../shared/api'
import type { Plan } from '../../shared/types'
import { statusLog } from '../frame/statusLog'
import { draftNotes } from './draftNotes'
import { status } from './strings'

/** Where an approval step's answer goes: the plans' cache and the drawn draft (App's `saved`). */
export type OnSaved = (plan: Plan) => Promise<void>

/**
 * The approval calls (M7) and their status lines. Each throws the server's
 * refusal to the form that asked; on success the plan is saved through
 * `onSaved` and the status line says what happened, last.
 */
export const approval = {
  async request(plan: Plan, note: string, onSaved: OnSaved) {
    const text = note.trim()
    const saved = await requestApproval(
      plan.id,
      plan.revision,
      text ? text : undefined,
    )
    draftNotes.clear(plan.id, 'request')
    await onSaved(saved)
    statusLog.push(status.requested(saved.name), 'ok')
    return saved
  },
  async withdraw(plan: Plan, onSaved: OnSaved) {
    const saved = await withdrawRequest(plan.id)
    await onSaved(saved)
    statusLog.push(status.withdrawn(saved.name), 'ok')
    return saved
  },
  async sendBack(plan: Plan, note: string, onSaved: OnSaved) {
    const saved = await sendBackCall(plan.id, note.trim())
    draftNotes.clear(plan.id, 'sendBack')
    await onSaved(saved)
    const to = plan.requestedBy ?? plan.createdBy
    statusLog.push(status.sentBackTo(to?.displayName ?? '', saved.name), 'ok')
    return saved
  },
  /** Take over a draft whose owner can no longer work on it (an Editor). */
  async takeOver(plan: Plan, onSaved: OnSaved) {
    const saved = await takeOverCall(plan.id)
    await onSaved(saved)
    return saved
  },
}
