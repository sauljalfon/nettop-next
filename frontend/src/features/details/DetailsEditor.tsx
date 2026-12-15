import { useId, useState } from 'react'
import type { DirectFix } from '../../shared/types'
import { EditError } from '../planning/ConfirmShell'
import { useAsyncAction } from '../planning/useAsyncAction'
import { useInlineDialog } from '../planning/useInlineDialog'
import DiscardConfirm from '../planning/DiscardConfirm'
import Name from '../../shared/ui/Name'
import '../planning/editing.css'
import './details.css'
import {
  changedFix,
  hasChanges,
  missingRequired,
  optionsFor,
  type FieldSpec,
  type Values,
} from './model'
import { piecesText, type TextPiece } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'

/** A value as read: a select's value in words, user text as a name. */
function shown(f: FieldSpec, value: string) {
  if (!value) return ''
  if (f.optionLabel) return f.optionLabel(value)
  return f.name ? <Name text={value} /> : value
}

/** Read-only details: every field, "—" when not set. */
export function DetailList({
  fields,
  values,
}: {
  fields: readonly FieldSpec[]
  values: Values
}) {
  return (
    <dl className="detail-list details-values">
      {fields.map((f) => (
        <div key={f.key}>
          <dt>{f.label}</dt>
          <dd
            className={
              [f.mono && 'mono', !values[f.key] && 'empty']
                .filter(Boolean)
                .join(' ') || undefined
            }
          >
            {shown(f, values[f.key] ?? '') || '—'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The one inline form for details: a direct fix (with the optional note) or a
 * plan save. It sends only what changed; an unchanged form just closes. The
 * server's refusal stays in the form, in its words. Escape closes it and
 * focus returns to the button that opened it (answer 19).
 */
export default function DetailsEditor({
  title,
  fields,
  before,
  withNote,
  hint,
  saveLabel,
  openerKey,
  onSave,
  onClose,
  page,
}: {
  title: readonly TextPiece[]
  /** The fields, or the fields for the values as typed (a rack item's What it is follows its Type). */
  fields: readonly FieldSpec[] | ((values: Values) => readonly FieldSpec[])
  before: Values
  withNote: boolean
  hint: string
  saveLabel: string
  openerKey: string
  onSave: (fix: DirectFix) => Promise<void>
  onClose: () => void
  /** On a page (Edit details): a form page of --form-w (D66 E). Its fields keep details.css's
   *  container-query grid, the field grid's two columns from 320 px with the wide fields spanning. */
  page?: boolean
}) {
  const id = useId()
  const [values, setValues] = useState<Values>(before)
  const [note, setNote] = useState('')
  const action = useAsyncAction()
  const [asking, setAsking] = useState(false)
  const shownFields = typeof fields === 'function' ? fields(values) : fields
  const fix = changedFix(shownFields, before, values, withNote ? note : '')
  // A changed field (or a typed note) is typing worth keeping: ask before it goes.
  const dirty = hasChanges(fix) || note.trim() !== ''
  const leave = () => (dirty ? setAsking(true) : onClose())
  const dialog = useInlineDialog<HTMLFormElement>(leave, openerKey)
  return (
    <form
      {...dialog}
      className={`inline-form details-form${page ? ' form-page' : ''}`}
      aria-label={piecesText(title)}
      data-testid="details-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!hasChanges(fix)) {
          onClose()
          return
        }
        // The server would refuse a blank required field: say so before sending.
        const missing = missingRequired(shownFields, values)
        if (missing) {
          action.fail(missing)
          return
        }
        void action
          .run(async () => {
            await onSave(fix)
            return true
          })
          .then((saved) => {
            if (saved) onClose()
            // Save was disabled while pending, which dropped the focus: take it
            // back so Escape still reaches the form.
            else dialog.ref.current?.focus()
          })
      }}
    >
      <div className="form-head">
        <strong className="form-title">
          <Pieces pieces={title} />
        </strong>
      </div>
      <div className="details-fields">
        {shownFields.map((f) => {
          const fieldId = `${id}-${f.key}`
          const value = values[f.key] ?? ''
          const set = (v: string) => {
            setValues((old) => ({ ...old, [f.key]: v }))
            action.clear()
          }
          return (
            <div
              key={f.key}
              className={`field${
                f.key === 'name' || f.kind === 'textarea' ? ' details-wide' : ''
              }`}
            >
              <label htmlFor={fieldId}>{f.label}</label>
              {f.kind === 'select' ? (
                <select
                  id={fieldId}
                  value={value}
                  onChange={(e) => set(e.target.value)}
                >
                  {optionsFor(f, value).map((o) => (
                    <option key={o} value={o}>
                      {(o && f.optionLabel?.(o)) || o || '—'}
                    </option>
                  ))}
                </select>
              ) : f.kind === 'textarea' ? (
                <textarea
                  id={fieldId}
                  value={value}
                  rows={2}
                  onChange={(e) => set(e.target.value)}
                />
              ) : (
                <input
                  id={fieldId}
                  type="text"
                  className={f.mono ? 'mono' : undefined}
                  value={value}
                  maxLength={f.maxLength}
                  list={f.suggestions ? `${fieldId}-list` : undefined}
                  autoComplete={f.suggestions ? 'off' : undefined}
                  onChange={(e) => set(e.target.value)}
                />
              )}
              {f.suggestions && (
                <datalist id={`${fieldId}-list`}>
                  {f.suggestions.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              )}
            </div>
          )
        })}
      </div>
      {withNote && (
        <div className="field">
          <label htmlFor={`${id}-note`}>Why (optional, kept in history)</label>
          <input
            id={`${id}-note`}
            type="text"
            value={note}
            maxLength={500}
            placeholder="e.g. Asset audit"
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      )}
      <span className="hint">{hint}</span>
      <EditError message={action.error} />
      <div className="form-actions">
        <button className="btn primary" type="submit" disabled={action.pending}>
          {saveLabel}
        </button>
        <button
          className="btn"
          type="button"
          data-opener="details-cancel"
          onClick={leave}
        >
          Cancel
        </button>
      </div>
      {asking && (
        <DiscardConfirm
          question={[{ text: 'Discard the changes?' }]}
          openerKey="details-cancel"
          onDiscard={onClose}
          onKeep={() => setAsking(false)}
        />
      )}
    </form>
  )
}
