import { piecesText, type TextPiece } from '../../shared/textPieces'
import { isEndDevice, typeIsName, typeLabel } from '../../shared/equipment'
import { networksOf } from '../../shared/networks'
import type { Equipment, Snapshot } from '../../shared/types'
import { cableNetwork, endpointNetwork } from '../map/circuitNetwork'
import { endDevices } from '../map/endDevices'
import { hierarchiesOf } from '../map/hierarchy'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { kindIcon } from '../../shared/ui/Icon'
import type { InventoryRow } from './rows'

/**
 * What the data shows is wrong, from the snapshot alone (nothing is guessed from
 * names, nothing blocks). Each problem's key is `<rule>:<id>`, so a selection
 * survives a refetch.
 */
export function buildProblems(
  snapshot: Snapshot,
  index: SnapshotIndex,
  installedIDs: ReadonlySet<string>,
): InventoryRow[] {
  const planned = snapshot.context === 'planned'
  const networkName = new Map(snapshot.networks.map((n) => [n.id, n.name]))
  const endpoints = new Map(snapshot.endpoints.map((p) => [p.id, p]))
  const rows: InventoryRow[] = []

  const add = (
    key: string,
    equipmentId: string,
    problem: string,
    detail: TextPiece[],
    extra: { endpointId?: string; cableId?: string } = {},
  ) => {
    const p = index.places.get(equipmentId)
    rows.push({
      key,
      equipmentId,
      ...extra,
      icon: kindIcon(index.equipment.get(equipmentId)?.kind),
      proposed: planned && !installedIDs.has(equipmentId),
      i: rows.length,
      values: {
        what: index.equipment.get(equipmentId)?.name ?? '',
        problem,
        detail: piecesText(detail),
        site: index.sites.get(p?.siteId ?? '')?.name ?? '',
        node: index.nodes.get(p?.nodeId ?? '')?.name ?? '',
      },
      raw: {},
      pieces: {},
      parts: { detail },
    })
  }

  // A cable whose two ends carry different circuit networks, at any role.
  const end = (endpointId: string, network: string): TextPiece[] => {
    const p = endpoints.get(endpointId)
    return [
      { name: networkName.get(network) ?? network },
      { text: ' at ' },
      { name: index.equipment.get(p?.equipmentId ?? '')?.name ?? '' },
      { text: ' ' },
      { name: p?.label ?? '' },
    ]
  }
  for (const l of index.cables) {
    if (!cableNetwork(index, l.a, l.b).mixed) continue
    const a = endpointNetwork(index, l.a)!
    const b = endpointNetwork(index, l.b)!
    add(
      `networks:${l.id}`,
      index.owner.get(l.a) ?? '',
      'A circuit joins two networks',
      [{ text: `${l.id}: ` }, ...end(l.a, a), { text: ' ↔ ' }, ...end(l.b, b)],
      { endpointId: l.a, cableId: l.id },
    )
  }

  // A faulty or disabled port that has a cable.
  for (const p of snapshot.endpoints) {
    if (p.state !== 'faulty' && p.state !== 'disabled') continue
    const cable = index.cableByEndpoint.get(p.id)
    if (!cable) continue
    add(
      `port:${p.id}`,
      p.equipmentId,
      `A ${p.state} port has a cable`,
      [
        { name: p.label },
        { text: ` is ${p.state} and carries ${cable.linkId}` },
      ],
      { endpointId: p.id, cableId: cable.linkId },
    )
  }

  // The same IP address on two or more equipment, each naming the others.
  const byAddress = new Map<string, string[]>()
  for (const e of snapshot.equipment) {
    const address = e.ipAddress?.trim()
    if (!address) continue
    const list = byAddress.get(address)
    if (list) list.push(e.id)
    else byAddress.set(address, [e.id])
  }
  for (const e of snapshot.equipment) {
    const address = e.ipAddress?.trim()
    const group = address ? byAddress.get(address) : undefined
    if (!address || !group || group.length < 2) continue
    const detail: TextPiece[] = [{ text: `${address} is also ` }]
    group
      .filter((id) => id !== e.id)
      .forEach((id, n) => {
        if (n > 0) detail.push({ text: ', ' })
        detail.push({ name: index.equipment.get(id)?.name ?? '' })
      })
    add(`ip:${e.id}`, e.id, 'The same IP address twice', detail)
  }

  // A switch with no serial number.
  for (const e of snapshot.equipment)
    if (e.kind === 'switch' && !e.serialNumber?.trim())
      add(
        `serial:${e.id}`,
        e.id,
        // A plain switch keeps today's words; any other type is named by its type.
        typeLabel(e) === 'Switch'
          ? 'A switch has no serial number'
          : `${typeIsName(e) ? 'Other device' : typeLabel(e)} has no serial number`,
        [
          ...(typeIsName(e) ? [{ name: typeLabel(e) }, { text: ' · ' }] : []),
          { text: 'Fill it in with Edit details' },
        ],
      )

  // A server or other device with no cable to an active device, or cabled into
  // a device that is not in its network: one row each, naming the first such link.
  const { wayUp } = endDevices(index)
  const typePiece = (e: Equipment): TextPiece =>
    typeIsName(e) ? { name: typeLabel(e) } : { text: typeLabel(e) }
  for (const e of snapshot.equipment) {
    if (!isEndDevice(e)) continue
    const links = wayUp.get(e.id) ?? []
    if (links.length === 0) {
      add(`end-uncabled:${e.id}`, e.id, 'Not cabled', [
        typePiece(e),
        { text: ' ' },
        { name: e.name },
      ])
      continue
    }
    const own = e.networkId ?? ''
    const wrong = links.find(
      (l) => !networksOf(index, { id: l.switchId }).includes(own),
    )
    const far = wrong && index.equipment.get(wrong.switchId)
    if (!far) continue
    const farNetwork = networksOf(index, far)[0] ?? ''
    add(`end-network:${e.id}`, e.id, 'Cabled into another network', [
      { text: 'Cabled into ' },
      { name: far.name },
      { text: ', a ' },
      { name: networkName.get(farNetwork) ?? farNetwork },
      { text: ` ${typeLabel(far).toLowerCase()}; ` },
      { name: e.name },
      { text: ' is in ' },
      { name: networkName.get(own) ?? own },
    ])
  }

  // An access switch the hierarchy marks, and an AGG with no BB: one row each, over every network.
  const names = (ids: string[]): TextPiece[] =>
    ids.flatMap((id, n) => [
      ...(n > 0 ? [{ text: ', ' }] : []),
      { name: index.equipment.get(id)?.name ?? '' },
    ])
  for (const h of hierarchiesOf(index).values()) {
    for (const [id, s] of h.switches) {
      if (!s.mark) continue
      let problem: string
      let detail: TextPiece[]
      if (s.mark === 'chained') {
        problem = 'A switch is chained behind another'
        detail = [{ text: 'Behind ' }, ...names(s.parents)]
      } else if (s.mark === 'no-uplink') {
        problem = 'A switch has no uplink'
        detail = [{ text: 'No cable reaches an AGG or BB' }]
      } else {
        problem = 'A switch reaches only another network'
        detail = s.otherNetwork.flatMap((c, n) => {
          const far = index.equipment.get(c.farId)
          const network = far?.networkId ?? ''
          return [
            ...(n > 0 ? [{ text: ', ' }] : []),
            { name: far?.name ?? '' },
            { text: ' on ' },
            { name: networkName.get(network) ?? network },
          ]
        })
      }
      add(`uplink:${id}`, id, problem, detail)
    }
    for (const id of h.noTop)
      add(`uplink:${id}`, id, 'An AGG has no BB uplink', [
        { text: 'No cable reaches a BB of ' },
        { name: networkName.get(h.networkId) ?? h.networkId },
      ])
  }

  return rows
}
