import type { APIError } from '../../shared/api'

/**
 * The refusals that mean the plans on screen are old (review focus 7): the
 * draft's owner or approval state moved, or the role changed, so each plan's
 * `allowed`, banner and foot must be read again. Only `code` decides (D67).
 */
const OLD_PLANS = new Set([
  'draft_waiting',
  'draft_owner',
  'record_not_requested',
  'not_requested',
  'already_requested',
  'draft_stale',
  'recorded',
  'role',
  'owner_active',
  'no_owner',
])

export const refreshesPlans = (error: APIError) =>
  !!error.code && OLD_PLANS.has(error.code)
