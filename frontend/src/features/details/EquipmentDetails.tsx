import { useState } from 'react'
import { fixInstalled } from '../../shared/api'
import type { Equipment } from '../../shared/types'
import type { PlanEdit } from '../planning/editing'
import DetailsEditor, { DetailList } from './DetailsEditor'
import {
  equipmentFields,
  equipmentValues,
  planEditCommand,
  type EditMode,
} from './model'
import type { TextPiece } from '../../shared/textPieces'

/** The Overview's Details: the fields, and Edit details where this context allows it. */
export default function EquipmentDetails({
  equipment,
  mode,
  edit,
  onFixed,
  editorOnly,
  onClosed,
}: {
  equipment: Equipment
  mode: EditMode
  edit?: PlanEdit
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  /** The page's Edit details link opens this box: the editor alone, closed by `onClosed`. */
  editorOnly?: boolean
  onClosed?: () => void
}) {
  const [open, setOpen] = useState(!!editorOnly)
  const opener = `details:${equipment.id}`
  const before = equipmentValues(equipment)
  return (
    <section
      className="details-section"
      data-testid={editorOnly ? 'equipment-details-box' : 'equipment-details'}
    >
      <div className="details-head" hidden={editorOnly}>
        <h3 className="inspector-section section-title">Details</h3>
        {mode !== 'none' && !open && (
          <button
            className="btn quiet"
            data-opener={opener}
            onClick={() => setOpen(true)}
          >
            Edit details
          </button>
        )}
      </div>
      {open && mode !== 'none' ? (
        <DetailsEditor
          title={[
            {
              text:
                mode === 'fix' ? 'Fix details of ' : 'Details of the proposed ',
            },
            { name: equipment.name },
          ]}
          fields={(values) => equipmentFields(mode, equipment, values)}
          before={before}
          withNote={mode === 'fix'}
          hint={
            mode === 'fix'
              ? 'A fix changes no topology. Drafts stay valid, and each changed field is written to the history.'
              : 'Saved in this plan with the proposed equipment.'
          }
          saveLabel={mode === 'fix' ? 'Save fix' : 'Save in plan'}
          openerKey={opener}
          page
          onClose={() => {
            setOpen(false)
            onClosed?.()
          }}
          onSave={async (fix) => {
            if (mode === 'fix') {
              const answer = await fixInstalled('equipment', equipment.id, fix)
              await onFixed([
                { text: 'Fixed ' },
                { name: fix.name ?? equipment.name },
                {
                  text: `: ${answer.changes.length} field${answer.changes.length === 1 ? '' : 's'}`,
                },
              ])
            } else if (edit) {
              const command = planEditCommand(equipment.id, fix)
              if (command) await edit(command)
            }
          }}
        />
      ) : editorOnly ? null : (
        <DetailList
          fields={equipmentFields('none', equipment)}
          values={before}
        />
      )}
      {mode === 'none' && (
        <p className="details-hint">
          Details of installed equipment are fixed on Installed, without a plan.
          {editorOnly && (
            <>
              {' '}
              <button className="btn quiet" onClick={() => onClosed?.()}>
                Close
              </button>
            </>
          )}
        </p>
      )}
    </section>
  )
}
