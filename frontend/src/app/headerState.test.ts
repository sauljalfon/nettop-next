import { describe, expect, it } from 'vitest'
import { chosenNetwork, tabTitleView } from './headerState'

describe('chosenNetwork', () => {
  const networks = [{ id: 'n1' }, { id: 'n2' }]
  it('keeps a network that exists', () => {
    expect(chosenNetwork(networks, 'n2')).toBe('n2')
  })
  it('falls back to the first network when the chosen one is gone', () => {
    expect(chosenNetwork(networks, 'gone')).toBe('n1')
  })
  it('is All networks without a choice', () => {
    expect(chosenNetwork(networks, undefined)).toBeUndefined()
  })
})

describe('tabTitleView', () => {
  it('names each view', () => {
    expect(tabTitleView('trace')).toBe('Trace')
    expect(tabTitleView('models')).toBe('Device models')
    expect(tabTitleView('physical')).toBe('Physical')
    expect(tabTitleView('inventory')).toBe('Inventory')
    expect(tabTitleView('conceptual')).toBe('Map')
    expect(tabTitleView('requests')).toBe('Requested drafts')
    expect(tabTitleView('users')).toBe('Users')
    expect(tabTitleView('audit')).toBe('Audit')
    expect(tabTitleView('review')).toBe('Review')
  })
})
