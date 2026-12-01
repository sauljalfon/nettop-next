import { useLayoutEffect, useState } from 'react'
import { useDock } from '../features/frame/dock'

/**
 * The page's left edge in the window: floating boxes stay right of the rail and
 * the dock. Beside the page the dock narrows it; below 760px the dock covers it,
 * so its right edge counts when it is open.
 */
export function pageLeft(): number {
  if (typeof document === 'undefined') return 0
  const page = document.querySelector('.workspace-canvas')
  const dock = document.querySelector<HTMLElement>('.dock:not([hidden])')
  return Math.max(
    0,
    page ? page.getBoundingClientRect().left : 0,
    dock ? dock.getBoundingClientRect().right : 0,
  )
}

/** `pageLeft()`, kept current: it follows the dock opening, closing or changing tab, and the window's size. */
export function usePageLeft(): number {
  const dock = useDock()
  const [left, setLeft] = useState(pageLeft)
  useLayoutEffect(() => {
    const read = () => setLeft(pageLeft())
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [dock.open, dock.tab, dock.details])
  return left
}
