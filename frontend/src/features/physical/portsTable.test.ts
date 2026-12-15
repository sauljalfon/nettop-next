import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import { indexSnapshot } from '../map/snapshotIndex'
import { physicalSnapshot, withFullHdf } from './testFixture'
import {
  noPathLine,
  portsHead,
  portsTable,
  revealRow,
  rovingTo,
  tabStop,
} from './portsTable'

const base = withFullHdf(physicalSnapshot(), 'HDF-01', 4)
// EDGE-17 (24 ports, 1–3 cabled) with port 1's cable taken away: free.
const s = {
  ...base,
  links: base.links
    .filter((l) => l.id !== 'A01')
    .map((l) => (l.id === 'A05' ? { ...l, label: 'cab-205' } : l)),
}
const index = indexSnapshot(s)

describe('R7 the ports table of an equipment page', () => {
  it('an access switch: cabled first, then port order; far ends, cables, networks and the ↑ mark', () => {
    const rows = portsTable(
      index,
      'EDGE-17',
      undefined,
      new Set(['EDGE-17:p2']),
    )
    expect(rows).toHaveLength(24)
    expect(rows.slice(0, 5).map((r) => r.endpointId)).toEqual([
      'EDGE-17:p2',
      'EDGE-17:p3',
      'EDGE-17:p1',
      'EDGE-17:p4',
      'EDGE-17:p5',
    ])
    expect(rows.at(-1)!.endpointId).toBe('EDGE-17:p24')
    expect(rows.slice(0, 3).map((r) => r.state)).toEqual([
      'cabled',
      'cabled',
      'free',
    ])
    const [p2, p3, p1] = rows
    expect(p2.port).toEqual([{ name: '2' }])
    // The cable: its label, else its ID.
    expect(p2.cable).toBe('cab-205')
    expect(p3.cable).toBe('A09')
    expect(p2.far).toEqual({
      name: [{ name: 'PANEL-A' }],
      port: [{ name: '2 front' }],
    })
    expect(p2.networkId).toBe('A')
    expect(p2.up).toBe(true)
    expect(p3.up).toBe(false)
    // A free port has no cable, no far end and no network.
    expect(p1).toMatchObject({
      cable: null,
      far: null,
      networkId: null,
      up: false,
    })
  })

  it('an HDF lists the positions of the side shown, by row, column and position', () => {
    const rear = portsTable(index, 'HDF-01', 'rear')
    expect(rear).toHaveLength(96)
    expect(rear.every((r) => r.endpointId.endsWith(':r'))).toBe(true)
    const cabled = rear.filter((r) => r.state === 'cabled')
    expect(cabled.map((r) => piecesText(r.port))).toEqual([
      '1A/2',
      '2D/4',
      '3C/2',
      '3C/5',
    ])
    expect(piecesText(rear[4].port)).toBe('1A/1')
    expect(piecesText(rear[5].port)).toBe('1A/3')
    const c5 = cabled[3]
    expect(c5.far).toEqual({
      name: [{ name: 'PANEL-A' }],
      port: [{ name: '1 rear' }],
    })
    const front = portsTable(index, 'HDF-01', 'front')
    expect(front.every((r) => r.endpointId.endsWith(':f'))).toBe(true)
  })

  it('a panel side lists its positions by number', () => {
    const rows = portsTable(index, 'PANEL-A', 'front')
    expect(rows.slice(0, 4).map((r) => piecesText(r.port))).toEqual([
      '2',
      '3',
      '1',
      '4',
    ])
    expect(rows.filter((r) => r.state === 'cabled')).toHaveLength(2)
  })

  it('a server: its ports, all free', () => {
    const server = {
      ...s,
      equipment: [
        ...s.equipment,
        {
          ...s.equipment.find((e) => e.id === 'EDGE-17')!,
          id: 'SRV-1',
          name: 'SRV-1',
          deviceType: 'server' as const,
          role: 'none',
        },
      ],
      endpoints: [
        ...s.endpoints,
        { id: 'SRV-1:p2', equipmentId: 'SRV-1', label: 'eth1' },
        { id: 'SRV-1:p1', equipmentId: 'SRV-1', label: 'eth0' },
      ],
    }
    const rows = portsTable(indexSnapshot(server), 'SRV-1')
    expect(rows.map((r) => piecesText(r.port))).toEqual(['eth0', 'eth1'])
    expect(rows.every((r) => r.state === 'free')).toBe(true)
  })

  it('a rack item has no rows', () => {
    expect(portsTable(index, 'NOPE')).toEqual([])
  })

  it('the head counts them', () => {
    const rows = portsTable(index, 'EDGE-17')
    expect(portsHead(rows)).toBe(
      '24 · 2 cabled · 22 free · a row chooses its jack',
    )
  })
})

