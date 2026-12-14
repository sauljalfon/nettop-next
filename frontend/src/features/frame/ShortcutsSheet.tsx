import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { findKeyLabel } from '../find/findSession'
import { typing } from './typing'
import './shortcuts.css'

/** The keys that really exist, the one source of the list the "?" key opens. */
export const SHORTCUTS: readonly { keys: string; what: string }[] = [
  { keys: 'Ctrl K or ⌘K', what: 'Find anything, from anywhere' },
  { keys: '/', what: 'Find anything, when focus is not in a field' },
  { keys: '?', what: 'This list, when focus is not in a field' },
  { keys: 'Esc', what: 'Closes the dock, a menu, a dialog or Find' },
  { keys: '↑ ↓ Home End', what: 'Move along the rail' },
  { keys: 'Arrow keys', what: 'On a faceplate, move between jacks' },
  {
    keys: 'Enter',
    what: 'In patching, connects; in Find, opens the result; on the chosen rack unit, opens its page',
  },
  { keys: 'Alt+Enter', what: 'In Find, shows a switch on the map' },
  { keys: '← →', what: 'Change the choice in Settings' },
]

/**
 * The shortcuts list (D57): "?" outside a field opens it, Esc closes it and
 * focus returns to where it was. Mounted once in App.
 */
export default function ShortcutsSheet({
  disabled = false,
}: {
  /** While a node's racks are arranged (C2) "?" opens nothing. */
  disabled?: boolean
} = {}) {
  const [open, setOpen] = useState(false)
  const off = useRef(disabled)
  off.current = disabled
  const returnTo = useRef<HTMLElement | null>(null)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        off.current ||
        event.key !== '?' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        typing(document.activeElement) ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return
      event.preventDefault()
      const el = document.activeElement
      returnTo.current =
        el instanceof HTMLElement && el !== document.body ? el : null
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (open) close.current?.focus()
  }, [open])

  if (!open) return null
  const shut = () => {
    setOpen(false)
    const el = returnTo.current
    returnTo.current = null
    queueMicrotask(() => {
      if (el?.isConnected) el.focus()
    })
  }
  return createPortal(
    <div
      className="shortcuts-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) shut()
      }}
    >
      <div
        className="shortcuts-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            shut()
          } else if (e.key === 'Tab') {
            e.preventDefault() // one stop: the close button
            close.current?.focus()
          }
        }}
      >
        <h2>Keyboard shortcuts</h2>
        <dl>
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="shortcuts-row">
              <dt>
                <kbd>{s.keys === 'Ctrl K or ⌘K' ? findKeyLabel() : s.keys}</kbd>
              </dt>
              <dd>{s.what}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn" ref={close} onClick={shut}>
          Close
        </button>
      </div>
    </div>,
    document.body,
  )
}
