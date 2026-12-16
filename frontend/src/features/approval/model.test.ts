import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type {
  Ability,
  Plan,
  PlanAllowed,
  PlanRefusal,
  UserRef,
} from '../../shared/types'
import { changesView, planMenu, requestedDrafts, sentBackSince } from './model'

const pat: UserRef = { id: 'u-pat', displayName: 'Pat Planner' }
const quinn: UserRef = { id: 'u-quinn', displayName: 'Quinn Other' }
const eden: UserRef = { id: 'u-eden', displayName: 'Eden Editor' }
const now = new Date(2026, 11, 15, 12, 0)
const today = (h: number, m: number) =>
  new Date(2026, 11, 15, h, m).toISOString()

const refusal = (code: string, message: string): PlanRefusal => ({
  code,
  message,
})
const VIEWER = 'Viewers can look and trace; ask an Admin for Planner access.'
const WAITING =
  'Pat Planner’s draft waits for approval. Only Pat Planner can change it now.'
const OWNER_ONLY = 'Pat Planner’s draft. Only its owner requests approval.'

function allowed(
  on: Partial<
    Record<Exclude<keyof PlanAllowed, 'reason' | 'reasons'>, boolean>
  >,
  reasons: PlanAllowed['reasons'] = {},
): PlanAllowed {
  return {
    edit: false,
    rebase: false,
    request: false,
    withdraw: false,
    sendBack: false,
    record: false,
    delete: false,
    takeOver: false,
    ...on,
    reasons,
  }
}

function plan(over: Partial<Plan> = {}): Plan {
  return {
    id: 'p1',
    name: 'Building A equipment',
    baseRevision: '7',
    revision: '3',
    status: 'draft',
    createdBy: pat,
    equipment: [
      {
        id: 'e1',
        name: 'EDGE-18',
        kind: 'switch',
        role: 'access',
        networkId: 'A',
        rackId: 'r1',
        unit: 5,
        height: 1,
      },
    ],
    subpanels: [],
    endpoints: [],
    links: [],
    ...over,
  }
}

const roles: Record<string, Ability[]> = {
  viewer: [],
  planner: ['plan', 'fix'],
  editor: ['plan', 'fix', 'record'],
}
const canOf = (role: keyof typeof roles) => (a: Ability) =>
  roles[role].includes(a)

const requested = {
  state: 'requested' as const,
  requestedAt: today(10, 42),
  requestNote: 'EDGE-18 and PANEL-C are in the rack and patched.',
}

describe('changesView (the demo’s steps 4–6)', () => {
  it('the owner on a plain draft: her name in the head, Request approval', () => {
    const v = changesView(
      plan({ allowed: allowed({ edit: true, request: true }) }),
      pat,
      now,
    )
    expect(piecesText(v.head)).toBe('Pat Planner’s draft')
    expect(v.head[0]).toEqual({ name: 'Pat Planner' })
    expect(v.banner).toBeUndefined()
    expect(v.foot).toEqual({ kind: 'request', disabled: false })
    expect(v.editable).toBe(true)
  })

  it('an empty draft of hers: Request approval is off', () => {
    const v = changesView(
      plan({
        equipment: [],
        allowed: allowed(
          { edit: true },
          { request: refusal('draft_empty', 'This draft has no changes.') },
        ),
      }),
      pat,
      now,
    )
    expect(v.foot).toEqual({
      kind: 'request',
      disabled: true,
      why: 'This draft has no changes.',
    })
  })

  it('the owner on her requested draft: the waiting banner with Withdraw, no foot button', () => {
    const v = changesView(
      plan({
        approval: requested,
        requestedBy: pat,
        allowed: allowed({ edit: true, withdraw: true }),
      }),
      pat,
      now,
    )
    expect(v.banner?.kind).toBe('waiting')
    expect(piecesText(v.banner!.title)).toBe(
      'Waiting for approval · requested by Pat to Editors',
    )
    expect(v.banner).toMatchObject({
      when: 'Today 10:42',
      note: requested.requestNote,
      withdraw: true,
    })
    expect(v.foot).toEqual({ kind: 'waiting' })
    expect(v.editable).toBe(true)
  })

  it('another Planner on a requested draft: read-only, the banner without Withdraw, the owner line', () => {
    const v = changesView(
      plan({
        approval: requested,
        requestedBy: pat,
        allowed: allowed(
          {},
          {
            edit: refusal('draft_waiting', WAITING),
            request: refusal('draft_owner', OWNER_ONLY),
          },
        ),
      }),
      quinn,
      now,
    )
    expect(v.editable).toBe(false)
    expect(v.banner).toMatchObject({ kind: 'waiting', withdraw: false })
    expect(v.foot).toEqual({ kind: 'not-yours', why: OWNER_ONLY })
    expect(v.why).toBe(WAITING)
  })

  it('an Editor on a requested draft: Review and Send back…', () => {
    const v = changesView(
      plan({
        approval: requested,
        requestedBy: pat,
        allowed: allowed(
          { rebase: true, sendBack: true, record: true },
          { edit: refusal('draft_waiting', WAITING) },
        ),
      }),
      eden,
      now,
    )
    expect(v.foot).toEqual({ kind: 'review', sendBack: true })
    expect(v.editable).toBe(false)
  })

  it('an Editor on a draft whose owner can no longer work on it: Take over, asked first', () => {
    const v = changesView(
      plan({
        allowed: allowed({ takeOver: true, record: true }),
      }),
      eden,
      now,
    )
    expect(v.takeOver).toBeDefined()
    expect(v.takeOver!.title).toEqual([
      { text: 'Take over ' },
      { name: 'Building A equipment' },
      { text: '?' },
    ])
    expect(v.takeOver!.body).toEqual([
      { name: 'Pat Planner' },
      {
        text: ' can no longer work on this draft. You become its owner; a waiting request or a send-back note is dropped.',
      },
    ])
    expect(piecesText(v.takeOver!.body)).toBe(
      'Pat Planner can no longer work on this draft. You become its owner; a waiting request or a send-back note is dropped.',
    )
  })

  it('no Take over unless the server allows it', () => {
    const v = changesView(
      plan({ allowed: allowed({ record: true }) }),
      eden,
      now,
    )
    expect(v.takeOver).toBeUndefined()
  })

  it('an Editor on his own draft: Review and record', () => {
    const v = changesView(
      plan({
        createdBy: eden,
        allowed: allowed({ edit: true, request: true, record: true }),
      }),
      eden,
      now,
    )
    expect(v.foot).toEqual({ kind: 'review-and-record' })
  })

  it('the owner after a send-back: the sent-back banner and Request approval again', () => {
    const v = changesView(
      plan({
        approval: {
          state: 'sent_back',
          sentBackBy: eden,
          sentBackAt: today(11, 15),
          sentBackNote: 'Port 1 goes to position 2.',
        },
        allowed: allowed({ edit: true, request: true }),
      }),
      pat,
      now,
    )
    expect(v.banner).toMatchObject({
      kind: 'sent-back',
      when: 'Today 11:15',
      note: 'Port 1 goes to position 2.',
    })
    expect(piecesText(v.banner!.title)).toBe('Sent back by Eden Editor')
    expect(v.foot).toEqual({ kind: 'request-again', disabled: false })
  })

  it('a draft from before accounts (answer 3): no owner in the head; a Planner may request it', () => {
    const v = changesView(
      plan({
        createdBy: undefined,
        allowed: allowed({ edit: true, request: true }),
      }),
      quinn,
      now,
    )
    expect(v.head).toEqual([])
    expect(v.foot).toEqual({ kind: 'request', disabled: false })
  })

  it('a draft from before accounts and an Editor: Review and record', () => {
    const v = changesView(
      plan({
        createdBy: undefined,
        allowed: allowed({ edit: true, request: true, record: true }),
      }),
      eden,
      now,
    )
    expect(v.foot).toEqual({ kind: 'review-and-record' })
  })

  it('a Viewer: locked, with the server’s sentence', () => {
    const v = changesView(
      plan({
        allowed: allowed(
          {},
          {
            edit: refusal('role', VIEWER),
            request: refusal('role', VIEWER),
          },
        ),
      }),
      quinn,
      now,
    )
    expect(v.foot).toEqual({ kind: 'locked', why: VIEWER })
    expect(v.editable).toBe(false)
  })

  it('another Planner on a plain draft: may edit; only the owner requests', () => {
    const v = changesView(
      plan({
        allowed: allowed(
          { edit: true },
          { request: refusal('draft_owner', OWNER_ONLY) },
        ),
      }),
      quinn,
      now,
    )
    expect(v.editable).toBe(true)
    expect(v.foot).toEqual({ kind: 'not-yours', why: OWNER_ONLY })
  })
})

