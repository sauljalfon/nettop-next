import { useState } from 'react'
import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'
import type { Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { patchingSession } from '../patching/patchingSession'
import { DisconnectConfirm } from './EditConfirms'
import type { PlanEdit } from './editing'

/**
 * Connect (the patching screen) or disconnect the selected endpoint, in a plan. On Installed it only
 * says where editing happens. Keyed by the endpoint, so a new selection starts
 * with no confirm open.
 */
export default function EndpointEdit({
  snapshot,
  index,
  endpointId,
  installedLinkIds,
  edit,
  editWhy,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  endpointId: string
  installedLinkIds: ReadonlySet<string>
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
}) {
  const [open, setOpen] = useState<'disconnect'>()
  // M7 T6: connecting needs a plan, a Planner and a draft this account may
  // change. On Installed a Viewer reads why (the demo shows no Connect… there);
  // in a draft the buttons keep their place, off, with the reason.
  const roleWhy = useWhyNot('plan')
  const why = snapshot.context === 'installed' ? roleWhy : (editWhy ?? roleWhy)
  const cable = index.cableByEndpoint.get(endpointId)
  if (why && snapshot.context === 'installed')
    return (
      <div className="endpoint-edit" data-testid="endpoint-edit">
        <WhyLine why={why} />
      </div>
    )
  if (snapshot.context === 'installed')
    return (
      <div className="endpoint-edit" data-testid="endpoint-edit">
        <span className="installed-hint-inline quiet">
          Open a plan to connect or disconnect.
        </span>
      </div>
    )
  if (!edit && !why) return null
  const off = why
    ? { 'aria-disabled': true as const, title: why, onClick: () => {} }
    : undefined
  const key = `endpoint:${open ?? ''}:${endpointId}`
  return (
    <div className="endpoint-edit" data-testid="endpoint-edit">
      <span className="section-label">Edit in this plan</span>
      {cable ? (
        <button
          className="btn danger-outline"
          data-opener={`endpoint:disconnect:${endpointId}`}
          onClick={() => setOpen('disconnect')}
          {...off}
        >
          Disconnect…
        </button>
      ) : (
        <>
          {(['one', 'range'] as const).map((mode) => (
            <button
              key={mode}
              className={`btn ${mode === 'one' ? 'primary' : ''}`}
              data-opener={`endpoint:${mode}:${endpointId}`}
              onClick={() =>
                patchingSession.open({
                  nearEndpointId: endpointId,
                  mode,
                  count: 6,
                  returnTo: `[data-opener="${CSS.escape(`endpoint:${mode}:${endpointId}`)}"]`,
                })
              }
              {...off}
            >
              {mode === 'one' ? 'Connect…' : 'Connect a range…'}
            </button>
          ))}
        </>
      )}
      <WhyLine why={why} />
      {open === 'disconnect' && cable && edit && !why && (
        <DisconnectConfirm
          key={key}
          snapshot={snapshot}
          index={index}
          linkId={cable.linkId}
          proposed={!installedLinkIds.has(cable.linkId)}
          edit={edit}
          openerKey={`endpoint:disconnect:${endpointId}`}
          onClose={() => setOpen(undefined)}
        />
      )}
    </div>
  )
}
