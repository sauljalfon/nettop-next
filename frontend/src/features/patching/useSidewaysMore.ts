import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * True while a column's face can scroll further to the right (D66 R1: below
 * the readable jack the face scrolls sideways, with a fade at the cut edge).
 * Read on scroll and whenever the column or its plate changes size; the
 * observers are set again when `face` (the equipment and side shown) changes,
 * so a new plate is watched too.
 */
export function useSidewaysMore(
  body: RefObject<HTMLElement | null>,
  face: string,
): boolean {
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const read = () =>
      setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    read()
    el.addEventListener('scroll', read, { passive: true })
    const observer = new ResizeObserver(read)
    observer.observe(el)
    el.querySelectorAll('.faceplate').forEach((p) => observer.observe(p))
    return () => {
      el.removeEventListener('scroll', read)
      observer.disconnect()
    }
  }, [body, face])
  return more
}
