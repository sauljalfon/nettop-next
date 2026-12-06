import { contrast } from '../../shared/contrast'
import type { Network } from '../../shared/types'
import { NUMBER_WHITE, numberOn } from '../map/networkColors'

/** Offered to a network created without a colour. The Go side holds the same list. */
export const DEFAULT_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Blue', hex: '#2f6fdb' },
  { name: 'Green', hex: '#288520' },
  { name: 'Magenta', hex: '#c33e94' },
  { name: 'Violet', hex: '#7f5bdd' },
  { name: 'Cerulean', hex: '#017ab0' },
  { name: 'Orchid', hex: '#a252b9' },
  { name: 'Sky', hex: '#67b4f4' },
  { name: 'Lime', hex: '#86bd52' },
  { name: 'Pink', hex: '#f38fb7' },
  { name: 'Lilac', hex: '#c39def' },
  { name: 'Indigo', hex: '#373ba7' },
  { name: 'Wine', hex: '#85204a' },
]

/** The Go rule: the first default no network uses, else default[count mod 12]. */
export function nextColor(networks: readonly Pick<Network, 'color'>[]): string {
  const used = new Set(networks.map((n) => n.color.toLowerCase()))
  const free = DEFAULT_COLORS.find((c) => !used.has(c.hex))
  return (free ?? DEFAULT_COLORS[networks.length % DEFAULT_COLORS.length]).hex
}

function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** Distance in OKLab, times 100. */
export function deltaE(a: string, b: string): number {
  const x = toOklab(a.toLowerCase())
  const y = toOklab(b.toLowerCase())
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

/** The state colours as drawn (values of theme.css; a test keeps them equal). */
export const STATE_COLORS: readonly {
  name: string
  hex: string
  theme: 'light' | 'dark' | 'both'
}[] = [
  { name: 'route', hex: '#0b8272', theme: 'light' },
  { name: 'route', hex: '#2fb39b', theme: 'dark' },
  { name: 'route (on a jack)', hex: '#0b8272', theme: 'both' },
  { name: 'highlight', hex: '#d99a0b', theme: 'light' },
  { name: 'highlight', hex: '#e0a526', theme: 'dark' },
  { name: 'proposed', hex: '#8a6100', theme: 'light' },
  { name: 'proposed', hex: '#e6bd55', theme: 'dark' },
  { name: 'danger', hex: '#b4361f', theme: 'light' },
  { name: 'danger', hex: '#ff7a59', theme: 'dark' },
  { name: 'success', hex: '#276f3c', theme: 'light' },
  { name: 'success', hex: '#9ee6a8', theme: 'dark' },
  { name: 'unresolved', hex: '#9bacc0', theme: 'both' },
  { name: 'free socket', hex: '#ffffff', theme: 'light' },
  { name: 'free socket', hex: '#c9d1d9', theme: 'dark' },
  { name: 'ink', hex: '#1c2b3a', theme: 'light' },
  { name: 'ink', hex: '#e7ecf1', theme: 'dark' },
]

const STEEL_1 = '#1f2731'
const NEAR_NETWORK = 8
const NEAR_STATE = 10
const MIN_NUMBER = 4.5

export type ColorCheck =
  | { valid: false }
  | {
      valid: true
      number: string
      numberContrast: number
      steelContrast: number
      nearestNetwork?: { name: string; deltaE: number }
      nearestState: { name: string; theme: string; deltaE: number }
      warnings: string[]
    }

const one = (n: number) => n.toFixed(1)

/** Warnings, never refusals: the facts the picker shows about a colour. */
export function checkColor(
  hex: string,
  selfId: string | undefined,
  networks: readonly Pick<Network, 'id' | 'name' | 'color'>[],
): ColorCheck {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return { valid: false }
  const h = hex.toLowerCase()
  const number = numberOn(h)
  const numberContrast = contrast(h, number)
  const steelContrast = contrast(h, STEEL_1)

  let nearestNetwork: { name: string; deltaE: number } | undefined
  for (const n of networks) {
    if (n.id === selfId) continue
    const d = deltaE(h, n.color)
    if (!nearestNetwork || d < nearestNetwork.deltaE)
      nearestNetwork = { name: n.name, deltaE: d }
  }
  let nearestState = { name: '', theme: '', deltaE: Infinity }
  for (const s of STATE_COLORS) {
    const d = deltaE(h, s.hex)
    if (d < nearestState.deltaE)
      nearestState = { name: s.name, theme: s.theme, deltaE: d }
  }

  const warnings: string[] = []
  if (nearestNetwork && nearestNetwork.deltaE < NEAR_NETWORK)
    warnings.push(
      `Very close to ${nearestNetwork.name} (ΔE ${one(nearestNetwork.deltaE)}, under ${NEAR_NETWORK}).`,
    )
  if (nearestState.deltaE < NEAR_STATE) {
    const drawn =
      nearestState.theme === 'both'
        ? ''
        : ` (as drawn in ${nearestState.theme})`
    warnings.push(
      `Looks like the ${nearestState.name} colour${drawn} (ΔE ${one(nearestState.deltaE)}, under ${NEAR_STATE}); people may read it as that state.`,
    )
  }
  if (numberContrast < MIN_NUMBER)
    warnings.push(
      `Jack numbers will be hard to read on it (best is ${number === NUMBER_WHITE ? 'white' : 'ink'} at ${one(numberContrast)}:1, under ${MIN_NUMBER}).`,
    )
  return {
    valid: true,
    number,
    numberContrast,
    steelContrast,
    ...(nearestNetwork ? { nearestNetwork } : {}),
    nearestState,
    warnings,
  }
}
