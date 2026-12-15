import type { TextPiece } from '../../shared/textPieces'
import Icon from '../../shared/ui/Icon'
import Pieces from '../../shared/ui/Pieces'

/** A cable made in this visit, as Made here lists it. */
export interface MadeRow {
  /** The plan change's link id (Undo's key). */
  key: string
  from: string
  to: string
  label?: string
  /** Its two jacks, lit while the row is pointed at. */
  ends: readonly string[]
}

/** A Range pair not yet connected: a dashed preview row. */
export interface PreviewRow {
  key: string
  /** The pair's number, as its two jacks' badges show it. */
  n: number
  from: string
  to: string
  ends: readonly string[]
  /** Why the pair cannot be made, in names; absent when it can. */
  problem?: TextPiece[]
}

/**
 * Made here (D66 R1): the cables of this visit, newest first, in a table under
 * the faces; in Range the pairs come first as dashed preview rows. Pointing at
 * (or focusing into) a row lights its two jacks; each made row has its own Undo.
 */
export default function MadeHere({
  made,
  previews,
  range,
  canUndo,
  onUndo,
  onPoint,
}: {
  /** Oldest first, as made. */
  made: readonly MadeRow[]
  previews: readonly PreviewRow[]
  range: boolean
  canUndo: boolean
  onUndo: (key: string) => void
  onPoint: (ends: readonly string[] | undefined) => void
}) {
  const point = (ends: readonly string[]) => ({
    onMouseEnter: () => onPoint(ends),
    onMouseLeave: () => onPoint(undefined),
    onFocus: () => onPoint(ends),
    onBlur: () => onPoint(undefined),
  })
  return (
    <section
      className="patching-made tbl-box"
      aria-label="Made here"
      data-testid="patching-made"
    >
      <header className="patching-made-head">
        <h3>Made here ({made.length})</h3>
        <p>
          {range &&
            'Dashed rows are a preview: nothing is saved until Connect. '}
          Saved to the plan at once; each is also in Changes. Point at a row to
          see its two jacks.
        </p>
      </header>
      <table className="tbl">
        <colgroup>
          <col className="col-port" />
          <col className="col-arrow" />
          <col className="col-port" />
          <col />
          <col className="col-undo" />
        </colgroup>
        <thead>
          <tr>
            <th>From port</th>
            <th aria-label="to" />
            <th>To position</th>
            <th>Cable label</th>
            <th aria-label="Undo" />
          </tr>
        </thead>
        {previews.length > 0 && (
          <tbody data-testid="range-pairs">
            {previews.map((p) => (
              <tr
                key={p.key}
                className="preview"
                data-row={p.key}
                data-blocked={!!p.problem}
                {...point(p.ends)}
              >
                <td>
                  <span className="pair-n">{p.n}. </span>
                  {p.from}
                </td>
                <td className="arrow">⇢</td>
                <td>{p.to}</td>
                <td className="mono" />
                <td className={p.problem ? 'problem' : undefined}>
                  {p.problem ? <Pieces pieces={p.problem} /> : 'preview'}
                </td>
              </tr>
            ))}
          </tbody>
        )}
        <tbody>
          {made
            .slice()
            .reverse()
            .map((m) => (
              <tr
                key={m.key}
                className="made"
                data-row={m.key}
                {...point(m.ends)}
              >
                <td>
                  <b>{m.from}</b>
                </td>
                <td className="arrow">→</td>
                <td>
                  <b>{m.to}</b>
                </td>
                <td className="mono">{m.label}</td>
                <td>
                  <button
                    type="button"
                    className="btn quiet sm"
                    data-undo={m.key}
                    aria-label={`Undo ${m.from} → ${m.to}`}
                    disabled={!canUndo}
                    onClick={() => onUndo(m.key)}
                  >
                    <Icon name="undo" />
                    Undo
                  </button>
                </td>
              </tr>
            ))}
          {made.length === 0 && previews.length === 0 && (
            <tr>
              <td colSpan={5} className="empty">
                Nothing yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