describe('R7 a free jack chosen: one line instead of the path', () => {
  it('names the port or position', () => {
    expect(noPathLine('switch', '4')).toBe(
      'Port 4 has no cable, so it has no path.',
    )
    expect(noPathLine('switch', 'Gi1/0/4')).toBe(
      'Gi1/0/4 has no cable, so it has no path.',
    )
    expect(noPathLine('panel', '7')).toBe(
      'Position 7 has no cable, so it has no path.',
    )
    expect(noPathLine('hdf', '1A / 3')).toBe(
      'Position 1A / 3 has no cable, so it has no path.',
    )
  })
})

describe('R7 the table keeps one tab stop that follows the chosen jack', () => {
  const rows = portsTable(index, 'EDGE-17')
  it('the chosen row, else the first', () => {
    expect(tabStop(rows, undefined, 'EDGE-17:p5')).toBe('EDGE-17:p5')
    expect(tabStop(rows, undefined, undefined)).toBe(rows[0].endpointId)
  })
  it('a row moved to with the arrows, while the choice is the one it was moved under', () => {
    const focus = { id: 'EDGE-17:p7', under: 'EDGE-17:p5' }
    expect(tabStop(rows, focus, 'EDGE-17:p5')).toBe('EDGE-17:p7')
  })
  it('a jack chosen on the face since then wins: the stop is never stale', () => {
    const focus = { id: 'EDGE-17:p7', under: 'EDGE-17:p5' }
    expect(tabStop(rows, focus, 'EDGE-17:p9')).toBe('EDGE-17:p9')
  })
})

describe('R7 the chosen row comes into view inside the table box only', () => {
  // The box shows 0–416 px of its content; the sticky head is 32 px.
  const box = { top: 100, bottom: 516, scrollTop: 0, head: 32 }
  it('a row in view: no scroll', () => {
    expect(revealRow({ top: 200, bottom: 232 }, box)).toBeUndefined()
  })
  it('a row below: scrolled up to the bottom edge', () => {
    expect(revealRow({ top: 600, bottom: 632 }, box)).toBe(116)
  })
  it('a row above, or under the sticky head: scrolled down to below the head', () => {
    expect(
      revealRow({ top: 110, bottom: 142 }, { ...box, scrollTop: 300 }),
    ).toBe(278)
  })
})

describe('rovingTo: the row ↑ ↓ Home End move to, in the ports table and the rack list', () => {
  it('steps and stops at the ends; Home and End jump; other keys do nothing', () => {
    expect(rovingTo('ArrowDown', 1, 4)).toBe(2)
    expect(rovingTo('ArrowDown', 3, 4)).toBe(3)
    expect(rovingTo('ArrowUp', 1, 4)).toBe(0)
    expect(rovingTo('ArrowUp', 0, 4)).toBe(0)
    expect(rovingTo('Home', 2, 4)).toBe(0)
    expect(rovingTo('End', 0, 4)).toBe(3)
    expect(rovingTo('Enter', 1, 4)).toBeUndefined()
    expect(rovingTo('ArrowDown', 0, 0)).toBeUndefined()
  })
})
