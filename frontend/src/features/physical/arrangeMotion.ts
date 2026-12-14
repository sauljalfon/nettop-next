/**
 * The arrange mode's motion (C2, the approved demo): FLIP, first, last, invert,
 * play. Racks are measured where they stand, the grid changes, and each rack
 * that moved starts where it was and slides home. Places are taken relative to
 * the room, so the heading growing (the arrange bar) never slides the racks.
 * With `prefers-reduced-motion: reduce` nothing slides: the racks jump.
 */

export const SLIDE_MS = 180
/** About 180 ms, ease-out. */
export const SLIDE = `transform ${SLIDE_MS}ms cubic-bezier(0.2, 0.7, 0.3, 1)`

export type Spot = { left: number; top: number }
export type Spots = Map<string, Spot>

/** The racks are the room's elements with `data-flip` (their rack ID). */
const ATTR = 'data-flip'

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** How far each rack must start from its new place: only racks that moved half a pixel or more. */
export function flipDeltas(
  first: Spots,
  last: Spots,
): Map<string, { dx: number; dy: number }> {
  const out = new Map<string, { dx: number; dy: number }>()
  for (const [id, b] of last) {
    const a = first.get(id)
    if (!a) continue
    const dx = a.left - b.left
    const dy = a.top - b.top
    if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) out.set(id, { dx, dy })
  }
  return out
}

/** Every rack's place, as drawn now (a slide in progress included), relative to the room. */
export function measure(room: HTMLElement): Spots {
  const origin = room.getBoundingClientRect()
  const spots: Spots = new Map()
  for (const el of room.querySelectorAll<HTMLElement>(`[${ATTR}]`)) {
    const b = el.getBoundingClientRect()
    spots.set(el.getAttribute(ATTR)!, {
      left: b.left - origin.left,
      top: b.top - origin.top,
    })
  }
  return spots
}

/** After the grid changed: each moved rack slides from `first` to where it stands now. */
export function playFlip(
  room: HTMLElement,
  first: Spots,
  reduced = prefersReducedMotion(),
): void {
  if (reduced) return
  const racks = [...room.querySelectorAll<HTMLElement>(`[${ATTR}]`)]
  // Where they stand, without a slide still running.
  // (A slide cut short by the next one never fires transitionend: clear it here.)
  for (const el of racks) {
    el.style.transition = 'none'
    el.style.transform = ''
    el.classList.remove('sliding')
  }
  const deltas = flipDeltas(first, measure(room))
  for (const el of racks) {
    const d = deltas.get(el.getAttribute(ATTR)!)
    if (!d) {
      el.style.transition = ''
      continue
    }
    el.style.transform = `translate(${d.dx}px, ${d.dy}px)`
    el.classList.add('sliding')
    void el.offsetWidth
    el.style.transition = SLIDE
    el.style.transform = ''
    el.addEventListener(
      'transitionend',
      () => {
        el.style.transition = ''
        el.classList.remove('sliding')
      },
      { once: true },
    )
  }
}
