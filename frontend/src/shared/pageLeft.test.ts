import { afterEach, expect, it, vi } from 'vitest'
import { pageLeft } from './pageLeft'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('is 0 without a page', () => {
  vi.stubGlobal('document', { querySelector: () => null })
  expect(pageLeft()).toBe(0)
})

it('is the left edge of the page, after the rail and the dock', () => {
  vi.stubGlobal('document', {
    querySelector: () => ({ getBoundingClientRect: () => ({ left: 428 }) }),
  })
  expect(pageLeft()).toBe(428)
})
