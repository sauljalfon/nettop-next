import { useEffect, useSyncExternalStore } from 'react'

/**
 * The Plan menu's New draft… (decision 13): it opens Changes and asks the New
 * draft form there to open. The ask waits until a form takes it (the drawer
 * may mount after the ask), and is taken once.
 */
export function createNewDraftAsk() {
  let version = 0
  let pending = false
  const listeners = new Set<() => void>()
  return {
    get: () => version,
    ask() {
      pending = true
      version += 1
      listeners.forEach((l) => l())
    },
    /** True once per ask. */
    take(): boolean {
      const was = pending
      pending = false
      return was
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const newDraftAsk = createNewDraftAsk()

/** Opens a New draft form when the Plan menu asks (now or before it mounted). */
export function useNewDraftAsk(open: () => void) {
  const version = useSyncExternalStore(
    newDraftAsk.subscribe,
    newDraftAsk.get,
    newDraftAsk.get,
  )
  useEffect(() => {
    if (newDraftAsk.take()) open()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
}
