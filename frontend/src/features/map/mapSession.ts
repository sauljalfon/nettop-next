import type { Network } from '../../shared/types'
import type { Selection } from './hierarchySelection'
import { readProblemKind, type ProblemFilter } from './problemIndex'

export interface Viewport {
  x: number
  y: number
  zoom: number
}

/** The tree drawn as the canvas, or as an indented list (Q2). */
export type TreeAs = 'tree' | 'list'

/** The one localStorage key the Tree | List choice lives under. */
export const TREE_AS_KEY = 'net-top-next.tree-as'

/**
 * State of the conceptual map: the hierarchy's viewport, the shown network, the
 * problem filter, open nodes, the selection (all session-only), and Tree | List
 * (kept per browser). Nothing here is persisted to the server or fed to traversal.
 */
export interface MapSession {
  /** The hierarchy's viewport; it fits once per session. */
  hierarchyViewport(): Viewport | undefined
  setHierarchyViewport(viewport: Viewport): void
  /** True until a hierarchy viewport has been recorded. */
  hierarchyNeedsFit(): boolean
  /**
   * The network IDs the map was told to show, first choice first; empty until
   * one is chosen. Read through `shownNetworks`, which falls back.
   */
  networks(): readonly string[]
  /** Phase 1 shows one network: the list becomes `[id]`. */
  showNetwork(id: string): void
  /**
   * Which problems the tree keeps: one kind, every problem ('all'), or
   * everything (null, at first). A stored `true` (Only problems) reads as 'all'.
   */
  problemKind(): ProblemFilter
  setProblemKind(kind: ProblemFilter | boolean): void
  /** The tree's legend (the Key button on its panel) is shown; hidden at first. */
  keyShown(): boolean
  setKeyShown(on: boolean): void
  /** Tree | List; kept per browser, a tree at first. Switching keeps the selection. */
  treeAs(): TreeAs
  setTreeAs(as: TreeAs): void
  /** Node cards that are open (listing their equipment). Replaced on every change. */
  openNodes(): ReadonlySet<string>
  toggleNode(id: string): void
  /**
   * What Show on map or a card click selected on the tree; undefined when
   * nothing is. It opens nothing and changes no network by itself.
   */
  selection(): Selection | undefined
  select(selection: Selection): void
  clear(): void
  /** Notified after any change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void
}

/**
 * The network the map shows: the first chosen one that exists in the snapshot,
 * else the snapshot's first, else none (a plan or another context may not have
 * the chosen one).
 */
export function shownNetworks(
  chosen: readonly string[],
  networks: readonly Network[],
): string[] {
  const first = chosen.find((id) => networks.some((n) => n.id === id))
  const id = first ?? networks[0]?.id
  return id === undefined ? [] : [id]
}

/** `storage` is read once; with storage blocked the choice lasts for the session. */
export function createMapSession(
  storage: () => Storage = () => globalThis.localStorage,
): MapSession {
  let treeAs: TreeAs = 'tree'
  try {
    if (storage().getItem(TREE_AS_KEY) === 'list') treeAs = 'list'
  } catch {
    // Blocked or absent: a tree.
  }
  let hierarchyViewport: Viewport | undefined
  let networks: readonly string[] = []
  let problemKind: ProblemFilter = null
  let keyShown = false
  let openNodes: ReadonlySet<string> = new Set()
  let selection: Selection | undefined
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }
  return {
    hierarchyViewport: () => hierarchyViewport,
    setHierarchyViewport: (v) =>
      void (hierarchyViewport = { x: v.x, y: v.y, zoom: v.zoom }),
    hierarchyNeedsFit: () => hierarchyViewport === undefined,
    networks: () => networks,
    showNetwork(id) {
      if (networks.length === 1 && networks[0] === id) return
      networks = [id]
      notify()
    },
    problemKind: () => problemKind,
    setProblemKind(kind) {
      const next = readProblemKind(kind)
      if (next === problemKind) return
      problemKind = next
      notify()
    },
    keyShown: () => keyShown,
    setKeyShown(on) {
      if (on === keyShown) return
      keyShown = on
      notify()
    },
    treeAs: () => treeAs,
    setTreeAs(as) {
      if (as === treeAs) return
      treeAs = as
      try {
        storage().setItem(TREE_AS_KEY, as)
      } catch {
        // The choice still holds for this session.
      }
      notify()
    },
    openNodes: () => openNodes,
    toggleNode(id) {
      const next = new Set(openNodes)
      if (!next.delete(id)) next.add(id)
      openNodes = next
      notify()
    },
    selection: () => selection,
    select(next) {
      selection = { ...next }
      notify()
    },
    clear() {
      selection = undefined
      notify()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

/** The one session store for the running app. */
export const mapSession = createMapSession()
