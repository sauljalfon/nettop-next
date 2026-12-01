import { afterEach, expect, it, vi } from 'vitest'
import { pageLeft } from './pageLeft'

afterEach(() => {
  vi.unstubAllGlobals()
})

const stub = (page?: { left: number }, dock?: { right: number }) =>
  vi.stubGlobal('document', {
    querySelector: (selector: string) => {
      const rect = selector.startsWith('.dock') ? dock : page
      return rect ? { getBoundingClientRect: () => rect } : null
    },
  })

it('is 0 without a page', () => {
  stub()
  expect(pageLeft()).toBe(0)
})

it('is the left edge of the page, after the rail and the dock', () => {
  stub({ left: 428 })
  expect(pageLeft()).toBe(428)
})

it('is the right edge of an open dock that covers the page', () => {
  stub({ left: 48 }, { right: 400 })
  expect(pageLeft()).toBe(400)
})
