import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  getSmoothStepPath,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeProps,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import type { Route, Snapshot } from '../../shared/types'
import Name from '../../shared/ui/Name'
import { positionMarks } from '../physical/explorerModel'
import { routeMarks } from '../physical/inventory'
import { panToShowFirstFit } from './center'
import { HierarchyActions } from './hierarchyActions'
import {
  buildHierarchies,
  hierarchiesOf,
  type InstalledSets,
  type NetworkHierarchy,
} from './hierarchy'
import { cardByKey, NOT_IN_NODE_TEXT } from './hierarchyDetails'
import { litBy, type Selection } from './hierarchySelection'
import HierarchyDrawer from './HierarchyDrawer'
import { dockPan, treeAnchor, type TreeBounds } from './hierarchyFit'
import {
  emphasisMarks,
  hotCards,
  lineClass,
  projectHierarchy,
  type HierarchyFlowNode,
  type HierarchyLabelNode,
  type HierarchyLineData,
} from './hierarchyFlow'
import { hierarchyLayout, selectionBoxes } from './hierarchyLayout'
import FrameCard from './FrameCard'
import HierarchyNodeCard from './HierarchyNodeCard'
import HierarchyPanel from './HierarchyPanel'
import { dockSession, useDock } from '../frame/dock'
import { returnFocusSoon } from '../frame/dockFocus'
import { shouldClearOnEscape } from './keys'
import { mapSession, type MapSession } from './mapSession'
import {
  problemAt,
  problemIndex,
  problemStep,
  problemTargets,
} from './problemIndex'
import { colorOf, networkColors } from './networkColors'
import { outline, selectedRowKeys, type OutlineRow } from './outline'
import { indexSnapshot, type SnapshotIndex } from './snapshotIndex'
import TierCard from './TierCard'
import TreeList from './TreeList'
import { visibleArea } from './viewArea'
import './map.css'

const LabelView = memo(function LabelView({
  data,
}: NodeProps<HierarchyLabelNode>) {
  return <span className="hierarchy-label">{data.text}</span>
})

/**
 * One line, orthogonal like the demo's: out of a card's right edge, down or up
 * at `bendX`, into the next one's left edge. A drawing aid; it never feeds a
 * trace, and a click on it does nothing.
 */
function HierarchyLine(props: EdgeProps) {
  const data = props.data as HierarchyLineData
  const [path] = getSmoothStepPath({
    ...props,
    borderRadius: 0,
    centerX: data.bendX,
  })
  return (
    <g
      data-line={props.id.replace(/^line:/, '')}
      data-on-route={data.onRoute}
      {...emphasisMarks(data.emphasis)}
    >
      <BaseEdge
        id={props.id}
        path={path}
        interactionWidth={0}
        className={lineClass(data)}
      />
    </g>
  )
}

const nodeTypes = {
  hierarchyTier: TierCard,
  hierarchyNode: HierarchyNodeCard,
  hierarchyFrame: FrameCard,
  hierarchyLabel: LabelView,
}
const edgeTypes = { hierarchyLine: HierarchyLine }

/** Resolves when the running animations (a drawer sliding in or out) end, or after half a second. */
function settled(): Promise<void> {
  const running = document.getAnimations().map((a) => a.finished.catch(() => 0))
  return Promise.race([
    Promise.all(running),
    new Promise((resolve) => setTimeout(resolve, 500)),
  ]).then(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  )
}

/** The network each session last fitted: coming back to the same one restores the view. */
const fittedFor = new WeakMap<MapSession, string>()
/** The selection each session last panned to: a remount does not pan to it again. */
const pannedFor = new WeakMap<MapSession, Selection>()
/**
 * Per session, since the last anchor (the fit, Fit, a dock pan): whether the
 * dock was open, and whether the user has panned or zoomed by hand since (D66
 * R11: then the dock opening or closing does not move the tree).
 */
const anchorFor = new WeakMap<
  MapSession,
  { dockOpen: boolean; byHand: boolean }
>()

