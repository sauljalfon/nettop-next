import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import {
  activeDeviceCounts,
  MANAGE_NETWORKS,
  usagePieces,
  usageText,
  validateNetworkName,
} from './model'

const networks = [
  { id: 'a', name: 'Network A' },
  { id: 'b', name: 'Network B' },
]

describe('NET-04 the drawer lists each network with its active-device count', () => {
  it('counts active devices per network, never passive equipment', () => {
    const counts = activeDeviceCounts(acceptanceSnapshot())
    expect(counts.get('A')).toBe(5) // EDGE-17, AGG-03, AGG-08, AGG-15, BB-01
    expect(counts.get('B')).toBe(2) // EDGE-22, AGG-12
    expect(counts.size).toBe(2)
  })

  it('a network with no devices has no entry (read it as 0)', () => {
    const s = acceptanceSnapshot()
    s.networks = [
      ...s.networks,
      { id: 'C', name: 'Network C', color: '#c2542d' },
    ]
    expect(activeDeviceCounts(s).get('C') ?? 0).toBe(0)
  })

  it('the selector entry value cannot be a network ID', () => {
    expect(MANAGE_NETWORKS).toMatch(/^\W/)
  })
})

describe('NET-03 name validation mirrors the server rules', () => {
  it('accepts a new name and trims it', () => {
    expect(validateNetworkName('  Network C ', networks)).toBeUndefined()
  })

  it('rejects empty and blank names', () => {
    expect(validateNetworkName('', networks)).toBe('Enter a name.')
    expect(validateNetworkName('   ', networks)).toBe('Enter a name.')
  })

  it('counts characters, not bytes: 64 fit, 65 do not', () => {
    expect(validateNetworkName('é'.repeat(64), networks)).toBeUndefined()
    expect(validateNetworkName('é'.repeat(65), networks)).toBe(
      'Use 64 characters or fewer.',
    )
    expect(validateNetworkName('😀'.repeat(64), networks)).toBeUndefined()
  })

  it('rejects a name another network uses, ignoring case and spaces', () => {
    expect(validateNetworkName(' network a', networks)).toBe(
      '“network a” is already used by another network.',
    )
  })

  it('lets a network keep its own name or change only its case', () => {
    expect(validateNetworkName('Network A', networks, 'a')).toBeUndefined()
    expect(validateNetworkName('NETWORK A', networks, 'a')).toBeUndefined()
    expect(validateNetworkName('Network B', networks, 'a')).toBe(
      '“Network B” is already used by another network.',
    )
  })
})

describe('C1 usagePieces', () => {
  it('keeps each draft name as its own piece, never joined', () => {
    expect(
      usagePieces({
        installed: 2,
        drafts: [{ planId: 'p', name: 'הרחבה 3', switches: 1 }],
      }),
    ).toEqual([
      { text: '2 switches' },
      { text: ' and by ' },
      { text: '1 switch in the draft ' },
      { name: 'הרחבה 3' },
    ])
  })
})

describe('C1 usageText', () => {
  it('joins installed and draft parts like the server', () => {
    expect(
      usageText({
        installed: 12,
        drafts: [{ planId: 'p', name: 'Expansion', switches: 2 }],
      }),
    ).toBe('12 switches and by 2 switches in the draft Expansion')
  })
  it('uses the singular and skips a zero installed count', () => {
    expect(usageText({ installed: 1, drafts: [] })).toBe('1 switch')
    expect(
      usageText({
        installed: 0,
        drafts: [
          { planId: 'p', name: 'X', switches: 1 },
          { planId: 'q', name: 'Y', switches: 3 },
        ],
      }),
    ).toBe('1 switch in the draft X and by 3 switches in the draft Y')
  })
})
