import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useInlineDialog } from '../planning/useInlineDialog'

/**
 * A modal dialog over a scrim on `document.body` (Change password…, and the
 * Users page's dialogs): focus goes in, Tab stays in, Escape asks `onCancel`,
 * and focus returns to the `data-opener={openerKey}` element when it closes.
 */
export default function Modal({
  labelledBy,
  testId,
  openerKey,
  onCancel,
  children,
}: {
  /** The id of the dialog's heading. */
  labelledBy: string
  testId: string
  openerKey: string
  onCancel: () => void
  children: ReactNode
}) {
  const dialog = useInlineDialog<HTMLDivElement>(onCancel, openerKey)
  const trap = (event: KeyboardEvent<HTMLDivElement>) => {
    dialog.onKeyDown(event)
    if (event.key !== 'Tab') return
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([hidden]), select:not([disabled]), button:not([disabled])',
      ),
    ]
    if (all.length === 0) return
    const first = all[0]!
    const last = all[all.length - 1]!
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  // On document.body, so the scrim covers the whole frame (the status line too).
  return createPortal(
    <div className="account-scrim">
      <div
        {...dialog}
        onKeyDown={trap}
        className="account-dialog drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-testid={testId}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
