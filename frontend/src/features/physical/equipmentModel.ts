import {
  hasPorts,
  sideWord,
  typeIsName,
  typeLabel,
} from '../../shared/equipment'
import { hasSide } from '../../shared/ports'
import { rackItemPieces } from '../../shared/rackItems'
import { piecesText, type TextPiece } from '../../shared/textPieces'
import type { Equipment, Network } from '../../shared/types'
import { facetLabel } from '../map/facets'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { readableEndpoint, readableEndpointPieces } from '../pathfinding/hops'
import { endpointDetail } from './detail'
import {
  fiberPair,
  hdfFace,
  panelFace,
  switchBank,
  type SwitchBankGroup,
  type FaceEndpoint,
  type FaceOptions,
  type HdfBlock,
  type HdfFace,
  type PanelFace,
} from './faces'

export interface CellLook {
  /** What the button is filled with: the circuit network's color (cabled), teal (route), or white. */
  fill: 'route' | 'cabled' | 'free'
  /** The dark ring around the selected endpoint; separate from the fill. */
  selected: boolean
}

/**
 * How an endpoint is drawn: by its state, never by its network ID. A free side
 * stays white even when its position carries a circuit through the bridge.
 */
export function cellLook(cell: FaceEndpoint): CellLook {
  return {
    fill: cell.onRoute ? 'route' : cell.cabled ? 'cabled' : 'free',
    selected: cell.selected,
  }
}

/** A block holding a position of the selected route gets the teal border. */
export const blockOnRoute = (block: HdfBlock) =>
  block.positions.some((p) => p.onRoute)

/**
 * The accessible name of an endpoint button: "HDF-01 3C / 5 rear, cabled,
 * Network A, on selected route". `networkName` is only said for cabled sides.
 */
export function endpointAria(
  equipment: { name: string; kind: Equipment['kind']; side?: 'front' | 'rear' },
  cell: FaceEndpoint,
  networkName: string | undefined,
  /** A switch port's place in the bank (1-based); its own label is used when absent. */
  ordinal?: number,
): string {
  const where =
    equipment.kind === 'switch'
      ? `${equipment.name} port ${ordinal ?? cell.label}`
      : `${equipment.name} ${cell.label} ${equipment.side ?? ''}`.trim()
  const look = cellLook(cell)
  return [
    where,
    cell.cabled ? 'cabled' : 'free',
    cell.cabled ? networkName : undefined,
    cell.onRoute ? 'on selected route' : undefined,
    look.selected ? 'selected' : undefined,
  ]
    .filter(Boolean)
    .join(', ')
}

const ROLE: Record<string, string> = {
  access: 'access',
  aggregation: 'AGG',
  backbone: 'BB',
}

/** The muted line under the equipment's name on the face card. */
export function faceMeta(
  e: Pick<
    Equipment,
    'kind' | 'role' | 'networkId' | 'height' | 'deviceType' | 'deviceText'
  >,
  info: {
    rows?: number
    count?: number
    side?: 'front' | 'rear'
    /** The location as pieces; pages render the parts with PlacePath instead and leave it out. */
    location?: readonly TextPiece[]
    networks: readonly Network[]
    /** All the device's network IDs (a router's or firewall's are several); else its own. */
    networkIds?: readonly string[]
  },
): TextPiece[] {
  const showing = info.side ? `showing ${info.side}` : undefined
  // The type leads: Switch, Router, Server… An Other device's text is a name piece.
  const type = typeLabel(e)
  const typeName = typeIsName(e)
  const rest =
    e.kind === 'hdf'
      ? [
          `${info.rows ?? 0} rows × A–D`,
          `${(info.rows ?? 0) * 24} positions`,
          `${e.height}U`,
          showing,
        ]
      : e.kind === 'panel'
        ? [`${info.count ?? 0} positions`, `${e.height}U`, showing]
        : [
            `${info.count ?? 0} ports`,
            `${e.height}U`,
            // Only a switch has a role on its face line; a router or server is its type.
            !e.deviceType || e.deviceType === 'switch'
              ? (ROLE[e.role] ?? e.role)
              : undefined,
          ]
  const networkNames =
    e.kind === 'hdf' || e.kind === 'panel'
      ? []
      : (info.networkIds ?? (e.networkId ? [e.networkId] : []))
          .map((id) => info.networks.find((n) => n.id === id)?.name)
          .filter((n): n is string => n !== undefined)
  const tail = rest.filter(Boolean).join(' · ')
  const pieces: TextPiece[] = typeName
    ? [{ name: type }, { text: ` · ${tail}` }]
    : [{ text: `${type} · ${tail}` }]
  networkNames.forEach((name, i) => {
    if (i > 0) pieces.push({ text: ', ' })
    else {
      const last = pieces[pieces.length - 1]
      if ('text' in last) last.text += ' · '
      else pieces.push({ text: ' · ' })
    }
    pieces.push({ name })
  })
  if (info.location?.length) pieces.push({ text: ' · ' }, ...info.location)
  return pieces
}

