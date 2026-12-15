/**
 * One Audit row's height, two lines of What (theme.css's `--row-xl`); the table
 * sets its cells from this number (`--audit-row-h`), so the window cannot drift.
 */
export const ROW = 48
/** Rows drawn beyond the visible ones, above and below. */
const MARGIN = 8

/** The rows to draw (windowed like the Inventory's table): `from` inclusive, `to` exclusive. */
export function rowWindow(
  count: number,
  scrollTop: number,
  viewport: number,
): { from: number; to: number } {
  const first = Math.min(Math.floor(scrollTop / ROW), Math.max(0, count - 1))
  const from = Math.max(0, first - MARGIN)
  const to = Math.min(count, first + Math.ceil(viewport / ROW) + MARGIN)
  return { from: Math.min(from, to), to }
}
