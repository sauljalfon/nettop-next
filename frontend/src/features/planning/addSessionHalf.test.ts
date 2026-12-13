import { afterEach, describe, expect, it } from 'vitest'
import { addSession } from './addSession'

afterEach(() => addSession.clear())

describe('a box opened from a free half', () => {
  it('keeps the half it was opened at', () => {
    addSession.openBox({
      item: { type: 'panel' },
      rackId: 'rack-a03',
      unit: 5,
      half: 'right',
    })
    expect(addSession.get().box).toMatchObject({
      rackId: 'rack-a03',
      unit: 5,
      half: 'right',
    })
  })
  it('has no half when opened on a whole unit', () => {
    addSession.openBox({ item: { type: 'panel' }, rackId: 'rack-a03', unit: 5 })
    expect(addSession.get().box?.half).toBeUndefined()
  })
})

describe('openAt', () => {
  it('opens the box at a unit with no item picked, asking the box to let the user pick', () => {
    addSession.openAt('rack-a03', 7, 'right')
    expect(addSession.get().box).toMatchObject({
      rackId: 'rack-a03',
      unit: 7,
      half: 'right',
      choose: true,
    })
  })
  it('starts from the picked entry when there is one', () => {
    addSession.pick({ type: 'panel' })
    addSession.openAt('rack-a03', 7)
    expect(addSession.get().box).toMatchObject({
      item: { type: 'panel' },
      unit: 7,
    })
    expect(addSession.get().box?.half).toBeUndefined()
  })
})
