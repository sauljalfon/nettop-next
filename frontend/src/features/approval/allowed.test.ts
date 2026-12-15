import { expect, it } from 'vitest'
import type { Plan, PlanAllowed } from '../../shared/types'
import { allowedOf } from './allowed'

it('final review M4: a plan without `allowed` is closed, every action off', () => {
  const none = allowedOf({} as Plan)
  for (const action of [
    'edit',
    'rebase',
    'request',
    'withdraw',
    'sendBack',
    'record',
    'delete',
    'takeOver',
  ] as const)
    expect(none[action], action).toBe(false)
  expect(none.reasons).toEqual({})
})

it('final review M4: the server’s `allowed` is used as sent', () => {
  const sent = {
    edit: true,
    record: false,
    reasons: {},
  } as unknown as PlanAllowed
  expect(allowedOf({ allowed: sent } as Plan)).toBe(sent)
})
