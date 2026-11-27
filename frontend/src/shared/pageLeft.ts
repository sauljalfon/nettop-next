/** The page's left edge in the window: floating boxes stay right of the rail and the dock (which sit on its left). */
export function pageLeft(): number {
  const page =
    typeof document === 'undefined'
      ? null
      : document.querySelector('.workspace-canvas')
  return page ? Math.max(0, page.getBoundingClientRect().left) : 0
}
