import type { Equipment, Snapshot } from './types'

/** Every active device's networks, by equipment ID; absent for passives and rack items. */
export type NetworkLookup = ReadonlyMap<string, readonly string[]>

/**
 * The twin of the backend's `topology.NetworksOf`, for every equipment in one
 * pass: the device's own `networkId`, then a router's or firewall's extras from
 * `snapshot.equipmentNetworks` in the snapshot's network order (a network the
 * snapshot does not list comes last, sorted). Build it once per snapshot (the
 * snapshot index holds one); never call a per-device scan in a loop.
 */
export function networkLookup(s: Snapshot): NetworkLookup {
  const extras = new Map<string, Set<string>>()
  for (const x of s.equipmentNetworks ?? []) {
    const set = extras.get(x.equipmentId)
    if (set) set.add(x.networkId)
    else extras.set(x.equipmentId, new Set([x.networkId]))
  }
  const out = new Map<string, readonly string[]>()
  for (const e of s.equipment) {
    if (!e.networkId) continue
    const list = [e.networkId]
    const extra = new Set(extras.get(e.id))
    for (const n of s.networks)
      if (extra.has(n.id) && n.id !== e.networkId) {
        list.push(n.id)
        extra.delete(n.id)
      }
    extra.delete(e.networkId)
    list.push(...[...extra].sort())
    out.set(e.id, list)
  }
  return out
}

// Assumes a snapshot is never mutated in place; a caller that has an index
// should pass the index instead.
const cache = new WeakMap<Snapshot, NetworkLookup>()

/**
 * The networks of an equipment: its own `networkId` first, then a router's or
 * firewall's others. A passive or a rack item has none. Give it the snapshot
 * index (its lookup is built once per snapshot) or a snapshot (built once per
 * snapshot object and remembered).
 */
export function networksOf(
  from: { networksByEquipment: NetworkLookup } | Snapshot,
  e: Pick<Equipment, 'id'>,
): string[] {
  let lookup: NetworkLookup
  if ('networksByEquipment' in from) lookup = from.networksByEquipment
  else {
    lookup = cache.get(from) ?? networkLookup(from)
    cache.set(from, lookup)
  }
  return [...(lookup.get(e.id) ?? [])]
}

/** True when the two lists share a network. */
export function sharesNetwork(
  a: readonly string[],
  b: readonly string[],
): boolean {
  return a.some((n) => b.includes(n))
}
