import { unitText } from '../../shared/equipment'
import {
  defaultRackItemHeight,
  suggestedRackItemName,
} from '../../shared/rackItems'
import type {
  BatchCommand,
  Equipment,
  Rack,
  RackItemType,
  SwitchModel,
} from '../../shared/types'
import {
  addDeviceCommands,
  modelType,
  seriesNames,
  stackUnits,
  suggestName,
} from '../models/model'
import { HDF_MAX_ROWS, parseHdfForm } from './containers'
import type { TextPiece } from '../../shared/textPieces'

/** What a library entry adds (D51): a device of a model, a patch panel, a Lancast, an HDF or a rack item. */
export type NewItem =
  | { type: 'model'; modelId: string }
  | { type: 'panel' }
  | { type: 'lancast' }
  | { type: 'hdf' }
  | { type: 'rack_item'; itemType: RackItemType }

export type SwitchRole = 'access' | 'aggregation' | 'backbone'

export const MAX_HOW_MANY = 12
/** A Lancast chassis has 1–16 converters. */
export const LANCAST_MAX_CONVERTERS = 16
export const PANEL_POSITIONS = [3, 6, 12, 24] as const
export const PANEL_MAX_POSITIONS = 48
/** The HDF the box starts with when none was added this session. */
export const DEFAULT_HDF = { rows: 12, height: 4 } as const

/** The units an equipment of this rack takes. */
export function occupiedUnits(
  equipment: readonly Equipment[],
  rackId: string,
): Set<number> {
  const taken = new Set<number>()
  for (const e of equipment)
    if (e.rackId === rackId)
      for (let i = 0; i < e.height; i++) taken.add(e.unit + i)
  return taken
}

/**
 * The top unit of the lowest run of `height` free units (the box stacks down
 * from it), or undefined when no run is free.
 */
export function firstFit(
  occupied: ReadonlySet<number>,
  rackUnits: number,
  height: number,
): number | undefined {
  for (let low = 1; low + height - 1 <= rackUnits; low++) {
    const top = low + height - 1
    if (stackUnits(occupied, rackUnits, top, height, 1)) return top
  }
  return undefined
}

/**
 * Where the devices will go, from each one's lowest unit, in the one unit
 * format (`unitText`, D61 Q6): "U10", "U7–10", "U7 right"; a stack is one span
 * low to high ("U8–10"), two halves of one unit the unit ("U7").
 */
export function whereText(
  lowest: readonly number[],
  height: number,
  halves?: readonly Side[],
): string | undefined {
  if (!lowest.length) return undefined
  if (lowest.length === 1)
    return unitText({
      unit: lowest[0],
      height,
      ...(halves?.[0] ? { half: halves[0] } : {}),
    })
  const low = Math.min(...lowest)
  const high = Math.max(...lowest) + height - 1
  return unitText({ unit: low, height: high - low + 1 })
}

export type Side = 'left' | 'right'

/** Which parts of a unit are taken: a whole-width device, or one of the halves. */
export interface UnitHalves {
  whole: boolean
  left: boolean
  right: boolean
}

/** What takes the unit `unit` of this rack. */
export function unitHalves(
  equipment: readonly Equipment[],
  rackId: string,
  unit: number,
): UnitHalves {
  const taken: UnitHalves = { whole: false, left: false, right: false }
  for (const e of equipment) {
    if (e.rackId !== rackId || unit < e.unit || unit >= e.unit + e.height)
      continue
    if (e.half) taken[e.half] = true
    else taken.whole = true
  }
  return taken
}

/**
 * Half width as the box starts: `on` when it was opened from a free half, and
 * `fixed` while the other half is still taken (a refetch may have freed it);
 * else off but `canTurnOn` while a half is free, with the side the
 * first free half (Left when both are).
 */
export function halfChoice(
  halves: UnitHalves,
  opened?: Side,
): { on: boolean; side: Side; fixed: boolean; canTurnOn: boolean } {
  const side: Side = opened ?? (halves.left && !halves.right ? 'right' : 'left')
  return {
    on: !!opened,
    side,
    fixed: !!opened && (halves.left || halves.right),
    canTurnOn: !halves.whole && !(halves.left && halves.right),
  }
}

