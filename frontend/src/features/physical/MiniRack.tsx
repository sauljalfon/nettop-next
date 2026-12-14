import type { CSSProperties, MouseEvent } from 'react'
import { unitText } from '../../shared/equipment'
import Name from '../../shared/ui/Name'
import { stripeBackground, stripeOf } from '../map/networkColors'
import { DRAG_TYPE } from './drops'
import { addSession } from '../planning/addSession'
import { canTakeHalf } from '../planning/placement'
import type { RackBlock, RackPreview } from './explorerModel'
import { freeRunLabel, miniShowsName } from './roomStripModel'

/** The rack's 4px of steel above and below its units. */
const PAD = 4

/**
 * One small rack (C2): its blocks at `unitPx` a unit, a 2px network stripe on
 * each, a name only on blocks of 2U or more, and its long free runs faint with
 * their size. Another network's block is grey, never transparent (Phys-9).
 * With `onOpenEquipment` each block is a button (draggable in a plan); without
 * it the rack is a picture inside its own button (the room strip).
 */
export default function MiniRack({
  rack,
  unitPx,
  colors,
  canEdit = false,
  onOpenEquipment,
  onClick,
}: {
  rack: RackPreview
  unitPx: number
  colors: ReadonlyMap<string, string>
  canEdit?: boolean
  onOpenEquipment?: (equipmentId: string) => void
  onClick?: () => void
}) {
  const place = (unit: number, height: number): CSSProperties => ({
    bottom: PAD + (unit - 1) * unitPx,
    height: height * unitPx - 1,
  })
  const block = (b: RackBlock) => {
    const named = miniShowsName(b, unitPx)
    const props = {
      className: `mini-block${named ? ' named' : ''}${b.onRoute ? ' on-route' : ''}${b.muted ? ' muted' : ''}${b.proposed ? ' proposed' : ''}`,
      'data-equipment-id': b.equipmentId,
      'data-kind': b.kind,
      'data-height': b.height,
      'data-half': b.half,
      'data-muted': b.muted,
      'data-on-route': b.onRoute,
      'data-proposed': b.proposed,
      title: `${b.name} · ${b.half ? '½' : b.height}U · ${unitText(b)}${b.proposed ? ' · Proposed' : ''}`,
      style: {
        ...place(b.unit, b.half ? 1 : b.height),
        // Another network's block keeps the grey stripe (the CSS default).
        ...(b.muted
          ? {}
          : {
              ['--stripe' as string]: stripeBackground(
                stripeOf(colors, b.networkIds),
              ),
            }),
      },
    }
    const inner = (
      <>
        <i className="mini-stripe" aria-hidden="true" />
        {named && <Name variant="chip" text={b.name} className="name-cut" />}
      </>
    )
    return onOpenEquipment ? (
      <button
        type="button"
        key={b.equipmentId}
        {...props}
        aria-label={b.name}
        draggable={canEdit}
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, `equipment:${b.equipmentId}`)
          event.dataTransfer.effectAllowed = 'copyMove'
          addSession.startDrag({
            canHalf: canTakeHalf(b),
            ...(b.half ? { half: b.half } : {}),
          })
        }}
        onDragEnd={() => addSession.endDrag()}
        onClick={(event: MouseEvent) => {
          event.stopPropagation()
          onOpenEquipment(b.equipmentId)
        }}
      >
        {inner}
      </button>
    ) : (
      <span key={b.equipmentId} {...props}>
        {inner}
      </span>
    )
  }
  const content = (
    <>
      {rack.freeRuns.map((run) => {
        const label = freeRunLabel(run, unitPx)
        return (
          <span
            key={run.bottom}
            className="mini-free"
            data-free-units={run.top - run.bottom + 1}
            aria-hidden="true"
            style={place(run.bottom, run.top - run.bottom + 1)}
          >
            {label}
          </span>
        )
      })}
      {rack.blocks.map(block)}
    </>
  )
  const box = {
    className: 'mini-rack',
    'data-units': rack.units,
    style: { height: rack.units * unitPx + 2 * PAD },
  }
  // Not a button: its blocks are buttons. Inside the strip's button it is a span (phrasing content only).
  return onOpenEquipment ? (
    <div {...box} onClick={onClick}>
      {content}
    </div>
  ) : (
    <span {...box} onClick={onClick}>
      {content}
    </span>
  )
}
