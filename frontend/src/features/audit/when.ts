import { en } from './strings'

const two = (n: number) => String(n).padStart(2, '0')

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

/**
 * The When of Audit and Users in the browser's time, as the demo writes it:
 * "Today 10:31", "Yesterday 17:40", "12 Dec 11:00", "2 Nov 2025 09:11".
 */
export function shortWhen(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`
  if (sameDay(at, now)) return `${en.today} ${time}`
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  )
  if (sameDay(at, yesterday)) return `${en.yesterday} ${time}`
  const day = `${at.getDate()} ${en.months[at.getMonth()]}`
  return at.getFullYear() === now.getFullYear()
    ? `${day} ${time}`
    : `${day} ${at.getFullYear()} ${time}`
}

/** The CSV's When: "2026-12-15 10:31", in the browser's time (a spreadsheet sorts it). */
export function csvWhen(iso: string): string {
  const at = new Date(iso)
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`
}