describe('planMenu', () => {
  const plans: Plan[] = [
    plan({ id: 'a', name: 'A', approval: requested, requestedBy: pat }),
    plan({
      id: 'b',
      name: 'B',
      createdBy: quinn,
      approval: { state: 'sent_back', sentBackBy: eden },
    }),
    plan({ id: 'c', name: 'C', createdBy: undefined }),
    plan({ id: 'r', name: 'R', status: 'recorded' }),
  ]
  it('counts the requested drafts for Editors and Admins only', () => {
    expect(planMenu(plans, canOf('editor')).requested).toBe(1)
    expect(planMenu(plans, canOf('planner')).requested).toBeUndefined()
  })
  it('lists each draft with its owner and state; recorded plans are not drafts', () => {
    const { drafts } = planMenu(plans, canOf('planner'))
    expect(drafts.map((d) => d.id)).toEqual(['a', 'b', 'c'])
    expect(drafts.map((d) => piecesText(d.state))).toEqual([
      'Pat Planner · Waiting for approval',
      'Quinn Other · Sent back',
      '1 change',
    ])
    expect(drafts[0].owner).toEqual(pat)
  })
})

describe('requestedDrafts', () => {
  it('lists the requested drafts, oldest request first', () => {
    const list = requestedDrafts([
      plan({
        id: 'late',
        approval: { ...requested, requestedAt: today(11, 0) },
      }),
      plan({ id: 'plain' }),
      plan({
        id: 'early',
        approval: { ...requested, requestedAt: today(9, 0) },
      }),
    ])
    expect(list.map((p) => p.id)).toEqual(['early', 'late'])
  })
})

describe('sentBackSince', () => {
  const back = (id: string, at: string, owner = pat): Plan =>
    plan({
      id,
      name: `Draft ${id}`,
      createdBy: owner,
      approval: { state: 'sent_back', sentBackBy: eden, sentBackAt: at },
    })
  it('one line per own draft sent back since the previous sign-in', () => {
    const lines = sentBackSince(
      [
        back('old', today(8, 0)),
        back('new', today(11, 0)),
        back('other', today(11, 0), quinn),
        plan({ id: 'plain' }),
      ],
      pat,
      today(10, 0),
    )
    expect(lines.map(piecesText)).toEqual([
      'Sent back by Eden Editor: Draft new',
    ])
  })
  it('with no previous sign-in, every own sent-back draft', () => {
    expect(
      sentBackSince([back('old', today(8, 0))], pat, undefined),
    ).toHaveLength(1)
  })
})
