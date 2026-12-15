import type { CSSProperties, MouseEvent } from 'react'
import { unitText } from '../../shared/equipment'
import Name from '../../shared/ui/Name'
import {
  colorOf,
  stripeBackground,
  stripeOf,
  UNRESOLVED_COLOR,
} from '../map/networkColors'
import { DRAG_TYPE } from './drops'
import { addSession } from '../planning/addSession'
import { canTakeHalf } from '../planning/placement'
import type { RackBlock, RackPreview } from './explorerModel'
import { freeRunLabel, miniShowsName } from './roomStripModel'
import { MINI_RACK_PAD } from './cabinet'
import { dotsLabel, miniDotRows, type PortDot } from './portDots'

/** The rack's 4px of steel above and below its units. */
const PAD = MINI_RACK_PAD

/** A block's port dots and their rows (two; an HDF its row count). */
export interface MiniDots {
  dots: PortDot[]
  rows: number
}

/**
 * One small rack (C2): its blocks at `unitPx` a unit, a 2px network stripe on
 * each, a name only on blocks of 2U or more, and its long free runs faint with
 * their size. Another network's block is grey, never transparent (Phys-9).
 * With `onOpenEquipment` each block is a button (draggable in a plan); without
 * it the rack is a picture inside its own button (the room strip). With `dots`
 * (a node's rack card, Task 13) a block draws its port dots small, as the rack
 * level does: hollow free, filled cabled; none under 6 px high.
 */
export default function MiniRack({
  rack,
  unitPx,
  colors,
  canEdit = false,
  onOpenEquipment,
  onClick,
  dots,
}: {
  rack: RackPreview
  unitPx: number
  colors: ReadonlyMap<string, string>
  canEdit?: boolean
  onOpenEquipment?: (equipmentId: string) => void
  onClick?: () => void
  dots?: ReadonlyMap<string, MiniDots>
}) {
  const place = (unit: number, height: number): CSSProperties => ({
    bottom: PAD + (unit - 1) * unitPx,
    height: height * unitPx - 1,
  })
  // The ports count is the block's description (outside it, so the block's text stays its name).
  const described = (b: RackBlock) =>
    onOpenEquipment && (dots?.get(b.equipmentId)?.dots.length ?? 0) > 0
      ? `mini-dots-${rack.rackId}-${b.equipmentId}`
      : undefined
  const block = (b: RackBlock) => {
    const named = miniShowsName(b, unitPx)
    const own = dots?.get(b.equipmentId)
    const dotRows = own
      ? miniDotRows({
          count: own.dots.length,
          rows: own.rows,
          blockHeight: b.height * unitPx - 1,
          half: b.half,
          byRow: b.kind === 'hdf',
          named,
        })
      : 0
    const dotsId = described(b)
    const props = {
      className: `mini-block${named ? ' named' : ''}${b.onRoute ? ' on-route' : ''}${b.muted ? ' muted' : ''}${b.proposed ? ' proposed' : ''}`,
      'data-equipment-id': b.equipmentId,
      'data-kind': b.kind,
      'data-height': b.height,
      'data-half': b.half,
      'data-muted': b.muted,
      'data-on-route': b.onRoute,
      'data-proposed': b.proposed,
      title: `${b.name} · ${b.half ? '½' : b.height}U · ${unitText(b)}${own && own.dots.length > 0 ? ` · ${dotsLabel(own.dots)}` : ''}${b.proposed ? ' · Proposed' : ''}`,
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
        {own && dotRows > 0 && (
          <span
            className={`port-dots mini${b.kind === 'hdf' ? ' by-row' : ''}`}
            data-testid="mini-dots"
            data-count={own.dots.length}
            aria-hidden="true"
            style={{
              ['--dot-rows' as string]: dotRows,
              ['--dot-cols' as string]: Math.ceil(own.dots.length / dotRows),
            }}
          >
            {own.dots.map((d, i) => (
              <i
                key={i}
                className={d.cabled ? 'on' : undefined}
                style={
                  d.cabled
                    ? {
                        ['--dot' as string]: d.networkId
                          ? colorOf(colors, d.networkId)
                          : UNRESOLVED_COLOR,
                      }
                    : undefined
                }
              />
            ))}
          </span>
        )}
      </>
    )
    return onOpenEquipment ? (
      <button
        type="button"
        key={b.equipmentId}
        {...props}
        aria-label={b.name}
        aria-describedby={dotsId}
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
      {rack.blocks.map((b) => {
        const id = described(b)
        return (
          id && (
            <span key={id} className="sr-only" id={id}>
              {dotsLabel(dots!.get(b.equipmentId)!.dots)}
            </span>
          )
        )
      })}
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
