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

/** A device's network stripe: up to three colours split evenly, or how many networks when there are more. */
export type Stripe = { colors: string[] } | { many: number }

export const STRIPE_MAX = 3

export function stripeOf(
  colors: ReadonlyMap<string, string>,
  networks: readonly string[],
): Stripe {
  if (networks.length > STRIPE_MAX) return { many: networks.length }
  return { colors: networks.map((n) => colorOf(colors, n)) }
}

/** The stripe's CSS background: one colour, hard stops for several, the passive grey for many or none. */
export function stripeBackground(stripe: Stripe): string {
  if ('many' in stripe || stripe.colors.length === 0) return 'var(--steel-5)'
  const { colors } = stripe
  if (colors.length === 1) return colors[0]
  const at = (i: number) =>
    i === 0 ? '0' : `${+((i * 100) / colors.length).toFixed(2)}%`
  return `linear-gradient(to bottom, ${colors
    .map((c, i) => `${c} ${at(i)} ${at(i + 1)}`)
    .join(', ')})`
}

/** The words for a stripe that is only a count: "4 networks". */
export const stripeText = (stripe: Stripe): string | undefined =>
  'many' in stripe ? `${stripe.many} networks` : undefined