export interface DetailModel {
  endpointId: string
  equipmentId: string
  equipmentName: string
  /** "HDF-01 3C/5 rear": the equipment and the endpoint's own label. */
  title: string
  /** "3C / 5", "1" or "Port 1": the large label. */
  label: string
  side?: 'front' | 'rear'
  /** The side as a sentence reads it: "front", or a Lancast's "front · copper". */
  sideName?: string
  networkName?: string
  networkId?: string
  /** Secondary text for an HDF position only, never its identity. */
  fiberPair?: string
  external?: {
    linkId: string
    farEndpointId: string
    farEquipmentId: string
    farEquipmentName: string
    /** "PANEL-A · 1 rear" */
    farTitle: string
    /** "Site / Node / Rack" */
    farLocation: string
    farPlace: string[]
  }
  internal?: {
    endpointId: string
    side: 'front' | 'rear'
    /** The side as a sentence reads it. */
    sideName: string
    /** "Switch to front" */
    action: string
    /** The cable on the other side of this position, when it has one. */
    linkId?: string
    farTitle?: string
  }
}

/** Everything the detail panel says about one endpoint, from the per-snapshot index. */
export function detailModel(
  index: SnapshotIndex,
  networks: readonly Network[],
  endpointId: string,
): DetailModel | undefined {
  const d = endpointDetail(index, endpointId)
  const p = index.lookup.endpoints.get(endpointId)
  if (!d || !p) return undefined
  const titleOf = (id: string) => {
    const q = index.lookup.endpoints.get(id)
    const name = index.equipment.get(q?.equipmentId ?? '')?.name ?? ''
    return `${name} · ${q?.label ?? id}`
  }
  const owner = index.equipment.get(d.equipmentId)
  const peer = d.internal && endpointDetail(index, d.internal.endpointId)
  return {
    endpointId,
    equipmentId: d.equipmentId,
    equipmentName: d.equipmentName,
    title: `${d.equipmentName} ${p.label}`,
    label: facetLabel(index.lookup, p),
    side: d.side,
    sideName: d.side && sideWord(owner ?? {}, d.side),
    networkName: networks.find((n) => n.id === d.networkId)?.name,
    networkId: d.networkId,
    fiberPair:
      p.subpanelId && p.position !== undefined
        ? fiberPair(p.position)
        : undefined,
    external: d.external && {
      linkId: d.external.linkId,
      farEndpointId: d.external.farEndpointId,
      farEquipmentId: d.external.farEquipmentId,
      farEquipmentName: d.external.farEquipmentName,
      farTitle: titleOf(d.external.farEndpointId),
      farLocation: d.external.farLocation,
      farPlace: d.external.farPlace,
    },
    internal: d.internal && {
      endpointId: d.internal.endpointId,
      side: d.internal.side,
      sideName: sideWord(owner ?? {}, d.internal.side),
      action: `Switch to ${sideWord(owner ?? {}, d.internal.side)}`,
      linkId: peer?.external?.linkId,
      farTitle: peer?.external && titleOf(peer.external.farEndpointId),
    },
  }
}

export type Face =
  | {
      kind: 'switch'
      rows: FaceEndpoint[][]
      /** One bank per port group (a switch without groups is one bank). */
      banks: SwitchBankGroup[]
    }
  | { kind: 'panel'; face: PanelFace }
  | { kind: 'hdf'; face: HdfFace }

