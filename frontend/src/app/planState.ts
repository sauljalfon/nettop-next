import type { Context, Plan } from '../shared/types'

/** The draft Plan view shows: the chosen one, or the first when none is chosen. */
export function pickPlan(
  drafts: readonly Plan[],
  planID: string,
): Plan | undefined {
  return (
    drafts.find((p) => p.id === planID) ?? (!planID ? drafts[0] : undefined)
  )
}

/**
 * The workspace is drawn when everything it needs is already here: Installed, the
 * plans, and the topology unless the plan view shows no draft or a stale one.
 */
export function workspaceReady(input: {
  installed: boolean
  plans: boolean
  topology: boolean
  context: Context
  selectedID: string | undefined
  stale: boolean
}): boolean {
  return (
    input.installed &&
    input.plans &&
    !(
      (input.context === 'installed' || (input.selectedID && !input.stale)) &&
      !input.topology
    )
  )
}

/** A stale draft's planned topology is never asked for; an old failure of it is not an error. */
export function loadError(
  context: Context,
  stale: boolean,
  topology: Error | null,
  installed: Error | null,
  plans: Error | null,
): Error | undefined {
  return (
    (context === 'planned' && stale ? undefined : topology) ??
    installed ??
    plans ??
    undefined
  )
}

/**
 * Edits go to the open draft only while its own topology is drawn and no move
 * is saving, and only when nothing says why not (M7: the role, or the draft's
 * `allowed.edit`, through `whyNot`).
 */
export function canEditDraft(
  plan: Plan | undefined,
  revision: string,
  pending: boolean,
  why?: string,
): boolean {
  return (
    !why &&
    !!plan &&
    revision === `${plan.baseRevision}/${plan.id}@${plan.revision}` &&
    !pending
  )
}

/**
 * Whether the minute's background read of the plans may replace what the page
 * has (review minor 8): not when a newer read or save landed after it started,
 * and not while an edit is on its way (its answer decides).
 */
export const backgroundPlansFit = ({
  started,
  updatedAt,
  mutating,
}: {
  started: number
  updatedAt: number
  mutating: number
}) => mutating === 0 && updatedAt <= started
