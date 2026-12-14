// Test-only: the acceptance snapshot with made-up end devices and a Lancast.
import type { Equipment, Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from './acceptanceFixture'

/**
 * The acceptance snapshot plus made-up end devices in Rack A03: SRV-01 cabled to
 * EDGE-17 port 5; SRV-02 cabled to EDGE-17 port 6, then to EDGE-18 port 1 (a made-up
 * Network A access switch); SRV-09 cabled to nothing; RTR-SRV cabled straight to a
 * router (made up); LC-01, a Lancast whose rear 1 runs to EDGE-17 port 7.
 */
export function withEndDevices(): Snapshot {
  const snap = acceptanceSnapshot()
  const dev = (
    id: string,
    deviceType: Equipment['deviceType'],
    role: Equipment['role'] = 'access',
  ): Equipment => ({
    id,
    name: id,
    kind: 'switch',
    role,
    networkId: 'A',
    deviceType,
    rackId: 'rack-a03',
    unit: 1,
    height: 1,
  })
  snap.equipment.push(
    dev('SRV-01', 'server'),
    dev('SRV-02', 'server'),
    dev('SRV-09', 'server'),
    dev('SRV-R', 'server'),
    dev('EDGE-18', 'switch'),
    dev('RTR-09', 'router', 'backbone'),
    {
      id: 'LC-01',
      name: 'LC-01',
      kind: 'panel',
      role: 'passive',
      deviceType: 'lancast',
      rackId: 'rack-a03',
      unit: 1,
      height: 1,
    },
  )
  const port = (eq: string, n: number) => {
    snap.endpoints.push({
      id: `${eq}:p${n}`,
      equipmentId: eq,
      // EDGE-18's ports read as the backend writes a new port's: "Port 1".
      label: eq === 'EDGE-18' ? `Port ${n}` : String(n),
    })
    return `${eq}:p${n}`
  }
  for (const n of [5, 6, 7]) {
    if (!snap.endpoints.some((e) => e.id === `EDGE-17:p${n}`))
      port('EDGE-17', n)
  }
  const cable = (id: string, a: string, b: string) =>
    snap.links.push({ id, kind: 'cable', a, b })
  cable('x1', port('SRV-01', 1), 'EDGE-17:p5')
  cable('x2', port('SRV-02', 1), 'EDGE-17:p6')
  cable('x3', port('SRV-02', 2), port('EDGE-18', 1))
  port('SRV-09', 1)
  cable('x4', port('SRV-R', 1), port('RTR-09', 1))
  snap.endpoints.push(
    {
      id: 'LC-01:1:f',
      equipmentId: 'LC-01',
      label: '1 front',
      position: 1,
      side: 'front',
    },
    {
      id: 'LC-01:1:r',
      equipmentId: 'LC-01',
      label: '1 rear',
      position: 1,
      side: 'rear',
    },
  )
  snap.links.push({
    id: 'LC-01:1:bridge',
    kind: 'internal',
    a: 'LC-01:1:f',
    b: 'LC-01:1:r',
  })
  cable('x5', 'LC-01:1:r', 'EDGE-17:p7')
  return snap
}
