import { expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { Plan } from '../../shared/types'
import { recordedCard } from './recorded'

const eden = { id: 'e', displayName: 'Eden Editor' }
const pat = { id: 'p', displayName: 'Pat Planner' }
const recorded = {
  id: 'p1',
  name: 'Building A equipment',
  baseRevision: '7',
  revision: '3',
  status: 'recorded',
  recordedBy: 'Eden Editor',
  recordedByUser: eden,
  requestedBy: pat,
  equipment: [],
  subpanels: [],
  endpoints: [],
  links: [],
} as Plan

it('ID-34/35 the recorded card names the Editor and, when another asked, the requester', () => {
  const card = recordedCard(recorded, '8')
  expect(piecesText(card.title)).toBe(
    'Recorded. Building A equipment is now Installed, revision 8.',
  )
  expect(piecesText(card.by)).toBe(
    'Recorded by Eden Editor, requested by Pat Planner',
  )
  expect(card.by.filter((p) => 'name' in p)).toEqual([
    { name: 'Eden Editor' },
    { name: 'Pat Planner' },
  ])
  const own = recordedCard({ ...recorded, requestedBy: undefined }, '8')
  expect(piecesText(own.by)).toBe('Recorded by Eden Editor')
  const ownRequested = recordedCard({ ...recorded, requestedBy: eden }, '8')
  expect(piecesText(ownRequested.by)).toBe('Recorded by Eden Editor')
})

it('review minor 7: reviewStart forgets every ask at sign-out', async () => {
  const { reviewStart } = await import('./reviewStart')
  reviewStart.sendBack('p1')
  reviewStart.reset()
  expect(reviewStart.take('p1')).toBe(false)
})
