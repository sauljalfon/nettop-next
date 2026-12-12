import { isEndDevice, isOnTree } from '../../shared/equipment'
import type { Endpoint } from '../../shared/types'
import { followPort } from '../paths/follow'
import type { SnapshotIndex } from './snapshotIndex'

/** One cable of a server or other device to the first active device it reaches. */
export interface EndLink {
  /** The server or other device. */
  deviceId: string
  /** The first active device (a switch, AGG, router or firewall) the walk reaches. */
  switchId: string
  /** That device's port (an endpoint ID). */
  switchPort: string
}

export interface EndDevices {
  /** Each active device, with the end devices cabled to it, by device name then port. */
  behind: ReadonlyMap<string, EndLink[]>
  /** Each end device, with where each of its ports leads, in the device's own port order. */
  wayUp: ReadonlyMap<string, EndLink[]>
}

const cache = new WeakMap<SnapshotIndex, EndDevices>()

const portOrder = (a: Endpoint, b: Endpoint) =>
  (a.position ?? Infinity) - (b.position ?? Infinity) ||
  a.label.localeCompare(b.label, undefined, { numeric: true }) ||
  a.id.localeCompare(b.id)

/**
 * Where every server and other device is cabled: from each of its ports, over
 * stored cables and bridges through any passives, to the first active device.
 * A port that reaches nothing, or another end device, has no link. Built once
 * per snapshot index and remembered; one walk per cabled port, never a scan of
 * all equipment or cables per device.
 */
export function endDevices(index: SnapshotIndex): EndDevices {
  const known = cache.get(index)
  if (known) return known
  const ends = [...index.equipment.values()]
    .filter(isEndDevice)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  const behind = new Map<string, EndLink[]>()
  const wayUp = new Map<string, EndLink[]>()
  for (const e of ends) {
    const ports = [...(index.lookup.byEquipment.get(e.id) ?? [])].sort(
      portOrder,
    )
    for (const p of ports) {
      if (!index.cableByEndpoint.has(p.id)) continue
      const end = followPort(index, p.id).end
      if (end.kind !== 'switch' && end.kind !== 'destination') continue
      const far = index.equipment.get(index.owner.get(end.endpointId) ?? '')
      if (!far || !isOnTree(far)) continue
      const link: EndLink = {
        deviceId: e.id,
        switchId: far.id,
        switchPort: end.endpointId,
      }
      const up = wayUp.get(e.id)
      if (up) up.push(link)
      else wayUp.set(e.id, [link])
      const list = behind.get(far.id)
      if (list) list.push(link)
      else behind.set(far.id, [link])
    }
  }
  const result = { behind, wayUp }
  cache.set(index, result)
  return result
}