/** The name of the device on the other half of this unit (the box opened on a free half). */
export function otherHalfName(
  equipment: readonly Equipment[],
  rackId: string,
  unit: number,
  side: Side,
): string | undefined {
  const other: Side = side === 'left' ? 'right' : 'left'
  return equipment.find(
    (e) => e.rackId === rackId && e.unit === unit && e.half === other,
  )?.name
}

/** The add box's line under Half width, the other half's holder as its own piece. */
export function halfHint(input: {
  halved: boolean
  fixed: boolean
  other?: string
}): TextPiece[] {
  if (input.halved && input.fixed && input.other)
    return [
      { text: 'The other half holds ' },
      { name: input.other },
      { text: '.' },
    ]
  if (input.halved)
    return [
      {
        text: 'Half width: 1U, and the other half stays free for one more device.',
      },
    ]
  return [
    {
      text: 'Full width. Click Half width to share the unit with one other device.',
    },
  ]
}

/** The most devices one box adds: 12 on whole units, 2 on the halves of one unit, 1 from a free half. */
export const maxHowMany = (halved: boolean, fixed: boolean): number =>
  halved ? (fixed ? 1 : 2) : MAX_HOW_MANY

/** Where `count` devices on halves of the unit `top` go, or the refusal in words. */
export function halfFit(
  halves: UnitHalves,
  top: number,
  side: Side,
  count: number,
): { lowest: number[]; halves: Side[] } | { error: string } {
  const unit = unitText({ unit: top })
  if (!(count === 1 || count === 2))
    return { error: 'How many: 1 or 2 on halves of one unit.' }
  if (count === 2) {
    if (halves.whole || halves.left || halves.right)
      return { error: `${unit} needs both halves free for 2 devices.` }
    return { lowest: [top, top], halves: ['left', 'right'] }
  }
  if (halves.whole || halves[side])
    return { error: `${unit} has no free ${side} half.` }
  return { lowest: [top], halves: [side] }
}

/** The units the new equipment will take, from each device's lowest unit. */
export const takenUnits = (lowest: readonly number[], height: number) =>
  lowest.flatMap((low) => Array.from({ length: height }, (_, i) => low + i))

export type Fit = { lowest: number[] } | { error: string }

/**
 * Where `count` devices of `height` units go, stacked down from `top`; the
 * refusal in words otherwise. `many` is false for an HDF or a rack item, which
 * have no How many: the refusal then says nothing about a count.
 */
export function boxFit(
  occupied: ReadonlySet<number>,
  rack: Pick<Rack, 'units'>,
  top: number,
  height: number,
  count: number,
  many = true,
): Fit {
  if (!Number.isInteger(count) || count < 1)
    return { error: 'How many: 1 or more.' }
  const lowest = stackUnits(occupied, rack.units, top, height, count)
  if (lowest) return { lowest }
  const room = `Not enough free units below ${unitText({ unit: top })}`
  if (!many)
    return {
      error: `${room} for ${height}U. Choose a lower height or a higher unit.`,
    }
  if (count === 1)
    return { error: `${room} for ${height}U. Choose a higher unit.` }
  return {
    error: `${room} for ${count} × ${height}U. Choose fewer or a higher unit.`,
  }
}

/** The height an HDF box opens with at `top`: the wanted one, or the largest below it that fits (1 at least). */
export function startHeight(
  occupied: ReadonlySet<number>,
  rack: Pick<Rack, 'units'>,
  top: number,
  wanted: number,
): number {
  for (let h = wanted; h > 1; h--)
    if (stackUnits(occupied, rack.units, top, h, 1)) return h
  return 1
}

/** The names of the node's equipment of one kind (and role), for the next suggested name. */
export function nodeNames(
  equipment: readonly Equipment[],
  racks: readonly Rack[],
  rackId: string,
  match: (e: Equipment) => boolean,
): string[] {
  const nodeId = racks.find((r) => r.id === rackId)?.nodeId
  const inNode = new Set(
    racks.filter((r) => r.nodeId === nodeId).map((r) => r.id),
  )
  return equipment
    .filter((e) => inNode.has(e.rackId) && match(e))
    .map((e) => e.name)
}

/**
 * The name, or the next in its series (`seriesNames`), from which `count`
 * names in a row are all unused by the equipment in the snapshot, in any case;
 * a name with no number is kept as it is.
 */
