import { useCallback, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { trace } from '../shared/api'
import type { Plan, Snapshot, TraceRequest } from '../shared/types'
import { dockSession, type DockState } from '../features/frame/dock'
import {
  chooseRoute,
  traceSession,
  type RouteRef,
} from '../features/pathfinding/traceSession'

/** The Workspace's trace: the server's answer for this snapshot and the chosen route. */
export function useWorkspaceTrace(
  snapshot: Snapshot,
  plan: Plan | undefined,
  onOpenPage: (dockBefore?: DockState) => void,
) {
  const [routeIndex, setRouteIndex] = useState(0)
  const [routeFellBack, setRouteFellBack] = useState(false)
  const traceMutation = useMutation({
    mutationFn: (input: { request: TraceRequest; wanted?: RouteRef }) =>
      trace(snapshot.context, input.request, plan?.id, snapshot.revision),
    onSuccess: (data, input) => {
      // The route with the same start and end as before, else the first.
      const chosen = chooseRoute(data, input.wanted)
      const route = data.routes[chosen.index]
      setRouteIndex(chosen.index)
      setRouteFellBack(chosen.fellBack)
      traceSession.selectRoute(route && { start: route.start, end: route.end })
    },
  })
  // A trace the user starts is remembered outside this Workspace, so an
  // Installed/Plan switch (which remounts it) can run it again; clearing forgets it.
  const startTrace = useCallback(
    (request: TraceRequest) => {
      // ← Back returns to the dock as it is now (the page has no dock).
      const before = dockSession.get()
      traceSession.start(request)
      traceSession.setPageView('all')
      setRouteFellBack(false)
      traceMutation.mutate({ request })
      onOpenPage(before)
    },
    [traceMutation.mutate, onOpenPage],
  )
  const clearTrace = useCallback(() => {
    traceSession.clear()
    setRouteFellBack(false)
    traceMutation.reset()
  }, [traceMutation.reset])
  const traceResult =
    traceMutation.data?.revision === snapshot.revision
      ? traceMutation.data
      : undefined
  const route =
    traceMutation.data?.revision === snapshot.revision
      ? traceMutation.data.routes[routeIndex]
      : undefined
  // The remembered trace, run again against this snapshot (on mount and on a new revision).
  const rerun = () => {
    const stored = traceSession.get()
    if (!stored) return traceMutation.reset()
    setRouteFellBack(false)
    traceMutation.mutate({ request: stored.request, wanted: stored.route })
  }
  const chooseRouteIndex = useCallback(
    (i: number) => {
      setRouteIndex(i)
      setRouteFellBack(false)
      const r = traceMutation.data?.routes[i]
      traceSession.selectRoute(r && { start: r.start, end: r.end })
    },
    [traceMutation.data],
  )
  return {
    startTrace,
    clearTrace,
    rerun,
    chooseRouteIndex,
    routeIndex,
    routeFellBack,
    traceResult,
    route,
    pending: traceMutation.isPending,
    error: traceMutation.error,
  }
}
