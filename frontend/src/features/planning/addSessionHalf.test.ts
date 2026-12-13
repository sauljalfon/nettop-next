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
