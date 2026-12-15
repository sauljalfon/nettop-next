import { useState, type ReactNode } from 'react'
import type { Plan } from '../../shared/types'
import { REVIEW_OPENER } from '../planning/reviewFocus'
import type { Foot } from './model'
import RequestForm, { REQUEST_OPENER } from './RequestForm'
import { en } from './strings'
import type { OnSaved } from './useApproval'
import './approval.css'
import WhyLine from '../account/WhyLine'

/** A reason a control is off, with the lock: the one `account/WhyLine` (T6 review M6). */
export function Why({ children }: { children: string }) {
  return <WhyLine why={children} />
}

/**
 * The pinned foot of Changes in a draft (4c R9's `.dock-foot`, M7's words):
 * Request approval (again), Record as installed… (one's own, or a draft from
 * before accounts), Review and Send back… (a requested draft, for an Editor),
 * or why none applies. `extra` is Delete draft's icon, kept at the end.
 */
export default function ApprovalFoot({
  plan,
  foot,
  changes,
  onReview,
  onSaved,
  extra,
}: {
  plan: Plan
  foot: Foot
  /** The draft's change lines: none, nothing to review. */
  changes: number
  onReview: (sendBack?: boolean) => void
  onSaved: OnSaved
  extra?: ReactNode
}) {
  const [requesting, setRequesting] = useState(false)
  if (requesting && (foot.kind === 'request' || foot.kind === 'request-again'))
    return (
      <div className="dock-foot changes-foot" data-testid="changes-foot">
        <RequestForm
          plan={plan}
          onClose={() => setRequesting(false)}
          onSaved={onSaved}
        />
      </div>
    )
  return (
    <div
      className="dock-foot changes-foot approval-foot"
      data-testid="changes-foot"
      data-foot={foot.kind}
    >
      <div className="actions">
        {(foot.kind === 'request' || foot.kind === 'request-again') && (
          <button
            type="button"
            className="btn primary"
            data-opener={REQUEST_OPENER}
            disabled={foot.disabled || changes === 0}
            onClick={() => setRequesting(true)}
          >
            {foot.kind === 'request-again'
              ? en.foot.requestAgain
              : en.foot.request}
          </button>
        )}
        {foot.kind === 'review-and-record' && (
          <button
            type="button"
            className="btn primary record-open"
            data-opener={REVIEW_OPENER}
            disabled={changes === 0}
            onClick={() => onReview()}
          >
            {en.foot.record}
          </button>
        )}
        {foot.kind === 'review' && (
          <>
            <button
              type="button"
              className="btn primary record-open"
              data-opener={REVIEW_OPENER}
              onClick={() => onReview()}
            >
              {en.foot.review}
            </button>
            {foot.sendBack && (
              <button
                type="button"
                className="btn"
                onClick={() => onReview(true)}
              >
                {en.foot.sendBack}
              </button>
            )}
          </>
        )}
        {extra}
      </div>
      {(foot.kind === 'request' || foot.kind === 'request-again') &&
        (foot.why ? (
          <Why>{foot.why}</Why>
        ) : (
          <span className="hint">{en.foot.requestHint}</span>
        ))}
      {(foot.kind === 'not-yours' || foot.kind === 'locked') && foot.why && (
        <Why>{foot.why}</Why>
      )}
    </div>
  )
}