export function unusedName(
  name: string,
  equipment: readonly Pick<Equipment, 'name'>[],
  count = 1,
): string {
  if (!/\d$/u.test(name.trim())) return name
  const n = Number.isInteger(count) && count > 1 ? Math.min(count, 100) : 1
  const taken = new Set(equipment.map((e) => e.name.trim().toLowerCase()))
  // As many starts as there is equipment, plus one, always reach a free series.
  const series = seriesNames(name, equipment.length + n)
  const free = (s: string) => !taken.has(s.toLowerCase())
  for (let i = 0; i + n <= series.length; i++)
    if (series.slice(i, i + n).every(free)) return series[i]
  return name
}

/**
 * The name the box starts with ('' when there is nothing to continue from): it
 * continues the names of its kind (and role) in the node, and is never one any
 * equipment in the snapshot (Installed or the open draft) already uses.
 */
export function startName(
  item: NewItem,
  ctx: {
    equipment: readonly Equipment[]
    racks: readonly Rack[]
    rackId: string
    role?: SwitchRole
    nodeName?: string
    rackName?: string
    /** The lowest unit of a rack item, for its name. */
    unit?: number
    itemType?: RackItemType
    itemText?: string
    /** How many are added: the whole series from the name is free. */
    count?: number
  },
): string {
  const next = (match: (e: Equipment) => boolean) =>
    unusedName(
      suggestName(nodeNames(ctx.equipment, ctx.racks, ctx.rackId, match)),
      ctx.equipment,
      ctx.count,
    )
  if (item.type === 'model')
    return next((e) => e.kind === 'switch' && e.role === (ctx.role ?? 'access'))
  if (item.type === 'panel')
    return next((e) => e.kind === 'panel' && e.deviceType !== 'lancast')
  if (item.type === 'lancast') return next((e) => e.deviceType === 'lancast')
  if (item.type === 'hdf') return next((e) => e.kind === 'hdf')
  const taken = new Set(ctx.equipment.map((e) => e.name.toLowerCase()))
  return suggestedRackItemName(
    {
      type: ctx.itemType ?? item.itemType,
      text: ctx.itemText,
      nodeName: ctx.nodeName ?? '',
      rackName: ctx.rackName ?? '',
      unit: ctx.unit ?? 1,
    },
    (n) => taken.has(n.toLowerCase()),
  )
}

export { defaultRackItemHeight }

export interface BoxValues {
  name: string
  count: string
  role: SwitchRole
  networkId: string
  positions: string
  rows: string
  height: string
  /** An Other rack item: what it is. */
  itemText: string
  /** Half width: the device takes one half of the unit (a 1U device that is not an HDF). */
  half: boolean
  side: Side
  /** A router's or firewall's networks, ticked (the others use `networkId`). */
  networkIds: readonly string[]
  /** An Other device: what it is. */
  deviceText: string
}

const whole = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : NaN)

/** The devices' height: a model's, 1 for a panel, what is typed for an HDF or a rack item. */
export function boxHeight(
  item: NewItem,
  model: SwitchModel | undefined,
  v: Pick<BoxValues, 'height'>,
): number {
  if (item.type === 'model') return model?.height ?? 1
  if (item.type === 'panel' || item.type === 'lancast') return 1
  const h = whole(v.height)
  return h >= 1 ? h : 1
}

/** The number of devices: only a device, a panel and a Lancast have How many. */
export const howMany = (item: NewItem, count: string): number =>
  item.type === 'model' || item.type === 'panel' || item.type === 'lancast'
    ? whole(count)
    : 1

/** Whether Half width is offered: a 1U item that is not an HDF. */
export const canHalf = (item: NewItem, height: number): boolean =>
  item.type !== 'hdf' && height === 1

export interface BoxBuild {
  commands: BatchCommand[]
  names: string[]
}

/**
 * Checks what can be checked before sending (the server judges the rest in
 * its own words) and builds the commands: one add_equipment per device, or one
 * add_hdf. `top` is the highest unit of the first device.
 */
