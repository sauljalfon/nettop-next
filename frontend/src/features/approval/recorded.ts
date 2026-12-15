import type { TextPiece } from '../../shared/textPieces'
import type { Plan } from '../../shared/types'
import { recordedBy, recordedTitle } from './strings'

/**
 * The demo's recorded card (step 5): "Recorded. {draft} is now Installed,
 * revision {rev}." and "Recorded by {name}, requested by {name}" (the
 * requester only when another account asked).
 */
export function recordedCard(
  plan: Plan,
  revision: string,
): { title: TextPiece[]; by: TextPiece[] } {
  const by = plan.recordedByUser?.displayName ?? plan.recordedBy ?? ''
  const requester =
    plan.requestedBy && plan.requestedBy.id !== plan.recordedByUser?.id
      ? plan.requestedBy.displayName
      : undefined
  return {
    title: recordedTitle(plan.name, revision),
    by: recordedBy(by, requester),
  }
}

/** The last plan recorded on this page, shown on Installed's Changes until another draft opens. */
function createLastRecorded() {
  let last: { plan: Plan; revision: string } | undefined
  const listeners = new Set<() => void>()
  return {
    get: () => last,
    set(next: { plan: Plan; revision: string } | undefined) {
      last = next
      listeners.forEach((l) => l())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const lastRecorded = createLastRecorded()
