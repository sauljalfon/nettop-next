import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import Name from '../../shared/ui/Name'
import type { RackPreview } from './explorerModel'
import MiniRack from './MiniRack'
import {
  roomStrip,
  showsStrip,
  stripFocus,
  stripKeyTarget,
  stripUnitPx,
  type StripMode,
} from './roomStripModel'

/**
 * The node's racks in a row above the rack (Q5, Phys-14): each a mini rack
 * with its name, in name order, the current one marked and kept in view; a
 * draft-only rack dashed, a rack on the route marked. A click, Enter or Space
 * opens that rack. One Tab stop: ← → Home End move inside the row (roving,
 * like the rail). Not drawn for a node of one rack. While a unit is chosen
 * (`mode` 'names', the owner, 2026-12-14) it is the racks' names with the same
 * marks on the page heading's line, scrolling sideways inside its own box, so
 * the face and the path card keep the room (D50, D61 Q1). The order is a drawing
 * aid, never data. Memoised: a jack chosen beside the rack redraws nothing here.
 */
function RoomStrip({
  nodeName,
  previews,
  rackId,
  colors,
  proposedIds,
  onOpen,
  mode = 'racks',
}: {
  nodeName: string
  previews: readonly RackPreview[]
  rackId: string
  colors: ReadonlyMap<string, string>
  /** Racks that are only in this plan. */
  proposedIds: ReadonlySet<string>
  onOpen: (rackId: string) => void
  /** Mini racks above the rack, or names on the page heading's line while a unit is chosen (the owner, 2026-12-14). */
  mode?: StripMode
}) {
  const { racks, current } = useMemo(
    () => roomStrip(previews, rackId),
    [previews, rackId],
  )
  const ids = useId()
  const row = useRef<HTMLDivElement>(null)
  // The Tab stop: the rack last focused, else the current one.
  const [focused, setFocused] = useState<string>()
  const last = racks.findIndex((r) => r.rackId === focused)
  const stop = last >= 0 ? last : Math.max(0, current)
  // The current rack in view: the row scrolls sideways, the page never moves.
  useLayoutEffect(() => {
    const el = row.current
    const at = el?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!el || !at) return
    // `.room-row` is positioned, so it is the button's offset parent.
    const left = at.offsetLeft
    if (left < el.scrollLeft) el.scrollLeft = left
    else if (left + at.offsetWidth > el.scrollLeft + el.clientWidth)
      el.scrollLeft = left + at.offsetWidth - el.clientWidth
  }, [current, racks.length, mode])
  // The strip changes mount when a unit is chosen or cleared (the heading's
  // names, RackLevel's mini racks): Enter on a name or Esc there leaves the
  // focus on nothing, so the new mount takes it onto its current rack.
  useLayoutEffect(() => {
    const active = document.activeElement
    if (stripFocus.take() && (!active || active === document.body))
      row.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    return () => {
      const hadFocus = !!row.current?.contains(document.activeElement)
      stripFocus.leave(hadFocus)
      if (hadFocus) setTimeout(stripFocus.expire, 0)
    }
  }, [])
  if (!showsStrip(racks)) return null
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [
      ...(row.current?.querySelectorAll<HTMLButtonElement>('.room-rack') ?? []),
    ]
    const to = stripKeyTarget(
      event.key,
      buttons.indexOf(document.activeElement as HTMLButtonElement),
      buttons.length,
    )
    if (to === undefined) return
    event.preventDefault()
    buttons[to]?.focus()
  }
  return (
    <nav
      className={`room-strip${mode === 'names' ? ' slim' : ''}`}
      data-mode={mode}
      aria-label={`Racks in ${nodeName}`}
      data-testid="room-strip"
      data-racks={racks.map((r) => r.rackId).join(' ')}
    >
      <div className="room-row" ref={row} onKeyDown={onKeyDown}>
        {racks.map((rack, i) => {
          const proposed = proposedIds.has(rack.rackId)
          const marks = [
            ...(proposed ? ['Proposed'] : []),
            ...(rack.onRoute ? ['On route'] : []),
          ]
          return (
            <button
              type="button"
              key={rack.rackId}
              className={`room-rack${proposed ? ' proposed' : ''}`}
              data-rack-id={rack.rackId}
              data-proposed={proposed}
              data-on-route={rack.onRoute}
              aria-label={`Open ${rack.name}`}
              aria-current={i === current ? 'page' : undefined}
              aria-describedby={
                marks.length ? `${ids}-${rack.rackId}` : undefined
              }
              tabIndex={i === stop ? 0 : -1}
              onFocus={() => setFocused(rack.rackId)}
              onClick={() => {
                if (i !== current) onOpen(rack.rackId)
              }}
            >
              <span className="room-rack-name">
                <Name text={rack.name} className="name-cut" />
              </span>
              {mode === 'racks' && (
                <MiniRack
                  rack={rack}
                  unitPx={stripUnitPx(rack.units)}
                  colors={colors}
                />
              )}
              {marks.length > 0 && (
                <span className="room-rack-marks" id={`${ids}-${rack.rackId}`}>
                  {rack.onRoute && (
                    <span className="room-rack-route">On route</span>
                  )}
                  {proposed && <span>Proposed</span>}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export default memo(RoomStrip)
