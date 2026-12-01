import { endpointNetwork } from '../map/circuitNetwork'
import type { SnapshotIndex } from '../map/snapshotIndex'

/** One end of a cable: the equipment and the port, kept apart so each is drawn as a name. */
export interface CableEnd {
  side: 'A' | 'B'
  equipmentName: string
  port: string
}

/** What the cable card shows (D52): the cable's label or ID, network, status, notes and both ends. */
export interface CableCardModel {
  /** The label when the cable has one, else its ID. */
  title: string
  id: string
  network?: { id: string; name: string }
  /** Capitalised; empty when unset. */
  status: string
  notes: string
  ends: [CableEnd, CableEnd]
}

const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

/** The rows of a cable's card; absent when the cable is not in the snapshot. */
export function cableCardModel(
  index: SnapshotIndex,
  linkId: string,
): CableCardModel | undefined {
  const link = index.cableById.get(linkId)
  if (!link) return undefined
  const end = (side: 'A' | 'B', endpointId: string): CableEnd => {
    const p = index.lookup.endpoints.get(endpointId)
    return {
      side,
      equipmentName: index.equipment.get(p?.equipmentId ?? '')?.name ?? '',
      port: p?.label ?? endpointId,
    }
  }
  const networkId =
    endpointNetwork(index, link.a) ?? endpointNetwork(index, link.b)
  const label = link.label?.trim()
  return {
    title: label ? label : link.id,
    id: link.id,
    ...(networkId
      ? {
          network: {
            id: networkId,
            name: index.networkNames.get(networkId) ?? networkId,
          },
        }
      : {}),
    status: cap(link.status),
    notes: link.notes?.trim() ?? '',
    ends: [end('A', link.a), end('B', link.b)],
  }
}
