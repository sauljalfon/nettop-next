import { describe, expect, it } from 'vitest'
import { createDraftNotes } from './draftNotes'

describe('draftNotes (4c review M5: a typed note survives Back, Forward and ← Back)', () => {
  it('keeps each note by draft and by form', () => {
    const notes = createDraftNotes()
    notes.set('p1', 'record', 'Installed EDGE-18')
    notes.set('p1', 'sendBack', 'Fix port 1')
    notes.set('p2', 'record', 'Other')
    expect(notes.get('p1', 'record')).toBe('Installed EDGE-18')
    expect(notes.get('p1', 'sendBack')).toBe('Fix port 1')
    expect(notes.get('p1', 'request')).toBe('')
    expect(notes.get('p2', 'record')).toBe('Other')
  })
  it('an empty note is forgotten; clear forgets one form, or all of a draft', () => {
    const notes = createDraftNotes()
    notes.set('p1', 'record', 'x')
    notes.set('p1', 'record', '')
    expect(notes.has('p1', 'record')).toBe(false)
    notes.set('p1', 'record', 'a')
    notes.set('p1', 'request', 'b')
    notes.clear('p1', 'record')
    expect(notes.get('p1', 'record')).toBe('')
    expect(notes.get('p1', 'request')).toBe('b')
    notes.clear('p1')
    expect(notes.get('p1', 'request')).toBe('')
  })
  it('everything goes at a sign-out', () => {
    const notes = createDraftNotes()
    notes.set('p1', 'record', 'a')
    notes.reset()
    expect(notes.get('p1', 'record')).toBe('')
  })
})
