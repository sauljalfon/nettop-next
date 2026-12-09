import { typeLabel } from '../../shared/equipment'
import type { Equipment } from '../../shared/types'

const SWITCH_ROLES: Record<string, string> = {
  access: 'Access',
  aggregation: 'Aggregation',
  backbone: 'Backbone',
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
