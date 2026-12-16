import { describe, expect, it } from 'vitest'
import type {
  Ability,
  Plan,
  PlanAllowed,
  Role,
  Session,
} from '../../shared/types'
import { en } from '../account/strings'
import { READ_ONLY_HINT, readOnlyHint } from './readOnlyHint'

const CAN: Record<Role, Ability[]> = {
  viewer: [],
  planner: ['plan', 'fix'],
  editor: ['plan', 'fix', 'record'],
  admin: ['plan', 'fix', 'record', 'admin'],
}

const as = (role: Role): Session => ({
  user: {
    id: `u-${role}`,
    username: role,
    displayName: role,
    role,
    mustChangePassword: false,
  },
  settings: {},
  can: CAN[role],
})

const allowed = (edit: boolean): PlanAllowed => ({
  edit,
  rebase: edit,
  request: false,
  withdraw: false,
  sendBack: false,
  record: false,
  delete: false,
  takeOver: false,
  reasons: {},
})

const plan = (
  id: string,
  status: Plan['status'] = 'draft',
  edit = true,
): Plan => ({
  id,
  name: id,
  baseRevision: '1',
  revision: '1',
  status,
  allowed: allowed(edit),
  equipment: [],
  subpanels: [],
  endpoints: [],
  links: [],
})

describe('readOnlyHint', () => {
  it('reads "Installed is read-only. Changes are made in a draft."', () => {
    expect(READ_ONLY_HINT).toBe(
      'Installed is read-only. Changes are made in a draft.',
    )
  })

  it('a guest reads why.ts sentence and gets no buttons, draft or none', () => {
    for (const plans of [[], [plan('p1')]])
      expect(readOnlyHint('guest', plans)).toEqual({
        text: `Installed is read-only. ${en.guest.why}`,
        newDraft: false,
      })
  })

  it('a Viewer reads why.ts sentence and gets no buttons, draft or none', () => {
    for (const plans of [[], [plan('p1')]])
      expect(readOnlyHint(as('viewer'), plans)).toEqual({
        text: `Installed is read-only. ${en.why.planner}`,
        newDraft: false,
      })
  })

  for (const role of ['planner', 'editor', 'admin'] as const) {
    it(`${role} without a draft: New draft only`, () => {
      expect(readOnlyHint(as(role), [])).toEqual({
        text: READ_ONLY_HINT,
        newDraft: true,
      })
    })

    it(`${role} with drafts: Open draft opens the newest one it may edit`, () => {
      const plans = [
        plan('old'),
        plan('newest-mine'),
        plan('newer-not-mine', 'draft', false),
        plan('recorded', 'recorded'),
      ]
      expect(readOnlyHint(as(role), plans)).toEqual({
        text: READ_ONLY_HINT,
        openDraft: 'newest-mine',
        newDraft: true,
      })
    })

    it(`${role} with only drafts it may not edit: New draft only`, () => {
      expect(readOnlyHint(as(role), [plan('theirs', 'draft', false)])).toEqual({
        text: READ_ONLY_HINT,
        newDraft: true,
      })
    })
  }

  it('a plan without the server allowed is never opened from the hint', () => {
    const p = { ...plan('p1'), allowed: undefined }
    expect(readOnlyHint(as('planner'), [p]).openDraft).toBeUndefined()
  })
})
