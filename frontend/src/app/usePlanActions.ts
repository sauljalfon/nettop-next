import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Context, Plan } from '../shared/types'
import type { TextPiece } from '../shared/textPieces'
import { dockSession } from '../features/frame/dock'
import { statusLog } from '../features/frame/statusLog'
import type { MapView } from '../features/map/MapControls'
import { indexSnapshot } from '../features/map/snapshotIndex'
import { physicalSession } from '../features/physical/physicalSession'
import { addSession } from '../features/planning/addSession'
import { draftGone } from '../features/planning/draftGone'
import { draftsOf } from '../features/planning/changes'
import { lastRecorded } from '../features/approval/recorded'
import { status } from '../features/approval/strings'
import { locationFor } from '../features/planning/goTo'
import type { RecordedInfo } from '../features/planning/ReviewPage'
import type { GoTarget } from '../features/planning/summary'
import type { PlanData } from './usePlanData'

/**
 * What happens to the plans and the data: saved, recorded, deleted, a switch between
 * Installed and Plan view, a refetch, and the status line's message for each.
 */
export function usePlanActions(
  data: PlanData,
  setView: (view: MapView) => void,
) {
  const {
    context,
    setContext,
    planID,
    setPlanID,
    plans,
    installed,
    topology,
    selectedPlan,
  } = data
  const client = useQueryClient()
  // A saved message goes to the status line (D57); it stays until the next one.
  const notify = useCallback(
    (message: readonly TextPiece[]) => statusLog.push(message, 'ok'),
    [],
  )
  const refresh = useCallback(async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['plans'] }),
      client.invalidateQueries({ queryKey: ['topology'] }),
    ])
  }, [client])
  // A direct fix keeps the topology revision, so nothing refetches by itself:
  // Installed, every plan (drawn on Installed) and the history are refetched.
  const fixed = useCallback(
    async (message: readonly TextPiece[]) => {
      await Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ['history'] }),
      ])
      notify(message)
    },
    [refresh, client, notify],
  )
  const saved = useCallback(
    async (plan: Plan) => {
      client.setQueryData<Plan[]>(['plans'], (previous) =>
        previous?.some((p) => p.id === plan.id)
          ? previous.map((p) => (p.id === plan.id ? plan : p))
          : [...(previous ?? []), plan],
      )
      await client.invalidateQueries({
        queryKey: ['topology', 'planned', plan.id],
      })
      notify([
        { text: 'Saved ' },
        { name: plan.name },
        { text: ` · revision ${plan.revision}` },
      ])
    },
    [client, notify],
  )
  const setMode = (next: Context) => {
    addSession.clear()
    setContext(next)
    dockSession.setPlanned(next === 'planned')
    if (next === 'planned') dockSession.open('changes')
  }
  // Installed's drawer: open a draft in Plan view, or start a new one.
  const openPlan = (id: string) => {
    lastRecorded.set(undefined)
    setPlanID(id)
    setMode('planned')
  }
  const createdFromInstalled = async (plan: Plan) => {
    setPlanID(plan.id)
    setMode('planned')
    await saved(plan)
  }
  // After a record (or a repeated one that found the plan already recorded):
  // Installed, with the same physical location and trace (the Workspace reruns
  // the remembered trace when its topology revision changes).
  const recorded = async ({ plan, revision, already }: RecordedInfo) => {
    addSession.clear()
    setPlanID('')
    setContext('installed')
    await refresh()
    const others = draftsOf(
      client.getQueryData<Plan[]>(['plans']) ?? [],
    ).filter((p) => p.id !== plan.id).length
    notify(
      already
        ? [
            { text: '“' },
            { name: plan.name },
            { text: '” was already recorded.' },
          ]
        : status.recorded(plan.name, revision ?? '', others),
    )
    // The demo's recorded card, on Installed's Changes.
    if (!already && revision) lastRecorded.set({ plan, revision })
  }
  // A draft deleted here: if it is the open one, Installed; the chooser refetches either way.
  const deleted = async (plan: Plan) => {
    if (plan.id === planID || plan.id === selectedPlan?.id) {
      addSession.clear()
      setPlanID('')
      setMode('installed')
    }
    await refresh()
    notify([{ text: 'Draft deleted.' }])
  }
  // Someone else deleted or recorded the draft shown in Plan view (chosen or the first one): it is gone after a refetch.
  const shownDraft = useRef<string | undefined>(undefined)
  useEffect(() => {
    const gone =
      plans.data && context === 'planned'
        ? draftGone(shownDraft.current, plans.data)
        : undefined
    if (!gone) return
    shownDraft.current = undefined
    setPlanID('')
    setMode('installed')
    notify([
      {
        text:
          gone === 'recorded'
            ? 'This draft was recorded'
            : 'This draft was deleted',
      },
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.data])
  useEffect(() => {
    shownDraft.current = context === 'planned' ? selectedPlan?.id : undefined
  }, [context, selectedPlan?.id])
  // A summary line or conflict link: open the object in Physical, on the
  // proposed topology of the open draft or (for a stale draft) on Installed.
  const goTo = (target: GoTarget, from: 'planned' | 'installed') => {
    const snapshot = from === 'installed' ? installed.data : topology.data
    if (!snapshot) return
    if (from === 'installed') setContext('installed')
    physicalSession.navigate(locationFor(indexSnapshot(snapshot), target))
    setView('physical')
  }
  return {
    notify,
    refresh,
    fixed,
    saved,
    setMode,
    openPlan,
    createdFromInstalled,
    recorded,
    deleted,
    goTo,
  }
}
