import type { Equipment } from './types'

/** Standard panels and HDFs are passive; switches are the active devices. A rack item is neither. */
export const isPassiveEquipment = (equipment: Pick<Equipment, 'kind'>) =>
  equipment.kind === 'panel' || equipment.kind === 'hdf'

/** A rack item takes units but has no endpoints: no face, no port table. */
export const hasPorts = (equipment: Pick<Equipment, 'kind'>) =>
  equipment.kind !== 'rack_item'

const KIND = {
  switch: 'Switch',
  panel: 'Panel',
  hdf: 'HDF',
  rack_item: 'Rack item',
} as const

type TypeFields = Pick<Equipment, 'kind' | 'deviceType' | 'deviceText'>

const DEVICE_TYPE = {
  switch: 'Switch',
  router: 'Router',
  firewall: 'Firewall',
  server: 'Server',
  panel: 'Panel',
  lancast: 'Lancast',
} as const

/**
 * What an equipment is called on screen: Switch, Router, Firewall, Server, an
 * Other device by its "what it is" text (user text: show it as a name), Panel,
 * Lancast, HDF, or a rack item. A missing `deviceType` (plan JSON can return
 * added equipment without it) reads as switch or panel by kind.
 */
export function typeLabel(e: TypeFields): string {
  if (e.kind === 'hdf') return KIND.hdf
  if (e.kind === 'rack_item') return KIND.rack_item
  if (e.kind === 'panel')
    return e.deviceType === 'lancast' ? DEVICE_TYPE.lancast : DEVICE_TYPE.panel
  if (e.deviceType === 'other') return e.deviceText || 'Other device'
  return DEVICE_TYPE[e.deviceType ?? 'switch'] ?? DEVICE_TYPE.switch
}

/** True when `typeLabel` is text the user typed (an Other device), so it is a name, not a word. */
export const typeIsName = (e: TypeFields) =>
  e.kind === 'switch' && e.deviceType === 'other' && !!e.deviceText

/** A server or an other device: has ports, is never a member of a tree. */
export const isEndDevice = (e: Pick<Equipment, 'kind' | 'deviceType'>) =>
  e.kind === 'switch' && (e.deviceType === 'server' || e.deviceType === 'other')

/** A switch, a router or a firewall: what the tree is built from. */
export const isOnTree = (e: Pick<Equipment, 'kind' | 'deviceType'>) =>
  e.kind === 'switch' && !isEndDevice(e)
