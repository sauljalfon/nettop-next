import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPlans, getSnapshot } from '../shared/api'
import type { Context } from '../shared/types'
import { draftsOf, isStale } from '../features/planning/changes'
import { loadError, pickPlan, workspaceReady } from './planState'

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
