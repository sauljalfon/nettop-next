import { useCallback, useMemo } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  APIError,
  removeChange,
  sendBatch,
  sendPlanCommand,
} from '../shared/api'
import type { Placement, Plan, PlanCommand, Snapshot } from '../shared/types'
import type { PlanEdit } from '../features/planning/editing'
import { movePlacement } from '../features/planning/placement'
import { canEditDraft } from './planState'
import { useWhyNot } from '../features/account/session'
import {
  confirmEdit,
  needsWithdraw,
} from '../features/approval/withdrawConfirm'
import { status } from '../features/approval/strings'
import { statusLog } from '../features/frame/statusLog'

/** After an edit withdrew the request: the status line says so, last. */
const withdrawnByEdit = (plan: Plan) =>
  statusLog.push(status.withdrawn(plan.name, true), 'ok')

/** Edits to the open draft: a move (drag or Move form) and every other command (`edit`). */
export function usePlanEdit(
  snapshot: Snapshot,
  plan: Plan | undefined,
  onPlanSaved: (plan: Plan) => Promise<void>,
  onRefresh: () => Promise<void>,
) {
  const placement = useMutation({
    mutationFn: async (input: Placement) => {
      const asked = needsWithdraw(plan!)
      await confirmEdit(plan!)
      const saved = await sendPlanCommand(plan!.id, {
        type: 'move_equipment',
        expectedRevision: plan!.revision,
        placement: input,
      })
      return { saved, asked }
    },
    onSuccess: async ({ saved, asked }) => {
      await onPlanSaved(saved)
      if (asked) withdrawnByEdit(saved)
    },
  })
  // M7 T6: the role and the draft's own `allowed` (another's requested draft)
  // turn every edit control off, with this reason.
  const editWhy = useWhyNot('plan', plan)
  const canEdit = canEditDraft(
    plan,
    snapshot.revision,
    placement.isPending,
    editWhy,
  )
  // One command to the open draft, then the plan and the planned topology are
  // refreshed (the saved toast included); location and selection are kept. It
  // rejects with the server's own error for the form or confirm that asked.
  const edit = useMemo<PlanEdit | undefined>(
    () =>
      canEdit && plan
        ? async (command) => {
            // One's own requested draft: "Edit {draft}?" first (M7); the
            // server withdraws the request with the edit.
            const asked = needsWithdraw(plan)
            await confirmEdit(plan)
            let saved: Plan
            try {
              // A batch is the same edit: one revision, all or nothing.
              // remove_change (Undo) answers with the plan and the keys it removed.
              saved =
                command.type === 'batch'
                  ? (
                      await sendBatch(
                        plan.id,
                        plan.revision,
                        command.batch.commands,
                      )
                    ).plan
                  : command.type === 'remove_change'
                    ? (
                        await removeChange(
                          plan.id,
                          plan.revision,
                          command.change.key,
                        )
                      ).plan
                    : await sendPlanCommand(plan.id, {
                        ...command,
                        expectedRevision: plan.revision,
                      } as PlanCommand)
            } catch (e) {
              // Another window changed the draft: reload it, and say so in the
              // server's words; the user's edit is not retried.
              if (
                e instanceof APIError &&
                (e.status === 409 || e.status === 404)
              )
                await onRefresh()
              throw e
            }
            await onPlanSaved(saved)
            if (asked) withdrawnByEdit(saved)
            return saved
          }
        : undefined,
    [canEdit, plan, onPlanSaved],
  )
  const move = useCallback(
    (
      id: string,
      rackID: string,
      unit?: number,
      half?: 'left' | 'right' | null,
    ) => {
      if (!plan || editWhy) return
      // Says where it lands: the unit, and the half dropped on or picked in the Move form
      // (null: the whole unit; omitted: the device's current half).
      const next = movePlacement(snapshot, id, rackID, unit, half)
      if (next) placement.mutate(next)
    },
    [plan, snapshot, editWhy],
  )
  return {
    placement,
    canEdit,
    editWhy: plan?.status === 'draft' ? editWhy : undefined,
    edit,
    move,
  }
}
