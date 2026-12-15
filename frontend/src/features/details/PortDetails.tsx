import { useState } from 'react'
import { en as words } from './strings'
import { fixInstalled } from '../../shared/api'
import type { Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import type { PlanEdit } from '../planning/editing'
import DetailsEditor, { DetailList } from './DetailsEditor'
import {
  PORT_FIELDS,
  canRenamePort,
  editMode,
  portFields,
  portValues,
} from './model'
import type { TextPiece } from '../../shared/textPieces'
import { useWhyNot } from '../account/session'
import { en as accountWords } from '../account/strings'
import WhyLine from '../account/WhyLine'

/**
 * The endpoint detail's Port details: type, connector, speed, state and
 * description, and Edit port details where this context allows it. A state is
 * data: it never changes a trace.
 */
export default function PortDetails({
  snapshot,
  index,
  endpointId,
  proposed,
  edit,
  onFixed,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  endpointId: string
  /** The port's equipment exists only in this plan. */
  proposed: boolean
  edit?: PlanEdit
  onFixed: (message: readonly TextPiece[]) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  // M7 T6: a direct fix needs a Planner; the button stays, off, with the reason.
  const fixWhy = useWhyNot('fix')
  const endpoint = index.lookup.endpoints.get(endpointId)
  const equipment = endpoint && index.equipment.get(endpoint.equipmentId)
  if (!endpoint || !equipment) return null
  const mode = editMode(
    snapshot.context === 'installed' ? 'installed' : 'planned',
    proposed,
    !!edit,
  )
  const opener = `port-details:${endpointId}`
  const why = mode === 'fix' ? fixWhy : undefined
  const before = portValues(endpoint)
  const who: TextPiece[] = [
    { name: equipment.name },
    { text: ' · ' },
    { name: endpoint.label },
  ]
  return (
    <section className="details-section" data-testid="port-details">
      <div className="details-head">
        <span className="section-label">Port details</span>
        {mode !== 'none' && !open && (
          <button
            className="btn quiet"
            data-opener={opener}
            aria-disabled={why ? true : undefined}
            aria-describedby={why ? `${opener}:why` : undefined}
            title={why}
            onClick={() => {
              if (!why) setOpen(true)
            }}
          >
            Edit port details
          </button>
        )}
      </div>
      <WhyLine why={why} id={`${opener}:why`} />
      {open && !why ? (
        <DetailsEditor
          title={[
            { text: mode === 'fix' ? 'Fix ' : 'Details of the proposed ' },
            ...who,
          ]}
          fields={portFields(mode, canRenamePort(equipment, endpoint))}
          before={before}
          withNote={mode === 'fix'}
          hint={
            mode === 'fix'
              ? words.portFixHint(accountWords.directFix)
              : words.portPlanHint
          }
          saveLabel={mode === 'fix' ? 'Save fix' : 'Save in plan'}
          openerKey={opener}
          onClose={() => setOpen(false)}
          onSave={async (fix) => {
            if (mode === 'fix') {
              const answer = await fixInstalled('endpoint', endpointId, fix)
              await onFixed([
                { text: 'Fixed ' },
                ...who,
                {
                  text: `: ${answer.changes.length} field${answer.changes.length === 1 ? '' : 's'}`,
                },
              ])
            } else if (edit) {
              await edit({
                type: 'update_details',
                target: { id: endpointId },
                details: fix.details ?? {},
              })
            }
          }}
        />
      ) : (
        <DetailList
          fields={PORT_FIELDS.filter((f) => f.key !== 'name')}
          values={before}
        />
      )}
      {mode === 'none' && (
        <p className="details-hint">
          Port details are fixed on Installed; they never change topology.
        </p>
      )}
    </section>
  )
}
