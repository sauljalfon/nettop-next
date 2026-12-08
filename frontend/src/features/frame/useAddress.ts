import { useEffect, useRef, useState } from 'react'
import type { Snapshot } from '../../shared/types'
import {
  fromSearch,
  isStep,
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
  /** Go to that plan, or to Installed when undefined. */
  applyPlan: (plan: string | undefined) => void
  /** Show this address (checked against the snapshot); the plan is already the right one. */
  apply: (address: Address, snapshot: Snapshot | null) => void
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

  useEffect(() => {
    const onPop = () => {
      planAsked.current = false
      setPending(fromSearch(location.search))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const { currentPlan, snapshot } = options
  useEffect(() => {
    if (!pending) return
    const o = latest.current
    if (pending.plan !== currentPlan) {
      if (!planAsked.current) {
        planAsked.current = true
        o.applyPlan(pending.plan)
      }
      return
    }
    if (snapshot === undefined) return
    const resolved = snapshot
      ? resolveAddress(pending, snapshot)
      : { address: pending, missing: [] }
    for (const message of resolved.missing) statusLog.push(message, 'bad')
    o.apply(resolved.address, snapshot)
    last.current = resolved.address
    const search = toSearch(resolved.address)
    if (search !== location.search) {
      const url = new URL(location.href)
      url.search = search
      history.replaceState(null, '', url)
    }
    setPending(null)
  }, [pending, currentPlan, snapshot])

  const search = toSearch(options.address)
  useEffect(() => {
    if (pending) return
    const address = latest.current.address
    if (search !== location.search) {
      const url = new URL(location.href)
      url.search = search
      if (isStep(last.current, address)) history.pushState(null, '', url)
      else history.replaceState(null, '', url)
    }
    last.current = address
  }, [pending, search])
}
