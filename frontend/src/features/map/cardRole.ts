import { typeIsName, typeLabel } from '../../shared/equipment'
import type { Equipment } from '../../shared/types'

const SWITCH_ROLES: Record<string, string> = {
  access: 'Access',
  aggregation: 'Aggregation',
  backbone: 'Backbone',
}

const isRouterOrFirewall = (e: Pick<Equipment, 'kind' | 'deviceType'>) =>
  e.kind === 'switch' &&
  (e.deviceType === 'router' || e.deviceType === 'firewall')

/**
 * The tag on a router's or firewall's box on the tree: its type, then how many
 * networks it is on besides the one shown ("Router · +1 network"). Nothing for
 * any other equipment.
 */
export function deviceTag(
  e: Pick<Equipment, 'kind' | 'deviceType' | 'deviceText'>,
  networkCount: number,
): string | undefined {
  if (!isRouterOrFirewall(e)) return undefined
  const more = networkCount - 1
  return more > 0
    ? `${typeLabel(e)} · +${more} ${more === 1 ? 'network' : 'networks'}`
    : typeLabel(e)
}

const ROLE_CHIP: Record<string, string> = {
  access: 'Switch',
  aggregation: 'AGG',
  backbone: 'BB',
}
const KIND_CHIP: Record<string, string> = { panel: 'Panel', hdf: 'HDF' }

/** True when `drawerChip` is text the user typed (an Other device), so it is drawn as a name. */
export const drawerChipIsName = typeIsName

/**
 * The chip in the Node tab's head: every typed device (router, firewall,
 * server, other device, Lancast) by its type, never BB or Switch; a real switch
 * by its role; a panel, HDF or rack item as before.
 */
export function drawerChip(
  e: Pick<Equipment, 'kind' | 'role' | 'deviceType' | 'deviceText'>,
): string {
  const typed =
    (e.kind === 'switch' && e.deviceType && e.deviceType !== 'switch') ||
    (e.kind === 'panel' && e.deviceType === 'lancast')
  if (typed) return typeLabel(e)
  return ROLE_CHIP[e.role] || KIND_CHIP[e.kind] || e.kind || 'Equipment'
}

/** The role words on a card: a switch by its stored role, a passive by its kind. Never from the name. */
export function cardRoleLabel(
  e: Pick<Equipment, 'kind' | 'role' | 'deviceType' | 'deviceText'>,
): string {
  if (e.kind === 'panel')
    return e.deviceType === 'lancast' ? 'Lancast' : 'Patch panel'
  // A router, firewall, server or other device is known by its type, not a role.
  if (e.kind === 'switch' && e.deviceType && e.deviceType !== 'switch')
    return typeLabel(e)
  if (e.kind === 'hdf') return 'HDF'
  if (e.kind === 'rack_item') return 'Rack item'
  return SWITCH_ROLES[e.role] ?? e.role
}
