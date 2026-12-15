import { expect, it } from 'vitest'
import { createNewDraftAsk } from './newDraftAsk'

it('an ask waits for a form and is taken once', () => {
  const ask = createNewDraftAsk()
  expect(ask.take()).toBe(false)
  ask.ask()
  expect(ask.get()).toBe(1)
  expect(ask.take()).toBe(true)
  expect(ask.take()).toBe(false)
})
