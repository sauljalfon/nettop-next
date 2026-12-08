import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'

/** True once something has been fetching for `delay` ms; a quick refetch never shows. */
export function useRefreshMark(delay = 400): boolean {
  const fetching = useIsFetching() > 0
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!fetching) {
      setShown(false)
      return
    }
    const t = setTimeout(() => setShown(true), delay)
    return () => clearTimeout(t)
  }, [fetching, delay])
  return shown
}
