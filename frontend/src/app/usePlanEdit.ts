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

/** Edits to the open draft: a move (drag or Move form) and every other command (`edit`). */
export function usePlanEdit(
  snapshot: Snapshot,
  plan: Plan | undefined,
  onPlanSaved: (plan: Plan) => Promise<void>,
  onRefresh: () => Promise<void>,
) {
  const placement = useMutation({
    mutationFn: (input: Placement) =>
      sendPlanCommand(plan!.id, {
        type: 'move_equipment',
        expectedRevision: plan!.revision,
        placement: input,
      }),
    onSuccess: onPlanSaved,
  })
  const canEdit = canEditDraft(plan, snapshot.revision, placement.isPending)
  // One command to the open draft, then the plan and the planned topology are
  // refreshed (the saved toast included); location and selection are kept. It
  // rejects with the server's own error for the form or confirm that asked.
  const edit = useMemo<PlanEdit | undefined>(
    () =>
      canEdit && plan
        ? async (command) => {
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
      if (!plan) return
      // Says where it lands: the unit, and the half dropped on or picked in the Move form
      // (null: the whole unit; omitted: the device's current half).
      const next = movePlacement(snapshot, id, rackID, unit, half)
      if (next) placement.mutate(next)
    },
    [plan, snapshot],
  )
  return { placement, canEdit, edit, move }
}
