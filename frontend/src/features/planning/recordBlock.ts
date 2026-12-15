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
                  ? 'Record is off: write the note first.'
                  : note.length > MAX_NOTE
                    ? `Record is off: the note is over ${MAX_NOTE} characters.`
                    : !by
                      ? 'Record is off: Recorded by is empty.'
                      : by.length > MAX_RECORDED_BY
                        ? `Record is off: Recorded by is over ${MAX_RECORDED_BY} characters.`
                        : ''
  return text ? [{ text }] : null
}

/** Under Record when it is on (4c, R9): the two revisions it records between. */
export const recordOnLine = (base: string, installed: string): TextPiece[] => [
  { text: `Base revision ${base} · Installed revision ${installed}` },
]

/** One fact of Review's head; `mono` for a revision. */
export interface ReviewFact {
  value: string
  label: string
  mono?: boolean
}

/**
 * Review's facts strip (4c, R9): the changes, the conflicts, and the revision,
 * one fact when the draft's base is the installed revision, else two.
 */
export function reviewFacts(
  changes: number,
  conflicts: number,
  base: string,
  installed: string,
): ReviewFact[] {
  return [
    { value: String(changes), label: 'changes' },
    { value: String(conflicts), label: 'conflicts' },
    ...(base === installed
      ? [{ value: base, label: 'base = installed revision', mono: true }]
      : [
          { value: base, label: 'base revision', mono: true },
          { value: installed, label: 'installed revision', mono: true },
        ]),
  ]
}
