import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Snapshot } from '../../shared/types'
import { editMode } from '../details/model'
import EquipmentDetails from '../details/EquipmentDetails'
import type { SnapshotIndex } from '../map/snapshotIndex'
import type { PlanEdit } from '../planning/editing'
import PathBar from '../paths/PathBar'
import { useUplinks } from '../paths/useUplinks'
import {
  connectionChain,
  detailModel,
  plateTape,
  type Face,
} from './equipmentModel'
import EquipmentWork, { faceCellsOf } from './EquipmentWork'
import type { FocusRequest } from './FaceView'
import { useNumberingOf } from './hdfNumbering'
import PortsPanel from './PortsPanel'
import { noPathLine, portsTable } from './portsTable'
import type { PhysicalLocation } from './location'
import { physicalSession } from './physicalSession'
import type { RouteMarks } from './inventory'
import type { TextPiece } from '../../shared/textPieces'

/** The gap of `.equipment-main`'s grid: between the work area and the path card. */
const MAIN_GAP = 12

/**
 * The equipment page under its head (the facts strip and Edit details are the
 * head's, R5): the details editor when asked, then the work area (`EquipmentWork`: the
 * face and, beside it, Connects to and the selected jack's card), then under
 * both the path card of a cabled jack (one line for a free one, nothing with
 * no jack) and the ports table (R7).
 */
