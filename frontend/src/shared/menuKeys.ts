/** What a key does in an open menu: focus an entry, or close it. */
export type MenuKey = { focus: number } | { close: 'to-button' | 'let-go' }

/**
 * A header menu's keys (the account menu and the Plan menu): arrows move and wrap (from no
 * focus, down is the first and up the last), Home and End, Escape closes back
 * to the button, Tab closes and lets focus go on.
 */
export function menuKey(
  key: string,
  at: number,
  length: number,
): MenuKey | undefined {
  if (key === 'Escape') return { close: 'to-button' }
  if (key === 'Tab') return { close: 'let-go' }
  if (length === 0) return undefined
  const wrap = (to: number) => ({ focus: (to + length) % length })
  if (key === 'ArrowDown') return wrap(at + 1)
  if (key === 'ArrowUp') return wrap(at < 0 ? -1 : at - 1)
  if (key === 'Home') return wrap(0)
  if (key === 'End') return wrap(-1)
  return undefined
}
