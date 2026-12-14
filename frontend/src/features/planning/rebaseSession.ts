import type { PlanConflict } from '../../shared/types'

/**
 * The conflicts Update draft found, per draft, shared by the stale card in the
 * main area and the Changes drawer (session only; never persisted).
 */
export interface RebaseSession {
  subscribe(listener: () => void): () => void
  conflicts(planId: string): readonly PlanConflict[] | undefined
  set(planId: string, conflicts: readonly PlanConflict[]): void
  clear(planId: string): void
  /** A Drop removed these keys: trims the draft's conflicts (if any) and counts it. */
  drop(planId: string, removed: readonly string[]): void
  /**
   * How many Drops this draft has seen. A check compares it before and after,
   * and ignores its answer if a Drop came between (it may list the dropped change).
   */
  drops(planId: string): number
}

export function createRebaseSession(): RebaseSession {
  let map = new Map<string, readonly PlanConflict[]>()
  const dropCount = new Map<string, number>()
  const listeners = new Set<() => void>()
  const change = (next: Map<string, readonly PlanConflict[]>) => {
    map = next
    listeners.forEach((l) => l())
  }
  return {
    subscribe: (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    conflicts: (id) => map.get(id),
    set: (id, conflicts) => change(new Map(map).set(id, conflicts)),
    clear: (id) => {
      if (!map.has(id)) return
      const next = new Map(map)
      next.delete(id)
      change(next)
    },
    drop: (id, removed) => {
      dropCount.set(id, (dropCount.get(id) ?? 0) + 1)
      const kept = map.get(id)
      if (kept)
        change(
          new Map(map).set(
            id,
            kept.filter((c) => !removed.includes(c.change)),
          ),
        )
    },
    drops: (id) => dropCount.get(id) ?? 0,
  }
}

export const rebaseSession = createRebaseSession()