export default function EquipmentPage({
  snapshot,
  index,
  location,
  face,
  colors,
  onSelectEndpoint,
  onClearEndpoint,
  onSide,
  onGoToPeer,
  onFind,
  onFullPage,
  onShowOnMap,
  marks,
  routeName,
  edit,
  editWhy,
  onFixed,
  installedIds,
  installedLinkIds,
  planId,
  focusRequest,
  onFocused,
  editAsk = 0,
}: {
  /** The head's Edit details: a new number opens the editor. */
  editAsk?: number
  /** The requested jack has the focus. */
  onFocused?: () => void
  /** Go to peer: the jack to focus once the page is drawn. */
  focusRequest?: FocusRequest
  /** Set in a current plan: Delete…, Connect… and Disconnect…. */
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
  /** After a direct fix: refetch and toast. */
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  installedIds: ReadonlySet<string>
  installedLinkIds: ReadonlySet<string>
  /** The open plan's ID, for the uplinks request. */
  planId?: string
  snapshot: Snapshot
  index: SnapshotIndex
  location: PhysicalLocation
  /** Absent for a rack item: it has no ports, so no face. */
  face?: Face
  colors: ReadonlyMap<string, string>
  onSelectEndpoint: (endpointId: string) => void
  /** Clears the selected endpoint: the port panel closes. */
  onClearEndpoint: () => void
  onSide: (side: 'front' | 'rear') => void
  onGoToPeer: (endpointId: string) => void
  onFind: (endpointId: string) => void
  /** Open the Trace page on the path card. */
  onFullPage: (endpointId: string) => void
  onShowOnMap: (equipmentId: string) => void
  /** The selected route's marks and its destination's name. */
  marks: RouteMarks
  routeName?: string
}) {
  const equipment = index.equipment.get(location.equipmentId ?? '')
  const uplinks = useUplinks(snapshot, index, equipment, planId)
  const uplinkIds = useMemo(
    () => new Set(uplinks.data?.lines.map((l) => l.startEndpointId)),
    [uplinks.data],
  )
  const detail = useMemo(
    () =>
      location.endpointId
        ? detailModel(index, snapshot.networks, location.endpointId)
        : undefined,
    [index, snapshot.networks, location.endpointId],
  )
  const chain = useMemo(
    () =>
      location.endpointId
        ? connectionChain(index, snapshot.networks, location.endpointId, marks)
        : [],
    [index, snapshot.networks, location.endpointId, marks],
  )
  // In a plan, what is installed: the path draws anything else dashed.
  const installed = useMemo(
    () =>
      snapshot.context === 'planned'
        ? { equipment: installedIds, links: installedLinkIds }
        : undefined,
    [snapshot.context, installedIds, installedLinkIds],
  )
  const numberingOf = useNumberingOf()
  // The ports table (R7): the face's own endpoints, cabled first.
  const tableSide =
    face && face.kind !== 'switch' ? (location.side ?? 'front') : undefined
  const portRows = useMemo(
    () =>
      equipment ? portsTable(index, equipment.id, tableSide, uplinkIds) : [],
    [index, equipment, tableSide, uplinkIds],
  )
  // The path card's height : the room the face keeps free under itself.
  const slot = useRef<HTMLDivElement>(null)
  const [pathH, setPathH] = useState(0)
  useLayoutEffect(() => {
    const el = slot.current
    if (!el) return
    const read = () => setPathH(Math.ceil(el.getBoundingClientRect().height))
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [equipment?.id, face])
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    // Opened from the Inventory's Edit details (INV-26): the editor comes open.
    // The request is spent after the commit, so a double effect run still sees it.
    const id = equipment?.id
    setEditing(id !== undefined && physicalSession.wantsEdit(id))
    if (id === undefined) return
    const spent = setTimeout(() => physicalSession.takeEdit(id), 0)
    return () => clearTimeout(spent)
  }, [equipment?.id])
  // The head's Edit details: only a number that changed while this page is up.
  const seenAsk = useRef(editAsk)
  useEffect(() => {
    if (editAsk === seenAsk.current) return
    seenAsk.current = editAsk
    setEditing(true)
  }, [editAsk])
  // Closing the panel puts focus back on the jack that was selected (or the face).
  const returnFocus = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (location.endpointId || returnFocus.current === undefined) return
    const id = returnFocus.current
    returnFocus.current = undefined
    const root = document.querySelector('.equipment-main')
    const target =
      (id &&
        root?.querySelector<HTMLElement>(
          `[data-endpoint-id="${CSS.escape(id)}"]`,
        )) ||
      root?.querySelector<HTMLElement>(
        '[data-testid="face-endpoint"][tabindex="0"]',
      )
    target?.focus()
  }, [location.endpointId])
  const closePort = () => {
    returnFocus.current = location.endpointId ?? ''
    onClearEndpoint()
  }
  if (!equipment) return null
  if (!face) {
    const proposed =
      snapshot.context === 'planned' && !installedIds.has(equipment.id)
    return (
      <div className="equipment-page">
        <div className="equipment-layout no-strip no-detail">
          <div className="equipment-main">
            <p className="muted" data-testid="no-ports">
              No ports
            </p>
            <EquipmentDetails
              key={equipment.id}
              equipment={equipment}
              mode={editMode(
                snapshot.context === 'installed' ? 'installed' : 'planned',
                proposed,
                !!edit,
              )}
              edit={edit}
              onFixed={onFixed}
            />
          </div>
        </div>
      </div>
    )
  }
  const side = face.kind === 'switch' ? undefined : (location.side ?? 'front')
  const count = faceCellsOf(face).length
  return (
    <div className="equipment-area">
      <div className="equipment-page">
        <div className="equipment-layout no-strip no-detail">
          <div className="equipment-main" data-kind={equipment.kind}>
            {editing && (
              <EquipmentDetails
                key={equipment.id}
                equipment={equipment}
                mode={editMode(
                  snapshot.context === 'installed' ? 'installed' : 'planned',
                  snapshot.context === 'planned' &&
                    !installedIds.has(equipment.id),
                  !!edit,
                )}
                edit={edit}
                onFixed={onFixed}
                editorOnly
                onClosed={() => setEditing(false)}
              />
            )}
            <EquipmentWork
              snapshot={snapshot}
              index={index}
              equipment={equipment}
              face={face}
              side={side}
              meta={null}
              tape={plateTape(equipment, count)}
              deviceLine={false}
              colors={colors}
              uplinkIds={uplinkIds}
              detail={detail}
              chain={chain}
              routeName={routeName}
              edit={edit}
              editWhy={editWhy}
              onFixed={onFixed}
              installedIds={installedIds}
              installedLinkIds={installedLinkIds}
              onSelectEndpoint={onSelectEndpoint}
              onGoToPeer={onGoToPeer}
              onFind={onFind}
              onShowOnMap={onShowOnMap}
              onSide={onSide}
              onClose={closePort}
              keepBelow={pathH + MAIN_GAP}
              focusRequest={focusRequest}
              onFocused={onFocused}
            />
            <div className="path-slot" ref={slot}>
              <PathBar
                index={index}
                endpointId={detail?.endpointId}
                installed={installed}
                colors={colors}
                numberingOf={numberingOf}
                onOpen={onGoToPeer}
                onClose={closePort}
                onFullPage={onFullPage}
                emptyLine={
                  detail && !index.cabled.has(detail.endpointId)
                    ? noPathLine(face.kind, detail.label)
                    : detail
                      ? undefined
                      : null
                }
              />
            </div>
            <PortsPanel
              rows={portRows}
              passive={face.kind !== 'switch'}
              selected={location.endpointId}
              onChoose={onSelectEndpoint}
              colors={colors}
              networkNames={index.networkNames}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