export interface HierarchyProps {
  snapshot: Snapshot
  index?: SnapshotIndex
  /** Of the installed topology; what the plan adds is proposed. */
  installedIDs?: ReadonlySet<string>
  installedLinkIDs?: ReadonlySet<string>
  installedContainerIds?: ReadonlySet<string>
  /** The network the map shows (App: `shownNetworks(...)[0]`); undefined when there is none. */
  networkId?: string
  /** Opens the inspector on this equipment. */
  onSelect: (equipmentId: string) => void
  /** The inspector's Find AGG / BB for this equipment. */
  onFindDevice: (equipmentId: string) => void
  /** A passive chip in the drawer: the Trace page on that jack. */
  onTraceJack?: (endpointId: string) => void
  onShowInPhysical: (equipmentId: string) => void
  onShowPlace: (target: { nodeId?: string }) => void
  /** The selected route: its cards and lines are lit, nothing moves. */
  route?: Route
  session?: MapSession
}

/**
 * The hierarchy of one network: tops, AGGs and node cards in frames, drawn from
 * real cables only. Nothing is dragged or saved. It fits once per session and
 * again when the shown network changes (the provider is keyed on it); a refetch,
 * the trace and the problem filter never refit or move a card.
 */
/** Clears the tree's selection; if Details was showing that node it goes with it (back to the panel before, else closed with focus back on the rail). */
function clearAndLeave(session: { clear: () => void }) {
  session.clear()
  const d = dockSession.get()
  if (d.open && d.tab === 'details' && d.details === 'node') {
    dockSession.closeDetails()
    if (!dockSession.get().open) returnFocusSoon()
  }
}

export default function HierarchyCanvas(props: HierarchyProps) {
  const session = props.session ?? mapSession
  return (
    <ReactFlowProvider key={props.networkId ?? ''}>
      <Canvas {...props} session={session} />
    </ReactFlowProvider>
  )
}

