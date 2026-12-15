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

/** Within this many ms, the same refusal (tone `bad`) is one line. */
export const STATUS_SAME_MS = 2000

const sameText = (a: readonly TextPiece[], b: readonly TextPiece[]) =>
  a.length === b.length &&
  a.every((p, i) => JSON.stringify(p) === JSON.stringify(b[i]))

/**
 * The log with `entry` first; at most the last ten. The same refusal said again
 * at once (a 403 for the role is written by the session and by the caller that
 * failed, M7 T5 M10) stays one line, with the later time.
 */
export function pushEntry(
  log: readonly StatusEntry[],
  entry: StatusEntry,
): StatusEntry[] {
  const last = log[0]
  if (
    last &&
    entry.tone === 'bad' &&
    last.tone === 'bad' &&
    entry.at - last.at < STATUS_SAME_MS &&
    sameText(last.pieces, entry.pieces)
  )
    return [entry, ...log.slice(1)]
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
