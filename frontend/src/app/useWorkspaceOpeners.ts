import { useCallback, useMemo, useState } from 'react'
import type { Snapshot, TraceRequest } from '../shared/types'
import type { TextPiece } from '../shared/textPieces'
import type { AuditTarget } from '../features/audit/lines'
import type { FindRow } from '../features/find/findIndex'
import { dockSession } from '../features/frame/dock'
import type { OpenRequest } from '../features/inspector/Inspector'
import { inventorySession } from '../features/inventory/inventorySession'
import type { MapView } from '../features/map/MapControls'
import { mapTarget } from '../features/map/endDevices'
import { mapSession } from '../features/map/mapSession'
import type { SnapshotIndex } from '../features/map/snapshotIndex'
import { openLocation } from '../features/physical/explorerModel'
import { physicalSession } from '../features/physical/physicalSession'
import { addSession } from '../features/planning/addSession'
import type { NewItem } from '../features/planning/boxModel'

interface Input {
  snapshot: Snapshot
  index: SnapshotIndex
  /** The view under any full page. */
  view: MapView
  canEdit: boolean
  setSelected: (id: string) => void
  onSelectEquipment: () => void
  onViewChange: (view: MapView) => void
  onNetworkChange: (networkId: string | undefined) => void
  startTrace: (request: TraceRequest) => void
  notify: (message: readonly TextPiece[]) => void
}

