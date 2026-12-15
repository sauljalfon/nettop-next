/** The `data-opener` of Record as installed…: focus returns to it when Review closes. */
export const REVIEW_OPENER = 'review:open'

/**
 * Where focus goes when Review closes and the focus fell with it (4c, R9):
 * Record as installed… when it is on screen, else the open panel's heading,
 * else the page. A focus that already moved (a rail button) is left alone.
 */
export function returnFocusFromReview(doc: Document = document) {
  const active = doc.activeElement
  if (active && active !== doc.body) return
  const opener = doc.querySelector<HTMLButtonElement>(
    `[data-opener="${REVIEW_OPENER}"]`,
  )
  const shown = opener && !opener.disabled && !opener.closest('[hidden]')
  const target =
    (shown ? opener : null) ??
    doc.querySelector<HTMLElement>(
      '.dock:not([hidden]) .dock-body:not([hidden]) .dock-head h2',
    ) ??
    doc.getElementById('page')
  target?.focus()
}
