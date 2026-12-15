import { useMemo, type ReactNode } from 'react'
import type { Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import AddContainer from '../planning/AddContainer'
import ContainerFoot from '../planning/ContainerFoot'
import type { PlanEdit } from '../planning/editing'
import '../planning/editing.css'
import { DRAG_TYPE, dropInto, type DropHandlers } from './drops'
import { previewUnitPx } from './cabinet'
import type { RackPreview } from './explorerModel'
import { usedFree, usedShare } from './rackFill'
import { blockFacts } from './blockLines'
import { portDots } from './portDots'
import Name from '../../shared/ui/Name'
import MiniRack, { type MiniDots } from './MiniRack'
import Chip from '../../shared/ui/Chip'
import { GRID_COLS, gridRows } from './rackGrid'
import { WORDS, barLabel, draftTitle, rowsToDraw } from './arrangeModel'
import { BAR_HINT_ID } from './ArrangeRacks'
import type { Arrange } from './useArrange'

/**
 * The Node level: the node's own racks as they stand in the room (C2), in
 * rows of 5 places, each a scaled elevation; a gap is blank space. In arrange
 * mode (`arrange.arranging`) the name bars are the handles (grips; a click no
 * longer opens), empty places are dotted, a New row waits at the bottom, and
 * everything else on the cards is inert. A card (Task 13) is one size: its
 * name on two lines at most, a used/free bar and line, and the mini rack 180 px
 * high whatever its U, with its port dots small.
 */
export default function NodeLevel({
  canEdit,
  onMoveEquipment,
  onCreateEquipment,
  previews,
  matches,
  colors,
  onOpen,
  onOpenEquipment,
  nodeId,
  nodeName,
  edit,
  proposedIds,
  childCounts,
  renderCopyLayout,
  arrange,
  planName,
  snapshot,
  index,
}: DropHandlers & {
  nodeId: string
  nodeName: string
  /** Set in a current plan: Add rack, and Delete on empty racks. */
  edit?: PlanEdit
  /** Racks that are only in this plan. */
  proposedIds: ReadonlySet<string>
  childCounts: ReadonlyMap<string, number>
  /** In a plan: "Copy rack layout…" for an empty rack, shown next to its Delete. */
  renderCopyLayout?: (rackId: string) => ReactNode
  /** In a plan, a preview accepts the drops a free unit accepts, so equipment moves between racks of this node. */
  canEdit: boolean
  /** All the node's racks. */
  previews: RackPreview[]
  /** With a search: the racks that match (only their rows are drawn, the others are gaps). */
  matches?: ReadonlySet<string>
  colors: ReadonlyMap<string, string>
  onOpen: (rackId: string) => void
  /** A click on an equipment block opens its rack with that unit chosen (D52), not its page. */
  onOpenEquipment: (equipmentId: string) => void
  arrange: Arrange
  /** The open plan's name: a draft-only rack's tooltip says it. */
  planName?: string
  /** For the cards' port dots. */
  snapshot: Pick<Snapshot, 'endpoints' | 'subpanels'>
  index: SnapshotIndex
}) {
  const arranging = arrange.arranging
  const byId = new Map(previews.map((p) => [p.rackId, p]))
  const cells = gridRows(arrange.shown)
  const keep = arranging ? undefined : matches
  const rows = rowsToDraw(arrange.shown, arrange.rows, keep)
  const drops = canEdit && !arranging
  const facts = useMemo(() => blockFacts(snapshot), [snapshot])
  // Each whole block's port dots, as the rack level draws them (an HDF row by row).
  const dots = useMemo(() => {
    const out = new Map<string, MiniDots>()
    for (const rack of previews)
      for (const b of rack.blocks)
        if (!b.half)
          out.set(b.equipmentId, {
            dots: portDots(index, b.equipmentId),
            rows:
              b.kind === 'hdf'
                ? Math.max(1, facts.get(b.equipmentId)?.rows ?? 1)
                : 2,
          })
    return out
  }, [previews, index, facts])

  const card = (rack: RackPreview, ghost = false) => {
    const proposed = proposedIds.has(rack.rackId)
    const place = arrange.shown.places.get(rack.rackId)
    const lifted = !ghost && arrange.drag?.rackId === rack.rackId
    return (
      <article
        className={`rack-preview ${rack.onRoute ? 'on-route' : ''} ${proposed ? 'proposed-container' : ''}${lifted ? ' lifted' : ''}${ghost ? ' ghost' : ''}`}
        data-testid={ghost ? undefined : 'rack-preview'}
        data-flip={ghost ? undefined : rack.rackId}
        data-rack-id={ghost ? undefined : rack.rackId}
        data-proposed-rack={proposed}
        data-on-route={rack.onRoute}
        data-drop-target={drops}
        aria-hidden={ghost || undefined}
        inert={ghost || undefined}
        ref={ghost ? arrange.ghost : undefined}
        style={
          ghost && arrange.drag
            ? {
                left: arrange.drag.left,
                top: arrange.drag.top,
                width: arrange.drag.width,
              }
            : undefined
        }
        onDragOver={(event) => {
          if (!drops) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
        }}
        onDrop={(event) => {
          if (!drops) return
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
          <strong className="rack-name-line">
            <button
              type="button"
              className="rack-open name-bar"
              data-bar={rack.rackId}
              data-draft={proposed}
              aria-label={
                arranging && place
                  ? barLabel(rack.name, place, proposed)
                  : `Open ${rack.name}`
              }
              aria-describedby={arranging ? BAR_HINT_ID : undefined}
              title={
                arranging
                  ? proposed
                    ? draftTitle(rack.name, planName)
                    : `${rack.name} · drag to move, or use the arrow keys`
                  : undefined
              }
              onPointerDown={(e) => arrange.onBarPointerDown(rack.rackId, e)}
              onKeyDown={(e) => {
                if (arranging) arrange.onBarKeyDown(rack.rackId, e)
              }}
              onClick={() =>
                arranging
                  ? arrange.onBarClick(rack.rackId)
                  : onOpen(rack.rackId)
              }
            >
              <span className="grip" aria-hidden="true" />
              <Name text={rack.name} className="clamp2" />
            </button>
          </strong>
          {proposed && (
            <Chip kind="proposed" className="proposed-tag">
              Proposed
            </Chip>
          )}
          {rack.onRoute && (
            <Chip kind="route" className="route-pill">
              on route
            </Chip>
          )}
          <span className="meter rack-card-bar" aria-hidden="true">
            <i style={{ width: `${usedShare(rack.fill) * 100}%` }} />
          </span>
          <small className="rack-card-fill" data-testid="rack-card-fill">
            {usedFree(rack.fill)}
            {rack.proposedCount > 0 && ` · ${rack.proposedCount} proposed`}
          </small>
        </header>
        {/* While arranging the rack is a picture: nothing inside opens or drags. */}
        <div className="rack-preview-body" inert={arranging || undefined}>
          <MiniRack
            rack={rack}
            unitPx={previewUnitPx(rack.units)}
            colors={colors}
            canEdit={drops}
            onOpenEquipment={onOpenEquipment}
            onClick={() => onOpen(rack.rackId)}
            // The lifted copy draws no dots: their ids are the card's own.
            dots={ghost ? undefined : dots}
          />
          {edit && (
            <ContainerFoot
              kind="rack"
              id={rack.rackId}
              name={rack.name}
              empty={(childCounts.get(rack.rackId) ?? 0) === 0}
              proposed={proposed}
              edit={edit}
            >
              {renderCopyLayout?.(rack.rackId)}
            </ContainerFoot>
          )}
        </div>
      </article>
    )
  }

  const none =
    previews.length === 0 || (!arranging && matches && matches.size === 0)
  const dragged = arrange.drag && byId.get(arrange.drag.rackId)
  return (
    <div
      className={`node-level${arrange.drag ? ' dragging' : ''}`}
      data-arranging={arranging}
    >
      {none ? (
        <p className="muted" data-testid="no-racks">
          {previews.length === 0
            ? 'No racks in this node yet.'
            : 'No racks match.'}
        </p>
      ) : (
        <div
          className="rack-room"
          ref={arrange.room}
          role="group"
          aria-label={`Racks of ${nodeName}, in rows of ${GRID_COLS} places`}
          data-testid="rack-room"
          data-rows={rows.length}
        >
          {/* One flat list keyed by rack, so a rack that changes row keeps its element (focus, motion). */}
          {rows.flatMap((r, i) => {
            const fresh = arranging && r >= arrange.newRowFrom
            const row =
              cells[r - 1] ?? Array<string | null>(GRID_COLS).fill(null)
            return [
              <span
                key={`row:${r}`}
                className={`rack-row-label${fresh ? ' new-row' : ''}`}
                style={{ gridRow: i + 1 }}
                aria-hidden="true"
              >
                {fresh ? WORDS.newRow : `Row ${r}`}
              </span>,
              ...row.map((id, c) => {
                const at = { gridRow: i + 1, gridColumn: c + 2 }
                const rack = id ? byId.get(id) : undefined
                const spot = `${r},${c + 1}`
                if (rack && (!keep || keep.has(rack.rackId))) {
                  const refused =
                    arrange.refusedAt?.row === r &&
                    arrange.refusedAt?.col === c + 1
                  return (
                    <div
                      key={rack.rackId}
                      className="rack-place"
                      data-place={spot}
                      style={at}
                    >
                      {card(rack)}
                      {refused && (
                        <div className="rack-place-refuse">
                          <span>
                            <Name text={rack.name} />
                            {' is only in a draft: no swap'}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                }
                return (
                  <div
                    key={`empty:${spot}`}
                    className={`rack-place empty${fresh ? ' new-row' : ''}`}
                    data-place={spot}
                    data-testid={arranging ? 'empty-place' : undefined}
                    aria-hidden="true"
                    style={
                      fresh && arrange.drag
                        ? { ...at, minHeight: arrange.drag.height }
                        : at
                    }
                  >
                    {arranging ? WORDS.empty : ''}
                  </div>
                )
              }),
            ]
          })}
        </div>
      )}
      {edit && (
        <div className="rack-grid" inert={arranging || undefined}>
          <AddContainer kind="rack" parentId={nodeId} edit={edit} />
        </div>
      )}
      {/* Inside the node level, so its arrange rules reach the lifted copy (fixed, under the pointer). */}
      {dragged && card(dragged, true)}
    </div>
  )
}
