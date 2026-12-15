import { expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import { reviewState } from './changes'
import {
  recordBlock,
  recordOnLine,
  reviewFacts,
  type RecordBlockState,
} from './recordBlock'

const ready: RecordBlockState = {
  note: 'Done',
  recordedBy: 'Dana Cohen',
  conflicts: 0,
  stale: false,
  checking: false,
  checkFailed: false,
  pending: false,
  changes: 2,
}
const why = (over: Partial<RecordBlockState>) => {
  const pieces = recordBlock({ ...ready, ...over })
  return pieces && piecesText(pieces)
}

it('RB-why-1 Record is on: no reason is shown', () => {
  expect(recordBlock(ready)).toBeNull()
})

it('RB-why-2 a conflict keeps Record off with the demo sentence', () => {
  expect(why({ conflicts: 1, stale: true })).toBe(
    'Record is off until the conflict above is settled. The check runs again whenever Installed changes.',
  )
  expect(why({ conflicts: 2 })).toBe(
    'Record is off until the conflicts above are settled. The check runs again whenever Installed changes.',
  )
  // A conflict outweighs an empty field.
  expect(why({ conflicts: 1, recordedBy: '' })).toMatch(
    /^Record is off until the conflict/,
  )
})

it('RB-why-3 a stale draft with no conflict waits for Update draft', () => {
  expect(why({ stale: true })).toBe(
    'Record is off until Update draft moves the draft onto the current Installed. The check runs again whenever Installed changes.',
  )
})

it('RB-why-4 the fields: an empty or too long note or Recorded by', () => {
  expect(why({ recordedBy: '  ' })).toBe('Record is off: Recorded by is empty.')
  expect(why({ note: '' })).toBe('Record is off: write the note first.')
  expect(why({ note: 'x'.repeat(501) })).toBe(
    'Record is off: the note is over 500 characters.',
  )
  expect(why({ recordedBy: 'x'.repeat(101) })).toBe(
    'Record is off: Recorded by is over 100 characters.',
  )
})

it('RB-why-5 the check itself and a running request', () => {
  expect(why({ checking: true })).toBe(
    'Record is off while the draft is checked.',
  )
  expect(why({ checkFailed: true })).toBe(
    'Record is off until the check can run. It runs again every 10 seconds.',
  )
  expect(why({ pending: true })).toBe('Record is off while the request runs.')
})

it('RB-why-6 a draft with no changes left cannot be recorded', () => {
  expect(why({ changes: 0 })).toBe('Record is off: this draft has no changes.')
})

it('RB-why-6b a stale draft emptied by Drop asks for Update draft first', () => {
  expect(why({ changes: 0, stale: true })).toBe(
    'Record is off until Update draft moves the draft onto the current Installed. The check runs again whenever Installed changes.',
  )
})

it('RB-why-7 Record is off exactly when a reason is shown', () => {
  const states: Partial<RecordBlockState>[] = [
    {},
    { changes: 0 },
    { conflicts: 1 },
    { conflicts: 3, stale: true },
    { stale: true },
    { checking: true },
    { checkFailed: true },
    { pending: true },
    { note: '' },
    { note: 'x'.repeat(501) },
    { recordedBy: ' ' },
    { recordedBy: 'x'.repeat(101) },
    { changes: 0, note: '' },
  ]
  for (const over of states) {
    const s = { ...ready, ...over }
    const { canRecord } = reviewState({
      note: s.note,
      recordedBy: s.recordedBy,
      problems: s.conflicts + (s.stale ? 1 : 0) + (s.checkFailed ? 1 : 0),
      checking: s.checking,
      pending: s.pending,
      changes: s.changes,
    })
    expect(recordBlock(s) === null, JSON.stringify(over)).toBe(canRecord)
  }
})

it('4c R9 Review’s line under Record when it is on, and its facts', () => {
  expect(piecesText(recordOnLine('acceptance-1', 'acceptance-1'))).toBe(
    'Base revision acceptance-1 · Installed revision acceptance-1',
  )
  expect(reviewFacts(10, 0, 'acceptance-1', 'acceptance-1')).toEqual([
    { value: '10', label: 'changes' },
    { value: '0', label: 'conflicts' },
    { value: 'acceptance-1', label: 'base = installed revision', mono: true },
  ])
  expect(reviewFacts(1, 2, 'r1', 'r2')).toEqual([
    { value: '1', label: 'changes' },
    { value: '2', label: 'conflicts' },
    { value: 'r1', label: 'base revision', mono: true },
    { value: 'r2', label: 'installed revision', mono: true },
  ])
})
