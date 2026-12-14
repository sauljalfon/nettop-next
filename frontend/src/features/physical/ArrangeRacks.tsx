import { useEffect, useRef } from 'react'
import { EditError } from '../planning/ConfirmShell'
import Pieces from '../../shared/ui/Pieces'
import { WORDS, movedText } from './arrangeModel'
import type { Arrange } from './useArrange'

/** The id of the hint every name bar is described by while arranging. */
export const BAR_HINT_ID = 'arrange-bar-hint'
/** The `data-opener` of the node level's Back: the discard question returns focus to it. */
export const NODE_BACK = 'node:back'

/** The demo's mark: four places, one of them dashed. */
const ArrangeIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className="arrange-icon">
    <rect x="2" y="2" width="5" height="5" rx="1" />
    <rect x="9" y="2" width="5" height="5" rx="1" />
    <rect x="2" y="9" width="5" height="5" rx="1" />
    <rect x="9" y="9" width="5" height="5" rx="1" strokeDasharray="2 1.5" />
  </svg>
)

/** "Arrange racks": the quiet button in the node's heading (no fill, muted text, a border only on hover or focus). */
export function ArrangeEntry({
  onClick,
  off,
}: {
  onClick: () => void
  /** Why it is off (the saved places are not read yet): focusable, it says so. */
  off?: string
}) {
  return (
    <button
      type="button"
      className="btn quiet arrange-entry"
      data-arrange-entry
      aria-disabled={off !== undefined || undefined}
      title={off}
      onClick={() => {
        if (off === undefined) onClick()
      }}
    >
      <ArrangeIcon />
      {WORDS.entry}
    </button>
  )
}

/**
 * The heading's calm bar while arranging: what to do, how many racks moved,
 * Cancel and Done; under it the server's refusal of a save, or the question
 * a leave with unsaved moves asks.
 */
export function ArrangeBar({ arrange }: { arrange: Arrange }) {
  return (
    <>
      <div
        className="arrange-bar"
        role="region"
        aria-label={WORDS.barLead}
        data-testid="arrange-bar"
      >
        <span className="arrange-bar-text">
          <ArrangeIcon />
          <span>
            <b>{WORDS.barLead}</b>
            {WORDS.barRest}
          </span>
        </span>
        <span className="arrange-bar-count" data-testid="arrange-moved">
          {movedText(arrange.moved)}
        </span>
        <span className="arrange-bar-actions">
          <button
            type="button"
            className="btn"
            disabled={arrange.saving}
            onClick={arrange.cancel}
          >
            {WORDS.cancel}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={arrange.saving}
            onClick={arrange.done}
          >
            {WORDS.done}
          </button>
        </span>
      </div>
      <EditError message={arrange.error} />
      {arrange.leaving && <DiscardArrangement arrange={arrange} />}
    </>
  )
}

/** The polite announcements and the name bars' hint; on the node level always, so Done's words are heard after the bar goes. */
export function ArrangeLive({ arrange }: { arrange: Arrange }) {
  return (
    <>
      <p id={BAR_HINT_ID} className="sr-only">
        {WORDS.hint}
      </p>
      <div className="sr-only" aria-live="polite" data-testid="arrange-live">
        {arrange.live && <Pieces pieces={arrange.live} />}
      </div>
    </>
  )
}

/**
 * "Discard the new arrangement?" (the approved demo): a modal dialog over a
 * dimmed, inert page. Keep arranging (or Esc) closes it and focus returns to
 * Back; Discard drops the moves and goes where the person asked.
 */
function DiscardArrangement({ arrange }: { arrange: Arrange }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  const keep = () => {
    arrange.keep()
    queueMicrotask(() =>
      document
        .querySelector<HTMLElement>(`[data-opener="${NODE_BACK}"]`)
        ?.focus(),
    )
  }
  return (
    <dialog
      ref={dialog}
      className="arrange-discard"
      aria-labelledby="arrange-discard-title"
      aria-describedby="arrange-discard-text"
      data-testid="arrange-discard"
      onCancel={(e) => {
        // Esc: the same as Keep arranging.
        e.preventDefault()
        keep()
      }}
    >
      <h2 id="arrange-discard-title">{WORDS.discardQuestion}</h2>
      <p id="arrange-discard-text">{WORDS.discardNote}</p>
      <div className="arrange-discard-actions">
        <button type="button" className="btn" onClick={keep}>
          {WORDS.keep}
        </button>
        <button type="button" className="btn primary" onClick={arrange.discard}>
          {WORDS.discard}
        </button>
      </div>
    </dialog>
  )
}