function Canvas({
  snapshot,
  index: givenIndex,
  installedIDs,
  installedLinkIDs,
  installedContainerIds,
  networkId,
  onSelect,
  onFindDevice,
  onTraceJack,
  onShowInPhysical,
  onShowPlace,
  route,
  session,
}: HierarchyProps & { session: MapSession }) {
  const flow = useReactFlow()
  const ownIndex = useMemo(
    () => (givenIndex ? undefined : indexSnapshot(snapshot)),
    [givenIndex, snapshot],
  )
  const index = (givenIndex ?? ownIndex)!
  const colors = useMemo(
    () => networkColors(snapshot.networks),
    [snapshot.networks],
  )
  const problemKind = useSyncExternalStore(
    session.subscribe,
    session.problemKind,
  )
  const keyShown = useSyncExternalStore(session.subscribe, session.keyShown)
  const treeAs = useSyncExternalStore(session.subscribe, session.treeAs)

  // Snapshot-only work: every network at once. In a plan, what the installed
  // topology lacks is proposed.
  const installed = useMemo<InstalledSets | undefined>(
    () =>
      snapshot.context === 'planned' &&
      installedIDs &&
      installedLinkIDs &&
      installedContainerIds
        ? {
            equipment: installedIDs,
            links: installedLinkIDs,
            containers: installedContainerIds,
          }
        : undefined,
    [snapshot.context, installedIDs, installedLinkIDs, installedContainerIds],
  )
  const hierarchies = useMemo(
    () =>
      installed ? buildHierarchies(index, installed) : hierarchiesOf(index),
    [index, installed],
  )
  const h: NetworkHierarchy | undefined =
    networkId === undefined ? undefined : hierarchies.get(networkId)
  const networkName = useCallback(
    (id: string) => snapshot.networks.find((n) => n.id === id)?.name ?? id,
    [snapshot.networks],
  )

  const open = useSyncExternalStore(session.subscribe, session.openNodes)
  const layout = useMemo(
    () => (h ? hierarchyLayout(h, { problemKind, open }) : undefined),
    [h, problemKind, open],
  )
  // Tree | List: the list is the same hierarchy as an outline, filtered as drawn.
  const rows = useMemo(
    () => (h && layout && treeAs === 'list' ? outline(h, index, layout) : []),
    [h, index, layout, treeAs],
  )
  // The tree's problems in its order, once per hierarchy; ‹ › step through the shown ones.
  const problems = useMemo(() => (h ? problemIndex(h) : []), [h])
  const targets = useMemo(
    () => problemTargets(problems, problemKind),
    [problems, problemKind],
  )

  // The selection: a node card or a device, from a click or Show on map. What it
  // lights is computed once per selection (and per snapshot), never per render.
  const selection = useSyncExternalStore(session.subscribe, session.selection)
  const lit = useMemo(
    () =>
      selection ? litBy(hierarchies, index, selection, networkId) : undefined,
    [hierarchies, index, selection, networkId],
  )
  // A selection whose thing a refetch removed is cleared; the viewport and the open cards stay.
  const gone =
    selection !== undefined &&
    (selection.kind === 'equipment'
      ? !index.equipment.has(selection.id)
      : !hierarchies.has(selection.networkId) ||
        !cardByKey(hierarchies.get(selection.networkId)!, selection.key))
  useEffect(() => {
    if (gone) session.clear()
  }, [gone, session])
  const hotKey =
    selection?.kind === 'card'
      ? selection.networkId === h?.networkId
        ? selection.key
        : undefined
      : selection?.id
  const hot = useMemo(
    () => (h ? hotCards(h, hotKey) : new Set<string>()),
    [h, hotKey],
  )

  const marks = useMemo(() => routeMarks(index, route), [index, route])
  const surface = useRef<HTMLDivElement>(null)
  // The canvas under the strip: what the tree is anchored in and panned over.
  const area = useRef<HTMLDivElement>(null)
  const [areaWidth, setAreaWidth] = useState(0)
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    const measure = () => setAreaWidth(el.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const dockOpen = useDock().open
  const dockOpenRef = useRef(dockOpen)
  dockOpenRef.current = dockOpen
  // The tree stays mounted, hidden, under the Trace page: Esc there is the page's.
  const hidden = () =>
    !!surface.current &&
    getComputedStyle(surface.current).visibility === 'hidden'

  // Esc clears the selection (and its drawer), unless the user is typing or a
  // dialog is open. The viewport and the open cards stay.
  useEffect(() => {
    if (!selection) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !hidden() &&
        shouldClearOnEscape(target) &&
        !target?.closest?.('[role="dialog"], [aria-modal="true"]')
      ) {
        clearAndLeave(session)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selection, session])

  // A new selection: show its network, open its cards (never close one).
  useEffect(() => {
    if (!lit || lit.networkId === undefined) return
    if (lit.networkId !== networkId) session.showNetwork(lit.networkId)
    else
      for (const key of lit.openCards)
        if (!session.openNodes().has(key)) session.toggleNode(key)
  }, [selection]) // eslint-disable-line react-hooks/exhaustive-deps

  const projected = useMemo(
    () =>
      h && layout
        ? projectHierarchy({
            h,
            layout,
            index,
            colors,
            marks,
            open,
            hot,
            lit,
            selection,
          })
        : undefined,
    [h, layout, index, colors, marks, open, hot, lit, selection],
  )

  // Local node state carries React Flow's measurements; positions are the projection's.
  const [nodes, setNodes] = useState<HierarchyFlowNode[]>(
    projected?.nodes ?? [],
  )
  useEffect(() => {
    setNodes((previous) => {
      const prior = new Map(previous.map((n) => [n.id, n]))
      return (projected?.nodes ?? []).map((n) => ({
        ...n,
        measured: prior.get(n.id)?.measured,
      }))
    })
  }, [projected])
  const projectedRef = useRef(projected)
  projectedRef.current = projected
  const onNodesChange = useCallback(
    (changes: NodeChange<HierarchyFlowNode>[]) =>
      setNodes((previous) => applyNodeChanges(changes, previous)),
    [],
  )

  const [fitted, setFitted] = useState(false)
  // In List the canvas stays mounted (its view and fit kept) but is inert:
  // nothing on it can be focused or clicked (the CSS also hides it).
  useEffect(() => {
    surface.current
      ?.querySelector('.react-flow__renderer')
      ?.toggleAttribute('inert', treeAs === 'list')
  }, [treeAs, fitted])
  // The list's closed tops and frames (its cards open as the canvas's do);
  // the canvas remounts per network, so they never carry over to another.
  const [closedRows, setClosedRows] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const frame = useRef(0)
  // The tree's bounds in flow coordinates, once every card has been measured.
  const treeBounds = useCallback((): TreeBounds | undefined => {
    const all = (projectedRef.current?.nodes ?? []).map((n) =>
      flow.getInternalNode(n.id),
    )
    if (!all.length || !all.every((c) => c?.measured.width)) return undefined
    const xs = all.flatMap((c) => [
      c!.internals.positionAbsolute.x,
      c!.internals.positionAbsolute.x + c!.measured.width!,
    ])
    const ys = all.flatMap((c) => [
      c!.internals.positionAbsolute.y,
      c!.internals.positionAbsolute.y + (c!.measured.height ?? 0),
    ])
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    }
  }, [flow])
  // The part of the canvas a cover at its edge (the tool rail) leaves free.
  const room = () => {
    const where = visibleArea(area.current)
    return (
      where && {
        left: where.covers.left,
        width: where.box.width - where.covers.left - where.covers.right,
      }
    )
  }
  // Anchors the tree (D66 R11: at the top, 24 under the strip, centred or
  // beside an open dock, zoom 1 unless it is wider), once the cards are measured.
  const fitVisible = useCallback(() => {
    cancelAnimationFrame(frame.current)
    let frames = 0
    const attempt = () => {
      const free = room()
      const bounds = treeBounds()
      if (free && bounds) {
        const open = dockOpenRef.current
        void flow.setViewport(treeAnchor(bounds, free, open)).then(() => {
          session.setHierarchyViewport(flow.getViewport())
          anchorFor.set(session, { dockOpen: open, byHand: false })
          if (networkId !== undefined) fittedFor.set(session, networkId)
          setFitted(true)
        })
        return
      }
      const all = projectedRef.current?.nodes ?? []
      if (all.length === 0 || ++frames >= 120) return setFitted(true)
      frame.current = requestAnimationFrame(attempt)
    }
    // Two frames first: the nodes have just been drawn.
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(attempt)
    })
  }, [flow, session, networkId, treeBounds]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  // The user moved the view (a drag, the wheel, the + and − buttons): until the
  // next anchor, a dock opening or closing leaves it where it is.
  const byHand = () => {
    const last = anchorFor.get(session)
    anchorFor.set(session, {
      dockOpen: last?.dockOpen ?? dockOpenRef.current,
      byHand: true,
    })
  }

  // The dock opened or closed (D66 R11): the tree pans sideways, never zooms or
  // refits, so its first column is 24 right of the dock, or back to the centre;
  // not when the user has panned by hand since the last anchor.
  // After a remount (the viewport restored before the cards are measured) it
  // waits for the measurements, a frame at a time, as the fit does.
  useEffect(() => {
    if (!fitted) return
    let frame = 0
    let frames = 0
    const attempt = () => {
      const last = anchorFor.get(session)
      if (last && last.dockOpen === dockOpen) return
      const free = room()
      const bounds = treeBounds()
      if (!free || !bounds) {
        if (++frames < 120) frame = requestAnimationFrame(attempt)
        return
      }
      anchorFor.set(session, { dockOpen, byHand: last?.byHand ?? false })
      const view = dockPan(
        bounds,
        flow.getViewport(),
        free,
        dockOpen,
        last?.byHand ?? false,
      )
      if (view)
        void flow
          .setViewport(view)
          .then(() => session.setHierarchyViewport(flow.getViewport()))
    }
    attempt()
    return () => cancelAnimationFrame(frame)
  }, [dockOpen, fitted, flow, session, treeBounds]) // eslint-disable-line react-hooks/exhaustive-deps

  // After the first fit, a selection pans (never zooms or refits) to show its
  // card with its frame, or the card alone when both do not fit, when that is not
  // in view: once per selection, after its cards are open and the drawers that
  // stay open have settled (what covers the canvas is read then, not before).
  useEffect(() => {
    if (!selection || !lit || lit.networkId !== networkId || !h) return
    if (!fitted || !layout || pannedFor.get(session) === selection) return
    if (!lit.openCards.every((key) => open.has(key))) return
    const boxes = selectionBoxes(h, layout, lit.scrollTo)
    if (boxes.length === 0) return
    let cancelled = false
    void settled().then(() => {
      const where = visibleArea(area.current)
      if (cancelled || !where || pannedFor.get(session) === selection) return
      pannedFor.set(session, selection)
      const view = panToShowFirstFit(
        boxes.map((b) => ({ x: b.x, y: b.y, width: b.w, height: b.h })),
        flow.getViewport(),
        { width: where.box.width, height: where.box.height },
        where.covers,
      )
      if (view)
        void flow
          .setViewport(view, { duration: 300 })
          .then(() => session.setHierarchyViewport(flow.getViewport()))
    })
    return () => {
      cancelled = true
    }
  }, [selection, lit, networkId, fitted, layout, open, flow, session, h])

  const actions = useMemo(
    () => ({
      // A click on the tree opens the Node tab, whichever tab the dock was on.
      onCard: (key: string) => {
        if (networkId === undefined) return
        session.select({ kind: 'card', networkId, key })
        dockSession.showDetails('node')
      },
      onEquipment: (id: string) => {
        session.select({ kind: 'equipment', id })
        dockSession.showDetails('node')
      },
      onClose: (key: string) => {
        session.toggleNode(key)
        const now = session.selection()
        if (now?.kind === 'card' && now.key === key) session.clear()
      },
    }),
    [session, networkId],
  )
  const drawerActions = useMemo(
    () => ({
      onClose: () => clearAndLeave(session),
      onInspect: onSelect,
      onFind: onFindDevice,
      onShowEquipment: onShowInPhysical,
      onShowNode: (nodeId: string) => onShowPlace({ nodeId }),
      onSelectEquipment: (id: string) => {
        session.select({ kind: 'equipment', id })
        dockSession.showDetails('node')
      },
      onTraceJack: onTraceJack ?? (() => undefined),
    }),
    [
      session,
      onSelect,
      onFindDevice,
      onShowInPhysical,
      onShowPlace,
      onTraceJack,
    ],
  )

  // Where ‹ › stand: the selected card or AGG among the problems shown.
  const selectedKey =
    selection?.kind === 'card'
      ? selection.networkId === h?.networkId
        ? selection.key
        : undefined
      : selection?.id
  const step = problemStep(
    targets,
    problemAt(targets, selectedKey, lit?.scrollTo),
  )
  const targetName = (key: string) => {
    const agg = index.equipment.get(key)
    if (agg) return agg.name
    const ref = h && cardByKey(h, key)
    const nodeId = ref?.kind === 'node' ? ref.card.nodeId : undefined
    return nodeId ? (index.nodes.get(nodeId)?.name ?? nodeId) : NOT_IN_NODE_TEXT
  }
  const named = (key: string | undefined) =>
    key === undefined ? undefined : { key, name: targetName(key) }
  const stepping = {
    total: targets.length,
    at: step.at,
    previous: named(step.previous),
    next: named(step.next),
  }
  // A step selects as a click would: an AGG with no BB, or a card.
  const onStep = (key: string) =>
    index.equipment.has(key) ? actions.onEquipment(key) : actions.onCard(key)
  // A row of the list selects as a click on its card does; its cards open as the canvas's.
  const onRow = (row: OutlineRow) => {
    if (row.target?.kind === 'card') actions.onCard(row.target.key)
    else if (row.target) actions.onEquipment(row.target.id)
  }
  const rowOpen = (row: OutlineRow) =>
    row.cardKey !== undefined ? open.has(row.cardKey) : !closedRows.has(row.key)
  const onRowOpen = (row: OutlineRow, on: boolean) => {
    if (row.cardKey !== undefined) {
      // As the canvas's card: closing the selected card clears the selection.
      if (on && !session.openNodes().has(row.cardKey))
        session.toggleNode(row.cardKey)
      else if (!on && session.openNodes().has(row.cardKey))
        actions.onClose(row.cardKey)
      return
    }
    setClosedRows((prev) => {
      const next = new Set(prev)
      if (on) next.delete(row.key)
      else next.add(row.key)
      return next
    })
  }

  const empty = !h
  const message =
    networkId === undefined ? (
      'No networks yet. Create one with Manage networks.'
    ) : (
      <>
        <Name text={networkName(networkId)} /> has no switches yet.
      </>
    )

  return (
    <div
      className="flow-surface hierarchy-surface"
      ref={surface}
      data-view="hierarchy"
      data-fitted={fitted || empty}
      data-network={networkId ?? ''}
      data-card-positions={layout ? positionMarks(layout.boxes) : ''}
      data-open-cards={[...open].sort().join(' ')}
      data-as={treeAs}
      style={
        h
          ? ({ '--tree-net': colorOf(colors, h.networkId) } as CSSProperties)
          : undefined
      }
    >
      {!empty && (
        <HierarchyPanel
          network={{
            name: networkName(h.networkId),
            color: colorOf(colors, h.networkId),
          }}
          counts={h.counts}
          problems={problems}
          problemKind={problemKind}
          onProblemKind={session.setProblemKind}
          stepping={stepping}
          onStep={onStep}
          nothing={problemKind !== null && layout?.frames.size === 0}
          keyShown={keyShown}
          onKey={session.setKeyShown}
          treeAs={treeAs}
          onTreeAs={session.setTreeAs}
          canvasWidth={areaWidth}
        />
      )}
      <div className="hierarchy-area" ref={area}>
        {empty ? (
          <p className="hierarchy-empty">{message}</p>
        ) : (
          <HierarchyActions.Provider value={actions}>
            <ReactFlow<HierarchyFlowNode>
              nodes={nodes}
              edges={projected?.edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onInit={() => {
                if (
                  !session.hierarchyNeedsFit() &&
                  networkId !== undefined &&
                  fittedFor.get(session) === networkId
                )
                  setFitted(true) // restored from the session viewport
                else fitVisible()
              }}
              onMoveStart={(event) => {
                // A pan or zoom by hand (a programmatic one has no event).
                if (event) byHand()
              }}
              onMoveEnd={(_, viewport) =>
                session.setHierarchyViewport(viewport)
              }
              defaultViewport={session.hierarchyViewport()}
              nodesDraggable={false}
              nodesConnectable={false}
              edgesFocusable={false}
              deleteKeyCode={null}
              elevateNodesOnSelect={false}
              minZoom={0.1}
              maxZoom={1.6}
              className={fitted ? undefined : 'hierarchy-hidden'}
            >
              <Background
                variant={BackgroundVariant.Dots}
                color="var(--dots)"
                gap={20}
                size={1.2}
              />
              <Controls
                showInteractive={false}
                onFitView={fitVisible}
                onZoomIn={byHand}
                onZoomOut={byHand}
              />
            </ReactFlow>
          </HierarchyActions.Provider>
        )}
        {!empty && treeAs === 'list' && (
          <TreeList
            label={`${networkName(h.networkId)} as a list`}
            rows={rows}
            isOpen={rowOpen}
            onOpen={onRowOpen}
            selectedKeys={selectedRowKeys(rows, selection, h.networkId)}
            onSelect={onRow}
          />
        )}
      </div>
      {selection && !gone && (
        <HierarchyDrawer
          hierarchies={hierarchies}
          index={index}
          selection={selection}
          preferNetworkId={networkId}
          colorOf={(id) => colorOf(colors, id)}
          isProposed={(id) =>
            snapshot.context === 'planned' &&
            !!installedIDs &&
            !installedIDs.has(id)
          }
          networkName={networkName}
          actions={drawerActions}
        />
      )}
    </div>
  )
}
