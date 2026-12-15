import type { TextPiece } from '../../shared/textPieces'

/** One saved message of the status line (D57): names stay pieces, never one string. */
export interface StatusEntry {
  pieces: readonly TextPiece[]
  /** `warn`: something to act on that is not an error (a draft sent back, M7). */
  tone: StatusTone
  at: number
}

export type StatusTone = 'ok' | 'bad' | 'warn'

export const STATUS_KEEP = 10

/**
 * The log with `entry` first; at most the last ten. Every line is written: a
 * refusal is said once at its source (the session writes a 403 `role`, its
 * caller does not: `sessionWritesIt`), so nothing is folded here.
 */
export function pushEntry(
  log: readonly StatusEntry[],
  entry: StatusEntry,
): StatusEntry[] {
  return [entry, ...log].slice(0, STATUS_KEEP)
}

type Listener = () => void

function createStatusLog() {
  let log: StatusEntry[] = []
  const listeners = new Set<Listener>()
  return {
    push(pieces: readonly TextPiece[], tone: StatusTone = 'ok') {
      log = pushEntry(log, { pieces, tone, at: Date.now() })
      listeners.forEach((l) => l())
    },
    /** Empties the log (a sign-out: the next user does not read the last one's lines). */
    clear() {
      log = []
      listeners.forEach((l) => l())
    },
    /** Newest first. The same array until the next push (for useSyncExternalStore). */
    entries: (): readonly StatusEntry[] => log,
    subscribe(l: Listener) {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}

/** Session-only, like the other session stores. */
export const statusLog = createStatusLog()
