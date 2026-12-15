import { describe, expect, it } from 'vitest'
import type {
  Ability,
  Plan,
  PlanAllowed,
  Role,
  Session,
} from '../../shared/types'
import { en } from './strings'
import { NEEDS, whyNot, type Need } from './why'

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

const PLANNER = en.why.planner
const EDITOR = en.why.editor

/** What each role may do (the role matrix); the reason for the rest. */
const EXPECTED: Record<Role, Record<Need, string | undefined>> = {
  viewer: {
    plan: PLANNER,
    fix: PLANNER,
    layout: PLANNER,
    rebase: PLANNER,
    record: EDITOR,
    users: en.why.users,
    audit: en.why.audit,
    networks: en.why.networks,
    models: en.why.models,
  },
  planner: {
    plan: undefined,
    fix: undefined,
    layout: undefined,
    rebase: undefined,
    record: EDITOR,
    users: en.why.users,
    audit: en.why.audit,
    networks: en.why.networks,
    models: en.why.models,
  },
  editor: {
    plan: undefined,
    fix: undefined,
    layout: undefined,
    rebase: undefined,
    record: undefined,
    users: en.why.users,
    audit: en.why.audit,
    networks: en.why.networks,
    models: en.why.models,
  },
  admin: {
    plan: undefined,
    fix: undefined,
    layout: undefined,
    rebase: undefined,
    record: undefined,
    users: undefined,
    audit: undefined,
    networks: undefined,
    models: undefined,
  },
}

const allowed = (over: Partial<PlanAllowed> = {}): PlanAllowed => ({
  edit: true,
  rebase: true,
  request: true,
  withdraw: false,
  sendBack: false,
  record: true,
  delete: true,
  takeOver: false,
  reasons: {},
  ...over,
})

const draft = (over: Partial<Plan> = {}): Plan =>
  ({
    id: 'p1',
    name: 'Expansion',
    baseRevision: '1',
    revision: '2',
    status: 'draft',
    allowed: allowed(),
    ...over,
  }) as Plan

describe('whyNot', () => {
  for (const role of Object.keys(EXPECTED) as Role[])
    for (const need of NEEDS)
      it(`${role} × ${need}`, () => {
        expect(whyNot(as(role), need)).toBe(EXPECTED[role][need])
      })

  it('says the Planner sentence word for word (the server’s)', () => {
    expect(PLANNER).toBe(
      'Viewers can look and trace; ask an Admin for Planner access.',
    )
    expect(en.why.networks).toBe(
      'Only Admins create, rename, recolour and remove networks.',
    )
  })

  it('is off for everything with no session', () => {
    for (const need of NEEDS) expect(whyNot(undefined, need)).toBeTruthy()
  })

  it('reads the plan’s edit reason for a requested draft that is not yours', () => {
    const waiting =
      "Pat Planner's draft waits for approval. Only Pat Planner can change it now."
    const plan = draft({
      approval: { state: 'requested' },
      allowed: allowed({
        edit: false,
        record: true,
        reasons: {
          edit: {
            code: 'draft_waiting',
            message: waiting,
            fields: { owner: 'Pat Planner' },
          },
        },
      }),
    })
    expect(whyNot(as('planner'), 'plan', plan)).toBe(waiting)
    expect(whyNot(as('editor'), 'plan', plan)).toBe(waiting)
    // Recording it is the Editor's: the plan allows it.
    expect(whyNot(as('editor'), 'record', plan)).toBeUndefined()
  })

  it('I1: Update draft reads the plan’s `allowed.rebase` and its sentence', () => {
    const waiting =
      "Pat Planner's draft waits for approval. Only Pat Planner can change it now."
    const plan = draft({
      allowed: allowed({
        rebase: false,
        reasons: { rebase: { code: 'draft_waiting', message: waiting } },
      }),
    })
    expect(whyNot(as('planner'), 'rebase', plan)).toBe(waiting)
    expect(whyNot(as('planner'), 'rebase', draft())).toBeUndefined()
    expect(whyNot(as('viewer'), 'rebase', draft())).toBe(PLANNER)
  })

  it('reads the plan’s record reason', () => {
    const plan = draft({
      allowed: allowed({
        record: false,
        reasons: {
          record: {
            code: 'record_not_requested',
            message: 'Only a requested draft, or your own, can be recorded.',
          },
        },
      }),
    })
    expect(whyNot(as('editor'), 'record', plan)).toBe(
      'Only a requested draft, or your own, can be recorded.',
    )
  })

  it('puts the role first: a Viewer gets the role’s sentence, not the plan’s', () => {
    const plan = draft({
      allowed: allowed({
        edit: false,
        reasons: { edit: { code: 'draft_waiting', message: 'waits' } },
      }),
    })
    expect(whyNot(as('viewer'), 'plan', plan)).toBe(PLANNER)
  })

  it('a draft without `allowed` is closed (final review M4); a fix in a plan goes by the role only', () => {
    expect(whyNot(as('planner'), 'plan', draft({ allowed: undefined }))).toBe(
      en.why.locked,
    )
    const locked = draft({
      allowed: allowed({ edit: false, reasons: {} }),
    })
    expect(whyNot(as('planner'), 'fix', locked)).toBeUndefined()
    // An edit refused with no reason still says something.
    expect(whyNot(as('planner'), 'plan', locked)).toBe(en.why.locked)
  })
})

describe('Guest Viewer', () => {
  it('a guest reads "Sign in to change this." for every need, on any plan', () => {
    for (const need of NEEDS) {
      expect(whyNot('guest', need)).toBe('Sign in to change this.')
      expect(whyNot('guest', need, { status: 'draft' } as Plan)).toBe(
        en.guest.why,
      )
    }
  })
})
