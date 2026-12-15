import { useId, useState } from 'react'
import { unitText } from '../../shared/equipment'
import type { Equipment, Rack, Snapshot } from '../../shared/types'
import Field from '../../shared/ui/Field'
import PlacePath from '../../shared/ui/PlacePath'
import LocationPicker from '../patching/LocationPicker'
import type { SiteBranch } from '../patching/patching'
import {
  canTakeHalf,
  freeHalves,
  halfOptionText,
  lowestFreeUnit,
  rackPlace,
} from './placement'
import './planning.css'

/**
 * The placement form: "Move to another rack…" for one equipment in a plan (the equipment page's ⋯
 * menu): where it is now, Site › Node › Rack, and a unit, which follows the chosen rack's lowest
 * free unit until it is typed; with Half width on (a 1U device that is not an HDF) a To list of
 * the rack's free halves instead. The same move_equipment command a drag sends.
 */
export default function PlacementEditor({
  snapshot,
  equipment,
  tree,
  racks,
  pending,
  onMove,
  onClose,
}: {
  snapshot: Pick<Snapshot, 'equipment' | 'racks'>
  equipment: Equipment
  tree: readonly SiteBranch[]
  /** For the chosen rack's height, the unit's maximum. */
  racks: readonly Rack[]
  pending: boolean
  /** `half` null: the whole unit. */
  onMove: (rackId: string, unit: number, half: 'left' | 'right' | null) => void
  onClose: () => void
}) {
  const canHalf = canTakeHalf(equipment)
  const reasonId = useId()
  const [rackId, setRackId] = useState(equipment.rackId)
  const [typed, setTyped] = useState<number>()
  const [halved, setHalved] = useState(canHalf && !!equipment.half)
  const [picked, setPicked] = useState<string>()
  const unit = typed ?? lowestFreeUnit(snapshot, rackId, equipment.id)
  const halves = halved ? freeHalves(snapshot, rackId, equipment.id) : []
  const keyOf = (h: { unit: number; half: string }) => `${h.unit}:${h.half}`
  const to = halves.find((h) => keyOf(h) === picked) ?? halves[0]
  const canMove = !pending && !!rackId && (!halved || !!to)
  return (
    <form
      className="placement-editor move-equipment form-page"
      data-testid="move-equipment"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canMove) return
        if (halved) onMove(rackId, to!.unit, to!.half)
        else onMove(rackId, unit, null)
        onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <p className="section-label">Move to another rack</p>
      <p className="placement-now" data-testid="move-now">
        Now: <PlacePath parts={rackPlace(tree, equipment.rackId)} /> ·{' '}
        {unitText(equipment)}. It keeps its cables.
      </p>
      <LocationPicker
        level="rack"
        label="Move to"
        tree={tree}
        rackId={rackId}
        disabled={pending}
        onChange={(id) => {
          setRackId(id)
          setTyped(undefined)
          setPicked(undefined)
        }}
      />
      <div className="placement-half">
        <button
          type="button"
          className="btn"
          aria-pressed={halved}
          aria-describedby={reasonId}
          disabled={pending || !canHalf}
          onClick={() => {
            setHalved((h) => !h)
            setPicked(undefined)
          }}
        >
          Half width
        </button>
        <span className="hint" id={reasonId}>
          {!canHalf
            ? 'Only a 1U device that is not an HDF can take a half.'
            : halved
              ? 'Only free halves are listed.'
              : 'Full width: only free units are listed.'}
        </span>
      </div>
      <div className="field-grid">
        {halved ? (
          <Field
            label="To"
            error={
              halves.length === 0 ? 'No free half in this rack' : undefined
            }
          >
            {(id) => (
              <select
                id={id}
                value={to ? keyOf(to) : ''}
                disabled={pending || halves.length === 0}
                onChange={(e) => setPicked(e.target.value)}
              >
                {halves.map((h) => (
                  <option key={keyOf(h)} value={keyOf(h)}>
                    {halfOptionText(h)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <Field label="Unit">
            {(id) => (
              <input
                id={id}
                className="field-num"
                type="number"
                min={1}
                max={racks.find((r) => r.id === rackId)?.units ?? 100}
                required
                value={unit}
                disabled={pending}
                onChange={(e) => setTyped(Number(e.target.value))}
              />
            )}
          </Field>
        )}
      </div>
      <div className="placement-actions">
        <button className="btn primary" disabled={!canMove}>
          Move
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  )
}
