import type { TextPiece } from '../../shared/textPieces'
import { MAX_NOTE, MAX_RECORDED_BY } from './changes'

/** What Review knows when it decides whether Record is on. */
export interface RecordBlockState {
  note: string
  recordedBy: string
  /** Changes the last check found that no longer fit the current Installed. */
  conflicts: number
  /** The draft's base is no longer the installed revision. */
  stale: boolean
  /** The first check has not answered yet. */
  checking: boolean
  /** The last check failed. */
  checkFailed: boolean
  /** Record's own request is running. */
  pending: boolean
  /** The draft's changes; Drop in Review can take the last one away. */
  changes: number
}

const AGAIN = ' The check runs again whenever Installed changes.'

/**
 * Why Record is off, in words, shown under the off button (D19/D20: a draft is
 * recorded whole, and only once its conflicts are settled). One reason, the
 * one to settle first; null when Record is on.
 */
export function recordBlock(state: RecordBlockState): TextPiece[] | null {
  const note = state.note.trim()
  const by = state.recordedBy.trim()
  const text = state.pending
    ? 'Record is off while the request runs.'
    : state.checkFailed
      ? 'Record is off until the check can run. It runs again every 10 seconds.'
      : state.checking
        ? 'Record is off while the draft is checked.'
        : state.conflicts === 1
          ? 'Record is off until the conflict above is settled.' + AGAIN
          : state.conflicts > 1
            ? 'Record is off until the conflicts above are settled.' + AGAIN
            : state.stale
              ? 'Record is off until Update draft moves the draft onto the current Installed.' +
                AGAIN
              : state.changes === 0
                ? 'Record is off: this draft has no changes.'
                : !note
                  ? 'Record is off: the note is empty.'
                  : note.length > MAX_NOTE
                    ? `Record is off: the note is over ${MAX_NOTE} characters.`
                    : !by
                      ? 'Record is off: Recorded by is empty.'
                      : by.length > MAX_RECORDED_BY
                        ? `Record is off: Recorded by is over ${MAX_RECORDED_BY} characters.`
                        : ''
  return text ? [{ text }] : null
}
