import { useEffect, useRef, useState } from 'react'
import type { Snapshot } from '../../shared/types'
import {
  fromSearch,
  isStep,
  planGate,
  resolveAddress,
  toSearch,
  type Address,
} from './address'
import { statusLog } from './statusLog'

export interface AddressOptions {
  /** Where the app is now, built from its state. */
  address: Address
  /** The plan the app is on now; undefined in Installed. */
  currentPlan: string | undefined
  /** The shown snapshot: undefined while it loads, null when there is none to check against. */
  snapshot: Snapshot | null | undefined
  /** The open drafts by ID: undefined while they load. A plan outside them is gone. */
  drafts: ReadonlySet<string> | undefined
  /** Go to that plan, or to Installed when undefined. */
  applyPlan: (plan: string | undefined) => void
  /**
   * Show this address (checked against the snapshot); the plan is already the right one.
   * `initial` is the first load: the place is set, not stepped to.
   */
  apply: (address: Address, snapshot: Snapshot | null, initial: boolean) => void
}

/** The entry's number in this session's trail, kept in `history.state`. */
const entryNumber = () => {
  const n = (history.state as { n?: unknown } | null)?.n
  return typeof n === 'number' ? n : 0
}

/**
 * The address bar keeps where you are (D57). The app's state is written to the URL:
 * a change of plan, view or place pushes an entry, the rest replaces it. On the
 * first load and on the browser's Back or Forward the URL is read and applied.
 */
export function useAddress(options: AddressOptions) {
  const latest = useRef(options)
  latest.current = options
  const [pending, setPending] = useState<Address | null>(() =>
    fromSearch(location.search),
  )
  const last = useRef<Address>(pending ?? { view: 'map' })
  const planAsked = useRef(false)
  const first = useRef(true)
  // The addresses of the browser entries this visit made or reached, by entry number:
  // the app's ← Back to the previous entry's address is the browser's Back, not a new entry.
  const trail = useRef(
    new Map<number, string>([[entryNumber(), location.search]]),
  )
  const entry = useRef(entryNumber())
  // The app's own history.back(): the place is already shown, so the popstate is not applied.
  const ownBack = useRef(false)

  useEffect(() => {
    const onPop = () => {
      planAsked.current = false
      entry.current = entryNumber()
      if (ownBack.current) {
        // Keep what the app shows now (a jack, a selection) over what the old entry held.
        ownBack.current = false
        replaceSearch(toSearch(latest.current.address))
        return
      }
      trail.current.set(entry.current, location.search)
      setPending(fromSearch(location.search))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const replaceSearch = (search: string) => {
    const url = new URL(location.href)
    url.search = search
    history.replaceState({ n: entry.current }, '', url)
    trail.current.set(entry.current, search)
  }

  const { currentPlan, snapshot, drafts } = options
  useEffect(() => {
    if (!pending) return
    const o = latest.current
    const gate = planGate(pending.plan, currentPlan, drafts, planAsked.current)
    if (gate === 'gone') {
      // Recorded or deleted: Installed, and say so; the entry is replaced, so Back never loops.
      statusLog.push([{ text: 'That plan is not an open draft.' }], 'bad')
      const installed = { ...pending }
      delete installed.plan
      planAsked.current = false
      o.applyPlan(undefined)
      setPending(installed)
      return
    }
    if (gate === 'ask') {
      planAsked.current = true
      o.applyPlan(pending.plan)
      return
    }
    if (gate === 'wait') return
    if (snapshot === undefined) return
    const resolved = snapshot
      ? resolveAddress(pending, snapshot)
      : { address: pending, missing: [] }
    for (const message of resolved.missing) statusLog.push(message, 'bad')
    o.apply(resolved.address, snapshot, first.current)
    first.current = false
    last.current = resolved.address
    const search = toSearch(resolved.address)
    if (search !== location.search) replaceSearch(search)
    setPending(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, currentPlan, snapshot, drafts])

  const search = toSearch(options.address)
  useEffect(() => {
    if (pending) return
    const address = latest.current.address
    if (search !== location.search) {
      const url = new URL(location.href)
      url.search = search
      if (isStep(last.current, address)) {
        const n = entry.current
        const placeOnly =
          last.current.view === address.view &&
          last.current.plan === address.plan
        if (placeOnly && trail.current.get(n - 1) === search) {
          // Back to the place the previous entry shows: the browser's Back, so both agree.
          ownBack.current = true
          history.back()
        } else {
          for (const key of [...trail.current.keys()])
            if (key > n) trail.current.delete(key)
          entry.current = n + 1
          trail.current.set(n + 1, search)
          history.pushState({ n: n + 1 }, '', url)
        }
      } else replaceSearch(search)
    }
    last.current = address
  }, [pending, search])
}
