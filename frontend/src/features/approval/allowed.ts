import type { Plan, PlanAllowed } from '../../shared/types'

/** Every action off: what a plan without the server's `allowed` gets. */
const NONE: PlanAllowed = {
  edit: false,
  rebase: false,
  request: false,
  withdraw: false,
  sendBack: false,
  record: false,
  delete: false,
  takeOver: false,
  reasons: {},
}

/**
 * The plan's actions as the server allows them. The server always sends
 * `allowed`; a plan without it is closed (final review M4), never open.
 */
export function allowedOf(plan: Plan): PlanAllowed {
  return plan.allowed ?? NONE
}
