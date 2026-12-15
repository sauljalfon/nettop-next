import { typeIsName, typeLabel, unitText } from '../../shared/equipment'
import { rackItemPieces } from '../../shared/rackItems'
import type { TextPiece } from '../../shared/textPieces'
import type { Equipment, Snapshot } from '../../shared/types'

/** What a block says about its size: a switch's ports, a panel's front positions, an HDF's rows. */
export interface BlockFacts {
  ports?: number
  positions?: number
  rows?: number
  /** In a plan and not installed. */
  proposed?: boolean
}

type BlockEquipment = Pick<
  Equipment,
  'name' | 'kind' | 'unit' | 'height' | 'half' | 'deviceType' | 'deviceText'
> &
  Partial<Pick<Equipment, 'itemType' | 'itemText'>>

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/** The type as pieces (also the rack list's Type, R6): an Other device's text is a name, a rack item its type ("UPS", "Other · KVM"). */
export function typePieces(e: BlockEquipment): TextPiece[] {
  // A standard panel is a patch panel on the rack ("Panel" elsewhere).
  if (e.kind === 'panel' && e.deviceType !== 'lancast')
    return [{ text: 'Patch panel' }]
  if (e.kind === 'rack_item') {
    const item = rackItemPieces(e)
    return item.length ? item : [{ text: typeLabel(e) }]
  }
  return typeIsName(e) ? [{ name: typeLabel(e) }] : [{ text: typeLabel(e) }]
}

/**
 * A rack block's two lines (D61 Q2): the name, then its type with its size for
 * the full width ("Switch · 24 ports", "Patch panel · 24", "HDF · 12 rows",
 * "Lancast · 2 converters", a rack item's type); a half's second line is its
 * type only ("Server"). The network is the stripe and the unit the number
 * column, so neither is repeated here.
 */
export function blockLines(
  e: BlockEquipment,
  facts: BlockFacts,
): { name: string; second: TextPiece[] } {
  const type = typePieces(e)
  if (e.half || e.kind === 'rack_item') return { name: e.name, second: type }
  let size: string
  if (e.kind === 'hdf') size = count(facts.rows ?? 0, 'row', 'rows')
  else if (e.kind === 'panel')
    size =
      e.deviceType === 'lancast'
        ? count(facts.positions ?? 0, 'converter', 'converters')
        : String(facts.positions ?? 0)
  else size = count(facts.ports ?? 0, 'port', 'ports')
  const last = type.at(-1)!
  const second: TextPiece[] =
    'text' in last
      ? [...type.slice(0, -1), { text: `${last.text} · ${size}` }]
      : [...type, { text: ` · ${size}` }]
  return { name: e.name, second }
}

const andList = (names: readonly string[]): TextPiece[] =>
  names.flatMap((name, i) => [
    ...(i === 0
      ? []
      : [{ text: i === names.length - 1 ? ' and ' : ', ' } as TextPiece]),
    { name },
  ])

/**
 * A block's accessible name (Phys-3): "EDGE-17, Switch, U10–12, Network B"; a
 * router "…, Network A and Network B"; a proposed block adds ", proposed".
 * `networks` are the device's network names in order (none for a passive or a
 * rack item). Names stay pieces; only the `aria-label` joins them.
 */
export function blockName(
  e: BlockEquipment,
  facts: Pick<BlockFacts, 'proposed'>,
  networks: readonly string[],
): TextPiece[] {
  return [
    { name: e.name },
    { text: ', ' },
    ...typePieces(e),
    { text: `, ${unitText(e)}` },
    ...(networks.length ? [{ text: ', ' }, ...andList(networks)] : []),
    ...(facts.proposed ? [{ text: ', proposed' }] : []),
  ]
}

/** Every equipment's ports, front positions and HDF rows, in one pass over the snapshot. */
export function blockFacts(
  s: Pick<Snapshot, 'endpoints' | 'subpanels'>,
): ReadonlyMap<string, Required<Omit<BlockFacts, 'proposed'>>> {
  const out = new Map<
    string,
    { ports: number; positions: number; rows: number }
  >()
  const of = (id: string) => {
    let f = out.get(id)
    if (!f) out.set(id, (f = { ports: 0, positions: 0, rows: 0 }))
    return f
  }
  for (const p of s.endpoints) {
    const f = of(p.equipmentId)
    f.ports++
    if (p.side === 'front') f.positions++
  }
  for (const sp of s.subpanels) {
    const f = of(sp.equipmentId)
    f.rows = Math.max(f.rows, sp.row)
  }
  return out
}
