import { useState } from 'react'
import type { Plan } from '../../shared/types'
import Pieces from '../../shared/ui/Pieces'
import { errorMessage } from '../planning/editing'
import { OPENER } from '../planning/useInlineDialog'
import type { Banner } from './model'
import { REQUEST_OPENER } from './RequestForm'
import { en } from './strings'
import { approval, type OnSaved } from './useApproval'
import './approval.css'

/**
 * Over a draft's changes: "Waiting for approval · requested by Pat to
 * Editors" with the note and, for its owner, Withdraw request; or "Sent back
 * by Eden Editor" with the note.
 */
export default function ApprovalBanner({
  plan,
  banner,
  onSaved,
}: {
  plan: Plan
  banner: Banner
  onSaved: OnSaved
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const withdraw = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await approval.withdraw(plan, onSaved)
      // The banner and its button go: focus moves to Request approval.
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[${OPENER}="${REQUEST_OPENER}"]`)
          ?.focus(),
      )
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className={`approval-banner ${banner.kind}`}
      data-testid="approval-banner"
      data-state={banner.kind}
      aria-live="polite"
    >
      <span className="title">
        <Pieces pieces={banner.title} />
      </span>
      {banner.when && <span className="when">{banner.when}</span>}
      {banner.note && (
        <blockquote className="approval-quote" dir="auto">
          {banner.note}
        </blockquote>
      )}
      {banner.kind === 'waiting' && banner.withdraw && (
        <>
          <div className="actions">
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => void withdraw()}
            >
              {busy ? en.banner.withdrawing : en.banner.withdraw}
            </button>
          </div>
          <span className="hint">{en.banner.editWithdraws}</span>
        </>
      )}
      {banner.kind === 'sent-back' && (
        <span className="hint">{en.banner.fixThen}</span>
      )}
      {error && (
        <span className="approval-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
