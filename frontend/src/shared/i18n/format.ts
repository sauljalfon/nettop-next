// Dates and numbers in the chosen language (D62 rule 12, Q7). Hebrew reads
// "14.12.2026 09:30": day first, Western digits, 24-hour. English stays as each
// place writes it today, so a caller passes its own locale and options for
// English. Exports and file names keep the ISO date in both languages.

// The package's default instance, the one setup.ts starts (importing setup here
// would be a cycle: setup formats with this module).
import i18next from 'i18next'
import type { Language } from './language'

const current = (): Language => (i18next.language === 'he' ? 'he' : 'en')

const two = (n: number) => String(n).padStart(2, '0')

/** How English writes a date at one place: its locale and options (today's). */
export type EnglishFormat = {
  locale?: string
  options?: Intl.DateTimeFormatOptions
}

/**
 * A count grouped ("1,234"), Western digits in both languages: only where
 * English already groups today (Inventory), and in a sentence through
 * `{{count, grouped}}`. Elsewhere a number is written plain.
 */
export const formatCount = (n: number, lang: Language = current()) =>
  n.toLocaleString(lang === 'he' ? 'he-IL' : 'en', {
    numberingSystem: 'latn',
  } as Intl.NumberFormatOptions)

/** A date and time: Hebrew "14.12.2026 09:30"; English as the caller writes it. */
export function formatDate(
  date: Date,
  lang: Language = current(),
  english: EnglishFormat = {},
): string {
  if (lang === 'he')
    return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()} ${formatTime(date, 'he')}`
  return date.toLocaleString(english.locale, english.options)
}

/** A time: Hebrew "09:30"; English as the caller writes it. */
export function formatTime(
  date: Date,
  lang: Language = current(),
  english: EnglishFormat = {},
): string {
  if (lang === 'he') return `${two(date.getHours())}:${two(date.getMinutes())}`
  return date.toLocaleTimeString(english.locale, english.options)
}

/** The local date as 2026-12-14, for exports and file names in both languages. */
export const isoDate = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
