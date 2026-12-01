import { describe, expect, it } from 'vitest'
import type { Plan } from '../../shared/types'
import { APIError } from '../../shared/api'
import { draftGone, planMissing } from './draftGone'

const plan = (id: string, status: Plan['status'] = 'draft') =>
  ({ id, name: id, status }) as Plan

describe('draftGone', () => {
  it('has nothing to say without a shown draft', () => {
    expect(draftGone(undefined, [plan('a')])).toBeUndefined()
  })
  it('has nothing to say while the draft is still a draft', () => {
    expect(draftGone('a', [plan('a'), plan('b')])).toBeUndefined()
  })
  it('says deleted when the plan is no longer listed', () => {
    expect(draftGone('a', [plan('b')])).toBe('deleted')
    expect(draftGone('a', [])).toBe('deleted')
  })
  it('says recorded when the plan is listed as recorded', () => {
    expect(draftGone('a', [plan('a', 'recorded')])).toBe('recorded')
  })
})

describe('planMissing', () => {
  it('is true for a 404 only', () => {
    expect(planMissing(new APIError(404, 'plan not found'))).toBe(true)
    expect(planMissing(new APIError(409, 'conflict'))).toBe(false)
    expect(planMissing(new Error('network'))).toBe(false)
  })
})
