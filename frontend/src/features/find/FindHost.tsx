import { useEffect } from 'react'
import type { Lazy } from '../../shared/lazy'
import { typing } from '../frame/typing'
import FindDialog from './FindDialog'
import type { FindItems, FindRow } from './findIndex'
import { findSession, useFindOpen } from './findSession'

/**
 * Mounted once in the Workspace: the keys that open Find (Ctrl K or ⌘K from
 * anywhere, a field included; "/" only when focus is not in a field) and the
 * dialog itself.
 */
export default function FindHost({
  items,
  onOpen,
  onShowOnMap,
}: {
  items: Lazy<FindItems>
  onOpen: (row: FindRow) => void
  onShowOnMap: (equipmentId: string) => void
}) {
  const open = useFindOpen()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const k = event.key
      if ((event.ctrlKey || event.metaKey) && !event.altKey && /^k$/i.test(k)) {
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
  // A Workspace that goes away (Installed/Plan) takes an open dialog with it.
  useEffect(() => () => findSession.done(), [])
  return open ? (
    <FindDialog items={items} onOpen={onOpen} onShowOnMap={onShowOnMap} />
  ) : null
}