/** Where each click in the Workspace goes: a place, a view, a card, or a trace. */
export function useWorkspaceOpeners({
  snapshot,
  index,
  view,
  canEdit,
  setSelected,
  onSelectEquipment,
  onViewChange,
  onNetworkChange,
  startTrace,
  notify,
}: Input) {
  const select = useCallback(
    (id: string) => {
      setSelected(id)
      onSelectEquipment()
    },
    [onSelectEquipment],
  )
  const traceFromPort = useCallback(
    (id: string) => {
      const port = snapshot.endpoints.find((p) => p.id === id)
      if (!port) return
      setSelected(port.equipmentId)
      startTrace({ mode: 'distribution', start: id })
    },
    [snapshot.endpoints, startTrace],
  )
  // A site or node name (Explore, the inspector's place line) opens it in Physical.
  const openPlace = useCallback(
    (target: { siteId?: string; nodeId?: string }) => {
      physicalSession.navigate(openLocation(index, target))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  // A hop or a cable end opened in Physical selects its equipment (without the
  // inspector) and shows its rack; the equipment page comes with M4 step 6.
  const openEquipmentPhysical = useCallback(
    (equipmentId: string) => {
      setSelected(equipmentId)
      physicalSession.navigate(openLocation(index, { equipmentId }))
    },
    [index],
  )
  // From the inspector or a hop in either view: the equipment page, with an
  // endpoint selected when given. Selection is shared, so the inspector keeps it.
  const showInPhysical = useCallback(
    (
      equipmentId: string,
      endpointId?: string,
      request?: { edit?: boolean },
    ) => {
      setSelected(equipmentId)
      if (request?.edit) physicalSession.requestEdit(equipmentId)
      physicalSession.navigate(openLocation(index, { equipmentId, endpointId }))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  const openEndpointPhysical = useCallback(
    (endpointId: string) => {
      const owner = index.owner.get(endpointId)
      if (owner) setSelected(owner)
      physicalSession.navigate(openLocation(index, { endpointId }))
    },
    [index],
  )
  const openRack = useCallback(
    (id: string) => {
      physicalSession.navigate(openLocation(index, { rackId: id }))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  // A rack, node or site in Physical (the Inventory's Racks and added containers).
  const showPlace = useCallback(
    (target: { siteId?: string; nodeId?: string; rackId?: string }) => {
      physicalSession.navigate(openLocation(index, target))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  // A click or a drop of a library entry on a free unit opens the small box there (D51), in a
  // plan only; a drop on a rack without a unit opens the rack with the box at the first unit
  // that fits.
  const requestEquipment = useCallback(
    (item: NewItem, rackId: string, unit?: number, half?: 'left' | 'right') => {
      if (!canEdit) return
      addSession.openBox({ item, rackId, unit, ...(half ? { half } : {}) })
      showPlace({ rackId })
      dockSession.open('add')
    },
    [canEdit, showPlace],
  )
  // The hierarchy drawer's Find AGG / BB: the same trace, from this switch.
  const findFromDevice = useCallback(
    (id: string) => {
      setSelected(id)
      startTrace({ mode: 'distribution', device: id })
    },
    [startTrace],
  )
  // The one entry point to the tree (D40): select the equipment and show it on the
  // hierarchy. The canvas opens its node, lights its way up and what depends on it.
  // A server, other device or Lancast is on no tree: its first active device is
  // shown instead; with none, the status line says so and the view stays.
  // Returns whether it moved to the tree.
  const showOnMap = useCallback(
    (asked: string): boolean => {
      const target = mapTarget(index, asked)
      if ('none' in target) {
        notify([
          { name: index.equipment.get(asked)?.name ?? asked },
          { text: " is not cabled, so it is on no network's tree." },
        ])
        return false
      }
      setSelected(target.id)
      onViewChange('conceptual')
      mapSession.select({ kind: 'equipment', id: target.id })
      return true
    },
    [index, notify, onViewChange],
  )
  // A Find result opens in its own place from any view (D57).
  const openFound = useCallback(
    (row: FindRow) => {
      if (row.kind === 'place') {
        showPlace(
          row.place === 'site'
            ? { siteId: row.id }
            : row.place === 'node'
              ? { nodeId: row.id }
              : { rackId: row.id },
        )
        return
      }
      if (!row.equipmentId) return
      showInPhysical(row.equipmentId, row.endpointId)
      // A cable opens at its first end with its card (asked after the move, which drops older requests).
      if (row.kind === 'cable') physicalSession.requestCable(row.id)
    },
    [showPlace, showInPhysical],
  )
  // A row of the Inventory: select its equipment and open the inspector card.
  const openFromInventory = useCallback(
    (equipmentId: string) => {
      setSelected(equipmentId)
      onSelectEquipment()
    },
    [onSelectEquipment],
  )
  // The Inventory's Delete… and Disconnect…: the inspector on that equipment with
  // the confirm already open (the Inspector takes the request once).
  const [openRequest, setOpenRequest] = useState<OpenRequest>()
  const askDelete = useCallback(
    (equipmentId: string) => {
      openFromInventory(equipmentId)
      setOpenRequest((previous) => ({
        kind: 'delete',
        equipmentId,
        serial: (previous?.serial ?? 0) + 1,
      }))
    },
    [openFromInventory],
  )
  const askDisconnect = useCallback(
    (equipmentId: string, _endpointId: string | undefined, linkId: string) => {
      openFromInventory(equipmentId)
      setOpenRequest((previous) => ({
        kind: 'disconnect',
        equipmentId,
        linkId,
        serial: (previous?.serial ?? 0) + 1,
      }))
    },
    [openFromInventory],
  )
  // Open in inventory (and View its ports): this equipment's ports, from any
  // network; the header's network is cleared so the pill and the header agree.
  const openInInventory = useCallback(
    (equipmentName: string) => {
      inventorySession.openPorts(equipmentName)
      onNetworkChange(undefined)
      onViewChange('inventory')
    },
    [onNetworkChange, onViewChange],
  )
  // Go to cable (the cable card, D52): Inventory's Cables list with only that cable.
  const goToCable = useCallback(
    (linkId: string) => {
      inventorySession.openCable(linkId)
      onNetworkChange(undefined)
      onViewChange('inventory')
    },
    [onNetworkChange, onViewChange],
  )
  const cableActions = useMemo(() => ({ goToCable }), [goToCable])
  // A port or cable chosen in Explore's search opens that jack on its equipment
  // page in Physical, from either view; in the Inventory it opens the card.
  const chooseSearchHit = useCallback(
    (endpointId: string) => {
      const owner = index.owner.get(endpointId)
      if (!owner) return
      if (view === 'physical') return openEndpointPhysical(endpointId)
      if (view === 'inventory') return openFromInventory(owner)
      showInPhysical(owner, endpointId)
    },
    [index, view, openEndpointPhysical, openFromInventory, showInPhysical],
  )
  // Equipment chosen in Explore (a click, or Enter in its search) also opens the inspector.
  const chooseEquipment = useCallback(
    (id: string) => {
      if (view === 'physical') return openEquipmentPhysical(id)
      if (view === 'inventory') return openFromInventory(id)
      // Explore chooses the equipment itself; only what is on a tree is selected
      // there (a server, other device or Lancast is not: Show on map redirects).
      setSelected(id)
      onViewChange('conceptual')
      const target = mapTarget(index, id)
      if ('id' in target && !target.through)
        mapSession.select({ kind: 'equipment', id })
      onSelectEquipment()
    },
    [
      view,
      index,
      openEquipmentPhysical,
      openFromInventory,
      onViewChange,
      onSelectEquipment,
    ],
  )
  // A name in an Audit line (M7): an equipment or a port opens the equipment with
  // its History in the dock; a place opens in Physical; a cable in the Inventory.
  const auditEquipment = useCallback(
    (target: AuditTarget) =>
      target.kind === 'equipment'
        ? index.equipment.has(target.id)
          ? target.id
          : undefined
        : target.kind === 'endpoint'
          ? index.owner.get(target.id)
          : undefined,
    [index],
  )
  const canOpenAuditObject = useCallback(
    (target: AuditTarget) => {
      switch (target.kind) {
        case 'equipment':
        case 'endpoint':
          return auditEquipment(target) !== undefined
        case 'site':
          return index.sites.has(target.id)
        case 'node':
          return index.nodes.has(target.id)
        case 'rack':
          return index.racks.has(target.id)
        case 'link':
          return index.cableById.has(target.id)
        default:
          return false
      }
    },
    [index, auditEquipment],
  )
  const openAuditObject = useCallback(
    (target: AuditTarget) => {
      const equipmentId = auditEquipment(target)
      if (equipmentId) {
        showInPhysical(equipmentId)
        dockSession.openHistory(equipmentId)
        return
      }
      if (target.kind === 'site') showPlace({ siteId: target.id })
      else if (target.kind === 'node') showPlace({ nodeId: target.id })
      else if (target.kind === 'rack') showPlace({ rackId: target.id })
      else if (target.kind === 'link') goToCable(target.id)
    },
    [auditEquipment, showInPhysical, showPlace, goToCable],
  )
  return {
    canOpenAuditObject,
    openAuditObject,
    select,
    traceFromPort,
    openPlace,
    showInPhysical,
    openRack,
    showPlace,
    requestEquipment,
    findFromDevice,
    showOnMap,
    openFound,
    openFromInventory,
    openRequest,
    clearOpenRequest: () => setOpenRequest(undefined),
    askDelete,
    askDisconnect,
    openInInventory,
    cableActions,
    chooseSearchHit,
    chooseEquipment,
  }
}