export function buildBox(input: {
  item: NewItem
  model?: SwitchModel
  rack: Pick<Rack, 'id' | 'units'>
  top: number
  occupied: ReadonlySet<number>
  /** What takes the first device's unit; absent: free unless `occupied` has it. */
  halves?: UnitHalves
  /** Every equipment name, lower-cased. */
  taken: ReadonlySet<string>
  values: BoxValues
}): BoxBuild | { error: string } {
  const { item, model, rack, top, occupied, values: v } = input
  const name = v.name.trim()
  if (item.type === 'model' && !model) return { error: 'This model is gone.' }
  if (!name) return { error: 'Give it a name.' }
  if ([...name].length > 100)
    return { error: 'The name can be 100 characters at most.' }
  const type = item.type === 'model' && model ? modelType(model) : undefined
  if (type === 'router' || type === 'firewall') {
    if (v.networkIds.length === 0)
      return { error: 'Tick at least one network.' }
  } else if (item.type === 'model' && !v.networkId)
    return { error: 'Choose its network.' }
  const deviceText = v.deviceText.trim()
  if (
    type === 'other' &&
    ([...deviceText].length < 1 || [...deviceText].length > 100)
  )
    return {
      error:
        'Say what it is: an Other device needs a short text (1–100 characters).',
    }
  const count = howMany(item, v.count)
  const counted =
    item.type === 'model' || item.type === 'panel' || item.type === 'lancast'
  if (counted)
    if (!(count >= 1 && count <= MAX_HOW_MANY))
      return { error: `How many: 1 to ${MAX_HOW_MANY}.` }
  const positions = whole(v.positions)
  if (
    item.type === 'panel' &&
    !(positions >= 1 && positions <= PANEL_MAX_POSITIONS)
  )
    return { error: `Positions must be between 1 and ${PANEL_MAX_POSITIONS}.` }
  if (
    item.type === 'lancast' &&
    !(positions >= 1 && positions <= LANCAST_MAX_CONVERTERS)
  )
    return {
      error: `Converters must be between 1 and ${LANCAST_MAX_CONVERTERS}.`,
    }
  const height = boxHeight(item, model, v)
  if (item.type === 'hdf' || item.type === 'rack_item')
    if (!(whole(v.height) >= 1 && whole(v.height) <= 100))
      return { error: 'Height must be a whole number of units, 1 to 100.' }
  const halved = v.half && canHalf(item, height)
  const fit = halved
    ? halfFit(
        input.halves ?? {
          whole: occupied.has(top),
          left: false,
          right: false,
        },
        top,
        v.side,
        count,
      )
    : boxFit(occupied, rack, top, height, count, counted)
  if ('error' in fit) return fit
  const halves: Side[] | undefined =
    'halves' in fit ? (fit as { halves: Side[] }).halves : undefined
  const names = seriesNames(name, count)
  const clash = names.find((n) => input.taken.has(n.toLowerCase()))
  if (clash) return { error: `${clash} is already taken.` }

  if (item.type === 'model')
    return {
      names,
      commands: addDeviceCommands(model!, {
        place: { rackId: rack.id, units: fit.lowest, halves },
        names,
        role: v.role,
        networkIds:
          type === 'router' || type === 'firewall'
            ? v.networkIds
            : [v.networkId],
        deviceText,
      }) as BatchCommand[],
    }
  if (item.type === 'panel' || item.type === 'lancast')
    return {
      names,
      commands: names.map((n, i) => ({
        type: 'add_equipment' as const,
        equipment: {
          name: n,
          kind: 'panel' as const,
          ...(item.type === 'lancast' && { deviceType: 'lancast' as const }),
          role: 'passive' as const,
          rackId: rack.id,
          unit: fit.lowest[i],
          ...(halves && { half: halves[i] }),
          height: 1,
          portCount: positions,
        },
      })),
    }
  if (item.type === 'hdf') {
    const parsed = parseHdfForm({
      name,
      rows: v.rows,
      height: String(height),
      rackId: rack.id,
      unit: String(fit.lowest[0]),
    })
    if ('error' in parsed) return parsed
    return {
      names,
      commands: [{ type: 'add_hdf' as const, hdf: parsed.hdf }],
    }
  }
  const text = v.itemText.trim()
  if (
    item.itemType === 'other' &&
    ([...text].length < 1 || [...text].length > 100)
  )
    return { error: 'Say what it is: an Other needs a short text.' }
  return {
    names,
    commands: [
      {
        type: 'add_equipment' as const,
        equipment: {
          name,
          kind: 'rack_item' as const,
          role: 'none' as const,
          rackId: rack.id,
          unit: fit.lowest[0],
          ...(halves && { half: halves[0] }),
          height,
          details: {
            itemType: item.itemType,
            ...(item.itemType === 'other' && { itemText: text }),
          },
        },
      },
    ],
  }
}

export { HDF_MAX_ROWS }
