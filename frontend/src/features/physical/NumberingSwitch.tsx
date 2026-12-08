import {
  flipFace,
  numberingFor,
  useNumberingOf,
  type HdfNumbering,
} from './hdfNumbering'

const CHOICES: readonly [HdfNumbering, string][] = [
  ['pairs', 'Pairs'],
  ['pigtails', 'Pigtails'],
]

/**
 * Pairs | Pigtails for the faces shown (one face; on the patching bar, both): a
 * flip belongs to those faces only and lasts this visit. Settings holds the default.
 */
export default function NumberingSwitch({
  equipmentIds,
}: {
  equipmentIds: readonly string[]
}) {
  useNumberingOf()
  const ids = equipmentIds.filter(Boolean)
  const pressed = (n: HdfNumbering) =>
    ids.length > 0 && ids.every((id) => numberingFor(id) === n)
  return (
    <div className="seg numbering-switch" role="group" aria-label="Numbers">
      {CHOICES.map(([n, label]) => (
        <button
          key={n}
          type="button"
          aria-pressed={pressed(n)}
          className={pressed(n) ? 'active' : ''}
          onClick={() => ids.forEach((id) => flipFace(id, n))}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
