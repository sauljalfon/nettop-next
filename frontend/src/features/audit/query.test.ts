import { describe, expect, it } from 'vitest'
import { auditParams, NO_FILTERS, sinceOf } from './query'

const now = new Date(2026, 11, 15, 11, 30)

describe('the Audit filters as the API’s query', () => {
  it('no filter asks for everything, newest first, a page at a time', () => {
    expect(auditParams(NO_FILTERS, now).toString()).toBe('limit=100')
  })
  it('Who, What and the search box go as they are (the text trimmed)', () => {
    const params = auditParams(
      { who: 'u-1', kind: 'fix', when: 'all', q: '  EDGE-17 ' },
      now,
    )
    expect(params.get('who')).toBe('u-1')
    expect(params.get('kind')).toBe('fix')
    expect(params.get('q')).toBe('EDGE-17')
    expect(params.has('since')).toBe(false)
  })
  it('Today starts at the browser’s local midnight', () => {
    expect(sinceOf('today', now)).toEqual(new Date(2026, 11, 15))
    const since = auditParams({ ...NO_FILTERS, when: 'today' }, now).get(
      'since',
    )!
    expect(new Date(since)).toEqual(new Date(2026, 11, 15))
    // RFC 3339 without milliseconds.
    expect(since).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  })
  it('Last 7 days is today and the six days before it', () => {
    expect(sinceOf('week', now)).toEqual(new Date(2026, 11, 9))
    expect(sinceOf('all', now)).toBeUndefined()
  })
  it('the next page goes on from the cursor; Export asks 500 at a time', () => {
    const params = auditParams(NO_FILTERS, now, { before: 812, limit: 500 })
    expect(params.get('before')).toBe('812')
    expect(params.get('limit')).toBe('500')
  })
})
