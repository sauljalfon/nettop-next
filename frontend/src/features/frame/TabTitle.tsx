import { useEffect, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from '../../shared/api'
import type { Snapshot } from '../../shared/types'
import { physicalSession } from '../physical/physicalSession'
import { pageTitle, placeName, type TitleView } from './pageTitle'

/** Sets the browser tab's title from what is shown; draws nothing. */
export default function PageTitle({
  snapshot,
  view,
  planName,
}: {
  snapshot?: Snapshot
  view: TitleView
  planName?: string
}) {
  const location = useSyncExternalStore(
    physicalSession.subscribe,
    physicalSession.location,
  )
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    staleTime: Infinity,
    retry: false,
  })
  const environment = health.data?.environment
  const place =
    view === 'Physical' && snapshot ? placeName(snapshot, location) : undefined
  const title = pageTitle({
    place,
    view,
    planName,
    env:
      environment === 'dev'
        ? 'DEV'
        : environment === 'test'
          ? 'TEST'
          : undefined,
  })
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}
