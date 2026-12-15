import { describe, expect, it } from 'vitest'
import type { Plan } from '../shared/types'
import {
  backgroundPlansFit,
  canEditDraft,
  loadError,
  pickPlan,
  workspaceReady,
} from './planState'

const plan = (id: string, extra: Partial<Plan> = {}) =>
  ({
    id,
    name: id,
    baseRevision: 'r1',
    revision: '3',
    status: 'draft',
    ...extra,
  }) as Plan

describe('pickPlan', () => {
  const drafts = [plan('a'), plan('b')]
  it('picks the chosen draft', () => {
    expect(pickPlan(drafts, 'b')?.id).toBe('b')
  })
  it('picks the first draft when none is chosen', () => {
    expect(pickPlan(drafts, '')?.id).toBe('a')
  })
  it('picks nothing when the chosen draft is gone', () => {
    expect(pickPlan(drafts, 'z')).toBeUndefined()
  })
})

describe('workspaceReady', () => {
  const all = {
    installed: true,
    plans: true,
    topology: true,
    context: 'installed' as const,
    selectedID: undefined,
    stale: false,
  }
  it('is ready with everything loaded', () => {
    expect(workspaceReady(all)).toBe(true)
  })
  it('waits for Installed and the plans', () => {
    expect(workspaceReady({ ...all, installed: false })).toBe(false)
    expect(workspaceReady({ ...all, plans: false })).toBe(false)
  })
  it('waits for the topology on Installed and on a current draft', () => {
    expect(workspaceReady({ ...all, topology: false })).toBe(false)
    expect(
      workspaceReady({
        ...all,
        context: 'planned',
        selectedID: 'a',
        topology: false,
      }),
    ).toBe(false)
  })
  it('does not wait for a stale draft or no draft', () => {
    const planned = { ...all, context: 'planned' as const, topology: false }
    expect(workspaceReady({ ...planned, selectedID: 'a', stale: true })).toBe(
      true,
    )
    expect(workspaceReady(planned)).toBe(true)
  })
})

describe('loadError', () => {
  const t = new Error('t')
  const i = new Error('i')
  const p = new Error('p')
  it('prefers the topology, then Installed, then the plans', () => {
    expect(loadError('installed', false, t, i, p)).toBe(t)
    expect(loadError('installed', false, null, i, p)).toBe(i)
    expect(loadError('installed', false, null, null, p)).toBe(p)
  })
  it("ignores a stale draft's topology", () => {
    expect(loadError('planned', true, t, null, null)).toBeUndefined()
    expect(loadError('planned', true, t, i, null)).toBe(i)
  })
})

describe('canEditDraft', () => {
  const p = plan('a', { baseRevision: 'r1', revision: '3' })
  it('edits the drawn draft', () => {
    expect(canEditDraft(p, 'r1/a@3', false)).toBe(true)
  })
  it('not while a move is saving, nor on another revision, nor outside a plan', () => {
    expect(canEditDraft(p, 'r1/a@3', true)).toBe(false)
    expect(canEditDraft(p, 'r1/a@2', false)).toBe(false)
    expect(canEditDraft(undefined, 'r1', false)).toBe(false)
  })
  it('M7 T6: not when the role or the draft says why not', () => {
    expect(
      canEditDraft(p, 'r1/a@3', false, 'Viewers can look and trace.'),
    ).toBe(false)
    expect(canEditDraft(p, 'r1/a@3', false, undefined)).toBe(true)
  })
})

describe('backgroundPlansFit (review minor 8)', () => {
  it('writes a background read only when nothing newer came and nothing is being saved', () => {
    expect(
      backgroundPlansFit({ started: 100, updatedAt: 90, mutating: 0 }),
    ).toBe(true)
    // A read or a save landed after this one started: it is newer.
    expect(
      backgroundPlansFit({ started: 100, updatedAt: 120, mutating: 0 }),
    ).toBe(false)
    // An edit is on its way: its answer decides.
    expect(
      backgroundPlansFit({ started: 100, updatedAt: 90, mutating: 1 }),
    ).toBe(false)
  })
})
