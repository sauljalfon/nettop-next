import { describe, expect, it } from 'vitest'
import { stripWords } from './stripWords'

const counts = { bb: 1, agg: 3, nodes: 4, switches: 9 }
const byKind = { 'no-uplink': 1, chained: 0, 'other-network': 0, 'no-bb': 1 }

describe("the tree's strip words (D66 R11, call 4; folded by fit)", () => {
  it('when the strip fits, says the counts whole and lists every kind', () => {
    const w = stripWords(false, counts, byKind, null)
    expect(w.counts).toEqual([
      { label: 'Backbone', full: 'Backbone', n: 1 },
      { label: 'Aggregation', full: 'Aggregation', n: 3 },
      { label: 'Nodes', full: 'Nodes', n: 4 },
      { label: 'Switches', full: 'Switches', n: 9 },
    ])
    expect(w.kinds).toEqual(['no-uplink', 'chained', 'other-network', 'no-bb'])
    expect(w.folded).toBeUndefined()
  })

  it('when it does not fit, says BB and AGG (the whole word as its title) and folds the zero kinds into one quiet chip', () => {
    const w = stripWords(true, counts, byKind, null)
    expect(w.counts.map((c) => c.label)).toEqual([
      'BB',
      'AGG',
      'Nodes',
      'Switches',
    ])
    expect(w.counts.map((c) => c.full)).toEqual([
      'Backbone',
      'Aggregation',
      'Nodes',
      'Switches',
    ])
    expect(w.kinds).toEqual(['no-uplink', 'no-bb'])
    expect(w.folded).toEqual({
      text: '2 kinds at 0',
      title: 'Chained only 0 · Only another network 0',
      said: 'Chained only 0, Only another network 0',
    })
  })

  it('says "1 kind at 0" for one, and folds nothing when no kind is 0', () => {
    const one = { ...byKind, chained: 2 }
    expect(stripWords(true, counts, one, null).folded).toEqual({
      text: '1 kind at 0',
      title: 'Only another network 0',
      said: 'Only another network 0',
    })
    const none = { 'no-uplink': 1, chained: 1, 'other-network': 1, 'no-bb': 1 }
    const w = stripWords(true, counts, none, null)
    expect(w.folded).toBeUndefined()
    expect(w.kinds).toHaveLength(4)
  })

  it('keeps a pressed kind at 0 on the strip, so it can be turned off', () => {
    const w = stripWords(true, counts, byKind, 'chained')
    expect(w.kinds).toEqual(['no-uplink', 'chained', 'no-bb'])
    expect(w.folded).toEqual({
      text: '1 kind at 0',
      title: 'Only another network 0',
      said: 'Only another network 0',
    })
  })

  it('leaves the Backbone out when the network has none', () => {
    const w = stripWords(false, { ...counts, bb: 0 }, byKind, null)
    expect(w.counts.map((c) => c.label)).toEqual([
      'Aggregation',
      'Nodes',
      'Switches',
    ])
  })
})
