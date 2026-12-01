import { APIError } from '../../shared/api'
import type { Plan } from '../../shared/types'

/** The server answered that the plan is not there (someone else deleted it). */
export const planMissing = (error: unknown) =>
  error instanceof APIError && error.status === 404

/**
 * The open draft after a refetch of the plans: still a draft (undefined), gone
 * because someone deleted it, or gone because someone recorded it (a recorded
 * plan stays in the list as history, but is no longer a draft).
 */
export function draftGone(
  shownId: string | undefined,
  plans: readonly Plan[],
): 'deleted' | 'recorded' | undefined {
  if (!shownId) return undefined
  const plan = plans.find((p) => p.id === shownId)
  if (!plan) return 'deleted'
  return plan.status === 'recorded' ? 'recorded' : undefined
}
