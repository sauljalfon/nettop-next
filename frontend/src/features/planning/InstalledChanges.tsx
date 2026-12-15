import { useState, type FormEvent } from 'react'
import NewDraftButton from './NewDraftButton'
import { useWhyNot } from '../account/session'
import { createPlan } from '../../shared/api'
import type { Plan, Snapshot } from '../../shared/types'
import { plural } from '../physical/text'
import { changeCount } from './changeCount'
import { draftsOf, isStale, recordedLine, recordedOf } from './changes'
import { errorMessage } from './editing'
import { planSummary, groupLines } from './summary'
import './changes.css'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import type { TextPiece } from '../../shared/textPieces'
import Chip from '../../shared/ui/Chip'
import Field from '../../shared/ui/Field'
import DeleteDraft from './DeleteDraft'
import RecordedCard from '../approval/RecordedCard'
import { useInlineDialog } from './useInlineDialog'
import { useNewDraftAsk } from '../approval/newDraftAsk'

/**
 * The Changes drawer on Installed: the drafts (current, or "Installed
 * changed"), a New draft form, and the recorded plans, read-only, each with its
 * date, who, why and an expandable list of what it changed. 4c (R9): one 40 px
 * row a draft (name, count, Installed changed, Open, ⋯ with Delete draft…) and
 * one a recorded plan (its changes behind a disclosure).
 */
export default function InstalledChanges({
  plans,
  installed,
  onOpenPlan,
  onCreated,
  onDeleted,
}: {
  plans: readonly Plan[]
  installed: Snapshot
  onOpenPlan: (id: string) => void
  onCreated: (plan: Plan) => Promise<void>
  onDeleted: (plan: Plan) => Promise<void>
}) {
  const drafts = draftsOf(plans)
  const recorded = recordedOf([...plans])
  const [creating, setCreating] = useState(false)
  // The Plan menu's New draft… (M7); never for a role that cannot plan (M7 T6).
  const newWhy = useWhyNot('plan')
  useNewDraftAsk(() => {
    if (!newWhy) setCreating(true)
  })
  const [open, setOpen] = useState<string>()
  return (
    <div className="changes" data-testid="installed-changes">
      <RecordedCard />
      <span className="section-label">Drafts</span>
      {drafts.length === 0 && <span className="hint">No drafts.</span>}
      {drafts.map((p) => {
        const stale = isStale(p, installed.revision)
        return (
          <div
            key={p.id}
            className="plan-row"
            data-testid="draft-row"
            data-plan-id={p.id}
            data-stale={stale}
          >
            <div className="row-line">
              <b className="row-name">
                <Name text={p.name} />
              </b>
              <span className="row-count">
                {plural(changeCount(p), 'change')}
              </span>
              {stale && (
                <Chip kind="state" className="behind">
                  Installed changed
                </Chip>
              )}
              <button
                type="button"
                className="btn sm"
                aria-label={`Open ${p.name} in Plan`}
                onClick={() => onOpenPlan(p.id)}
              >
                Open
              </button>
              <DeleteDraft plan={p} onDeleted={onDeleted} as="menu" />
            </div>
          </div>
        )
      })}
      {creating ? (
        <NewDraftForm
          installedRevision={installed.revision}
          onClose={() => setCreating(false)}
          onCreated={onCreated}
        />
      ) : (
        <NewDraftButton
          style={{ justifySelf: 'start' }}
          onClick={() => setCreating(true)}
        />
      )}
      <span className="section-label">Recorded plans · read-only</span>
      {recorded.length === 0 && (
        <span className="hint">Nothing recorded yet.</span>
      )}
      {recorded.map((p) => {
        // From the plan and its labels: what it removed is no longer in Installed.
        const lines = groupLines(planSummary(p, installed)).flatMap((g) =>
          g.lines.map((l): TextPiece[] => [
            { text: `${g.group} · ` },
            ...l.pieces,
          ]),
        )
        return (
          <div
            key={p.id}
            className="plan-row"
            data-testid="recorded-row"
            data-plan-id={p.id}
          >
            <div className="row-line">
              <b className="row-name">
                <Name text={p.name} />
              </b>
              <span className="row-count cut" data-testid="recorded-line">
                <Pieces pieces={recordedLine(p)} />
              </span>
              <button
                type="button"
                className="btn quiet sm"
                aria-expanded={open === p.id}
                onClick={() => setOpen(open === p.id ? undefined : p.id)}
              >
                {open === p.id ? 'Hide' : 'Show'}{' '}
                {plural(lines.length, 'change')}
              </button>
            </div>
            {open === p.id && (
              <ul className="recorded-changes" data-testid="recorded-changes">
                {lines.map((l, i) => (
                  <li key={i}>
                    <Pieces pieces={l} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The New draft form: Escape or Cancel closes it and focus returns to New draft. */
function NewDraftForm({
  installedRevision,
  onClose,
  onCreated,
}: {
  installedRevision: string
  onClose: () => void
  onCreated: (plan: Plan) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useInlineDialog<HTMLFormElement>(onClose, 'draft:new')
  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return setError('Enter a name.')
    setBusy(true)
    setError('')
    try {
      const plan = await createPlan(name.trim(), installedRevision)
      onClose()
      await onCreated(plan)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      {...dialog}
      className="inline-form"
      onSubmit={create}
      noValidate
      aria-label="New draft"
    >
      <Field label="Draft name" error={error}>
        {(id) => (
          <input
            id={id}
            type="text"
            value={name}
            maxLength={100}
            placeholder="e.g. Building B fit-out"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <div className="form-actions">
        <button className="btn primary" disabled={busy}>
          Create draft
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  )
}
