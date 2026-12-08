import { useMemo, useSyncExternalStore } from 'react'

/** How an HDF jack is numbered: by fiber pair (5) or by its two pigtails (9, 10). */
export type HdfNumbering = 'pairs' | 'pigtails'

/** The one localStorage key the choice lives under. */
export const HDF_NUMBERING_KEY = 'net-top-next.hdf-numbering'

const read = (): HdfNumbering => {
  try {
    return localStorage.getItem(HDF_NUMBERING_KEY) === 'pigtails'
      ? 'pigtails'
      : 'pairs'
  } catch {
    return 'pairs'
  }
}

let current: HdfNumbering = read()
/** Per-face flips: session-only, never stored. */
const overrides = new Map<string, HdfNumbering>()
let version = 0
const listeners = new Set<() => void>()
const changed = () => {
  version++
  listeners.forEach((l) => l())
}

/** The default for every HDF and panel (Settings). */
export const defaultNumbering = (): HdfNumbering => current

/** One equipment's numbering: its own flip, else the default. */
export const numberingFor = (equipmentId: string): HdfNumbering =>
  overrides.get(equipmentId) ?? current

/** How to number an equipment's jacks: a function of its id. */
export type NumberingOf = (equipmentId: string) => HdfNumbering

/** Remembered in localStorage; with storage blocked it lasts for the session. */
export function setDefaultNumbering(n: HdfNumbering): void {
  current = n
  try {
    localStorage.setItem(HDF_NUMBERING_KEY, n)
  } catch {
    // The choice still holds for this session.
  }
  changed()
}

/** One face's own choice, for this visit only; one equal to the default is no override. */
export function flipFace(equipmentId: string, n: HdfNumbering): void {
  if (n === current) overrides.delete(equipmentId)
  else overrides.set(equipmentId, n)
  changed()
}

/** Re-reads the stored default and drops every flip (a fresh start). */
export function reloadHdfNumbering(): void {
  current = read()
  overrides.clear()
  changed()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const versionNow = () => version

/** Re-renders when any numbering changes; the function it returns changes identity with it. */
export function useNumberingOf(): NumberingOf {
  const v = useSyncExternalStore(subscribe, versionNow, versionNow)
  return useMemo(() => numberingFor, [v])
}

export const useNumberingFor = (equipmentId: string): HdfNumbering => {
  useNumberingOf()
  return numberingFor(equipmentId)
}

export const useDefaultNumbering = (): HdfNumbering => {
  useNumberingOf()
  return current
}
