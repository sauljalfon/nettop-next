import { networksOf, sharesNetwork } from '../../shared/networks'
import type { SnapshotIndex } from './snapshotIndex'

/**
 * The networks of an endpoint for a cable's colour and count: the circuit
 * network of a passive endpoint, else the networks of a non-passive owner (a
 * router's or firewall's are several, its own first), else none. Presentation
 * only; it never feeds traversal.
 */
export function endpointNetworks(
  index: SnapshotIndex,
  endpointId: string,
): string[] {
  const circuit = index.circuits.get(endpointId)
  if (circuit) return [circuit]
  const e = index.equipment.get(index.owner.get(endpointId) ?? '')
  return e && e.role !== 'passive' ? networksOf(index, e) : []
}

/** The first of `endpointNetworks`: an endpoint's own network, or undefined. */
export function endpointNetwork(
  index: SnapshotIndex,
  endpointId: string,
): string | undefined {
  return endpointNetworks(index, endpointId)[0]
}

/**
 * The network of a cable, and whether it joins two networks. Two ends agree
 * when they share any network, and the cable then takes the shared one (the
 * first of the A end's); an end without a network never disagrees.
 */
export function cableNetwork(
  index: SnapshotIndex,
  a: string,
  b: string,
): { network?: string; mixed: boolean } {
  const na = endpointNetworks(index, a)
  const nb = endpointNetworks(index, b)
  if (na.length > 0 && nb.length > 0 && !sharesNetwork(na, nb))
    return { network: undefined, mixed: true }
  return {
    network: na.find((n) => nb.includes(n)) ?? na[0] ?? nb[0],
    mixed: false,
  }
}
