import { describe, expect, it } from 'vitest'
import { flipDeltas, measure, playFlip, SLIDE } from './arrangeMotion'

describe('FLIP: how far each rack slides', () => {
  it('is where it was minus where it is, only for racks that moved', () => {
    const first = new Map([
      ['a', { left: 0, top: 0 }],
      ['b', { left: 200, top: 0 }],
      ['c', { left: 400, top: 0 }],
    ])
    const last = new Map([
      ['a', { left: 200, top: 0 }],
      ['b', { left: 0, top: 0 }],
      ['c', { left: 400.3, top: 0 }],
      ['d', { left: 0, top: 300 }],
    ])
    expect(flipDeltas(first, last)).toEqual(
      new Map([
        ['a', { dx: -200, dy: 0 }],
        ['b', { dx: 200, dy: 0 }],
      ]),
    )
  })
})

/** A fake rack element (the unit tests run without a DOM): a box, a style, classes. */
function fakeRack(id: string, box: { left: number; top: number }) {
  const classes = new Set<string>()
  const ends: (() => void)[] = []
  const reflows: string[] = []
  const el = {
    style: { transform: '', transition: '' },
    classList: {
      add: (c: string) => void classes.add(c),
      remove: (c: string) => void classes.delete(c),
      contains: (c: string) => classes.has(c),
    },
    getAttribute: (name: string) => (name === 'data-flip' ? id : null),
    getBoundingClientRect: () => box,
    addEventListener: (_: string, f: () => void) => void ends.push(f),
    get offsetWidth() {
      reflows.push(el.style.transform)
      return 0
    },
    /** The transforms seen at each forced reflow. */
    reflows,
    end: () => ends.splice(0).forEach((f) => f()),
  }
  return el
}
type FakeRack = ReturnType<typeof fakeRack>

/** A room at (10, 20) holding racks at fixed boxes. */
function room(boxes: Record<string, { left: number; top: number }>) {
  const racks = Object.entries(boxes).map(([id, box]) => fakeRack(id, box))
  const root = {
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    querySelectorAll: () => racks,
  }
  return {
    root: root as unknown as HTMLElement,
    rack: (id: string) =>
      racks.find((r) => r.getAttribute('data-flip') === id) as FakeRack,
  }
}

describe('measure', () => {
  it('takes each rack’s place relative to the room, so the heading never slides them', () => {
    const { root } = room({ a: { left: 30, top: 70 } })
    expect(measure(root)).toEqual(new Map([['a', { left: 20, top: 50 }]]))
  })
})

describe('playFlip', () => {
  it('starts a moved rack where it was and slides it home in 180 ms, ease-out', () => {
    const { root, rack } = room({
      a: { left: 210, top: 20 },
      b: { left: 10, top: 20 },
    })
    const first = new Map([
      ['a', { left: 0, top: 0 }],
      ['b', { left: 0, top: 0 }],
    ])
    const a = rack('a')
    playFlip(root, first, false)
    // At the forced reflow the rack stands where it was.
    expect(a.reflows).toEqual(['translate(-200px, 0px)'])
    expect(a.style.transform).toBe('')
    expect(a.style.transition).toBe(SLIDE)
    expect(SLIDE).toBe('transform 180ms cubic-bezier(0.2, 0.7, 0.3, 1)')
    expect(a.classList.contains('sliding')).toBe(true)
    // b did not move: untouched.
    expect(rack('b').classList.contains('sliding')).toBe(false)
    expect(rack('b').style.transition).toBe('')
    a.end()
    expect(a.style.transition).toBe('')
    expect(a.classList.contains('sliding')).toBe(false)
  })

  it('with reduced motion moves nothing: the racks jump into place', () => {
    const { root, rack } = room({ a: { left: 210, top: 20 } })
    playFlip(root, new Map([['a', { left: 0, top: 0 }]]), true)
    const a = rack('a')
    expect(a.reflows).toEqual([])
    expect(a.style.transform).toBe('')
    expect(a.style.transition).toBe('')
    expect(a.classList.contains('sliding')).toBe(false)
  })
})
