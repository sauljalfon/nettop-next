import { expect, it, vi } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { Plan, Session } from '../../shared/types'
import { announceSentBack } from './signInLines'

const pat = { id: 'u-pat', displayName: 'Pat Planner' }
const session: Session = {
  user: { ...pat, username: 'pat', role: 'planner', mustChangePassword: false },
  settings: {},
  can: ['plan', 'fix'],
  previousSignInAt: '2026-12-15T09:00:00Z',
}
const sent = {
  id: 'p1',
  name: 'Building A equipment',
  baseRevision: '1',
  revision: '1',
  status: 'draft',
  createdBy: pat,
  approval: {
    state: 'sent_back',
    sentBackBy: { id: 'e', displayName: 'Eden Editor' },
    sentBackAt: '2026-12-15T11:15:00Z',
  },
  equipment: [],
  subpanels: [],
  endpoints: [],
  links: [],
} as Plan

it('ID-33 the next sign-in says each draft sent back since, warn', async () => {
  const push = vi.fn()
  await announceSentBack(session, async () => [sent], push)
  expect(push).toHaveBeenCalledTimes(1)
  expect(piecesText(push.mock.calls[0][0])).toBe(
    'Sent back by Eden Editor: Building A equipment',
  )
  expect(push.mock.calls[0][1]).toBe('warn')
})

it('a failed read of the plans says nothing', async () => {
  const push = vi.fn()
  await announceSentBack(
    session,
    async () => {
      throw new Error('down')
    },
    push,
  )
  expect(push).not.toHaveBeenCalled()
})
