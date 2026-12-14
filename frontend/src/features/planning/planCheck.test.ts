import { describe, expect, it, vi } from 'vitest'
import type { CheckResult } from '../../shared/types'
import { createRebaseSession } from './rebaseSession'

const answers: ((r: CheckResult) => void)[] = []
vi.mock('../../shared/api', () => ({
  checkPlan: vi.fn(
    () => new Promise<CheckResult>((resolve) => answers.push(resolve)),
  ),
}))

const { checkHolds, planCheckKey, planCheckQuery } = await import('./planCheck')

const result = (keys: string[]): CheckResult =>
  ({
    stale: true,
    conflicts: keys.map((change) => ({ change, reason: 'r' })),
  }) as unknown as CheckResult

describe('the one plan check a stale draft shares (status line and Changes)', () => {
  it('one key per draft revision and Installed revision', () => {
    expect(planCheckKey('p1', '3', '42')).toEqual([
      'plan-check',
      'p1',
      '3',
      '42',
    ])
    expect(
      planCheckQuery({ id: 'p1', revision: '3' }, '42', createRebaseSession())
        .queryKey,
    ).toEqual(planCheckKey('p1', '3', '42'))
  })

  it('a failed check shows at once: no retry', () => {
    expect(
      planCheckQuery({ id: 'p1', revision: '3' }, '42', createRebaseSession())
        .retry,
    ).toBe(false)
  })

  it('an answer to a check started before a Drop does not hold', async () => {
    const session = createRebaseSession()
    const q = planCheckQuery({ id: 'p1', revision: '3' }, '42', session)
    const pending = q.queryFn()
    session.drop('p1', ['add_site:s1'])
    answers.shift()!(result(['add_site:s1']))
    const answer = await pending
    expect(checkHolds('p1', answer, session)).toBe(false)
  })

  it('an answer with no Drop in between holds', async () => {
    const session = createRebaseSession()
    const pending = planCheckQuery(
      { id: 'p1', revision: '3' },
      '42',
      session,
    ).queryFn()
    answers.shift()!(result(['add_site:s1']))
    const answer = await pending
    expect(checkHolds('p1', answer, session)).toBe(true)
    expect(answer.result.conflicts).toHaveLength(1)
  })
})

describe('M7: Review’s timer-driven check keeps no session alive', () => {
  it('asks with the background header only when told', async () => {
    const api = await import('../../shared/api')
    const check = vi.mocked(api.checkPlan)
    check.mockClear()
    const session = createRebaseSession()
    void planCheckQuery({ id: 'p1', revision: '3' }, '42', session).queryFn()
    void planCheckQuery(
      { id: 'p1', revision: '3' },
      '42',
      session,
      true,
    ).queryFn()
    expect(check.mock.calls).toEqual([
      ['p1', false],
      ['p1', true],
    ])
  })
})
