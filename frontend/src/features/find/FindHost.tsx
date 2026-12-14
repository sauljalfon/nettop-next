import { useEffect } from 'react'
import type { Lazy } from '../../shared/lazy'
import { typing } from '../frame/typing'
import FindDialog from './FindDialog'
import type { FindItems, FindRow } from './findIndex'
import { findSession, useFindOpen } from './findSession'

/**
 * Ctrl K or ⌘K: the K key by its letter, or by its place on the keyboard
 * (`code`) when that key types no Latin letter, so it also opens Find on a
 * Hebrew layout (where that key is "ל") but leaves Colemak's Ctrl E and
 * Dvorak's Ctrl T alone.
 */
export const isCtrlK = (
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>,
) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  (/^k$/i.test(event.key) ||
    (event.code === 'KeyK' && !/^[a-z]$/i.test(event.key)))

/**
 * Mounted once in App, outside the Workspace, so Find opens at once even on a
 * stale draft's card or while loading: the keys that open it (Ctrl K or ⌘K from
 * anywhere, a field included; "/" only when focus is not in a field) and the
 * dialog itself. The Workspace supplies the items and the open actions when it
 * is mounted; without them the dialog has nothing to search.
 */
export default function FindHost({
  items,
  loading,
  onOpen,
  onShowOnMap,
}: {
  items?: Lazy<FindItems>
  loading?: boolean
  onOpen?: (row: FindRow) => void
  onShowOnMap?: (equipmentId: string) => void
}) {
  const open = useFindOpen()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const k = event.key
      if (isCtrlK(event)) {
        event.preventDefault()
        findSession.open()
      } else if (
        k === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !typing(document.activeElement) &&
        !document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        event.preventDefault()
        findSession.open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // The app going away closes an open dialog.
  useEffect(() => () => findSession.done(), [])
  return open ? (
    <FindDialog
      items={items}
      loading={loading}
      onOpen={(row) => onOpen?.(row)}
      onShowOnMap={(id) => onShowOnMap?.(id)}
    />
  ) : null
}
