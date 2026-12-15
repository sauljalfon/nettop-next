import { checkPlan } from '../../shared/api'
import type { CheckResult } from '../../shared/types'
import { rebaseSession, type RebaseSession } from './rebaseSession'

/**
 * The one read-only check of a stale draft, shared by the status line's
 * conflict count and the Changes drawer (one query, so a stale draft is
 * checked once). The key holds the draft's revision and the Installed
 * revision: a Drop or Update draft, or a new Installed, is a new check.
 */
export const planCheckKey = (
  planId: string | undefined,
  planRevision: string | undefined,
  installedRevision: string | undefined,
) => ['plan-check', planId, planRevision, installedRevision] as const

/** An answer, with how many Drops the draft had seen when the check started. */
export interface PlanCheckAnswer {
  result: CheckResult
  drops: number
}

export function planCheckQuery(
  plan: { id: string; revision: string } | undefined,
  installedRevision: string | undefined,
  session: RebaseSession = rebaseSession,
  /** A timer-driven check (Review's every ten seconds): it keeps no session alive. */
  background = false,
) {
  return {
    queryKey: planCheckKey(plan?.id, plan?.revision, installedRevision),
    queryFn: async (): Promise<PlanCheckAnswer> => {
      const drops = session.drops(plan!.id)
      return { result: await checkPlan(plan!.id, background), drops }
    },
    // A failed check shows its error at once, as the health query does.
    retry: false,
  }
}

/** False when a Drop came while the check ran: its answer may list the dropped change. */
export const checkHolds = (
  planId: string,
  answer: PlanCheckAnswer,
  session: RebaseSession = rebaseSession,
) => session.drops(planId) === answer.drops
