import { describe, expect, it } from 'vitest'
import { shortWhen, csvWhen } from './when'

// Local times, so the tests read the same in any time zone.
const now = new Date(2026, 11, 15, 11, 30)
const iso = (...parts: [number, number, number, number, number]) =>
  new Date(...parts).toISOString()

describe('shortWhen: the When of Audit and Users, in the browser’s time', () => {
  it('today and yesterday by name, with the time', () => {
    expect(shortWhen(iso(2026, 11, 15, 10, 31), now)).toBe('Today 10:31')
    expect(shortWhen(iso(2026, 11, 15, 0, 0), now)).toBe('Today 00:00')
    expect(shortWhen(iso(2026, 11, 14, 17, 40), now)).toBe('Yesterday 17:40')
  })
  it('this year with the day and month; an older year with the year', () => {
    expect(shortWhen(iso(2026, 11, 12, 11, 0), now)).toBe('12 Dec 11:00')
    expect(shortWhen(iso(2025, 10, 2, 9, 11), now)).toBe('2 Nov 2025 09:11')
  })
  it('the CSV’s When: year-month-day hours:minutes', () => {
    expect(csvWhen(iso(2026, 0, 5, 7, 3))).toBe('2026-01-05 07:03')
  })
})
