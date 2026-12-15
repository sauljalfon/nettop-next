import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCan } from '../features/account/session'
import { getPlans, getSnapshot } from '../shared/api'
import type { Context } from '../shared/types'
import { draftsOf, isStale } from '../features/planning/changes'
import {
  backgroundPlansFit,
  loadError,
  pickPlan,
  workspaceReady,
} from './planState'

/** How often an Editor's page reads the plans again (Requested drafts). */
const PLANS_EVERY_MS = 60_000

/** Installed or Plan view, the open draft, and the data each needs (plans, Installed, the drawn topology). */
export function usePlanData() {
  const [context, setContext] = useState<Context>(() =>
    new URLSearchParams(location.search).has('plan') ? 'planned' : 'installed',
  )
  const [planID, setPlanID] = useState(
    () => new URLSearchParams(location.search).get('plan') ?? '',
  )
  const plans = useQuery({
    queryKey: ['plans'],
    queryFn: ({ signal }) => getPlans(signal),
  })
  // Editors and Admins: the plans again every minute in the background (the
  // Requested drafts count), as a background read that keeps no session alive.
  const reviewer = useCan('record')
  const client = useQueryClient()
  useEffect(() => {
    if (!reviewer) return
    let inFlight: AbortController | undefined
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible' || inFlight) return
      const read = new AbortController()
      inFlight = read
      const started = Date.now()
      getPlans(read.signal, true)
        .then((fresh) => {
          const updatedAt = client.getQueryState(['plans'])?.dataUpdatedAt ?? 0
          if (
            backgroundPlansFit({
              started,
              updatedAt,
              mutating: client.isMutating(),
            })
          )
            client.setQueryData(['plans'], fresh)
        })
        .catch(() => {})
        .finally(() => {
          if (inFlight === read) inFlight = undefined
        })
    }, PLANS_EVERY_MS)
    // Leaving (a sign-out, a role change): the read in flight is dropped, so
    // it never refills what the sign-out emptied.
    return () => {
      clearInterval(id)
      inFlight?.abort()
    }
  }, [reviewer, client])
  const installed = useQuery({
    queryKey: ['topology', 'installed'],
    queryFn: ({ signal }) => getSnapshot('installed', signal),
  })
  // Recorded plans are history: only drafts can be opened in Plan view.
  const drafts = useMemo(() => draftsOf(plans.data ?? []), [plans.data])
  const draftIds = useMemo(
    () => (plans.data ? new Set(drafts.map((p) => p.id)) : undefined),
    [plans.data, drafts],
  )
  const selectedPlan = pickPlan(drafts, planID)
  // A draft on an older Installed cannot be drawn: it shows a card instead.
  const stale =
    !!selectedPlan &&
    !!installed.data &&
    isStale(selectedPlan, installed.data.revision)
  const selectedID = context === 'planned' ? selectedPlan?.id : undefined
  const topology = useQuery({
    queryKey:
      context === 'installed'
        ? ['topology', 'installed']
        : ['topology', 'planned', selectedID],
    queryFn: ({ signal }) => getSnapshot(context, signal, selectedID),
    // Not before Installed is known: until then a stale draft cannot be told from a current one.
    enabled:
      context === 'installed' || (!!selectedID && !!installed.data && !stale),
  })
  const error = loadError(
    context,
    stale,
    topology.error,
    installed.error,
    plans.error,
  )
  // The workspace is drawn when everything it needs is already here. A failed refetch of
  // that data keeps it (a quiet line under the header); only a failed first load has no page.
  const ready = workspaceReady({
    installed: !!installed.data,
    plans: !!plans.data,
    topology: !!topology.data,
    context,
    selectedID,
    stale,
  })
  return {
    context,
    setContext,
    planID,
    setPlanID,
    plans,
    installed,
    topology,
    draftIds,
    selectedPlan,
    stale,
    selectedID,
    error,
    ready,
  }
}

export type PlanData = ReturnType<typeof usePlanData>
