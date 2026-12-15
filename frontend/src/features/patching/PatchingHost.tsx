import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useWhyNot } from '../account/session'
import type { Snapshot } from '../../shared/types'
import { networkColors } from '../map/networkColors'
import type { SnapshotIndex } from '../map/snapshotIndex'
import type { PlanEdit } from '../planning/editing'
import PatchingScreen from './PatchingScreen'
import { patchingSession } from './patchingSession'

/**
 * Shows the patching screen while the session has a request, in a plan only.
 * Mounted once by the Workspace, so it outlives the button that opened it (the
 * endpoint detail turns into Disconnect as soon as its jack is cabled).
 */
export default function PatchingHost({
  snapshot,
  index,
  edit,
  editWhy,
  planName,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  edit: PlanEdit | undefined
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
  planName?: string
}) {
  const request = useSyncExternalStore(
    patchingSession.subscribe,
    patchingSession.request,
  )
  const colors = useMemo(
    () => networkColors(snapshot.networks),
    [snapshot.networks],
  )
  const planned = snapshot.context === 'planned'
  // M7 T6: Connect… needs a plan, a Planner and a draft this account may change.
  const roleWhy = useWhyNot('plan')
  const why = editWhy ?? roleWhy
  const off = !planned || !!why
  // Leaving the plan (or losing the role) closes the screen; it never shows on Installed.
  useEffect(() => {
    if (off) patchingSession.close()
  }, [off])
  if (!request || off || !index.lookup.endpoints.has(request.nearEndpointId))
    return null
  return (
    <PatchingScreen
      key={JSON.stringify(request)}
      snapshot={snapshot}
      index={index}
      colors={colors}
      edit={edit}
      request={request}
      planName={planName}
      onClose={patchingSession.close}
    />
  )
}
