import { describe, expect, it, vi } from 'vitest'
import type { Plan } from '../../shared/types'
import { createWithdrawConfirm, needsWithdraw } from './withdrawConfirm'

const base = {
  id: 'p1',
  name: 'D',
  baseRevision: '1',
  revision: '1',
  status: 'draft',
  equipment: [],
  subpanels: [],
  endpoints: [],
  links: [],
} as Plan

describe('needsWithdraw: an edit of one’s own requested draft asks first', () => {
  it('only a requested draft its user may withdraw', () => {
    expect(needsWithdraw(base)).toBe(false)
    expect(
      needsWithdraw({
        ...base,
        approval: { state: 'requested' },
        allowed: { withdraw: true } as Plan['allowed'],
      }),
    ).toBe(true)
    // Another's requested draft: the server refuses the edit; nothing to ask.
    expect(
      needsWithdraw({
        ...base,
        approval: { state: 'requested' },
        allowed: { withdraw: false } as Plan['allowed'],
      }),
    ).toBe(false)
    expect(needsWithdraw({ ...base, approval: { state: 'sent_back' } })).toBe(
      false,
    )
  })
})

describe('withdrawConfirm', () => {
  it('review minor 7: a reset (sign-out) answers an open ask no and forgets every choice', async () => {
    const store = createWithdrawConfirm()
    const p = {
      ...base,
      approval: { state: 'requested' as const },
      allowed: { withdraw: true } as Plan['allowed'],
    }
    const a = store.ask(p)
    store.answer(true)
    await a
    const open = store.ask({ ...p, id: 'other' })
    store.reset()
    await expect(open).resolves.toBe(false)
    expect(store.get()).toBeUndefined()
    const again = store.ask(p)
    expect(store.get()?.plan).toBe(p)
    store.answer(false)
    await again
  })
  it('asks, and answers what the user chose', async () => {
    const store = createWithdrawConfirm()
    const seen = vi.fn()
    store.subscribe(seen)
    const answer = store.ask(base)
    expect(store.get()?.plan).toBe(base)
    store.answer(true)
    await expect(answer).resolves.toBe(true)
    expect(store.get()).toBeUndefined()
    expect(seen).toHaveBeenCalledTimes(2)
  })
  it('a second ask while one is open answers the first no', async () => {
    const store = createWithdrawConfirm()
    const first = store.ask(base)
    const second = store.ask(base)
    await expect(first).resolves.toBe(false)
    store.answer(false)
    await expect(second).resolves.toBe(false)
  })
  it('once the user chose to edit, the same draft revision does not ask again', async () => {
    const store = createWithdrawConfirm()
    const p = {
      ...base,
      approval: { state: 'requested' as const },
      allowed: { withdraw: true } as Plan['allowed'],
    }
    const a = store.ask(p)
    store.answer(true)
    await a
    await expect(store.ask(p)).resolves.toBe(true)
  })
})