/** The face to draw for an equipment: its port bank, a panel side, or an HDF side. */
export function faceFor(
  index: SnapshotIndex,
  e: Pick<Equipment, 'id' | 'kind'>,
  side: 'front' | 'rear' | undefined,
  options: FaceOptions,
): Face {
  if (e.kind === 'switch')
    return { kind: 'switch', ...switchBank(index, e.id, options) }
  if (e.kind === 'panel')
    return {
      kind: 'panel',
      face: panelFace(index, e.id, side ?? 'front', options),
    }
  if (e.kind === 'rack_item')
    throw new Error('a rack item has no face: check hasPorts first')
  return { kind: 'hdf', face: hdfFace(index, e.id, side ?? 'front', options) }
}

/**
 * The face an equipment's page draws, or none for a rack item: it has no
 * endpoints, so `faceFor` is never asked about one.
 */
export function pageFace(
  index: SnapshotIndex,
  e: Pick<Equipment, 'id' | 'kind'>,
  side: 'front' | 'rear' | undefined,
  options: FaceOptions,
): Face | undefined {
  return hasPorts(e) ? faceFor(index, e, side, options) : undefined
}

/**
 * What a rack item is, as pieces: its type (an Other with its text as a name
 * piece) and its height, "UPS · 2U".
 */
export function equipmentSubtitle(
  e: Pick<Equipment, 'itemType' | 'itemText' | 'height'>,
): TextPiece[] {
  const pieces = rackItemPieces(e)
  const units = ` · ${e.height}U`
  const last = pieces[pieces.length - 1]
  return last && 'text' in last
    ? [...pieces.slice(0, -1), { text: last.text + units }]
    : [...pieces, { text: units }]
}

/** One fact of the equipment page's head (R5): a value over its label; a network fact carries its networks for their dots. */
export type EquipmentFact =
  | { label: string; value: TextPiece[] }
  | { label: string; networks: { id: string; name: string }[] }

const ROLE_FACT: Record<string, string> = {
  access: 'Access',
  aggregation: 'AGG',
  backbone: 'BB',
}

/**
 * The equipment page's facts strip (R5), replacing its details sentence: the
 * ports (positions on a passive, converters on a Lancast), the free ones of the
 * face shown, an HDF's rows, the height, a switch's role and the device's
 * networks. A type with no role or no network leaves that fact out; a rack item
 * (no face) has its height only. The place is the breadcrumb's.
 */
export function equipmentFacts(
  e: Pick<Equipment, 'kind' | 'role' | 'networkId' | 'height' | 'deviceType'>,
  face: Face | undefined,
  info: {
    side?: 'front' | 'rear'
    networks: readonly Network[]
    /** All the device's network IDs (a router's are several); else its own. */
    networkIds?: readonly string[]
  },
): EquipmentFact[] {
  const height: EquipmentFact = {
    label: 'height',
    value: [{ text: `${e.height}U` }],
  }
  if (!face) return [height]
  const cells =
    face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)
  const free = cells.filter((c) => cellLook(c).fill === 'free').length
  const passive = face.kind !== 'switch'
  const facts: EquipmentFact[] = [
    {
      label: !passive
        ? 'ports'
        : e.deviceType === 'lancast'
          ? cells.length === 1
            ? 'converter'
            : 'converters'
          : 'positions',
      value: [{ text: String(cells.length) }],
    },
    {
      label: passive && info.side ? `free on the ${info.side}` : 'free',
      value: [{ text: String(free) }],
    },
  ]
  if (face.kind === 'hdf')
    facts.push({ label: 'rows', value: [{ text: String(face.face.rows) }] })
  facts.push(height)
  if (passive) return facts
  // Only a switch has a role; a router or server is its type.
  const role =
    !e.deviceType || e.deviceType === 'switch' ? ROLE_FACT[e.role] : undefined
  if (role) facts.push({ label: 'role', value: [{ text: role }] })
  const networks = (info.networkIds ?? (e.networkId ? [e.networkId] : []))
    .map((id) => info.networks.find((n) => n.id === id))
    .filter((n): n is Network => n !== undefined)
    .map((n) => ({ id: n.id, name: n.name }))
  if (networks.length > 0)
    facts.push({
      label: networks.length === 1 ? 'network' : 'networks',
      networks,
    })
  return facts
}

