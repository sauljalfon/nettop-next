import { useSyncExternalStore } from 'react'

/**
 * Whether Find anything is open (D57), and where focus goes when Esc closes it.
 * Session-only, outside the Workspace like the other session stores, so the
 * header's box and the keys can open it from anywhere.
 */
let isOpen = false
let returnTo: HTMLElement | null = null
const listeners = new Set<() => void>()
const emit = () => {
  for (const l of listeners) l()
}

export const findSession = {
  isOpen: () => isOpen,
  open() {
    if (isOpen) return
    const el = document.activeElement
    returnTo = el instanceof HTMLElement && el !== document.body ? el : null
    isOpen = true
    emit()
  },
  /** Esc: close and give focus back to where it was. */
  close() {
    if (!isOpen) return
    isOpen = false
    const el = returnTo
    returnTo = null
    emit()
    if (el)
      queueMicrotask(() => {
        if (el.isConnected) el.focus()
      })
  },
  /** A result was opened: close; the page shown takes the attention. */
  done() {
    if (!isOpen) return
    isOpen = false
    returnTo = null
    emit()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
}

export const useFindOpen = () =>
  useSyncExternalStore(findSession.subscribe, findSession.isOpen)

/** The key that opens Find on this machine, as the header's box says it. */
export const findKeyLabel = () =>
  typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
    ? '⌘K'
    : 'Ctrl K'
