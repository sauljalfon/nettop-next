import { networksOf } from '../../shared/networks'
import type { TextPiece } from '../../shared/textPieces'
import type { Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import type { EditCommand } from './editing'

/** The Networks… dialog's fixed copy (the demo's words). */
export const NETWORKS_FIELD = 'Networks (at least one, all equal)'
export const NETWORKS_NOTE =
  'To make it another kind of device, delete it and add it again.'
export const NETWORKS_SAVE = 'Change networks'

/** True for the devices whose networks Networks… changes: a router or a firewall. */
export const hasNetworksForm = (e: { kind: string; deviceType?: string }) =>
  e.kind === 'switch' &&
  (e.deviceType === 'router' || e.deviceType === 'firewall')

export interface NetworksFormModel {
  title: TextPiece[]
  intro: TextPiece[]
  /** Shown while nothing is ticked. */
  error?: string
  /** False while nothing is ticked or the ticks are the device's networks now. */
  canSave: boolean
  /** set_networks with the ticked IDs in the snapshot's network order (the draft adds its revision). */
  command?: EditCommand
}

/**
 * The Networks… dialog of a router or firewall: its copy, and the command the
 * ticks make. `snapshot` and `index` are the open draft's proposed topology, so
 * the device's networks now include the plan's own changes.
 */
export function networksForm(
  snapshot: Pick<Snapshot, 'networks'>,
  index: Pick<SnapshotIndex, 'equipment' | 'networksByEquipment'>,
  equipmentId: string,
  ticked: ReadonlySet<string>,
): NetworksFormModel {
  const e = index.equipment.get(equipmentId)
  const name = e?.name ?? ''
  const type = e?.deviceType === 'firewall' ? 'firewall' : 'router'
  const Type = type === 'firewall' ? 'Firewall' : 'Router'
  const title: TextPiece[] = [{ text: 'Networks of ' }, { name }]
  const intro: TextPiece[] = [
    { text: `${Type} ` },
    { name },
    {
      text: ` is on the tree of each network ticked, at the top. It keeps the ${type}'s ports and cables, and goes into this plan's Changes.`,
    },
  ]
  const ids = snapshot.networks.map((n) => n.id).filter((id) => ticked.has(id))
  if (ids.length === 0)
    return { title, intro, error: 'Tick at least one network.', canSave: false }
  if (!e || !hasNetworksForm(e)) return { title, intro, canSave: false }
  const now = new Set(networksOf(index, e))
  const same = now.size === ids.length && ids.every((id) => now.has(id))
  if (same) return { title, intro, canSave: false }
  return {
    title,
    intro,
    canSave: true,
    command: {
      type: 'set_networks',
      target: { id: equipmentId },
      networkIds: ids,
    },
  }
}
