import { expect, it } from 'vitest'
import { APIError } from '../../shared/api'
import { refreshesPlans } from './refusals'

const refusal = (status: number, code?: string) => {
  const e = new APIError(status, 'x')
  if (code) e.code = code
  return e
}

it('review focus 7: a governance or role refusal means the plans on screen are old', () => {
  for (const [status, code] of [
    [403, 'draft_waiting'],
    [403, 'draft_owner'],
    [403, 'record_not_requested'],
    [409, 'not_requested'],
    [409, 'already_requested'],
    [403, 'role'],
    [409, 'draft_stale'],
    [409, 'recorded'],
    // Take over (final review M9): the owner came back, or the draft lost its owner.
    [409, 'owner_active'],
    [409, 'no_owner'],
  ] as const)
    expect(refreshesPlans(refusal(status, code)), code).toBe(true)
  for (const e of [
    refusal(401, 'signed_out'),
    refusal(422, 'note_required'),
    refusal(422, 'draft_empty'),
    refusal(500),
  ])
    expect(refreshesPlans(e), e.code).toBe(false)
})