/**
 * The face's label strip on its own page (R5): the model and the count, or
 * with no model the type and the count ("S-48 · 48 ports", "Switch · 48
 * ports"); the name is the page's title, so it is not said again. A model is
 * a name piece, never joined with the count.
 */
export function plateTape(
  e: Pick<Equipment, 'kind' | 'deviceType' | 'deviceText' | 'model'>,
  count: number,
): TextPiece[] {
  const model = e.model?.trim()
  const unit =
    e.kind === 'switch'
      ? 'port'
      : e.deviceType === 'lancast'
        ? 'converter'
        : 'position'
  const tail = `${count} ${unit}${count === 1 ? '' : 's'}`
  // The model, or an Other device's text, is user text: its own name piece.
  if (model) return [{ name: model }, { text: ` · ${tail}` }]
  if (typeIsName(e)) return [{ name: typeLabel(e) }, { text: ` · ${tail}` }]
  return [{ text: `${typeLabel(e)} · ${tail}` }]
}

/** ‹ › named with the neighbour: "Previous in this rack: EDGE-16" (Phys-13). */
export function neighbourPieces(
  direction: 'previous' | 'next',
  name: string,
): TextPiece[] {
  return [
    {
      text: `${direction === 'previous' ? 'Previous' : 'Next'} in this rack: `,
    },
    { name },
  ]
}

/** `data-face-*` on the explorer's root: the kind, the blocks row-major, and how many positions. */
export function faceMarks(face: Face) {
  if (face.kind === 'switch')
    return {
      kind: 'switch' as const,
      blocks: '',
      positions: face.rows.reduce((n, r) => n + r.length, 0),
    }
  if (face.kind === 'panel')
    return {
      kind: 'panel' as const,
      blocks: '',
      positions: face.face.positions.length,
    }
  return {
    kind: 'hdf' as const,
    blocks: face.face.blocks.map((b) => b.label).join(' '),
    positions: face.face.blocks.reduce((n, b) => n + b.positions.length, 0),
  }
}

/** The network IDs of the cabled endpoints on a face, in the snapshot's network order: one legend swatch each. */
export function legendNetworks(
  face: Face,
  networks: readonly Network[],
): string[] {
  const cells: FaceEndpoint[] =
    face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)
  const present = new Set(
    cells.flatMap((c) => (c.cabled && c.networkId ? [c.networkId] : [])),
  )
  return networks.filter((n) => present.has(n.id)).map((n) => n.id)
}

/**
 * The tooltip of an endpoint: "port 3 · cable-a09 → PANEL-A 3 front", "3C / 5
 * rear · cable-a02 → PANEL-A 1 rear · fiber pair 9,10", or "port 4 · free".
 */
export function endpointTooltip(
  index: SnapshotIndex,
  equipment: Pick<Equipment, 'kind'>,
  cell: FaceEndpoint & { fiberPair?: string },
  ordinal: number | undefined,
  side: 'front' | 'rear' | undefined,
): string {
  const where =
    equipment.kind === 'switch'
      ? `port ${ordinal ?? cell.label}`
      : equipment.kind === 'panel'
        ? `position ${cell.label} ${side ?? ''}`.trim()
        : `${cell.label} ${side ?? ''}`.trim()
  const cable = cell.cable
    ? `${cell.cable.linkId} → ${readableEndpoint(index, cell.cable.farEndpointId).replace(' · ', ' ')}`
    : 'free'
  return [where, cable, cell.fiberPair && `fiber pair ${cell.fiberPair}`]
    .filter(Boolean)
    .join(' · ')
}

export type ChainItem =
  | {
      kind: 'box'
      /** far: this side's far end; self: this endpoint; other: the same position's other side; otherFar: that side's far end; none: no cable. */
      role: 'far' | 'self' | 'other' | 'otherFar' | 'none'
      /** "PANEL-A · 1 rear", "3C / 5 rear", "no cable". */
      title: string
      /** A far end's equipment name and its port, apart (Go to peer draws them on their own lines). */
      name?: string
      port?: string
      /** "Site / Node / Rack" of a far end. */
      sub?: string
      /** The same far end's site, node and rack, for rendering. */
      place?: string[]
      endpointId?: string
      /** The side an "other" box switches to. */
      side?: 'front' | 'rear'
      sideName?: string
      /** What a click does: go to that endpoint (pushes history) or switch to the other side (replaces). */
      action?: 'go' | 'switch'
      onRoute: boolean
    }
  | {
      kind: 'link'
      link: 'cable' | 'bridge'
      /** The cable ID, or "bridge". */
      label: string
      onRoute: boolean
    }

