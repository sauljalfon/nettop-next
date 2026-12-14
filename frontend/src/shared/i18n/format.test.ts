import { describe, expect, it } from 'vitest'
import { formatCount, formatDate, formatTime, isoDate } from './format'

// Local time, so the expected text does not depend on the machine's zone.
const at = new Date(2026, 11, 14, 9, 30, 5)

describe('dates and numbers (D62 Q7)', () => {
  it('Hebrew reads 14.12.2026 09:30: day first, Western digits, 24-hour', () => {
    expect(formatDate(at, 'he')).toBe('14.12.2026 09:30')
    expect(formatDate(new Date(2026, 0, 5, 18, 7), 'he')).toBe(
      '05.01.2026 18:07',
    )
    expect(formatTime(at, 'he')).toBe('09:30')
  })

  it('English stays as each place writes it today', () => {
    expect(formatDate(at, 'en')).toBe(at.toLocaleString())
    const opts = { dateStyle: 'medium', timeStyle: 'short' } as const
    expect(formatDate(at, 'en', { options: opts })).toBe(
      at.toLocaleString(undefined, opts),
    )
    expect(formatDate(at, 'en', { locale: 'en-GB', options: opts })).toBe(
      at.toLocaleString('en-GB', opts),
    )
    expect(formatTime(at, 'en')).toBe(at.toLocaleTimeString())
  })

  it('exports and file names keep the ISO date in both languages', () => {
    expect(isoDate(at)).toBe('2026-12-14')
    expect(isoDate(at)).toBe(at.toLocaleDateString('en-CA'))
  })

  it('counts: Western digits and the grouping in both languages', () => {
    expect(formatCount(1234, 'en')).toBe('1,234')
    expect(formatCount(1234, 'he')).toBe('1,234')
    expect(formatCount(3, 'he')).toBe('3')
    expect(formatCount(1234, 'en')).toBe((1234).toLocaleString('en'))
  })
})
