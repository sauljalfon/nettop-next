import type { ReactNode } from 'react'
import AddContainer from '../planning/AddContainer'
import ContainerFoot from '../planning/ContainerFoot'
import { installedHint } from '../planning/containers'
import type { PlanEdit } from '../planning/editing'
import '../planning/editing.css'
import { DRAG_TYPE, dropInto, type DropHandlers } from './drops'
import { previewUnitPx } from './cabinet'
import type { RackPreview } from './explorerModel'
import { fillLine } from './rackFill'
import Name from '../../shared/ui/Name'
import MiniRack from './MiniRack'
import Chip from '../../shared/ui/Chip'

/** The Node level: only the node's own racks, each a scaled elevation. */
export default function NodeLevel({
  canEdit,
  onMoveEquipment,
  onCreateEquipment,
  previews,
  empty,
  colors,
  onOpen,
  onOpenEquipment,
  nodeId,
  edit,
  proposedIds,
  childCounts,
  installed,
  renderCopyLayout,
}: DropHandlers & {
  nodeId: string
  /** Set in a current plan: Add rack, and Delete on empty racks. */
  edit?: PlanEdit
  /** Racks that are only in this plan. */
  proposedIds: ReadonlySet<string>
  childCounts: ReadonlyMap<string, number>
  /** In a plan: "Copy rack layout…" for an empty rack, shown next to its Delete. */
  renderCopyLayout?: (rackId: string) => ReactNode
  /** Installed context: shows the read-only hint. */
  installed: boolean
  /** In a plan, a preview accepts the drops a free unit accepts, so equipment moves between racks of this node. */
  canEdit: boolean
  /** The racks shown (the search may leave out some). */
  previews: RackPreview[]
  /** The node has no racks at all (Phys-18). */
  empty: boolean
  colors: ReadonlyMap<string, string>
  onOpen: (rackId: string) => void
  /** A click on an equipment block opens its rack with that unit chosen (D52), not its page. */
  onOpenEquipment: (equipmentId: string) => void
}) {
  return (
    <div className="node-level">
      <div className="rack-grid">
        {previews.map((rack) => (
          <article
            key={rack.rackId}
            className={`rack-preview ${rack.onRoute ? 'on-route' : ''} ${proposedIds.has(rack.rackId) ? 'proposed-container' : ''}`}
            data-testid="rack-preview"
            data-rack-id={rack.rackId}
            data-proposed-rack={proposedIds.has(rack.rackId)}
            data-on-route={rack.onRoute}
            data-drop-target={canEdit}
            onDragOver={(event) => {
              if (!canEdit) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
            }}
            onDrop={(event) => {
              if (!canEdit) return
              if (
                dropInto(
                  event.dataTransfer.getData(DRAG_TYPE),
                  rack.rackId,
                  undefined,
                  { onMoveEquipment, onCreateEquipment },
                )
              )
                event.preventDefault()
            }}
          >
            <header>
              <strong>
                <button
                  type="button"
                  className="rack-open"
                  aria-label={`Open ${rack.name}`}
                  onClick={() => onOpen(rack.rackId)}
                >
                  <Name text={rack.name} />
                </button>
              </strong>
              {proposedIds.has(rack.rackId) && (
                <Chip kind="proposed" className="proposed-tag">
                  Proposed
                </Chip>
              )}
              {rack.onRoute && (
                <Chip kind="route" className="route-pill">
                  on route
                </Chip>
              )}
              <small>
                {fillLine(rack.fill)}
                {rack.proposedCount > 0 && ` · ${rack.proposedCount} proposed`}
              </small>
            </header>
            <MiniRack
              rack={rack}
              unitPx={previewUnitPx(rack.units)}
              colors={colors}
              canEdit={canEdit}
              onOpenEquipment={onOpenEquipment}
              onClick={() => onOpen(rack.rackId)}
            />
            {edit && (
              <ContainerFoot
                kind="rack"
                id={rack.rackId}
                name={rack.name}
                empty={(childCounts.get(rack.rackId) ?? 0) === 0}
                proposed={proposedIds.has(rack.rackId)}
                edit={edit}
              >
                {renderCopyLayout?.(rack.rackId)}
              </ContainerFoot>
            )}
          </article>
        ))}
        {edit && <AddContainer kind="rack" parentId={nodeId} edit={edit} />}
        {previews.length === 0 && (
          <p className="muted" data-testid="no-racks">
            {empty ? 'No racks in this node yet.' : 'No racks match.'}
          </p>
        )}
      </div>
      {installed && (
        <p className="installed-hint" data-testid="installed-hint">
          {installedHint('add a rack')}
        </p>
      )}
    </div>
  )
}