/**
 * The verb a box of the chain shows and starts its name with (Phys-12): "Switch
 * to rear" for the other side, "Go to peer" for this side's far end (the only
 * other box that moves).
 */
export function chainVerb(item: Extract<ChainItem, { kind: 'box' }>): string {
  return item.action === 'switch'
    ? `Switch to ${item.sideName ?? item.side ?? ''}`.trim()
    : 'Go to peer'
}

/** "PANEL-A" and "1 rear" from a far end's pieces (name, " · ", port). */
function namePort(pieces: TextPiece[]): { name?: string; port?: string } {
  const [name, , port] = pieces
  return name && 'name' in name
    ? { name: name.name, port: port && piecesText([port]) }
    : {}
}

/**
 * The connection of one endpoint drawn top to bottom: this side's far end, the
 * cable, this endpoint, the bridge, the same position's other side, its cable,
 * and that cable's far end. A switch port is only far end, cable and port. A
 * side with no cable is a "no cable" box. Hops of the selected route are marked.
 */
export function connectionChain(
  index: SnapshotIndex,
  networks: readonly Network[],
  endpointId: string,
  marks?: { endpoints: ReadonlySet<string>; links: ReadonlySet<string> },
): ChainItem[] {
  const p = index.lookup.endpoints.get(endpointId)
  const detail = detailModel(index, networks, endpointId)
  if (!p || !detail) return []
  const on = (id?: string) => !!id && !!marks?.endpoints.has(id)
  const onLink = (id?: string) => !!id && !!marks?.links.has(id)
  const place = (id: string) => {
    const q = index.lookup.endpoints.get(id)!
    const label = facetLabel(index.lookup, q)
    return !hasSide(q)
      ? label
      : `${label} ${q.side ? sideWord(index.equipment.get(q.equipmentId) ?? {}, q.side) : ''}`.trim()
  }
  const farBox = (
    role: 'far' | 'otherFar',
    far: NonNullable<DetailModel['external']> | undefined,
    cableId?: string,
    farId?: string,
  ): ChainItem[] =>
    far && cableId && farId
      ? [
          {
            kind: 'box',
            role,
            title: readableEndpoint(index, farId),
            ...namePort(readableEndpointPieces(index, farId)),
            sub: far.farLocation,
            place: far.farPlace,
            endpointId: farId,
            action: 'go',
            onRoute: on(farId),
          },
        ]
      : [{ kind: 'box', role: 'none', title: 'no cable', onRoute: false }]
  const cableLink = (id?: string): ChainItem[] =>
    id ? [{ kind: 'link', link: 'cable', label: id, onRoute: onLink(id) }] : []

  const top = farBox(
    'far',
    detail.external,
    detail.external?.linkId,
    detail.external?.farEndpointId,
  )
  const items: ChainItem[] = [
    ...top,
    ...(detail.external ? cableLink(detail.external.linkId) : []),
    {
      kind: 'box',
      role: 'self',
      title: place(endpointId),
      endpointId,
      onRoute: on(endpointId),
    },
  ]
  if (!detail.internal) return items
  const bridgeId = index.lookup.bridges.get(endpointId)
  const otherId = detail.internal.endpointId
  const otherDetail = detailModel(index, networks, otherId)
  items.push(
    {
      kind: 'link',
      link: 'bridge',
      label: 'bridge',
      onRoute: onLink(bridgeId),
    },
    {
      kind: 'box',
      role: 'other',
      title: place(otherId),
      endpointId: otherId,
      side: detail.internal.side,
      sideName: detail.internal.sideName,
      action: 'switch',
      onRoute: on(otherId),
    },
  )
  const far = otherDetail?.external
  items.push(
    ...(far ? cableLink(far.linkId) : []),
    ...farBox('otherFar', far, far?.linkId, far?.farEndpointId),
  )
  return items
}
