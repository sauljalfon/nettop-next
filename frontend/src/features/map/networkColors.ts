import { contrast } from '../../shared/contrast'
import type { Network } from '../../shared/types'

/** A cable whose circuit network could not be resolved. */
export const UNRESOLVED_COLOR = '#9bacc0'

export const NUMBER_WHITE = '#ffffff'
export const NUMBER_INK = '#1c2b3a'

/** Each network's own stored colour. */
export function networkColors(
  networks: readonly Pick<Network, 'id' | 'color'>[],
): Map<string, string> {
  return new Map(networks.map((n) => [n.id, n.color]))
}

export const colorOf = (
  colors: ReadonlyMap<string, string>,
  networkId: string,
): string => colors.get(networkId) ?? UNRESOLVED_COLOR

/** The number colour with the higher contrast on a fill: white or ink. */
export function numberOn(hex: string): '#ffffff' | '#1c2b3a' {
  return contrast(hex, NUMBER_WHITE) >= contrast(hex, NUMBER_INK)
    ? NUMBER_WHITE
    : NUMBER_INK
}

/** The readable number colour per network. */
export function numberColors(
  networks: readonly Pick<Network, 'id' | 'color'>[],
): Map<string, string> {
  return new Map(networks.map((n) => [n.id, numberOn(n.color)]))
}

export const numberOf = (
  colors: ReadonlyMap<string, string>,
  networkId: string,
): string => colors.get(networkId) ?? NUMBER_WHITE
